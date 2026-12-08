import { catalog, describe } from "./content.ts";
import type { Clue, RoomView } from "./types.ts";

const calendarFields = new Set(["month", "calendar", "era", "year"]);
const calendarText =
  /\b(?:born|founded)\s+(?:between|before|after|early|late|in(?:\s+or\s+after)?)\b/i;
export const retiredClue = (clue: Clue) =>
  calendarFields.has(clue.field) || calendarText.test(clue.text);

const priority = [
  "captaincy",
  "individual honours",
  "European Championship",
  "World Cup",
  "goalscoring",
  "European appearances",
  "knockouts",
  "finals",
  "European campaigns",
  "career path",
  "European honours",
  "club career",
];
const byId = new Map(catalog.map((card) => [card.id, card]));

/** Project stored evidence only after the caller has applied its disclosure rules. */
export function presentRoom(room: RoomView): RoomView {
  const match = room.match;
  if (!match) return room;
  const history = match.history.filter((c) => !retiredClue(c));
  const result = match.result;
  const removed = match.history.filter(retiredClue);
  const resultReveals = result?.reveals.filter((c) => !retiredClue(c));
  const own = match.own;
  const options = own?.options.filter((c) => !retiredClue(c));
  const oldConfirmation = own?.options.some(
    (c) => c.id === own.confirmed && retiredClue(c),
  );
  const oldDive =
    own?.intel?.kind === "dive" && calendarText.test(own.intel.answer);
  if (
    !removed.length &&
    resultReveals?.length === result?.reveals.length &&
    options?.length === own?.options.length &&
    !oldDive
  )
    return room;

  const archiveNotes = [];
  if (result) {
    const targets = new Set(
      [...removed, ...result.reveals.filter(retiredClue)].map((c) => c.target),
    );
    for (const target of targets) {
      const card = byId.get(result.assignments[target]);
      if (!card || !match.cards.some((c) => c.id === card.id)) continue;
      const facts = describe(card).filter(
        (c) => !history.some((h) => h.target === target && h.text === c.text),
      );
      const fact =
        priority
          .map((field) => facts.find((c) => c.field === field))
          .find(Boolean) ?? facts[0];
      if (fact) archiveNotes.push({ target, card: card.id, text: fact.text });
    }
  }
  return {
    ...room,
    match: {
      ...match,
      history,
      ...(result && {
        result: { ...result, reveals: resultReveals! },
        archiveNotes,
      }),
      ...(own && {
        own: {
          ...own,
          options: options!,
          confirmed: oldConfirmation ? "confirmed" : own.confirmed,
          intel: oldDive
            ? {
                ...own.intel!,
                answer: "Earlier-edition investigation recorded.",
              }
            : own.intel,
        },
      }),
    },
  };
}
