import { createCardPoolSnapshot } from "../domain/cards.ts";
import { assertGameRule } from "../domain/errors.ts";
import type {
  CardPoolId,
  FootballClubCard,
  GameCategory,
  RoomSize,
} from "../domain/types.ts";

export const CANDIDATES_PER_PLAYER = 5;

export function getCandidatePoolSize(playerCount: RoomSize): number {
  assertGameRule(
    Number.isInteger(playerCount) && playerCount >= 3 && playerCount <= 5,
    "INVALID_INPUT",
    "Candidate pools support three to five players.",
  );

  return playerCount * CANDIDATES_PER_PLAYER;
}

export interface BuildCandidatePoolInput {
  category: GameCategory;
  poolType: CardPoolId;
  playerCount: RoomSize;
  sourceCards: readonly FootballClubCard[];
  strategy?: "curated_confusable";
}

/**
 * Milestone 2 uses an intentionally balanced curated ordering. The strategy
 * boundary lets a future repository replace that selection policy without
 * changing match creation or card assignment.
 */
export function buildCandidatePool(
  input: BuildCandidatePoolInput,
): readonly FootballClubCard[] {
  const requiredSize = getCandidatePoolSize(input.playerCount);

  assertGameRule(
    input.sourceCards.length >= requiredSize,
    "NOT_ENOUGH_CARDS",
    `The selected source needs at least ${requiredSize} candidate cards.`,
  );

  return createCardPoolSnapshot(
    input.sourceCards.slice(0, requiredSize),
    input.category,
    input.poolType,
  );
}
