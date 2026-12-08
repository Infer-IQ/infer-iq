import test from "node:test";
import assert from "node:assert/strict";
import {
  evidenceAt,
  marketProgress,
  minuteClock,
  settlementStatus,
} from "../../markets/progression.ts";
import type { MatchView, PublicClue } from "../types.ts";
import type { MarketJob } from "../../markets/model.ts";

const start = 1900000000000,
  end = start + 300000;
const job = {
  phase: "OPEN",
  openedAt: start / 1000 - 90,
  end: end / 1000,
} as const;
const stage = (round: number, phase: MatchView["phase"] = "playing") => ({
  start,
  end,
  round,
  roundEnd: start + 60000 * round,
  phase,
});
test("verified funding and opening precede the match clock, independently of the length of the trading window", () => {
  assert.equal(
    marketProgress(job, stage(1, "opening"), start - 100000, true).open,
    false,
  );
  assert.equal(
    marketProgress(job, stage(1, "opening"), start - 60000, false).open,
    false,
  );
  const p = marketProgress(job, stage(1, "opening"), start - 60000, true);
  assert.deepEqual([p.open, p.round, p.preMatch, p.progress], [true, 0, 60, 0]);
  assert.equal(minuteClock(p.remaining), "6:00");
});
test("continuous progress follows the public round and only marks completed rounds after the engine advances", () => {
  for (let i = 1; i <= 5; i++) {
    const t = start + (i - 1) * 60000;
    const at = marketProgress(job, stage(i), t + 30000, true);
    assert.equal(at.completed, i - 1);
    assert.equal(at.progress, (i - 0.5) / 5);
    if (i < 5)
      assert.equal(
        marketProgress(job, stage(i), t + 60001, true).completed,
        i - 1,
      );
  }
  const early = marketProgress(
    { ...job, end: (start + 30000) / 1000 },
    stage(1),
    start + 30000,
    true,
  );
  assert.deepEqual(
    [early.open, early.closed, early.completed, early.progress],
    [false, true, 0, 1],
  );
  const waiting = marketProgress(
    { ...job, end: job.end + 30 },
    stage(5, "verifying"),
    end + 1000,
    true,
  );
  assert.ok(waiting.open && waiting.progress < 1);
});
test("the deadline takes priority over delayed room, worker and animation updates, including simultaneous battles", () => {
  assert.equal(
    marketProgress(job, stage(5), end - 60000, true).urgency,
    "minute",
  );
  assert.equal(
    marketProgress(job, stage(5), end - 10000, true).urgency,
    "seconds",
  );
  assert.equal(marketProgress(job, stage(5), end - 1, true).remaining, 1);
  assert.deepEqual(
    [marketProgress(job, stage(5), end, true).urgency, minuteClock(0)],
    ["locked", "0:00"],
  );
  const other = { ...job, end: job.end + 60 };
  assert.ok(
    marketProgress(other, { ...stage(4), end: end + 60000 }, end, true).open,
  );
});
test("milestone inspection includes only clues already public at that instant and never adds investigation results", () => {
  const clue = (round: number, at: number, text: string): PublicClue => ({
    id: text,
    target: "seat",
    field: "public",
    text,
    round,
    at,
  });
  const history = [
    clue(1, start + 5400, "First public clue"),
    clue(2, start + 66000, "Second public clue"),
    clue(4, start + 186000, "Last public clue"),
  ];
  assert.deepEqual(evidenceAt(history, stage(1), 1, start + 5399), []);
  assert.deepEqual(
    evidenceAt(history, stage(1), 1, start + 5400),
    history.slice(0, 1),
  );
  assert.deepEqual(evidenceAt(history, stage(5), 3, end), history.slice(0, 2));
  assert.deepEqual(evidenceAt(history, stage(5), 5, end), history);
});
test("only verified terminal phases advertise confirmed settlement", () => {
  const phases: MarketJob["phase"][] = [
    "OPEN",
    "CLOSED",
    "VERIFYING",
    "RESOLVING",
    "CLAIMABLE",
    "CANCELLING",
    "CANCELLED",
  ];
  assert.deepEqual(
    phases.map((p) => settlementStatus(p, p !== "OPEN")),
    [
      null,
      "Trading locked",
      "Verifying outcome",
      "Settling on Solana",
      "Settlement confirmed",
      "Cancellation in progress",
      "Cancellation confirmed",
    ],
  );
});
