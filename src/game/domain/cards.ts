import { assertGameRule } from "./errors.ts";
import type { CardPoolId, GameCard, GameCategory } from "./types.ts";

export function validateCardPool(
  cards: readonly GameCard[],
  category: GameCategory,
  pool: CardPoolId,
): void {
  assertGameRule(cards.length > 0, "CARD_POOL_INVALID", "The card pool is empty.");

  const cardIds = new Set<string>();

  for (const card of cards) {
    assertGameRule(
      card.category === category && card.pool === pool,
      "CARD_POOL_INVALID",
      `Card ${card.id} does not belong to ${category}/${pool}.`,
    );
    assertGameRule(
      !cardIds.has(card.id),
      "CARD_POOL_INVALID",
      `Card ID ${card.id} appears more than once in the pool.`,
    );
    cardIds.add(card.id);
  }
}

export function createCardPoolSnapshot(
  cards: readonly GameCard[],
  category: GameCategory,
  pool: CardPoolId,
): readonly GameCard[] {
  validateCardPool(cards, category, pool);
  return cards.map((card) => ({ ...card }));
}

export function getCardById(
  cards: readonly GameCard[],
  cardId: string,
): GameCard | undefined {
  return cards.find((card) => card.id === cardId);
}
