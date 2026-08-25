import assert from "node:assert/strict";
import test from "node:test";

import { GameDomainError } from "../domain/errors.ts";
import { advanceMatchPhase } from "../domain/state-machine.ts";
import type { Match, SystemClueRound } from "../domain/types.ts";
import {
  completeClueRoundForAdvance,
  confirmClueSelection,
  getCurrentClueRound,
  initializeSystemClueRound,
  resolveClueSelectionTimeout,
  synchronizeClueRoundTime,
} from "../engine/clue-round.ts";
import { FOOTBALL_CLUE_DEFINITIONS } from "../fixtures/football-clues.ts";
import { makeStartedMatch } from "./helpers.ts";

const BEFORE_DEADLINE = "2026-08-22T10:01:05.000Z";

function lockForPlayer(match: Match, playerIndex: number, at = BEFORE_DEADLINE): Match {
  const clueRound = getCurrentClueRound(match);
  assert.ok(clueRound);
  const selection = clueRound.players[playerIndex];
  return confirmClueSelection(match, selection.playerId, selection.options[0].clueId, at);
}

function lockEveryone(match: Match, at = BEFORE_DEADLINE): Match {
  let current = match;

  for (let index = 0; index < match.players.length; index += 1) {
    current = lockForPlayer(current, index, at);
  }

  return current;
}

function enterClueRound(match: Match, round: SystemClueRound, at: string): Match {
  let current = completeClueRoundForAdvance(match);

  while (current.currentRound < round) {
    current = advanceMatchPhase(current, at);
  }

  return initializeSystemClueRound(current, round, at, FOOTBALL_CLUE_DEFINITIONS);
}

test("Round 1 stores absolute 15-second selection and 60-second round deadlines", () => {
  const match = makeStartedMatch();
  const clueRound = getCurrentClueRound(match);

  assert.ok(clueRound);
  assert.equal(clueRound.status, "selecting");
  assert.equal(clueRound.selectionDeadlineAt, "2026-08-22T10:01:15.000Z");
  assert.equal(clueRound.roundEndsAt, "2026-08-22T10:02:00.000Z");
  assert.ok(clueRound.players.every((selection) => selection.options.length === 4));
});

test("confirming an offered clue succeeds while an unoffered clue is rejected", () => {
  const match = makeStartedMatch();
  const clueRound = getCurrentClueRound(match);
  assert.ok(clueRound);
  const player = clueRound.players[0];
  const confirmed = confirmClueSelection(
    match,
    player.playerId,
    player.options[0].clueId,
    BEFORE_DEADLINE,
  );
  const confirmedRound = getCurrentClueRound(confirmed);

  assert.equal(confirmedRound?.players[0].lockedClueId, player.options[0].clueId);
  assert.equal(confirmedRound?.players[0].lockSource, "player");
  assert.throws(
    () => confirmClueSelection(match, player.playerId, "clue_not_offered", BEFORE_DEADLINE),
    (error) => error instanceof GameDomainError && error.code === "CLUE_NOT_OFFERED",
  );
});

test("going back before confirmation leaves authoritative state untouched", () => {
  const match = makeStartedMatch();
  const clueRound = getCurrentClueRound(match);
  assert.ok(clueRound);
  const locallyPreviewedClueId = clueRound.players[0].options[0].clueId;

  assert.ok(locallyPreviewedClueId);
  assert.equal(getCurrentClueRound(match)?.players[0].lockedClueId, null);

  const alternate = clueRound.players[0].options[1].clueId;
  const confirmed = confirmClueSelection(
    match,
    clueRound.players[0].playerId,
    alternate,
    BEFORE_DEADLINE,
  );
  assert.equal(getCurrentClueRound(confirmed)?.players[0].lockedClueId, alternate);
});

test("a confirmed clue is irreversible and same-clue confirmation is idempotent", () => {
  const match = makeStartedMatch();
  const once = lockForPlayer(match, 0);
  const locked = getCurrentClueRound(once)?.players[0];
  assert.ok(locked?.lockedClueId);

  const twice = confirmClueSelection(once, locked.playerId, locked.lockedClueId, BEFORE_DEADLINE);
  assert.strictEqual(twice, once);

  assert.throws(
    () => confirmClueSelection(
      once,
      locked.playerId,
      locked.options.find((option) => option.clueId !== locked.lockedClueId)?.clueId ?? "",
      BEFORE_DEADLINE,
    ),
    (error) => error instanceof GameDomainError && error.code === "CLUE_ALREADY_LOCKED",
  );
});

test("public clues appear only when the final player locks", () => {
  const initial = makeStartedMatch();
  const afterA = lockForPlayer(initial, 0);
  const afterB = lockForPlayer(afterA, 1);

  assert.equal(afterA.revealedClues.length, 0);
  assert.equal(afterB.revealedClues.length, 0);
  assert.equal(getCurrentClueRound(afterB)?.status, "selecting");

  const afterC = lockForPlayer(afterB, 2);
  assert.equal(afterC.revealedClues.length, 3);
  assert.equal(getCurrentClueRound(afterC)?.status, "revealed");
  assert.ok(afterC.revealedClues.every((clue) => clue.revealedAt === BEFORE_DEADLINE));
});

test("timeout chooses only from each missing player's offered options and reveals atomically", () => {
  let match = makeStartedMatch();
  match = lockForPlayer(match, 0);
  match = lockForPlayer(match, 2);
  const beforeTimeout = getCurrentClueRound(match);
  assert.ok(beforeTimeout);
  const missingPlayer = beforeTimeout.players[1];

  const resolved = resolveClueSelectionTimeout(
    match,
    "2026-08-22T10:01:15.000Z",
    () => 2,
  );
  const resolvedRound = getCurrentClueRound(resolved);

  assert.equal(match.revealedClues.length, 0);
  assert.equal(resolved.revealedClues.length, 3);
  assert.equal(resolvedRound?.players[1].lockedClueId, missingPlayer.options[2].clueId);
  assert.equal(resolvedRound?.players[1].lockSource, "timeout");
});

test("time synchronization resolves once and marks the clue round complete at round end", () => {
  const match = makeStartedMatch();
  const revealed = synchronizeClueRoundTime(
    match,
    "2026-08-22T10:01:15.000Z",
    () => 0,
  );
  const complete = synchronizeClueRoundTime(
    revealed,
    "2026-08-22T10:02:00.000Z",
    () => 1,
  );
  const repeated = synchronizeClueRoundTime(
    complete,
    "2026-08-22T10:03:00.000Z",
    () => 2,
  );

  assert.equal(revealed.revealedClues.length, 3);
  assert.equal(getCurrentClueRound(complete)?.status, "complete");
  assert.equal(repeated.revealedClues.length, 3);
  assert.strictEqual(repeated, complete);
});

test("public clue history persists through Round 2 and Round 4 with exact event data", () => {
  let match = lockEveryone(makeStartedMatch());
  const roundOneEvents = match.revealedClues.map((clue) => ({ ...clue }));

  match = enterClueRound(match, 2, "2026-08-22T10:02:00.000Z");
  match = lockEveryone(match, "2026-08-22T10:02:05.000Z");
  assert.equal(match.revealedClues.length, 6);
  assert.deepEqual(match.revealedClues.slice(0, 3), roundOneEvents);

  match = enterClueRound(match, 4, "2026-08-22T10:04:00.000Z");
  match = lockEveryone(match, "2026-08-22T10:04:05.000Z");

  assert.equal(match.revealedClues.length, 9);
  assert.deepEqual(match.revealedClues.slice(0, 3), roundOneEvents);
  assert.deepEqual(new Set(match.revealedClues.map((clue) => clue.round)), new Set([1, 2, 4]));

  for (const event of match.revealedClues) {
    assert.ok(event.playerId);
    assert.ok(event.clueId);
    assert.ok(event.text);
    assert.ok(event.revealedAt);
  }
});
