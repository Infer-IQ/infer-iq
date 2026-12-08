import {
  ComputeBudgetProgram,
  Transaction,
  VersionedTransaction,
  type Connection,
  type PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import type { MarketAccount, PmAmmClient } from "@pm-amm/sdk";
import { requireRule } from "../live/types.ts";
import { mint } from "./chain.ts";
import type { Direction } from "./model.ts";

export function ensureTokenAccount(owner: PublicKey, token: PublicKey) {
  return createAssociatedTokenAccountIdempotentInstruction(
    owner,
    getAssociatedTokenAddressSync(token, owner),
    owner,
    token,
  );
}

export async function swapInstructions(
  client: PmAmmClient,
  owner: PublicKey,
  market: PublicKey,
  account: Pick<MarketAccount, "authority" | "yesMint" | "noMint">,
  direction: Direction,
  units: number,
  minimum: number,
) {
  return [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 }),
    ensureTokenAccount(owner, mint),
    ensureTokenAccount(owner, account.yesMint),
    ensureTokenAccount(owner, account.noMint),
    await client.ix.swap({
      signer: owner,
      market,
      direction,
      amountIn: units,
      minOutput: minimum,
      creatorAuthority: account.authority,
    }),
  ];
}

// Simulate the wallet's exact message, with no signatures or broadcast.
export async function preflightTicket(
  connection: Pick<
    Connection,
    "getLatestBlockhashAndContext" | "simulateTransaction"
  >,
  owner: PublicKey,
  instructions: TransactionInstruction[],
) {
  const block = await connection.getLatestBlockhashAndContext("confirmed");
  const tx = new Transaction({ feePayer: owner, ...block.value }).add(
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 0 }),
    ...instructions,
  );
  const sim = await connection.simulateTransaction(
    new VersionedTransaction(tx.compileMessage()),
    {
      commitment: "confirmed",
      minContextSlot: block.context.slot,
      sigVerify: false,
    },
  );
  requireRule(
    !sim.value.err,
    "Devnet could not execute this order. Check your balance, position and price, then request a fresh quote.",
    409,
  );
  return { tx, block: block.value, slot: sim.context.slot };
}
