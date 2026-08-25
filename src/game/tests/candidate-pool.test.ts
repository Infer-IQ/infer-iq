import assert from "node:assert/strict";
import test from "node:test";

import { buildCandidatePool, getCandidatePoolSize } from "../engine/build-candidate-pool.ts";
import { startMatch } from "../engine/start-match.ts";
import { FOOTBALL_CLUB_CARDS } from "../fixtures/football-clubs.ts";
import { makeThreePlayerRoom } from "./helpers.ts";

test("candidate-pool sizing is five cards per player", () => {
  assert.equal(getCandidatePoolSize(3), 15);
  assert.equal(getCandidatePoolSize(4), 20);
  assert.equal(getCandidatePoolSize(5), 25);
});

test("the curated prototype pool contains fifteen unique clubs", () => {
  const pool = buildCandidatePool({
    category: "football",
    poolType: "clubs",
    playerCount: 3,
    sourceCards: FOOTBALL_CLUB_CARDS,
    strategy: "curated_confusable",
  });

  assert.equal(pool.length, 15);
  assert.equal(new Set(pool.map((card) => card.id)).size, 15);
});

test("hidden cards are unique members of the fifteen-card match snapshot", () => {
  const match = startMatch(makeThreePlayerRoom(), FOOTBALL_CLUB_CARDS, {
    matchId: "match_pool_membership",
    startedAt: "2026-08-22T10:01:00.000Z",
    randomIndex: (upperExclusive) => upperExclusive - 1,
  }).match;
  const snapshotIds = new Set(match.cardPoolSnapshot.map((card) => card.id));
  const hiddenIds = match.players.map((player) => player.hiddenCardId);

  assert.equal(match.cardPoolSnapshot.length, 15);
  assert.equal(new Set(hiddenIds).size, 3);
  assert.ok(hiddenIds.every((cardId) => snapshotIds.has(cardId)));
});

test("the match preserves an independent deep candidate-pool snapshot", () => {
  const match = startMatch(makeThreePlayerRoom(), FOOTBALL_CLUB_CARDS, {
    matchId: "match_pool_snapshot",
    startedAt: "2026-08-22T10:01:00.000Z",
    randomIndex: (upperExclusive) => upperExclusive - 1,
  }).match;

  assert.deepEqual(match.cardPoolSnapshot, FOOTBALL_CLUB_CARDS);
  assert.notStrictEqual(match.cardPoolSnapshot, FOOTBALL_CLUB_CARDS);
  assert.notStrictEqual(match.cardPoolSnapshot[0].facts, FOOTBALL_CLUB_CARDS[0].facts);
  assert.notStrictEqual(
    match.cardPoolSnapshot[0].facts.traditionalColors,
    FOOTBALL_CLUB_CARDS[0].facts.traditionalColors,
  );
});
