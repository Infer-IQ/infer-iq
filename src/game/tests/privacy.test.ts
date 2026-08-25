import assert from "node:assert/strict";
import test from "node:test";

import { getPlayerView } from "../domain/match.ts";
import type { MatchPlayer, PlayerClueSelection } from "../domain/types.ts";
import {
  confirmClueSelection,
  getCurrentClueRound,
} from "../engine/clue-round.ts";
import { makeStartedMatch } from "./helpers.ts";

test("a player view exposes the viewer's own hidden card", () => {
  const match = makeStartedMatch();
  const viewerAssignment = match.players[0];
  const view = getPlayerView(match, viewerAssignment.id);
  const viewer = view.players.find((player) => player.isViewer);

  assert.ok(viewer);
  assert.equal(viewer.hiddenCard.id, viewerAssignment.hiddenCardId);
  assert.equal(viewer.hiddenCard.name, match.cardPoolSnapshot[0].name);
});

test("a player view never exposes opponents' hidden-card identities", () => {
  const match = makeStartedMatch();

  for (const viewerAssignment of match.players) {
    const view = getPlayerView(match, viewerAssignment.id);
    const opponentViews = view.players.filter((player) => !player.isViewer);

    assert.equal(opponentViews.length, 2);

    for (const opponent of opponentViews) {
      assert.equal(opponent.hiddenCard, "HIDDEN");
      assert.equal(Object.hasOwn(opponent, "hiddenCardId"), false);

      const authoritativeOpponent = match.players.find(
        (player): player is MatchPlayer => player.id === opponent.id,
      );
      assert.ok(authoritativeOpponent);
      assert.notEqual(opponent.hiddenCard, authoritativeOpponent.hiddenCardId);
    }
  }
});

test("creating one player view does not mutate authoritative assignments", () => {
  const match = makeStartedMatch();
  const assignmentsBefore = match.players.map((player) => player.hiddenCardId);

  getPlayerView(match, match.players[0].id);

  assert.deepEqual(
    match.players.map((player) => player.hiddenCardId),
    assignmentsBefore,
  );
});

test("a player view contains only that player's private clue options", () => {
  const match = makeStartedMatch();
  const authoritativeRound = getCurrentClueRound(match);
  assert.ok(authoritativeRound);

  for (const player of match.players) {
    const view = getPlayerView(match, player.id);
    const ownAuthoritativeSelection: PlayerClueSelection | undefined = (
      authoritativeRound.players.find((selection) => selection.playerId === player.id)
    );

    assert.ok(ownAuthoritativeSelection);
    assert.equal(view.currentClueRound?.viewerSelection?.options.length, 4);
    assert.deepEqual(
      view.currentClueRound?.viewerSelection?.options.map((option) => option.clueId),
      ownAuthoritativeSelection.options.map((option) => option.clueId),
    );
    assert.equal(Object.hasOwn(view, "clueRounds"), false);
    assert.equal(Object.hasOwn(view.currentClueRound ?? {}, "players"), false);
  }
});

test("opponent clue locks remain absent before simultaneous reveal", () => {
  let match = makeStartedMatch();
  const clueRound = getCurrentClueRound(match);
  assert.ok(clueRound);

  for (const playerIndex of [1, 2]) {
    const selection = getCurrentClueRound(match)?.players[playerIndex];
    assert.ok(selection);
    match = confirmClueSelection(
      match,
      selection.playerId,
      selection.options[0].clueId,
      "2026-08-22T10:01:05.000Z",
    );
  }

  const hostView = getPlayerView(match, match.players[0].id);
  assert.equal(hostView.revealedClues.length, 0);
  assert.equal(hostView.currentClueRound?.viewerSelection?.lockedClue, null);
  assert.equal(Object.hasOwn(hostView.currentClueRound ?? {}, "players"), false);
});

test("after reveal only public events remain; unused options are not serialized", () => {
  let match = makeStartedMatch();

  for (let index = 0; index < match.players.length; index += 1) {
    const selection = getCurrentClueRound(match)?.players[index];
    assert.ok(selection);
    match = confirmClueSelection(
      match,
      selection.playerId,
      selection.options[0].clueId,
      "2026-08-22T10:01:05.000Z",
    );
  }

  const view = getPlayerView(match, match.players[0].id);
  assert.equal(view.revealedClues.length, 3);
  assert.equal(view.currentClueRound?.viewerSelection, null);
  assert.equal(Object.hasOwn(view, "clueRounds"), false);
});
