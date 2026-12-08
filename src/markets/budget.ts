import {
  ComputeBudgetProgram,
  type Connection,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { randomInt } from "node:crypto";
import { checkedChain } from "./chain.ts";
import { requireRule } from "../live/types.ts";
type Reservation = { lamports: number; usdcRaw: string };
export async function simulatePayerBalances(connection: Connection, tx: VersionedTransaction) {
  const payer = tx.message.staticAccountKeys[0];
  const simulation = await connection.simulateTransaction(tx, {
    sigVerify: false,
    commitment: "confirmed",
    accounts: { encoding: "base64", addresses: [payer.toBase58()] },
  });
  const result = simulation.value as typeof simulation.value & {
    preBalances?: number[] | null;
    postBalances?: number[] | null;
  };
  const after = result.accounts?.[0]?.lamports;
  requireRule(!result.err && typeof after === "number" && Number.isSafeInteger(after),
    "Payer simulation failed. " + JSON.stringify(result.err), 503);
  const before = result.preBalances?.[0];
  if (before !== undefined) {
    requireRule(Number.isSafeInteger(before) && before >= 0 && result.postBalances?.[0] === after,
      "Inconsistent payer balance in simulation.", 503);
    return { before, after };
  }
  // Older RPCs omit balance metadata. Another room can use the same builder
  // between slots, so only the exact simulation bank supplies a valid baseline.
  const bank = await connection.getBalanceAndContext(payer, {
    commitment: "confirmed", minContextSlot: simulation.context.slot,
  });
  requireRule(bank.context.slot === simulation.context.slot,
    "A same-slot payer balance is required. Retry with a fresh simulation.", 503);
  return { before: bank.value, after };
}
export function checkReservedFunding(
  balance: { sol: number; usdcRaw: string },
  pending: Reservation,
  existing: Reservation[],
) {
  const total = existing.reduce((sum, r) => sum + r.lamports, pending.lamports);
  const collateral = existing.reduce(
    (sum, r) => sum + BigInt(r.usdcRaw),
    BigInt(pending.usdcRaw),
  );
  requireRule(
    Math.round(balance.sol * 1e9) >= total &&
      BigInt(balance.usdcRaw) >= collateral,
    "Builder funding is reserved for active matches.",
    503,
  );
}
export async function priceCreation(
  chain: Awaited<ReturnType<typeof checkedChain>>,
  authority: PublicKey,
  seed: number,
  groupSizes?: number[],
) {
  const { client, connection, now } = chain,
    block = await connection.getLatestBlockhash("confirmed");
  const cost = async (
    instructions: import("@solana/web3.js").TransactionInstruction[],
  ) => {
    const message = new TransactionMessage({
      payerKey: authority,
      recentBlockhash: block.blockhash,
      instructions: [
        ComputeBudgetProgram.setComputeUnitLimit({ units: 1200000 }),
        ...instructions,
      ],
    }).compileToV0Message();
    const fee = (await connection.getFeeForMessage(message)).value;
    const {before, after} = await simulatePayerBalances(connection, new VersionedTransaction(message));
    requireRule(fee !== null && before > after, "Creation debit or network fee unavailable.", 503);
    return { debit: before - after, fee, before };
  };
  const id = randomInt(2 ** 47),
    market = client.marketPda(id);
  const sizes = [...new Set(groupSizes ?? [3])];
  requireRule(
    sizes.length &&
      sizes.every((n) => Number.isInteger(n) && n >= 2 && n <= 32),
    "Invalid group size.",
  );
  const headers = new Map<number, Awaited<ReturnType<typeof cost>>>();
  for (const size of sizes)
    headers.set(
      size,
      await cost([
        await client.ix.initializeGroupMarket({
          authority,
          groupId: randomInt(2 ** 47),
          endTs: now + 1800,
          name: "Infer-IQ funding check",
          legCount: size,
        }),
      ]),
    );
  const header = headers.get(sizes[0])!;
  const leg = await cost([
    await client.ix.initializeMarket({
      authority,
      marketId: id,
      endTs: now + 1800,
      name: "Infer-IQ funding check",
      initialPriceBps: 3333,
    }),
    await client.ix.depositLiquidity({
      signer: authority,
      market,
      amount: seed * 1000000,
    }),
  ]);
  return {
    group: header.debit,
    groupDebits: groupSizes?.map((n) => headers.get(n)!.debit),
    leg: leg.debit,
    fee: header.fee,
    seed,
    balance: leg.before,
    slot: await connection.getSlot(),
  };
}
export function requiredBudget(
  p: Awaited<ReturnType<typeof priceCreation>>,
  groups: number,
  legs: number,
) {
  const headers =
    p.groupDebits?.length === groups
      ? p.groupDebits.reduce((sum, x) => sum + x, 0)
      : groups * p.group;
  const creation = headers + legs * p.leg + p.fee; // one commitment memo
  const resolution = (groups + legs) * p.fee;
  return {
    groups,
    legs,
    creation,
    resolution,
    total: creation + resolution,
    mockUSDC: legs * p.seed,
    shortfall: Math.max(0, creation + resolution - p.balance),
  };
}
