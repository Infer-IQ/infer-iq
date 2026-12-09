import { createRequire } from "node:module";
import { Connection, PublicKey, SYSVAR_CLOCK_PUBKEY } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { GENESIS, MINT, PROGRAM, PUBLIC_RPC } from "./model.ts";
import { requireRule } from "../live/types.ts";
import { devnetSelector, heliusTransport } from "./devnet-provider.ts";

const modules = createRequire(import.meta.url);
const { PmAmmClient, PROTOCOL_DAO } = modules(
  "@pm-amm/sdk",
) as typeof import("@pm-amm/sdk");
export const protocolDao = PROTOCOL_DAO;
export const program = new PublicKey(PROGRAM),
  mint = new PublicKey(MINT);
async function verifyChain(connection: Connection) {
  const [genesis, accounts] = await Promise.all([
    connection.getGenesisHash(),
    connection.getMultipleAccountsInfo(
      [program, mint, SYSVAR_CLOCK_PUBKEY],
      "confirmed",
    ),
  ]);
  requireRule(
    genesis === GENESIS &&
      accounts[0]?.executable &&
      accounts[1]?.owner.equals(TOKEN_PROGRAM_ID) &&
      accounts[1]?.data[44] === 6 &&
      accounts[2],
    "Devnet program or collateral verification failed.",
    503,
  );
  const now = Number(accounts[2].data.readBigInt64LE(32));
  return {
    connection,
    now,
    client: PmAmmClient.readOnly(connection, program, mint),
  };
}
let select: (() => ReturnType<typeof verifyChain>) | undefined;
const config = {
  commitment: "confirmed",
  disableRetryOnRateLimit: true,
  confirmTransactionInitialTimeout: 35000,
} as const;

export function verifyHeliusDevnet(endpoint: string) {
  const primary = new Connection(PUBLIC_RPC, {
    ...config,
    fetch: heliusTransport(endpoint),
  });
  return verifyChain(primary);
}

export function checkedChain() {
  if (!select) {
    const endpoint = process.env.INFER_HELIUS_DEVNET_RPC;
    const fallback = new Connection(
      endpoint ? PUBLIC_RPC : process.env.SOLANA_DEVNET_RPC || PUBLIC_RPC,
      config,
    );
    if (endpoint) {
      const primary = new Connection(PUBLIC_RPC, {
        ...config,
        fetch: heliusTransport(endpoint),
      });
      select = devnetSelector(
        () => verifyChain(primary),
        () => verifyChain(fallback),
      );
    } else select = () => verifyChain(fallback);
  }
  return select();
}
export async function funds(
  connection: Connection,
  owner: PublicKey,
  commitment?: "confirmed" | "finalized",
) {
  const [native, token] = await connection.getMultipleAccountsInfo(
    [owner, getAssociatedTokenAddressSync(mint, owner)],
    commitment,
  );
  return {
    sol: (native?.lamports || 0) / 1e9,
    usdcRaw: token ? token.data.readBigUInt64LE(64).toString() : "0",
  };
}
export async function spendableFunds(connection: Connection, owner: PublicKey) {
  const [recent, final] = await Promise.all([
    funds(connection, owner, "confirmed"),
    funds(connection, owner, "finalized"),
  ]);
  return {
    sol: Math.min(recent.sol, final.sol),
    usdcRaw:
      BigInt(recent.usdcRaw) < BigInt(final.usdcRaw)
        ? recent.usdcRaw
        : final.usdcRaw,
  };
}
