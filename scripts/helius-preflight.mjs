import { PublicKey } from "@solana/web3.js";
import { funds, verifyHeliusDevnet } from "../src/markets/chain.ts";

if (process.argv.includes("--if-configured") && !process.env.INFER_HELIUS_DEVNET_RPC) {
  process.exit(0);
}

// Strict probe: no fallback, signing key, database access or broadcast.
try {
  const endpoint = process.env.INFER_HELIUS_DEVNET_RPC;
  if (!endpoint) throw Error();
  const { connection, now } = await verifyHeliusDevnet(endpoint);
  if (Math.abs(Date.now() / 1000 - now) > 90) throw Error();
  const owner = new PublicKey("Hk9Q71GVHUkcXiPMGbBueGxUF8ycfcfFYwecbpRH8kAx");
  const treasury = await funds(connection, owner, "finalized");
  console.log("Helius Devnet verified.", treasury);
} catch {
  console.error(
    "Helius Devnet preflight failed. Keep the current deployment active.",
  );
  process.exitCode = 1;
}
