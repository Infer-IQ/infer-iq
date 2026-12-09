import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Keypair } from "@solana/web3.js";

const url = process.env.INFER_DATABASE_URL || process.env.TURSO_DATABASE_URL || "";
if (!/^(libsql|https):\/\//.test(url))
  throw Error("The hosted worker requires its shared production database.");

if (process.env.INFER_MARKETS === "1") {
  const file = process.env.INFER_BUILDER_KEYFILE;
  const secret = file ? readFileSync(file, "utf8") : process.env.INFER_BUILDER_KEY_JSON;
  if (!secret || !process.env.INFER_BUILDER_ADDRESS)
    throw Error("The hosted worker requires its private signer and expected public address.");
  let address;
  try {
    address = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret))).publicKey.toBase58();
  } catch {
    throw Error("The hosted worker signer is invalid.");
  }
  if (address !== process.env.INFER_BUILDER_ADDRESS)
    throw Error("The hosted worker signer does not match the configured builder.");
  if (!file) {
    const directory = mkdtempSync(join(tmpdir(), "infer-iq-signer-"));
    const keyfile = join(directory, "builder.json");
    writeFileSync(keyfile, secret, { flag: "wx", mode: 0o600 });
    process.env.INFER_BUILDER_KEYFILE = keyfile;
    process.once("exit", () => {
      unlinkSync(keyfile);
      rmdirSync(directory);
    });
  }
}
delete process.env.INFER_BUILDER_KEY_JSON;
if (process.env.INFER_HELIUS_DEVNET_RPC) {
  const { verifyHeliusDevnet, funds } = await import("../src/markets/chain.ts");
  try {
    const { connection, now } = await verifyHeliusDevnet(process.env.INFER_HELIUS_DEVNET_RPC);
    if (Math.abs(Date.now()/1000-now)>90) throw Error();
    const { PublicKey } = await import("@solana/web3.js");
    await funds(connection, new PublicKey(process.env.INFER_BUILDER_ADDRESS), "finalized");
    console.log("Worker Helius Devnet preflight passed.");
  } catch {
    delete process.env.INFER_HELIUS_DEVNET_RPC;
    console.error("Worker Helius preflight unavailable; using existing Devnet RPC until restart.");
  }
}
await import("./worker.mjs");
