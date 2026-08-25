import { GameDomainError } from "./errors.ts";
import type { GamePhase, Match, MatchPhase, MatchRound } from "./types.ts";

export const GAME_PHASE_SEQUENCE = [
  "lobby",
  "round_1",
  "round_2",
  "round_3",
  "round_4",
  "round_5",
  "reveal",
  "results",
] as const satisfies readonly GamePhase[];

export const MATCH_PHASE_SEQUENCE = GAME_PHASE_SEQUENCE.slice(1) as readonly MatchPhase[];

const ACTIVE_GAMEPLAY_PHASES = new Set<GamePhase>([
  "round_1",
  "round_2",
  "round_3",
  "round_4",
  "round_5",
  "reveal",
]);

const PHASE_ROUND: Readonly<Record<MatchPhase, MatchRound>> = {
  round_1: 1,
  round_2: 2,
  round_3: 3,
  round_4: 4,
  round_5: 5,
  reveal: 5,
  results: 5,
};

export function isActiveGameplayPhase(phase: GamePhase) {
  return ACTIVE_GAMEPLAY_PHASES.has(phase);
}

export function getNextPhase(phase: GamePhase): GamePhase | null {
  const currentIndex = GAME_PHASE_SEQUENCE.indexOf(phase);
  return GAME_PHASE_SEQUENCE[currentIndex + 1] ?? null;
}

export function advanceMatchPhase(match: Match, advancedAt: string): Match {
  const nextPhase = getNextPhase(match.currentPhase);

  if (nextPhase === null || nextPhase === "lobby") {
    throw new GameDomainError(
      "MATCH_ALREADY_AT_RESULTS",
      "The match cannot advance beyond results.",
    );
  }

  return {
    ...match,
    currentPhase: nextPhase,
    currentRound: PHASE_ROUND[nextPhase],
    status: nextPhase === "results" ? "completed" : "active",
    completedAt: nextPhase === "results" ? advancedAt : null,
  };
}

export function resetMatchState(match: Match, restartedAt: string): Match {
  return {
    ...match,
    status: "active",
    currentRound: 1,
    currentPhase: "round_1",
    clueRounds: [],
    revealedClues: [],
    startedAt: restartedAt,
    completedAt: null,
  };
}
