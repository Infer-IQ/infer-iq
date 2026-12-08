const { Connection, Keypair, PublicKey } = require("@solana/web3.js");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const {
  mkdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
} = require("node:fs");
const { resolve, join } = require("node:path");

async function main() {
  const directory = resolve(".infer-iq");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = join(directory, "devnet-builder.json");
  const rpc = new Connection(
    process.env.SOLANA_DEVNET_RPC || "https://api.devnet.solana.com",
    "confirmed",
  );
  if (
    (await rpc.getGenesisHash()) !==
    "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG"
  )
    throw Error("Devnet required");
  const mint = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
  const [program, collateral] = await rpc.getMultipleAccountsInfo([
    new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"),
    mint,
  ]);
  if (!program?.executable || collateral?.data[44] !== 6)
    throw Error("Program or mint unavailable");
  if (!existsSync(file))
    writeFileSync(file, JSON.stringify([...Keypair.generate().secretKey]), {
      flag: "wx",
      mode: 0o600,
    });
  const wallet = Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(readFileSync(file, "utf8"))),
  ).publicKey;
  console.log("Engineering builder", wallet.toBase58());
  const ata = getAssociatedTokenAddressSync(mint, wallet);
  const balance = await rpc.getAccountInfo(ata);
  if (!balance && process.argv.includes("--faucet")) {
    const r = await fetch("https://pm-amm-devnet.vercel.app/api/faucet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wallet: wallet.toBase58() }),
      signal: AbortSignal.timeout(45000),
    });
    const result = await r.json();
    console.log(
      "Faucet",
      r.status,
      result.signature || result.error,
      "SOL",
      result.sol ?? "unreported",
    );
  }
  if (
    process.argv.includes("--airdrop") &&
    (await rpc.getBalance(wallet)) < 1000000000
  ) {
    try {
      console.log(
        "Airdrop request",
        await rpc.requestAirdrop(wallet, 1000000000),
      );
    } catch (e) {
      console.log(
        "Devnet airdrop unavailable",
        String(e.message).slice(0, 250),
      );
    }
  }
  console.log(
    "Balance lamports",
    await rpc.getBalance(wallet),
    "mock USDC",
    await rpc
      .getTokenAccountBalance(ata)
      .then((x) => x.value.uiAmountString)
      .catch(() => "unavailable"),
  );
}
main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
