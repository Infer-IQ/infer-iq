import { getCardById } from "./cards.ts";
import { isSystemClueRound } from "./clues.ts";
import { assertGameRule } from "./errors.ts";
import type {
  Match,
  OpponentMatchPlayer,
  PlayerClueRoundView,
  PlayerMatchView,
  PlayerVisibleMatchPlayer,
  ViewerMatchPlayer,
} from "./types.ts";

function cloneClueOption<Option extends {
  matchedCardIds: readonly string[];
}>(option: Option): Option {
  return {
    ...option,
    matchedCardIds: [...option.matchedCardIds],
  };
}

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

  let currentClueRound: PlayerClueRoundView | null = null;

  if (isSystemClueRound(match.currentRound)) {
    const authoritativeRound = match.clueRounds.find((clueRound) => (
      clueRound.round === match.currentRound
    ));

    if (authoritativeRound) {
      const ownSelection = authoritativeRound.players.find((selection) => (
        selection.playerId === viewerPlayerId
      ));
      assertGameRule(
        ownSelection !== undefined,
        "PLAYER_NOT_FOUND",
        "The viewer does not have a clue selection state.",
      );
      const maySeePrivateOptions = authoritativeRound.status === "selecting";
      const lockedClue = ownSelection.lockedClueId
        ? ownSelection.options.find((option) => option.clueId === ownSelection.lockedClueId)
          ?? null
        : null;

      currentClueRound = {
        round: authoritativeRound.round,
        status: authoritativeRound.status,
        selectionDeadlineAt: authoritativeRound.selectionDeadlineAt,
        roundEndsAt: authoritativeRound.roundEndsAt,
        revealedAt: authoritativeRound.revealedAt,
        viewerSelection: maySeePrivateOptions
          ? {
            options: ownSelection.options.map(cloneClueOption),
            lockedClue: lockedClue ? cloneClueOption(lockedClue) : null,
            lockedAt: ownSelection.lockedAt,
            lockSource: ownSelection.lockSource,
          }
          : null,
      };
    }
  }

  return {
    id: match.id,
    roomId: match.roomId,
    mode: match.mode,
    status: match.status,
    currentRound: match.currentRound,
    currentPhase: match.currentPhase,
    viewerPlayerId,
    players,
    cardPoolSnapshot: match.cardPoolSnapshot.map((card) => ({
      id: card.id,
      category: card.category,
      pool: card.pool,
      name: card.name,
    })),
    currentClueRound,
    revealedClues: match.revealedClues.map((clue) => ({ ...clue })),
    startedAt: match.startedAt,
    completedAt: match.completedAt,
  };
}
