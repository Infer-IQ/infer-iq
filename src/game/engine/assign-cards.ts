import { randomInt } from "node:crypto";

import { assertGameRule } from "../domain/errors.ts";
import type { GameCard, MatchPlayer, Player } from "../domain/types.ts";

export type RandomIndexSource = (upperExclusive: number) => number;

export const secureRandomIndex: RandomIndexSource = (upperExclusive) => (
  randomInt(upperExclusive)
);

export function assignCards(
  players: readonly Player[],
  cards: readonly GameCard[],
  randomIndex: RandomIndexSource = secureRandomIndex,
): readonly MatchPlayer[] {
  assertGameRule(
    cards.length >= players.length,
    "NOT_ENOUGH_CARDS",
    "The selected pool does not contain enough cards for every player.",
  );
  assertGameRule(
    new Set(cards.map((card) => card.id)).size === cards.length,
    "CARD_POOL_INVALID",
    "The selected pool contains duplicate card IDs.",
  );

  const shuffledCards = cards.map((card) => ({ ...card }));

  for (let index = shuffledCards.length - 1; index > 0; index -= 1) {
    const swapIndex = randomIndex(index + 1);
    assertGameRule(
      Number.isInteger(swapIndex) && swapIndex >= 0 && swapIndex <= index,
      "INVALID_RANDOM_VALUE",
      "The random source returned an out-of-range value.",
    );
    [shuffledCards[index], shuffledCards[swapIndex]] = [
      shuffledCards[swapIndex],
      shuffledCards[index],
    ];
  }

  return [...players]
    .sort((left, right) => left.seat - right.seat)
    .map((player, index): MatchPlayer => ({
      ...player,
      status: "playing",
      hiddenCardId: shuffledCards[index].id,
    }));
}
