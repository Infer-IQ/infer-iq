import type { Transaction } from "@solana/web3.js";
import {
  DIRECTIONS,
  MINT,
  PROGRAM,
  rawUnits,
  type Direction,
} from "./model.ts";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const ATA = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
const COMPUTE = "ComputeBudget111111111111111111111111111111";
export type TradeIntent =
  | { kind: "claim" }
  | { kind: "swap"; direction: Direction; amount: string; slippage: number };
export function verifiedWalletSignature(
  tx: Transaction,
  requestedMessage: Uint8Array,
  wallet: string,
) {
  if (
    tx.feePayer?.toBase58() !== wallet ||
    !tx.serializeMessage().equals(requestedMessage)
  )
    throw Error("The wallet returned a different transaction message.");
  const signature = tx.signature;
  if (!signature || tx.signatures.length !== 1 || !tx.verifySignatures())
    throw Error("The signature did not verify for the connected wallet.");
  return signature;
}
export function validateIntent(
  tx: Transaction,
  wallet: string,
  leg: string,
  quote: { blockhash: string; expected: number; minimum: number },
  intent: TradeIntent,
) {
  const fail = () => {
    throw Error("The wallet transaction differs from the requested order.");
  };
  const program = tx.instructions.filter(
    (i) => i.programId.toBase58() === PROGRAM,
  );
  if (
    program.length !== 1 ||
    tx.feePayer?.toBase58() !== wallet ||
    tx.recentBlockhash !== quote.blockhash ||
    tx.compileMessage().header.numRequiredSignatures !== 1
  )
    fail();
  const ix = program[0],
    keys = ix.keys.map((k) => k.pubkey.toBase58()),
    data = ix.data;
  if (
    keys[0] !== wallet ||
    keys[1] !== leg ||
    keys[2] !== MINT ||
    keys.at(-1) !== TOKEN_PROGRAM
  )
    fail();
  const signature = data.subarray(0, 8).toString("hex");
  if (intent.kind === "claim") {
    if (
      signature !== "a1d7183b0eecf2dd" ||
      data.length !== 16 ||
      data.readBigUInt64LE(8) !== BigInt(1)
    )
      fail();
  } else {
    const tolerance = Math.floor(
      (quote.expected * (10000 - intent.slippage)) / 10000,
    );
    if (
      signature !== "f8c69e91e17587c8" ||
      data.length !== 25 ||
      data[8] !== DIRECTIONS.indexOf(intent.direction) ||
      data.readBigUInt64LE(9) !== BigInt(rawUnits(intent.amount)) ||
      data.readBigUInt64LE(17) !== BigInt(quote.minimum) ||
      !Number.isSafeInteger(quote.minimum) ||
      quote.minimum < 1 ||
      quote.minimum < tolerance
    )
      fail();
  }
  for (const step of tx.instructions) {
    const pid = step.programId.toBase58();
    if (pid === PROGRAM) continue;
    if (
      pid === COMPUTE &&
      step.keys.length === 0 &&
      step.data.length === 9 &&
      step.data[0] === 3 &&
      step.data.readBigUInt64LE(1) === BigInt(0)
    )
      continue;
    if (
      pid === COMPUTE &&
      step.data.length === 5 &&
      step.data[0] === 2 &&
      step.data.readUInt32LE(1) <= 1400000
    )
      continue;
    if (
      pid === ATA &&
      step.data.length === 1 &&
      step.data[0] === 1 &&
      step.keys.length === 6 &&
      step.keys[0].pubkey.toBase58() === wallet &&
      step.keys[2].pubkey.toBase58() === wallet &&
      keys.slice(2, 5).includes(step.keys[3].pubkey.toBase58()) &&
      step.keys[5].pubkey.toBase58() === TOKEN_PROGRAM
    )
      continue;
    fail();
  }
}
