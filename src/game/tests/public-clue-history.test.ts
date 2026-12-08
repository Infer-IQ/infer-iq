import assert from "node:assert/strict";
import test from "node:test";

import type { Player, RevealedClue, Seat } from "../domain/types.ts";
import {
  buildPlayerPublicClueHistories,
  getDefaultPublicCluePlayerId,
  getPlayerPublicClueHistory,
} from "../ui/public-clue-history.ts";

const PLAYERS: readonly Player[] = [
  { id: "player_one", displayName: "Joseph", seat: 1, status: "playing", isHost: true, playerType: "human" },
  { id: "player_two", displayName: "Player Two", seat: 2, status: "playing", isHost: false, playerType: "human" },
  { id: "player_three", displayName: "Player Three", seat: 3, status: "playing", isHost: false, playerType: "human" },
  { id: "player_four", displayName: "Player Four", seat: 4, status: "playing", isHost: false, playerType: "human" },
  { id: "player_five", displayName: "Player Five", seat: 5, status: "playing", isHost: false, playerType: "human" },
];

function clue(playerId: string, round: 1 | 2 | 4, text: string): RevealedClue {
  return {
    round,
    playerId,
    clueId: `${playerId}_round_${round}`,
    family: round === 1 ? "geography" : round === 2 ? "colors" : "history",
    text,
    revealedAt: `2026-08-25T10:0${round}:00.000Z`,
  };
}

const REVEALED_CLUES: readonly RevealedClue[] = [
  clue("player_one", 1, "Played the 1997 Champions League final in Munich."),
  clue("player_two", 1, "Plays in England or France."),
  clue("player_three", 1, "Home stadium holds under 70,000."),
  clue("player_two", 2, "Traditionally wears vertical stripes."),
  clue("player_two", 4, "Plays in Italy."),
];

test("public clue history groups revealed clues by player", () => {
  const histories = buildPlayerPublicClueHistories(PLAYERS.slice(0, 3), REVEALED_CLUES);

  assert.equal(histories.length, 3);
  assert.deepEqual(histories.map((history) => history.clues.length), [1, 3, 1]);
});

test("selecting Player Two returns only Player Two's revealed clues", () => {
  const histories = buildPlayerPublicClueHistories(PLAYERS.slice(0, 3), REVEALED_CLUES);
  const selected = getPlayerPublicClueHistory(histories, "player_two");

  assert.equal(selected?.player.displayName, "Player Two");
  assert.ok(selected?.clues.every((entry) => entry.playerId === "player_two"));
  assert.deepEqual(selected?.clues.map((entry) => entry.round), [1, 2, 4]);
});

test("player histories render dynamically for three, four, and five seats", () => {
  for (const roomSize of [3, 4, 5] as const) {
    const players = PLAYERS.slice(0, roomSize).map((player, index) => ({
      ...player,
      seat: (index + 1) as Seat,
    }));
    const histories = buildPlayerPublicClueHistories(players, REVEALED_CLUES);

    assert.equal(histories.length, roomSize);
    assert.deepEqual(
      histories.map((history) => history.player.id),
      players.map((player) => player.id),
    );
  }
});

test("previous rounds remain in the selected player's ordered history", () => {
  const histories = buildPlayerPublicClueHistories(PLAYERS.slice(0, 3), REVEALED_CLUES);
  const selected = getPlayerPublicClueHistory(histories, "player_two");

  assert.deepEqual(
    selected?.clues.map((entry) => `${entry.round}:${entry.text}`),
    [
      "1:Plays in England or France.",
      "2:Traditionally wears vertical stripes.",
      "4:Plays in Italy.",
    ],
  );
  assert.equal(getDefaultPublicCluePlayerId(histories), "player_one");
});
