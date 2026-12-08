import assert from "node:assert/strict";
import test from "node:test";
import { database, write } from "../db.ts";
import { schedule } from "../scheduler.ts";
import { readRoom } from "../service.ts";
import {
  queueReview,
  heldReviewKey,
  holdUnfundedReview,
  reserveReviewDebit,
  reviewRequest,
  reviewTerms,
  validateReviewCost,
} from "../../markets/review.ts";
import { tradingOpen, marketStatusLabel } from "../../markets/model.ts";
process.env.INFER_DATABASE_URL = "file::memory:?cache=shared";

test("review cannot schedule a funded battle before readiness or fund another duel after restart and midnight", async () => {
  Object.assign(process.env, {
    INFER_LOCAL_REVIEW: "1",
    INFER_ARENA: "on",
    INFER_ACTIVE_BATTLES: "4",
    INFER_ACTIVE_FUNDED: "1",
    INFER_MARKETS: "0",
    INFER_MAX_LEGS: "12",
    INFER_DAILY_MARKETS: "1",
    INFER_IDENTITY_GROUPS: "1",
  });
  const db = await database(),
    start = Date.UTC(2026, 11, 7, 18);
  await schedule(start);
  assert.equal(
    (await db.execute("SELECT code FROM rooms WHERE status='preparing'")).rows
      .length,
    0,
  );
  await assert.rejects(
    write((tx) => queueReview(tx, start + 31000)),
    /online/,
  );
  await Promise.all([
    write((tx) => queueReview(tx, start + 1)),
    write((tx) => queueReview(tx, start + 2)),
  ]);
  await Promise.all([schedule(start + 360001), schedule(start + 360001)]);
  // The scheduler observes a brief cooldown when all preceding rooms finish together.
  await schedule(start + 421000);
  const request = await reviewRequest(db);
  assert.ok(request?.code && request.match);
  const room = await readRoom(db, request.code);
  assert.equal(room.game!.id, request.match);
  assert.equal(room.engineering, true);
  assert.deepEqual(
    room.game!.mapping.map((g) => g.outcomes.length),
    [2, 10],
  );
  await schedule(start + 86400000);
  assert.deepEqual(await reviewRequest(db), request);
  await write(holdUnfundedReview);
  await schedule(start + 86400001);
  assert.equal(await reviewRequest(db), null);
  assert.deepEqual(await reviewRequest(db, heldReviewKey), request);
  assert.equal((await readRoom(db, request.code)).marketStatus, "On hold");
  await write((tx) => queueReview(tx, start + 86400002));
  assert.deepEqual(await reviewRequest(db), request);
  assert.equal(await reviewRequest(db, heldReviewKey), null);
  assert.equal(
    (await readRoom(db, request.code)).game?.commitment,
    room.game!.commitment,
  );
  assert.equal(
    (await db.execute("SELECT code FROM rooms WHERE status='preparing'")).rows
      .length,
    1,
  );
});
test("concurrent review fee reservations stop at the approved lamport even on a retry", async () => {
  const cap = reviewTerms.lifecycle + reviewTerms.recovery;
  await write((tx) =>
    reserveReviewDebit(tx, "budget-test", "first", cap - 5000),
  );
  const reservations = await Promise.allSettled(
    ["a", "b"].map((sig) =>
      write((tx) => reserveReviewDebit(tx, "budget-test", sig, 5000)),
    ),
  );
  assert.equal(reservations.filter((r) => r.status === "fulfilled").length, 1);
  await assert.rejects(
    write((tx) => reserveReviewDebit(tx, "budget-test", "retry", 1)),
    /budget/,
  );
});
test("only the named builder, approved group shapes, seed and quoted lifecycle fit a review", () => {
  const { builder, lifecycle } = reviewTerms;
  validateReviewCost(builder, 10, [2, 10], lifecycle);
  assert.throws(() => validateReviewCost(builder, 10, [2, 10], lifecycle + 1));
  assert.throws(() => validateReviewCost(builder, 11, [2, 10], lifecycle));
  assert.throws(() => validateReviewCost(builder, 10, [2, 10, 10], lifecycle));
  assert.throws(() => validateReviewCost("different", 10, [2, 10], lifecycle));
});
test("quotes and discovery honour full readiness, the extended opening and exact chain deadline", () => {
  const job = { phase: "OPEN" as const, openedAt: 1000, end: 2200 };
  assert.equal(tradingOpen({ ...job, phase: "INITIALIZING" }, 1000), false);
  assert.equal(tradingOpen(job, 999), false);
  assert.equal(tradingOpen(job, 1000), true);
  assert.equal(tradingOpen(job, 2199), true);
  assert.equal(tradingOpen(job, 2200), false);
  assert.equal(
    marketStatusLabel(job.phase, job.end, 1000000, job.openedAt),
    "Trading open",
  );
  assert.equal(
    marketStatusLabel(job.phase, job.end, 2200000, job.openedAt),
    "Trading closed",
  );
  assert.equal(tradingOpen({ phase: "OPEN", end: 2200 }, 1839), false);
  assert.equal(tradingOpen({ phase: "OPEN", end: 2200 }, 1840), true);
});
