import {
  ComputeBudgetProgram,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import type { checkedChain } from "./chain.ts";
import { mint } from "./chain.ts";
import { ensureTokenAccount } from "./ticket.ts";
import { requireRule } from "../live/types.ts";

export function recoverableCollateral(
  before: number,
  after: number,
  vaultBefore: number,
  vaultAfter: number,
  winningSupply: number,
) {
  requireRule(
    [before, after, vaultBefore, vaultAfter, winningSupply].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) &&
      after >= before &&
      after - before === vaultBefore - vaultAfter &&
      vaultAfter >= winningSupply,
    "LP recovery must preserve every outstanding winning share.",
    503,
  );
  return after - before;
}

// Only a settled builder position is eligible. The program itself enforces the owner,
// residual checkpoints and winning-token burns again when these instructions execute.
export async function redemptionInstructions(
  chain: Awaited<ReturnType<typeof checkedChain>>,
  owner: PublicKey,
  market: PublicKey,
) {
  const { client, connection } = chain;
  const account = await client.fetchMarket(market);
  requireRule(
    account?.resolved &&
      account.authority.equals(owner) &&
      account.collateralMint.equals(mint) &&
      [1, 2].includes(account.winningSide),
    "Waiting for verified LP recovery.",
    503,
  );
  const keys = [
    getAssociatedTokenAddressSync(mint, owner),
    account.vault,
    account.winningSide === 1 ? account.yesMint : account.noMint,
    getAssociatedTokenAddressSync(account.yesMint, owner),
    getAssociatedTokenAddressSync(account.noMint, owner),
  ];
  const { context, value: before } =
    await connection.getMultipleAccountsInfoAndContext(keys, {
      commitment: "finalized",
    });
  const amount = (data: Buffer | undefined, offset = 64) =>
    data ? Number(data.readBigUInt64LE(offset)) : 0;
  // claimWinnings consumes the whole wallet position. Leave manually held positions intact.
  if (before.slice(3).some((a) => amount(a?.data) > 0)) return null;
  const ix = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 }),
    ensureTokenAccount(owner, account.yesMint),
    ensureTokenAccount(owner, account.noMint),
    await client.ix.claimLpResiduals({ signer: owner, market }),
    await client.ix.claimWinnings({ signer: owner, market }),
  ];
  const bh = await connection.getLatestBlockhash("confirmed");
  const msg = new TransactionMessage({
    payerKey: owner,
    recentBlockhash: bh.blockhash,
    instructions: ix,
  }).compileToV0Message();
  const sim = await connection.simulateTransaction(
    new VersionedTransaction(msg),
    {
      sigVerify: false,
      commitment: "confirmed",
      minContextSlot: context.slot,
      accounts: {
        encoding: "base64",
        addresses: keys.slice(0, 3).map((k) => k.toBase58()),
      },
    },
  );
  requireRule(
    !sim.value.err &&
      sim.value.accounts?.every((a) => !!a) &&
      sim.value.accounts.length === 3,
    "LP recovery simulation unavailable.",
    503,
  );
  const after = sim.value.accounts.map((a) =>
    Buffer.from(a!.data[0], "base64"),
  );
  const recovered = recoverableCollateral(
    amount(before[0]?.data),
    amount(after[0]),
    amount(before[1]?.data),
    amount(after[1]),
    amount(after[2], 36),
  );
  return recovered > 0 ? ix : null;
}
