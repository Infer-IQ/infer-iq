import { requireRule } from "../live/types.ts";
import type { Database } from "../live/db.ts";
import { readRoom, save } from "../live/service.ts";

export const reviewKey = "operator/review-duel-v1";
export const heldReviewKey = "operator/held-review-duel-v1";
export const reviewTerms = {
  builder: "Hk9Q71GVHUkcXiPMGbBueGxUF8ycfcfFYwecbpRH8kAx",
  trader: "7wsHjN7LQ2GMjDwHp6hZfJZRrPuAPAJAS22kWBxCnmHZ",
  lifecycle: 340456700,
  recovery: 100000,
  collateral: 120,
  windowSeconds: 1200,
} as const;
export type ReviewRequest = { at: number; match?: string; code?: string };
export async function reviewRequest(
  db: Database,
  key = reviewKey,
): Promise<ReviewRequest | null> {
  const row = (
    await db.execute({
      sql: "SELECT value FROM operations WHERE key=?",
      args: [key],
    })
  ).rows[0];
  return row ? JSON.parse(String(row.value)) : null;
}
// Move the original intent out of the worker's active queue, preserving its exact fixture.
async function setReviewRoomStatus(
  db: Database,
  request: ReviewRequest,
  status: string,
) {
  if (!request.code) return;
  const room = await readRoom(db, request.code);
  requireRule(
    room.engineering &&
      room.status === "preparing" &&
      room.game?.id === request.match,
    "The prepared review fixture has changed.",
    409,
  );
  if (room.marketStatus !== status) {
    room.marketStatus = status;
    await save(db, room, Date.now());
  }
}
export async function holdUnfundedReview(db: Database) {
  const current =
    (await reviewRequest(db)) ?? (await reviewRequest(db, heldReviewKey));
  if (!current) return;
  if (current.match) {
    const journal = await db.execute({
      sql: "SELECT 1 FROM markets WHERE match=? UNION ALL SELECT 1 FROM operations WHERE key LIKE ? OR key LIKE ? LIMIT 1",
      args: [
        current.match,
        "tx/" + current.match + "/%",
        "review-cost/" + current.match + "/%",
      ],
    });
    requireRule(
      !journal.rows.length,
      "This review has a market journal. Reconcile it before changing its state.",
      409,
    );
  }
  await db.execute({
    sql: "UPDATE operations SET key=? WHERE key=?",
    args: [heldReviewKey, reviewKey],
  });
  await setReviewRoomStatus(db, current, "On hold");
}
// Called inside a write transaction by the workstation CLI only.
export async function queueReview(db: Database, at: number) {
  if (await reviewRequest(db)) return;
  const held = await reviewRequest(db, heldReviewKey);
  const beat = (
    await db.execute(
      "SELECT value FROM operations WHERE key='operator/review-heartbeat'",
    )
  ).rows[0];
  requireRule(
    beat && at - Number(beat.value) <= 30000,
    "The local review worker must be online.",
    503,
  );
  const pending = (
    await db.execute({
      sql: "SELECT 1 FROM markets WHERE state NOT IN ('CLAIMABLE','CANCELLED','FAILED') UNION ALL SELECT 1 FROM rooms WHERE status='preparing' AND json_extract(body,'$.game.id') IS NOT ? LIMIT 1",
      args: [held?.match ?? null],
    })
  ).rows;
  requireRule(
    !pending.length,
    "Another market is awaiting recovery. Inspect its journal first.",
    409,
  );
  if (held) {
    await db.execute({
      sql: "UPDATE operations SET key=? WHERE key=?",
      args: [reviewKey, heldReviewKey],
    });
    await setReviewRoomStatus(db, held, "Preparing");
    return;
  }
  await db.execute({
    sql: "INSERT INTO operations VALUES(?,?)",
    args: [reviewKey, JSON.stringify({ at })],
  });
}
export async function reserveReviewDebit(
  db: Database,
  match: string,
  signature: string,
  debit: number,
) {
  const prefix = "review-cost/" + match + "/";
  const spent = (
    await db.execute({
      sql: "SELECT COALESCE(SUM(CAST(value AS INTEGER)),0) total FROM operations WHERE key LIKE ?",
      args: [prefix + "%"],
    })
  ).rows[0];
  requireRule(
    Number.isSafeInteger(debit) &&
      debit > 0 &&
      Number(spent.total) + debit <=
        reviewTerms.lifecycle + reviewTerms.recovery,
    "Approved review budget reached.",
    409,
  );
  await db.execute({
    sql: "INSERT INTO operations VALUES(?,?)",
    args: [prefix + signature, String(debit)],
  });
}
export function validateReviewCost(
  builder: string,
  seed: number,
  sizes: number[],
  lamports: number,
) {
  requireRule(
    builder === reviewTerms.builder &&
      seed * 12 === reviewTerms.collateral &&
      sizes.length === 2 &&
      sizes[0] === 2 &&
      sizes[1] === 10 &&
      Number.isSafeInteger(lamports) &&
      lamports > 0 &&
      lamports <= reviewTerms.lifecycle,
    "Review funding differs from the approved two-agent allocation.",
    409,
  );
}
