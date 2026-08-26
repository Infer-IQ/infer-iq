import { GAME_CONFIG } from "../config.ts";
import { isSystemClueRound } from "../domain/clues.ts";
import { assertGameRule } from "../domain/errors.ts";
import { getPlayerView } from "../domain/match.ts";
import { markRoomCompleted } from "../domain/room.ts";
import { advanceMatchPhase } from "../domain/state-machine.ts";
import type {
  Match,
  PlayerMatchView,
  Room,
} from "../domain/types.ts";
import type { GameRoomSnapshot } from "../api/contracts.ts";
import type { RandomIndexSource } from "./assign-cards.ts";
import {
  completeClueRoundForAdvance,
  confirmClueSelection,
  getCurrentClueRound,
  initializeSystemClueRound,
  synchronizeClueRoundTime,
} from "./clue-round.ts";
import {
  createPracticeRoom,
  type CreatePracticeRoomInput,
} from "./create-practice-room.ts";
import { startMatch } from "./start-match.ts";
import { FOOTBALL_CLUB_CARDS } from "../fixtures/football-clubs.ts";
import { FOOTBALL_CLUE_DEFINITIONS } from "../fixtures/football-clues.ts";

export const PRACTICE_SESSION_VERSION = 1 as const;

export interface PracticeMatchSession {
  version: typeof PRACTICE_SESSION_VERSION;
  viewerPlayerId: string;
  room: Room;
  match: Match | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

export interface StartPracticeMatchInput {
  matchId: string;
  startedAt: string;
  randomIndex?: RandomIndexSource;
}

function timestampValue(timestamp: string): number {
  const value = Date.parse(timestamp);
  assertGameRule(
    Number.isFinite(value),
    "INVALID_INPUT",
    `Invalid practice timestamp: ${timestamp}.`,
  );
  return value;
}

function updateSession(
  session: PracticeMatchSession,
  updatedAt: string,
  room: Room,
  match: Match | null,
): PracticeMatchSession {
  return {
    ...session,
    room,
    match,
    updatedAt,
  };
}

function assertPracticeSession(session: PracticeMatchSession): void {
  assertGameRule(
    session.room.mode === "practice" && session.match?.mode !== "standard",
    "INVALID_INPUT",
    "This action requires a Practice Match session.",
  );
}

export function createPracticeMatchSession(
  input: CreatePracticeRoomInput,
): PracticeMatchSession {
  const createdAtValue = timestampValue(input.createdAt);
  const room = createPracticeRoom(input);

  return {
    version: PRACTICE_SESSION_VERSION,
    viewerPlayerId: input.humanPlayerId,
    room,
    match: null,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
    expiresAt: new Date(
      createdAtValue + GAME_CONFIG.practiceSessionHours * 60 * 60 * 1_000,
    ).toISOString(),
  };
}

export function isPracticeSessionExpired(
  session: PracticeMatchSession,
  now: string,
): boolean {
  return timestampValue(now) >= timestampValue(session.expiresAt);
}

export function getPracticeRoomSnapshot(
  session: PracticeMatchSession,
): GameRoomSnapshot {
  assertPracticeSession(session);

  return {
    room: session.room,
    match: session.match
      ? getPlayerView(session.match, session.viewerPlayerId)
      : null,
    viewerPlayerId: session.viewerPlayerId,
  };
}

export function startPracticeMatchSession(
  session: PracticeMatchSession,
  input: StartPracticeMatchInput,
): PracticeMatchSession {
  assertPracticeSession(session);
  assertGameRule(
    session.match === null,
    "INVALID_INPUT",
    "This Practice Match has already started.",
  );

  const result = startMatch(session.room, FOOTBALL_CLUB_CARDS, {
    matchId: input.matchId,
    startedAt: input.startedAt,
    randomIndex: input.randomIndex,
    clueDefinitions: FOOTBALL_CLUE_DEFINITIONS,
  });

  return updateSession(session, input.startedAt, result.room, result.match);
}

export function choosePracticeBotClue(
  botView: PlayerMatchView,
  optionIndex: number,
): string {
  const viewer = botView.players.find((player) => player.isViewer);
  assertGameRule(
    viewer?.playerType === "bot",
    "INVALID_INPUT",
    "Only a bot player view may drive a Practice bot decision.",
  );
  const options = botView.currentClueRound?.viewerSelection?.options;
  assertGameRule(
    options?.length === 4,
    "CLUE_OPTIONS_INSUFFICIENT",
    "The Practice bot must receive exactly four private clue options.",
  );
  assertGameRule(
    Number.isInteger(optionIndex),
    "INVALID_INPUT",
    "The Practice bot option index must be an integer.",
  );

  const normalizedIndex = ((optionIndex % options.length) + options.length) % options.length;
  return options[normalizedIndex].clueId;
}

export function confirmPracticeBotClue(
  session: PracticeMatchSession,
  botPlayerId: string,
  confirmedAt: string,
  optionIndex: number,
): PracticeMatchSession {
  assertPracticeSession(session);
  assertGameRule(session.match !== null, "MATCH_NOT_FOUND", "The match has not started.");

  const bot = session.match.players.find((player) => player.id === botPlayerId);
  assertGameRule(
    bot?.playerType === "bot",
    "INVALID_INPUT",
    "Only a Practice bot may use the automated clue action.",
  );

  const botView = getPlayerView(session.match, botPlayerId);
  const clueId = choosePracticeBotClue(botView, optionIndex);
  const match = confirmClueSelection(session.match, botPlayerId, clueId, confirmedAt);

  return updateSession(session, confirmedAt, session.room, match);
}

export function confirmPracticeHumanClue(
  session: PracticeMatchSession,
  clueId: string,
  confirmedAt: string,
): PracticeMatchSession {
  assertPracticeSession(session);
  assertGameRule(session.match !== null, "MATCH_NOT_FOUND", "The match has not started.");

  const viewer = session.match.players.find((player) => (
    player.id === session.viewerPlayerId
  ));
  assertGameRule(
    viewer?.playerType === "human",
    "INVALID_INPUT",
    "The Practice viewer must be the human player.",
  );

  const match = confirmClueSelection(
    session.match,
    session.viewerPlayerId,
    clueId,
    confirmedAt,
  );
  return updateSession(session, confirmedAt, session.room, match);
}

function advanceCompletedSystemRound(match: Match, advancedAt: string): Match {
  const clueRound = getCurrentClueRound(match);

  if (!clueRound || clueRound.status !== "complete") {
    return match;
  }

  let advancedMatch = advanceMatchPhase(
    completeClueRoundForAdvance(match),
    advancedAt,
  );

  if (isSystemClueRound(advancedMatch.currentRound)) {
    advancedMatch = initializeSystemClueRound(
      advancedMatch,
      advancedMatch.currentRound,
      advancedAt,
      FOOTBALL_CLUE_DEFINITIONS,
    );
  }

  return advancedMatch;
}

export function synchronizePracticeMatchSession(
  session: PracticeMatchSession,
  now: string,
  randomIndex?: RandomIndexSource,
): PracticeMatchSession {
  assertPracticeSession(session);

  if (!session.match) {
    return session;
  }

  const synchronized = synchronizeClueRoundTime(session.match, now, randomIndex);
  const advanced = advanceCompletedSystemRound(synchronized, now);

  if (advanced === session.match) {
    return session;
  }

  return updateSession(session, now, session.room, advanced);
}

const PRACTICE_CONTINUATION_PHASES = new Set([
  "round_3",
  "round_5",
  "reveal",
] as const);

export function advancePracticePlaceholder(
  session: PracticeMatchSession,
  advancedAt: string,
): PracticeMatchSession {
  assertPracticeSession(session);
  assertGameRule(session.match !== null, "MATCH_NOT_FOUND", "The match has not started.");
  assertGameRule(
    PRACTICE_CONTINUATION_PHASES.has(
      session.match.currentPhase as "round_3" | "round_5" | "reveal",
    ),
    "INVALID_INPUT",
    "Only an unfinished Practice placeholder may continue manually.",
  );

  let match = advanceMatchPhase(session.match, advancedAt);

  if (isSystemClueRound(match.currentRound)) {
    match = initializeSystemClueRound(
      match,
      match.currentRound,
      advancedAt,
      FOOTBALL_CLUE_DEFINITIONS,
    );
  }

  const room = match.status === "completed"
    ? markRoomCompleted(session.room)
    : session.room;

  return updateSession(session, advancedAt, room, match);
}
