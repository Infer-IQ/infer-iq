import { getCardById } from "./cards.ts";
import { assertGameRule } from "./errors.ts";
import type {
  Match,
  OpponentMatchPlayer,
  PlayerMatchView,
  PlayerVisibleMatchPlayer,
  ViewerMatchPlayer,
} from "./types.ts";

export function getPlayerView(
  match: Match,
  viewerPlayerId: string,
): PlayerMatchView {
  assertGameRule(
    match.players.some((player) => player.id === viewerPlayerId),
    "VIEWER_NOT_IN_MATCH",
    "The viewer is not a participant in this match.",
  );

  const players = match.players.map((player): PlayerVisibleMatchPlayer => {
    const { hiddenCardId, ...publicPlayer } = player;

    if (player.id !== viewerPlayerId) {
      const opponent: OpponentMatchPlayer = {
        ...publicPlayer,
        isViewer: false,
        hiddenCard: "HIDDEN",
      };
      return opponent;
    }

    const hiddenCard = getCardById(match.cardPoolSnapshot, hiddenCardId);
    assertGameRule(
      hiddenCard !== undefined,
      "CARD_POOL_INVALID",
      `Assigned card ${hiddenCardId} is missing from the match snapshot.`,
    );

    const viewer: ViewerMatchPlayer = {
      ...publicPlayer,
      isViewer: true,
      hiddenCard: { ...hiddenCard },
    };
    return viewer;
  });

  return {
    id: match.id,
    roomId: match.roomId,
    status: match.status,
    currentRound: match.currentRound,
    currentPhase: match.currentPhase,
    viewerPlayerId,
    players,
    cardPoolSnapshot: match.cardPoolSnapshot.map((card) => ({ ...card })),
    startedAt: match.startedAt,
    completedAt: match.completedAt,
  };
}
