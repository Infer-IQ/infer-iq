import assert from "node:assert/strict";
import test from "node:test";
import {
  buildIndex,
  cardsFor,
  catalog,
  describe,
  legacyCatalog,
  offer,
} from "../content.ts";
import { decisions } from "../reason.ts";
import { begin, makeRoom, makeSeat, view } from "../engine.ts";
import { agents } from "../profiles.ts";
import type { PublicClue, RoomView } from "../types.ts";
import { readFileSync } from "node:fs";
import { presentRoom, retiredClue } from "../public-clues.ts";
import { refreshPendingOffers } from "../engine.ts";

for (const deck of ["players", "clubs"] as const) {
  test(
    deck +
      " clue offers stay true, varied and selective in actual 10–25-name shortlists",
    (t) => {
      const all = cardsFor(deck);
      let count = 0,
        dates = 0,
        shared = 0,
        menus = 0,
        uniqueGroups = 0;
      for (const size of [10, 15, 20, 25])
        for (let offset = 0; offset < all.length; offset++) {
          const pool = Array.from(
            { length: size },
            (_, i) => all[(offset + i * 7) % all.length],
          );
          const index = buildIndex(pool);
          for (const card of pool) {
            const seen: PublicClue[] = [];
            for (const round of [1, 2, 4]) {
              const options = offer(card, pool, seen, round, index);
              assert.equal(new Set(options.map((o) => o.id)).size, 4);
              const offeredGroups = new Set<string>();
              for (const option of options) {
                const candidates = index.get(option.id)!;
                assert.ok(candidates.includes(card.id));
                assert.ok(!["month", "calendar", "era"].includes(option.field));
                count++;
                if (option.field === "year") dates++;
                if (candidates.length > 1 && candidates.length < size) shared++;
                offeredGroups.add(candidates.join("/"));
              }
              const usable = describe(card)
                .filter((c) => !seen.some((h) => h.id === c.id))
                .map((c) => index.get(c.id)!)
                .filter((ids) => ids.length > 1 && ids.length < size);
              if (new Set(usable.map((ids) => ids.join("/"))).size >= 4) {
                assert.equal(offeredGroups.size, 4);
                assert.ok(
                  options.every(
                    (o) =>
                      index.get(o.id)!.length > 1 &&
                      index.get(o.id)!.length < size,
                  ),
                );
              }
              menus++;
              if (offeredGroups.size === 4) uniqueGroups++;
              seen.push({
                ...options[(offset + round) % 4],
                round,
                at: round,
                target: "seat",
              });
            }
          }
        }
      assert.equal(dates, 0);
      assert.ok(shared / count > 0.9);
      t.diagnostic(
        JSON.stringify({
          deck,
          menus,
          options: count,
          dateOptions: dates,
          sharedAndSelective: shared,
          fourDistinctCandidateSets: uniqueGroups,
        }),
      );
    },
  );
}
test("pinned football facts distinguish award winners, appearances and senior club histories", () => {
  const matches = (text: string) =>
    catalog
      .filter((c) => describe(c).some((clue) => clue.text === text))
      .map((c) => c.name)
      .sort();
  assert.deepEqual(matches("Won the men’s Ballon d’Or"), [
    "Cristiano Ronaldo",
    "Kaká",
    "Lionel Messi",
    "Zinedine Zidane",
  ]);
  assert.deepEqual(matches("Captained a side in the EURO 2012 final"), [
    "Gianluigi Buffon",
    "Iker Casillas",
  ]);
  assert.deepEqual(
    matches("Shared a Serie A ground with a city rival in Milan or Rome"),
    ["AC Milan", "AS Roma", "Inter Milan", "SS Lazio"],
  );
  assert.ok(!matches("Played for Inter Milan").includes("Kaká"));
  assert.ok(
    legacyCatalog
      .find((c) => c.name === "Kaká")!
      .facts.team.includes("Inter Milan"),
  );
  assert.ok(catalog.every((c) => c.football && describe(c).length >= 4));
});
test("agents interpret competition clues against the public shortlist without assignment data", () => {
  const seats = agents
    .slice(0, 2)
    .map((a) => makeSeat("bot-" + a.id, a.name, a.id));
  const r = makeRoom("EDITION", seats[0], 2, "players");
  r.mode = "arena";
  r.seats = seats;
  begin(r, 100);
  const m = view(r, seats[0].id, 100).match!;
  const kaka = catalog.find((c) => c.name === "Kaká")!;
  const award = describe(kaka).find((c) => c.field === "individual honours")!;
  const other = catalog.filter(
    (c) =>
      c.pool === "players" &&
      !describe(c).some((o) => o.id === award.id) &&
      c.id !== m.own!.card,
  );
  m.own!.card = other[0].id;
  m.cards = [...other.slice(0, 9), kaka].map(({ id, name }) => ({ id, name }));
  m.history = [{ ...award, round: 1, at: 100, target: seats[1].id }];
  const action = decisions(m, seats, agents[0].id, "predict")[0];
  assert.equal(action.card, kaka.id);
  assert.ok(m.cards.every((c) => Object.keys(c).length === 2));
});

test("archived football notes stay out of the evidence that traders saw", () => {
  const fixtures: { room: RoomView }[] = JSON.parse(readFileSync(
    new URL("../../../docs/review/market-archive.json", import.meta.url), "utf8",
  ));
  const original = fixtures.find(({ room }) => room.code === "F90D3F348A")!.room;
  const before = JSON.stringify(original);
  const archive = presentRoom(original).match!;
  const m = original.match!;
  assert.ok(m.history.some(retiredClue));
  assert.deepEqual(archive.history, m.history.filter((c) => !retiredClue(c)));
  assert.deepEqual(archive.result!.reveals, m.result!.reveals.filter((c) => !retiredClue(c)));
  assert.equal(archive.commitment, m.commitment);
  assert.deepEqual(archive.cards, m.cards);
  assert.equal(archive.result!.receipt, m.result!.receipt);
  assert.equal(archive.archiveNotes?.length, 3);
  for (const note of archive.archiveNotes!) {
    assert.equal(m.result!.assignments[note.target], note.card);
    assert.ok(describe(catalog.find((c) => c.id === note.card)!).some((c) => c.text === note.text));
  }
  const beforeDisclosure = presentRoom({
    ...original, match: { ...m, result: null, phase: "verifying", cards: m.cards.map(({id, name}) => ({id, name})) },
  }).match!;
  assert.equal(beforeDisclosure.archiveNotes, undefined);
  assert.equal(beforeDisclosure.result, null);
  assert.equal(beforeDisclosure.history.some(retiredClue), false);
  assert.equal(JSON.stringify(original), before);
});

test("resuming an earlier round refreshes unchosen menus and preserves a confirmed clue", () => {
  const seats = agents.slice(0, 2).map((a) => makeSeat("bot-" + a.id, a.name, a.id));
  const r = makeRoom("MENUS", seats[0], 2, "players");
  r.seats = seats;
  begin(r, 100);
  const g = r.game!;
  const old = { field: "calendar", text: "Earlier calendar clue", id: "calendar/earlier" };
  for (const choice of Object.values(g.choices)) choice.options = [old];
  g.choices[seats[0].id].selected = old.id;
  const commitment = g.commitment;
  refreshPendingOffers(r);
  assert.equal(g.choices[seats[0].id].selected, old.id);
  assert.deepEqual(g.choices[seats[0].id].options, [old]);
  assert.equal(g.choices[seats[1].id].options.length, 4);
  assert.ok(g.choices[seats[1].id].options.every((c) => !retiredClue(c)));
  assert.equal(g.commitment, commitment);
});
