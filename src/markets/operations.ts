import type { Database } from "../live/db.ts";
import { fundingLimits } from "../live/formats.ts";
import { requireRule } from "../live/types.ts";
import type { MarketJob } from "./model.ts";

export const day = 86400000;
export class AwaitingConfirmation extends Error {}
export class AttemptLimit extends Error {
  counter: string;
  constructor(counter: string) {
    super("Transaction retry limit reached. Operator reconciliation required.");
    this.counter = counter;
  }
}
export async function admissionsPaused(db: Database, now = Date.now()) {
  const cutoff = process.env.INFER_LAST_MARKET_ADMISSION_UTC;
  if (
    cutoff &&
    (!cutoff.endsWith("Z") ||
      !Number.isFinite(Date.parse(cutoff)) ||
      now >= Date.parse(cutoff))
  )
    return true;
  return (
    (
      await db.execute(
        "SELECT value FROM operations WHERE key='market-admissions'",
      )
    ).rows[0]?.value === "paused"
  );
}

export async function activeReservations(db: Database) {
  const active = (
    await db.execute(
      "SELECT body FROM markets WHERE state NOT IN ('CLAIMABLE','CANCELLED','FAILED') OR (state='CLAIMABLE' AND json_extract(body,'$.recycling.complete')=0)",
    )
  ).rows;
  return Promise.all(
    active.map(async (row) => {
      const j: MarketJob = JSON.parse(String(row.body));
      requireRule(
        j.budget,
        "Unpriced active market requires funding reconciliation.",
        503,
      );
      if (!j.continuous) return j.budget;
      const paid = (
        await db.execute({
          sql: "SELECT COALESCE(SUM(json_extract(value,'$.lamports')),0) n FROM operations WHERE key GLOB ? AND json_extract(value,'$.signature') IN (SELECT value FROM json_each(?))",
          args: ["market-debit/" + j.match + "/*", JSON.stringify(j.sigs)],
        })
      ).rows[0];
      const funded = j.groups
        .flatMap((g) => g.legs)
        .filter((l) => j.sigs[l.address]).length;
      return {
        lamports: Math.max(0, j.budget.lamports - Number(paid.n)),
        usdcRaw: String(
          BigInt(j.budget.usdcRaw) - BigInt(funded * j.seed) * BigInt(1000000),
        ),
      };
    }),
  );
}

export async function checkAdmission(db: Database, j: MarketJob, now: number) {
  const limits = fundingLimits();
  requireRule(
    !(await admissionsPaused(db, now)),
    "New market funding is paused.",
    503,
  );
  const row = (
    await db.execute({
      sql: `SELECT
      COALESCE(SUM(CASE WHEN state NOT IN ('CLAIMABLE','CANCELLED','FAILED') THEN json_array_length(body,'$.groups') ELSE 0 END),0) groupsUsed,
      COALESCE(SUM(CASE WHEN COALESCE(json_extract(body,'$.createdAt'),updated)>? THEN json_extract(body,'$.budget.lamports') ELSE 0 END),0) sol,
      COALESCE(SUM(CASE WHEN COALESCE(json_extract(body,'$.createdAt'),updated)>? THEN CAST(json_extract(body,'$.budget.usdcRaw') AS INTEGER) ELSE 0 END),0) usdc FROM markets`,
      args: [now - day, now - day],
    })
  ).rows[0];
  requireRule(
    Number(row.groupsUsed) + j.groups.length <= limits.groups,
    "Funded group capacity is reserved.",
    503,
  );
  requireRule(
    Number(row.sol) + j.budget!.lamports <= limits.dailyLamports &&
      BigInt(String(row.usdc)) + BigInt(j.budget!.usdcRaw) <=
        BigInt(limits.dailyUsdc) * BigInt(1000000),
    "Rolling 24-hour funding budget reached.",
    503,
  );
}

/** The same write transaction also stores the signed bytes, before any broadcast. */
export async function reserveDebit(
  db: Database,
  j: MarketJob,
  signature: string,
  key: string,
  lamports: number,
  now: number,
) {
  const limits = fundingLimits();
  const row = (
    await db.execute({
      sql: `SELECT COALESCE(SUM(CASE WHEN key GLOB ? THEN json_extract(value,'$.lamports') ELSE 0 END),0) matchPaid,
      COALESCE(SUM(CASE WHEN json_extract(value,'$.at')>? AND json_extract(value,'$.provisioning') THEN json_extract(value,'$.lamports') ELSE 0 END),0) recent,
      COALESCE(SUM(CASE WHEN json_extract(value,'$.at')>? THEN json_extract(value,'$.usdc') ELSE 0 END),0) seeded
      FROM operations WHERE key GLOB 'market-debit/*'`,
      args: ["market-debit/" + j.match + "/*", now - day, now - day],
    })
  ).rows[0];
  const provisioning = !key.startsWith("settle/") && !key.startsWith("lp/");
  const usdc = j.groups.some((g) => g.legs.some((l) => l.address === key))
    ? j.seed
    : 0;
  requireRule(
    Number.isSafeInteger(lamports) &&
      lamports > 0 &&
      Number(row.matchPaid) + lamports <= j.budget!.lamports,
    "Match funding budget exhausted.",
    503,
  );
  if (provisioning)
    requireRule(
      Number(row.recent) + lamports <= limits.dailyLamports &&
        Number(row.seeded) + usdc <= limits.dailyUsdc,
      "Rolling provisioning budget reached.",
      503,
    );
  await db.execute({
    sql: "INSERT INTO operations VALUES(?,?)",
    args: [
      "market-debit/" + j.match + "/" + signature,
      JSON.stringify({ signature, at: now, lamports, usdc, provisioning }),
    ],
  });
}

export async function countAttempt(db: Database, key: string, max: number) {
  const row = (
    await db.execute({
      sql: "SELECT value FROM operations WHERE key=?",
      args: [key],
    })
  ).rows[0];
  const n = Number(row?.value ?? 0);
  if (n >= max) throw new AttemptLimit(key);
  await db.execute({
    sql: "INSERT OR REPLACE INTO operations VALUES(?,?)",
    args: [key, String(n + 1)],
  });
}
