import { GAME_CONFIG } from "../config.ts";
import { generateClueOptions, isSystemClueRound } from "../domain/clues.ts";
import { getCardById } from "../domain/cards.ts";
import { assertGameRule } from "../domain/errors.ts";
import type {
  ClueDefinition,
  ClueRoundState,
  Match,
  PlayerClueSelection,
  RevealedClue,
  SystemClueRound,
} from "../domain/types.ts";
import {
  secureRandomIndex,
  type RandomIndexSource,
} from "./assign-cards.ts";

function timestampValue(timestamp: string): number {
  const value = Date.parse(timestamp);
  assertGameRule(
    Number.isFinite(value),
    "INVALID_INPUT",
    `Invalid game timestamp: ${timestamp}.`,
  );
  return value;
}

function addSeconds(timestamp: string, seconds: number): string {
  return new Date(timestampValue(timestamp) + seconds * 1_000).toISOString();
}

function phaseForRound(round: SystemClueRound) {
  return `round_${round}` as const;
}

export function getCurrentClueRound(match: Match): ClueRoundState | null {
  if (!isSystemClueRound(match.currentRound)) {
    return null;
  }

  return match.clueRounds.find((clueRound) => (
    clueRound.round === match.currentRound
  )) ?? null;
}

export function initializeSystemClueRound(
  match: Match,
  round: SystemClueRound,
  startedAt: string,
  definitions: readonly ClueDefinition[],
): Match {
  assertGameRule(
    match.currentRound === round && match.currentPhase === phaseForRound(round),
    "CLUE_ROUND_NOT_ACTIVE",
    `Round ${round} is not the active match phase.`,
  );

  if (match.clueRounds.some((clueRound) => clueRound.round === round)) {
    return match;
  }

  const developmentWarnings: string[] = [];
  const players = match.players.map((player): PlayerClueSelection => {
    const card = getCardById(match.cardPoolSnapshot, player.hiddenCardId);
    assertGameRule(
      card !== undefined && "facts" in card,
      "CARD_POOL_INVALID",
      `Assigned card ${player.hiddenCardId} is missing structured football facts.`,
    );

    const earlierSelections = match.clueRounds.flatMap((clueRound) => (
      clueRound.players.filter((selection) => selection.playerId === player.id)
    ));
    const previouslyShownClueIds = new Set(
      earlierSelections.flatMap((selection) => selection.options.map((option) => option.clueId)),
    );
    const previouslyShownFactKeys = new Set(
      earlierSelections.flatMap((selection) => selection.options.map((option) => option.factKey)),
    );
    const generated = generateClueOptions({
      card,
      candidatePool: match.cardPoolSnapshot,
      definitions,
      round,
      previouslyShownClueIds,
      previouslyShownFactKeys,
    });

    developmentWarnings.push(...generated.warnings);

    return {
      playerId: player.id,
      options: generated.options,
      lockedClueId: null,
      lockedAt: null,
      lockSource: null,
    };
  });

  const durationSeconds = GAME_CONFIG.roundDurationsSeconds[phaseForRound(round)];
  const clueRound: ClueRoundState = {
    round,
    status: "selecting",
    selectionDeadlineAt: addSeconds(startedAt, GAME_CONFIG.clueSelectionSeconds),
    roundEndsAt: addSeconds(startedAt, durationSeconds),
    revealedAt: null,
    players,
    developmentWarnings,
  };

  return {
    ...match,
    clueRounds: [...match.clueRounds, clueRound],
  };
}

function replaceClueRound(match: Match, clueRound: ClueRoundState): Match {
  return {
    ...match,
    clueRounds: match.clueRounds.map((candidate) => (
      candidate.round === clueRound.round ? clueRound : candidate
    )),
  };
}

function revealAllLockedClues(
  match: Match,
  clueRound: ClueRoundState,
  revealedAt: string,
): Match {
  assertGameRule(
    clueRound.players.every((selection) => selection.lockedClueId !== null),
    "CLUE_ROUND_NOT_REVEALED",
    "All players must have a locked clue before the public reveal.",
  );

  const events = clueRound.players.map((selection): RevealedClue => {
    const option = selection.options.find((candidate) => (
      candidate.clueId === selection.lockedClueId
    ));
    assertGameRule(
      option !== undefined,
      "CLUE_NOT_OFFERED",
      "A locked clue is missing from the player's offered options.",
    );

    return {
      round: clueRound.round,
      playerId: selection.playerId,
      clueId: option.clueId,
      family: option.family,
      text: option.text,
      revealedAt,
    };
  });
  const revealedRound: ClueRoundState = {
    ...clueRound,
    status: "revealed",
    revealedAt,
  };

  return {
    ...replaceClueRound(match, revealedRound),
    revealedClues: [...match.revealedClues, ...events],
  };
}

export function confirmClueSelection(
  match: Match,
  playerId: string,
  clueId: string,
  confirmedAt: string,
): Match {
  const clueRound = getCurrentClueRound(match);
  assertGameRule(
    clueRound !== null && clueRound.status === "selecting",
    "CLUE_SELECTION_CLOSED",
    "This clue selection window is closed.",
  );
  assertGameRule(
    timestampValue(confirmedAt) < timestampValue(clueRound.selectionDeadlineAt),
    "CLUE_SELECTION_CLOSED",
    "The clue selection deadline has passed.",
  );

  const selection = clueRound.players.find((candidate) => candidate.playerId === playerId);
  assertGameRule(
    selection !== undefined,
    "PLAYER_NOT_FOUND",
    "The selected player is not in this clue round.",
  );

  if (selection.lockedClueId !== null) {
    assertGameRule(
      selection.lockedClueId === clueId,
      "CLUE_ALREADY_LOCKED",
      "A confirmed clue cannot be changed.",
    );
    return match;
  }

  assertGameRule(
    selection.options.some((option) => option.clueId === clueId),
    "CLUE_NOT_OFFERED",
    "Players may only confirm one of their four offered clues.",
  );

  const updatedRound: ClueRoundState = {
    ...clueRound,
    players: clueRound.players.map((candidate): PlayerClueSelection => (
      candidate.playerId === playerId
        ? {
          ...candidate,
          lockedClueId: clueId,
          lockedAt: confirmedAt,
          lockSource: "player",
        }
        : candidate
    )),
  };
  const updatedMatch = replaceClueRound(match, updatedRound);

  return updatedRound.players.every((candidate) => candidate.lockedClueId !== null)
    ? revealAllLockedClues(updatedMatch, updatedRound, confirmedAt)
    : updatedMatch;
}

export function resolveClueSelectionTimeout(
  match: Match,
  resolvedAt: string,
  randomIndex: RandomIndexSource = secureRandomIndex,
  force = false,
): Match {
  const clueRound = getCurrentClueRound(match);

  if (!clueRound || clueRound.status !== "selecting") {
    return match;
  }

  if (!force && timestampValue(resolvedAt) < timestampValue(clueRound.selectionDeadlineAt)) {
    return match;
  }

  const resolvedPlayers = clueRound.players.map((selection): PlayerClueSelection => {
    if (selection.lockedClueId !== null) {
      return selection;
    }

    const optionIndex = randomIndex(selection.options.length);
    assertGameRule(
      Number.isInteger(optionIndex)
        && optionIndex >= 0
        && optionIndex < selection.options.length,
      "INVALID_RANDOM_VALUE",
      "The timeout random source returned an out-of-range value.",
    );

    return {
      ...selection,
      lockedClueId: selection.options[optionIndex].clueId,
      lockedAt: resolvedAt,
      lockSource: "timeout",
    };
  });
  const resolvedRound: ClueRoundState = {
    ...clueRound,
    players: resolvedPlayers,
  };
  const resolvedMatch = replaceClueRound(match, resolvedRound);

  return revealAllLockedClues(resolvedMatch, resolvedRound, resolvedAt);
}

export function synchronizeClueRoundTime(
  match: Match,
  now: string,
  randomIndex: RandomIndexSource = secureRandomIndex,
): Match {
  let synchronized = resolveClueSelectionTimeout(match, now, randomIndex);
  const clueRound = getCurrentClueRound(synchronized);

  if (
    clueRound
    && clueRound.status === "revealed"
    && timestampValue(now) >= timestampValue(clueRound.roundEndsAt)
  ) {
    synchronized = replaceClueRound(synchronized, {
      ...clueRound,
      status: "complete",
    });
  }

  return synchronized;
}

export function completeClueRoundForAdvance(match: Match): Match {
  const clueRound = getCurrentClueRound(match);

  if (!clueRound) {
    return match;
  }

  assertGameRule(
    clueRound.status !== "selecting",
    "CLUE_ROUND_NOT_REVEALED",
    "Reveal every player's clue before advancing the match.",
  );

  return clueRound.status === "complete"
    ? match
    : replaceClueRound(match, { ...clueRound, status: "complete" });
}
