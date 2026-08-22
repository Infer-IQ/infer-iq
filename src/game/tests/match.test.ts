import assert from "node:assert/strict";
import test from "node:test";

import { GameDomainError } from "../domain/errors.ts";
import {
  advanceMatchPhase,
  isActiveGameplayPhase,
  MATCH_PHASE_SEQUENCE,
} from "../domain/state-machine.ts";
import type { GamePhase } from "../domain/types.ts";
import { readyPlayer } from "../engine/ready-player.ts";
import { startMatch } from "../engine/start-match.ts";
import { FOOTBALL_CLUB_CARDS } from "../fixtures/football-clubs.ts";
import { makeRoom, makeStartedMatch, makeThreePlayerRoom } from "./helpers.ts";

const deterministicRandom = (upperExclusive: number) => upperExclusive - 1;

test("starting rejects a room with fewer than three players", () => {
  const room = readyPlayer(makeRoom(), "player_host", true);

  assert.throws(
    () => startMatch(room, FOOTBALL_CLUB_CARDS, {
      matchId: "match_short",
      startedAt: "2026-08-22T10:01:00.000Z",
      randomIndex: deterministicRandom,
    }),
    (error) => error instanceof GameDomainError && error.code === "ROOM_NOT_READY",
  );
});

test("starting rejects a room when any player is not ready", () => {
  let room = makeThreePlayerRoom(false);
  room = readyPlayer(room, "player_host", true);
  room = readyPlayer(room, "player_two", true);

  assert.throws(
    () => startMatch(room, FOOTBALL_CLUB_CARDS, {
      matchId: "match_unready",
      startedAt: "2026-08-22T10:01:00.000Z",
      randomIndex: deterministicRandom,
    }),
    (error) => error instanceof GameDomainError && error.code === "ROOM_NOT_READY",
  );
});

test("assigns exactly one card to each player", () => {
  const match = makeStartedMatch();

  assert.equal(match.players.length, 3);
  assert.equal(match.players.filter((player) => Boolean(player.hiddenCardId)).length, 3);
});

test("never assigns duplicate hidden cards", () => {
  for (let iteration = 0; iteration < 100; iteration += 1) {
    const match = startMatch(makeThreePlayerRoom(), FOOTBALL_CLUB_CARDS, {
      matchId: `match_unique_${iteration}`,
      startedAt: "2026-08-22T10:01:00.000Z",
    }).match;
    const assignedCardIds = match.players.map((player) => player.hiddenCardId);

    assert.equal(new Set(assignedCardIds).size, match.players.length);
  }
});

test("uses only cards from the selected pool", () => {
  const match = makeStartedMatch();
  const poolIds = new Set<string>(FOOTBALL_CLUB_CARDS.map((card) => card.id));

  assert.ok(match.players.every((player) => poolIds.has(player.hiddenCardId)));
});

test("creates Round 1 as the starting match phase", () => {
  const match = makeStartedMatch();

  assert.equal(match.currentRound, 1);
  assert.equal(match.currentPhase, "round_1");
  assert.equal(match.status, "active");
});

test("advances phases in the required order", () => {
  let match = makeStartedMatch();
  const visitedPhases = [match.currentPhase];

  while (match.currentPhase !== "results") {
    match = advanceMatchPhase(match, "2026-08-22T10:10:00.000Z");
    visitedPhases.push(match.currentPhase);
  }

  assert.deepEqual(visitedPhases, MATCH_PHASE_SEQUENCE);
  assert.equal(match.status, "completed");
  assert.equal(match.completedAt, "2026-08-22T10:10:00.000Z");
});

test("identifies only live match phases as active gameplay", () => {
  const activePhases: readonly GamePhase[] = [
    "round_1",
    "round_2",
    "round_3",
    "round_4",
    "round_5",
    "reveal",
  ];
  const navigationPhases: readonly GamePhase[] = ["lobby", "results"];

  assert.ok(activePhases.every(isActiveGameplayPhase));
  assert.ok(navigationPhases.every((phase) => !isActiveGameplayPhase(phase)));
});

test("cannot advance beyond results", () => {
  let match = makeStartedMatch();

  while (match.currentPhase !== "results") {
    match = advanceMatchPhase(match, "2026-08-22T10:10:00.000Z");
  }

  assert.throws(
    () => advanceMatchPhase(match, "2026-08-22T10:11:00.000Z"),
    (error) => (
      error instanceof GameDomainError && error.code === "MATCH_ALREADY_AT_RESULTS"
    ),
  );
});

test("creates an independent card-pool snapshot for the match", () => {
  const match = makeStartedMatch();

  assert.notStrictEqual(match.cardPoolSnapshot, FOOTBALL_CLUB_CARDS);
  assert.deepEqual(match.cardPoolSnapshot, FOOTBALL_CLUB_CARDS);
  assert.ok(match.cardPoolSnapshot.every(
    (card, index) => card !== FOOTBALL_CLUB_CARDS[index],
  ));
});
