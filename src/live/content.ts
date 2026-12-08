import dataset from "./content/football.json" with { type: "json" };
import { footballFacts } from "./content/football-facts.ts";
import type { Card, Clue, Pool, PublicClue } from "./types.ts";

export const legacyCatalog: Card[] = dataset.map((card) => ({
  ...card,
  facts: Object.fromEntries(
    Object.entries(card.facts).filter((e): e is [string, string[]] =>
      Array.isArray(e[1]),
    ),
  ),
}));
export const catalog: Card[] = legacyCatalog.map((original) => {
  // AC Milan's career record resolves conflicting team statements in the pinned source.
  const card =
    original.id === "Q531814"
      ? {
          ...original,
          facts: {
            ...original.facts,
            position: ["attacking midfielder"],
            team: original.facts.team.filter(
              (team) =>
                !["Inter Milan", "Clube de Regatas do Flamengo"].includes(team),
            ),
          },
        }
      : original;
  return { ...card, football: footballFacts(card) };
});
export const cardsFor = (pool: Pool) =>
  catalog.filter((card) => card.pool === pool);
const currentCards = new Map(catalog.map((card) => [card.id, card]));
export function describe(card: Card): Clue[] {
  // Upgrading the offer must never mutate the card bytes used by a commitment.
  const facts = card.football ?? currentCards.get(card.id)?.football ?? {};
  return Object.entries(facts).flatMap(([field, values]) =>
    values.map((text) => ({ id: field + "/" + text, field, text })),
  );
}
// Earlier rooms can still contain genuine football clues with their original IDs.
const earlierFields: Record<string, string> = {
  citizenship: "Holds citizenship in", position: "Has played as", team: "Has represented",
  country: "Based in", ground: "Has used", league: "Has competed in", city: "Headquarters recorded in",
};
export function buildIndex(cards: Card[]) {
  const index = new Map<string, string[]>();
  for (const card of cards) {
    const ids = describe(card).map((c) => c.id);
    if (!card.football)
      for (const [field, prefix] of Object.entries(earlierFields))
        for (const value of card.facts[field] ?? []) ids.push(field + "/" + prefix + " " + value);
    for (const id of ids) {
      const group = index.get(id);
      if (group) {
        if (!group.includes(card.id)) group.push(card.id);
      } else index.set(id, [card.id]);
    }
  }
  return index;
}
export function offer(
  card: Card,
  cards: Card[],
  previous: PublicClue[],
  round: number,
  index: Map<string, string[]>,
) {
  previous = previous.filter((clue) => index.has(clue.id));
  const seen = new Set(previous.map((x) => x.id));
  const surviving = cards.filter((c) =>
    previous.every((x) => index.get(x.id)?.includes(c.id)),
  );
  const targetRatio = round === 1 ? 0.62 : round === 2 ? 0.4 : 0.22;
  const shortlist = new Set(cards.map((c) => c.id));
  const survivors = new Set(surviving.map((c) => c.id));
  const membership = (id: string) =>
    (index.get(id) ?? []).filter((key) => shortlist.has(key));
  const previousGroups = new Set(
    previous.map((p) => membership(p.id).join("/")),
  );
  const previousFields = new Set(previous.map((p) => p.field));
  const candidates = describe(card).map((clue) => {
    const group = membership(clue.id),
      key = group.join("/");
    const count = group.filter((id) => survivors.has(id)).length;
    const penalty =
      (seen.has(clue.id) ? 80 : 0) +
      (group.length === 1 || group.length === cards.length ? 45 : 0) +
      (previousGroups.has(key) ? 7 : 0) +
      (survivors.size > 2 && (count < 2 || count === survivors.size)
        ? 0.8
        : 0) +
      (previousFields.has(clue.field) ? 0.3 : 0) +
      Math.abs(count / Math.max(1, survivors.size) - targetRatio);
    return { clue, key, penalty };
  });
  const picks: Clue[] = [],
    groups = new Set<string>(),
    fields = new Set<string>();
  while (picks.length < 4 && candidates.length) {
    const score = (p: (typeof candidates)[number]) =>
      p.penalty +
      (groups.has(p.key) ? 22 : 0) +
      (fields.has(p.clue.field) ? 0.65 : 0);
    candidates.sort(
      (a, b) => score(a) - score(b) || a.clue.id.localeCompare(b.clue.id),
    );
    const pick = candidates.shift()!;
    picks.push(pick.clue);
    groups.add(pick.key);
    fields.add(pick.clue.field);
  }
  return picks;
}
export function investigation(card: Card, question: string, cards: Card[]) {
  function answer(c: Card) {
    if (question === "decade") return Math.floor(c.year / 10) * 10 + "s";
    if (question === "association")
      return (
        (c.facts.citizenship ?? c.facts.country ?? []).join(", ") || "Unlisted"
      );
    return String(c.year);
  }
  const value = answer(card);
  return {
    answer:
      (question === "association"
        ? card.pool === "players"
          ? "Citizenship"
          : "Country"
        : question === "decade"
          ? "Decade"
          : "Year") +
      " · " +
      value,
    possible: cards.filter((c) => answer(c) === value).map((c) => c.id),
  };
}
