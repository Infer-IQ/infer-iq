import { readFileSync } from "node:fs";
import { Keypair, PublicKey } from "@solana/web3.js";
import { database, write } from "../live/db.ts";
import {
  ARENA_SIZES,
  continuousMarkets,
  fundingLimits,
  type ArenaSize,
} from "../live/formats.ts";
import { activeReservations, admissionsPaused, day } from "./operations.ts";
import { checkedChain, funds, spendableFunds } from "./chain.ts";
import {
  checkReservedFunding,
  priceCreation,
  requiredBudget,
} from "./budget.ts";

// Separate workers share the last usable quote. A failed RPC read leaves exhibitions running.
export async function affordableFormats(now: number): Promise<ArenaSize[]> {
  const db = await database();
  const continuous = continuousMarkets();
  if (continuous && (await admissionsPaused(db))) return [];
  const limits = fundingLimits(),
    seed = Number(process.env.INFER_SEED_USDC || 10);
  const cacheKey = continuous
    ? "continuous-funding/" +
      [
        seed,
        limits.features,
        limits.legs,
        limits.dailyLamports,
        limits.dailyUsdc,
        limits.reserve,
        limits.recovery,
        Number(process.env.INFER_RECYCLE_SETTLED_LP === "1"),
      ].join("/")
    : "arena-funding-quote";
  const cached = (
    await db.execute({
      sql: "SELECT value FROM operations WHERE key=?",
      args: [cacheKey],
    })
  ).rows[0];
  if (cached) {
    const value = JSON.parse(String(cached.value));
    if (value.until > now) return value.sizes;
  }
  const shapes = ARENA_SIZES.map((size) => ({
    size,
    groups: [
      size,
      ...Array<number>(Math.min(size, limits.features)).fill(5 * size),
    ],
  })).filter(({ groups }) => groups.reduce((a, b) => a + b, 0) <= limits.legs);
  let sizes: ArenaSize[] = [];
  let until = now + 60000;
  const path = process.env.INFER_BUILDER_KEYFILE;
  const used = (
    await db.execute({
      sql: "SELECT COUNT(CASE WHEN state NOT IN ('CLAIMABLE','CANCELLED','FAILED') THEN 1 END) active,COUNT(CASE WHEN COALESCE(json_extract(body,'$.createdAt'),updated)>=? THEN 1 END) today FROM markets",
      args: [continuous ? now - day : Math.floor(now / day) * day],
    })
  ).rows[0];
  if (
    path &&
    shapes.length &&
    Number(used.active) < limits.funded &&
    Number(used.today) < limits.daily
  ) {
    try {
      const builder = process.env.INFER_BUILDER_ADDRESS
        ? new PublicKey(process.env.INFER_BUILDER_ADDRESS)
        : Keypair.fromSecretKey(
            Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))),
          ).publicKey;
      const chain = await checkedChain();
      const groupSizes = [...new Set(shapes.flatMap((s) => s.groups))];
      const price = await priceCreation(chain, builder, seed, groupSizes);
      const balance = await (continuous ? spendableFunds : funds)(
        chain.connection,
        builder,
      );
      {
        const reserved = await activeReservations(db);
        if (continuous)
          reserved.push({ lamports: limits.reserve, usdcRaw: "1000000" });
        sizes = shapes
          .filter(({ groups }) => {
            const groupDebits = groups.map(
              (n) => price.groupDebits![groupSizes.indexOf(n)],
            );
            const cost = requiredBudget(
              { ...price, groupDebits },
              groups.length,
              groups.reduce((a, b) => a + b, 0),
            );
            try {
              const guardedCost =
                cost.total +
                (continuous
                  ? limits.recovery +
                    (process.env.INFER_RECYCLE_SETTLED_LP === "1"
                      ? cost.legs * price.fee
                      : 0)
                  : 0);
              if (
                continuous &&
                (guardedCost > limits.dailyLamports ||
                  cost.mockUSDC > limits.dailyUsdc)
              )
                return false;
              checkReservedFunding(
                balance,
                {
                  lamports: guardedCost,
                  usdcRaw: String(cost.mockUSDC * 1000000),
                },
                reserved,
              );
              return true;
            } catch {
              return false;
            }
          })
          .map((s) => s.size);
      }
      if (sizes.length && !continuous) until = now + 300000;
    } catch {
      /* The worker retries the read in one minute. */
    }
  }
  await write((tx) =>
    tx.execute({
      sql: "INSERT OR REPLACE INTO operations VALUES(?,?)",
      args: [cacheKey, JSON.stringify({ until, sizes })],
    }),
  );
  return sizes;
}
