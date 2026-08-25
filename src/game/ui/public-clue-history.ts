import type { Player, RevealedClue } from "../domain/types.ts";

const CLUE_ROUND_ORDER = [1, 2, 4] as const;

export interface PlayerPublicClueHistory {
  player: Player;
  clues: readonly RevealedClue[];
}

function compareRevealedClues(left: RevealedClue, right: RevealedClue): number {
  const roundDifference = CLUE_ROUND_ORDER.indexOf(left.round)
    - CLUE_ROUND_ORDER.indexOf(right.round);

  return roundDifference || left.revealedAt.localeCompare(right.revealedAt);
}

export function buildPlayerPublicClueHistories(
  players: readonly Player[],
  clues: readonly RevealedClue[],
): readonly PlayerPublicClueHistory[] {
  return players.map((player) => ({
    player,
    clues: clues
      .filter((clue) => clue.playerId === player.id)
      .toSorted(compareRevealedClues),
  }));
}

export function getDefaultPublicCluePlayerId(
  histories: readonly PlayerPublicClueHistory[],
): string {
  return histories.find((history) => history.clues.length > 0)?.player.id
    ?? histories[0]?.player.id
    ?? "";
}

export function getPlayerPublicClueHistory(
  histories: readonly PlayerPublicClueHistory[],
  playerId: string,
): PlayerPublicClueHistory | null {
  return histories.find((history) => history.player.id === playerId) ?? null;
}
