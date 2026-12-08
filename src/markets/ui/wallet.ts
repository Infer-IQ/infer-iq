"use client";
import type { PublicKey, Transaction } from "@solana/web3.js";
import { Buffer } from "buffer";
import { api, session } from "@/src/live/ui/api";
import { GENESIS, MINT, PROGRAM, PUBLIC_RPC } from "../model";
import {
  TOKEN_PROGRAM,
  validateIntent,
  verifiedWalletSignature,
  type TradeIntent,
} from "../intent";
export type Quote = {
  raw: string;
  expected: number;
  minimum: number;
  fee: number;
  networkFeeLamports: number;
  impact: number;
  height: number;
  blockhash: string;
  simulatedAtSlot: number;
  expires: number;
  serverNow: number;
  validUntilTick?: number;
};
export function timeQuote(quote: Quote, requestStarted: number): Quote {
  return {
    ...quote,
    validUntilTick: requestStarted + (quote.expires - quote.serverNow),
  };
}
export function quoteRemaining(quote: Quote) {
  return quote.validUntilTick === undefined
    ? quote.expires - Date.now()
    : quote.validUntilTick - performance.now();
}
type Provider = {
  publicKey?: PublicKey;
  isPhantom?: boolean;
  connect: () => Promise<{ publicKey: PublicKey }>;
  signTransaction: (tx: Transaction) => Promise<Transaction>;
};
type BrowserWallet = Window & {
  solana?: Provider;
  phantom?: { solana?: Provider };
  solflare?: Provider;
};
const local = "infer-iq/devnet-burner/v1",
  choice = "infer-iq/wallet-choice";
export function walletStorageChanged(event: StorageEvent) {
  return event.key === null || event.key === choice || event.key === pendingKey;
}
function provider(mode: string) {
  const w = window as BrowserWallet;
  return mode === "solflare"
    ? w.solflare
    : (w.phantom?.solana ?? (w.solana?.isPhantom ? w.solana : undefined));
}
async function load() {
  if (!globalThis.Buffer) globalThis.Buffer = Buffer;
  const sdk = await import("@solana/web3.js");
  return { sdk, connection: new sdk.Connection(PUBLIC_RPC, "confirmed") };
}
export async function choose(mode: string) {
  const { sdk, connection } = await load();
  if ((await connection.getGenesisHash()) !== GENESIS)
    throw Error("Devnet verification failed.");
  let address: string;
  if (mode === "burner") {
    const value = localStorage.getItem(local),
      kp = value
        ? sdk.Keypair.fromSecretKey(Uint8Array.from(JSON.parse(value)))
        : sdk.Keypair.generate();
    if (!value) localStorage.setItem(local, JSON.stringify([...kp.secretKey]));
    address = kp.publicKey.toBase58();
  } else {
    const wallet = provider(mode);
    if (!wallet) throw Error("This wallet is unavailable in your browser.");
    address = (await wallet.connect()).publicKey.toBase58();
  }
  localStorage.setItem(choice, JSON.stringify({ mode, address }));
  return { mode, address };
}
export function activeWallet(): { address: string; mode: string } | null {
  try {
    return JSON.parse(localStorage.getItem(choice) || "null");
  } catch {
    return null;
  }
}
export function disconnect() {
  localStorage.removeItem(choice);
}
export type PhantomProof = {
  address: string;
  verifiedAt: string;
  reference: string;
};
const proofKey = "infer-iq/devnet-phantom-proof/v1/";
export function readPhantomProof(address: string): PhantomProof | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(proofKey + address) || "null");
    return p?.address === address &&
      Number.isFinite(Date.parse(p.verifiedAt)) &&
      typeof p.reference === "string" &&
      /^[0-9a-f]{64}$/.test(p.reference)
      ? p
      : null;
  } catch {
    return null;
  }
}
// Operator review uses the same injected signer as a swap. The signed memo stays in this call.
export async function previewPhantomApproval() {
  const selected = activeWallet(),
    external = provider("phantom");
  if (selected?.mode !== "phantom" || !external)
    throw Error("Connect Phantom first.");
  const { sdk, connection } = await load();
  if ((await connection.getGenesisHash()) !== GENESIS)
    throw Error("Devnet verification failed.");
  const { publicKey } = await external.connect();
  if (publicKey.toBase58() !== selected.address)
    throw Error("The connected Phantom account changed.");
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const tx = new sdk.Transaction({
    feePayer: publicKey,
    recentBlockhash: blockhash,
  }).add(
    sdk.ComputeBudgetProgram.setComputeUnitLimit({ units: 30000 }),
    sdk.ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 0 }),
    new sdk.TransactionInstruction({
      programId: new sdk.PublicKey(
        "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
      ),
      keys: [],
      data: Buffer.from(
        "Infer-IQ local devnet approval check. No transfer. " +
          crypto.randomUUID(),
      ),
    }),
  );
  const message = tx.serializeMessage();
  const signed = await external.signTransaction(tx);
  const signature = verifiedWalletSignature(signed, message, selected.address);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    Uint8Array.from(signature),
  );
  const proof = {
    address: selected.address,
    verifiedAt: new Date().toISOString(),
    reference: Buffer.from(digest).toString("hex"),
  };
  // Retain only the result and a fingerprint. The signed bytes never enter storage.
  try {
    sessionStorage.setItem(proofKey + proof.address, JSON.stringify(proof));
  } catch {
    /* The current view can still display the verified receipt. */
  }
  return proof;
}
export async function faucet(address: string) {
  const r = await fetch("https://pm-amm-devnet.vercel.app/api/faucet", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wallet: address, role: "player" }),
  });
  const response = await r.json();
  if (!r.ok || !response.ok)
    throw Error(
      r.status === 429
        ? "Faucet is rate limited. Retry after " +
            (r.headers.get("Retry-After") || "the faucet cooldown") +
            "."
        : response.error || "Faucet unavailable.",
    );
  return response as { amount: number; sol?: number; signature: string };
}
type Pending = {
  signature: string;
  blockhash: string;
  height: number;
  raw: string;
  match: string;
  leg: string;
  submitUntil?: number;
};
const pendingKey = "infer-iq/devnet-pending/v1";
export const hasPendingTransaction = () =>
  localStorage.getItem(pendingKey) !== null;
export type TransactionStage = "approval" | "submitted" | "confirming";
type Progress = (stage: TransactionStage) => void;
let walletBusy = false;
async function walletOperation<T>(operation: () => Promise<T>): Promise<T> {
  const busy = "A wallet action is already in progress. Wait for its result.";
  if (walletBusy) throw Error(busy);
  walletBusy = true;
  try {
    if (navigator.locks) {
      return await navigator.locks.request(
        pendingKey,
        { ifAvailable: true },
        (lock) => {
          if (!lock) throw Error(busy);
          return operation();
        },
      );
    }
    return await operation();
  } finally {
    walletBusy = false;
  }
}
export function recover(progress?: Progress) {
  return walletOperation(() => reconcilePending(progress));
}
async function reconcilePending(progress?: Progress) {
  const pending: Pending | null = JSON.parse(
    localStorage.getItem(pendingKey) || "null",
  );
  if (!pending) return null;
  const { connection, sdk } = await load();
  if ((await connection.getGenesisHash()) !== GENESIS)
    throw Error("Devnet verification failed.");
  let status = (
    await connection.getSignatureStatuses([pending.signature], {
      searchTransactionHistory: true,
    })
  ).value[0];
  if (
    !status &&
    (await connection.getBlockHeight("finalized")) > pending.height
  ) {
    localStorage.removeItem(pendingKey);
    throw Error(
      "Transaction expired without confirmation. Review a new quote.",
    );
  }
  if (!status) {
    if (pending.submitUntil !== undefined) {
      const clock = await connection.getAccountInfo(
        sdk.SYSVAR_CLOCK_PUBKEY,
        "confirmed",
      );
      if (
        !clock ||
        Number(clock.data.readBigInt64LE(32)) * 1000 >= pending.submitUntil
      )
        throw Error(
          "The quote window has ended. Waiting for the original signature or blockhash expiry.",
        );
    }
    await connection.sendRawTransaction(Buffer.from(pending.raw, "base64"), {
      maxRetries: 2,
    });
    progress?.("submitted");
  }
  progress?.("confirming");
  if (
    !status?.err &&
    status?.confirmationStatus !== "confirmed" &&
    status?.confirmationStatus !== "finalized"
  ) {
    const result = await connection.confirmTransaction(
      {
        signature: pending.signature,
        blockhash: pending.blockhash,
        lastValidBlockHeight: pending.height,
      },
      "confirmed",
    );
    status = result.value.err
      ? { err: result.value.err, slot: result.context.slot, confirmations: 1 }
      : null;
  }
  if (status?.err) {
    localStorage.removeItem(pendingKey);
    throw Error("The transaction failed onchain.");
  }
  await session();
  await api("trade-receipt", {
    signature: pending.signature,
    match: pending.match,
    leg: pending.leg,
  });
  localStorage.removeItem(pendingKey);
  return pending.signature;
}
export function execute(
  q: Quote,
  match: string,
  leg: string,
  intent: TradeIntent,
  progress?: Progress,
) {
  return walletOperation(() => signAndSubmit(q, match, leg, intent, progress));
}
async function signAndSubmit(
  q: Quote,
  match: string,
  leg: string,
  intent: TradeIntent,
  progress?: Progress,
) {
  if (localStorage.getItem(pendingKey))
    throw Error("Reconcile the previous transaction before signing again.");
  const selected = activeWallet();
  if (!selected) throw Error("Choose a devnet wallet first.");
  const { sdk, connection } = await load(),
    [chain, accounts] = await Promise.all([
      connection.getGenesisHash(),
      connection.getMultipleAccountsInfo([
        new sdk.PublicKey(PROGRAM),
        new sdk.PublicKey(MINT),
        sdk.SYSVAR_CLOCK_PUBKEY,
      ]),
    ]);
  if (
    chain !== GENESIS ||
    !accounts[0]?.executable ||
    accounts[1]?.data[44] !== 6 ||
    accounts[1]?.owner.toBase58() !== TOKEN_PROGRAM
  )
    throw Error("Devnet program or collateral verification failed.");
  if (
    !accounts[2] ||
    Number(accounts[2].data.readBigInt64LE(32)) * 1000 >= q.expires ||
    quoteRemaining(q) <= 0
  )
    throw Error("Quote expired. Request a fresh quote.");
  let tx = sdk.Transaction.from(Buffer.from(q.raw, "base64"));
  validateIntent(tx, selected.address, leg, q, intent);
  const approved = tx.serializeMessage();
  if (selected.mode === "burner") {
    const key = sdk.Keypair.fromSecretKey(
      Uint8Array.from(JSON.parse(localStorage.getItem(local) || "null")),
    );
    if (key.publicKey.toBase58() !== selected.address)
      throw Error("Local wallet changed.");
    tx.partialSign(key);
  } else {
    const external = provider(selected.mode);
    const connected =
      external?.publicKey ?? (await external?.connect())?.publicKey;
    if (connected?.toBase58() !== selected.address)
      throw Error("Reconnect your chosen wallet.");
    if (quoteRemaining(q) <= 0)
      throw Error("Quote expired. Request a fresh quote.");
    progress?.("approval");
    tx = await external!.signTransaction(tx);
    verifiedWalletSignature(tx, approved, selected.address);
  }
  if (quoteRemaining(q) <= 0)
    throw Error("The quote expired during approval. Request a fresh quote.");
  const serial = tx.serialize(),
    bs58 = (await import("bs58")).default;
  const pending: Pending = {
    signature: bs58.encode(tx.signature!),
    raw: serial.toString("base64"),
    blockhash: q.blockhash,
    height: q.height,
    submitUntil: intent.kind === "swap" ? q.expires : undefined,
    match,
    leg,
  };
  if (localStorage.getItem(pendingKey))
    throw Error("Reconcile the previous transaction before signing again.");
  localStorage.setItem(pendingKey, JSON.stringify(pending));
  return reconcilePending(progress);
}
