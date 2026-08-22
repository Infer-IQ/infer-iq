import assert from "node:assert/strict";
import test from "node:test";

import { getPlayerView } from "../domain/match.ts";
import type { MatchPlayer } from "../domain/types.ts";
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
