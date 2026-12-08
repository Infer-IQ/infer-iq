import test from "node:test";
import assert from "node:assert/strict";
import {
  addAgent,
  begin,
  commitmentBody,
  digest,
  finish,
  makeRoom,
  makeSeat,
  marketsFor,
  playerAction,
  tick,
  view,
} from "../engine.ts";
import { buildIndex, cardsFor, describe, offer } from "../content.ts";
import { rank, scorePrediction } from "../scoring.ts";
import { decisions } from "../reason.ts";
import {
  CONFIDENCES,
  type Action,
  type Pool,
  type Prediction,
} from "../types.ts";
const start = 1740000000000;
const make = (size = 3, pool: Pool = "players", bots = false) => {
  const r = makeRoom("TEST", makeSeat("a", "Host"), size, pool);
  while (r.seats.length < size) {
    if (bots) addAgent(r);
    else
      r.seats.push({
        ...makeSeat("h" + r.seats.length, "Human " + r.seats.length),
        ready: true,
      });
  }
  begin(r, start);
  return r;
};
for (const pool of ["players", "clubs"] as const)
  test(pool + " collection, clue coverage and room sizes", () => {
    const all = cardsFor(pool);
    assert.ok(all.length >= 25);
    assert.equal(new Set(all.map((c) => c.id)).size, all.length);
    for (const c of all) {
      assert.ok(c.source.includes("revision="));
      assert.ok(describe(c).length >= 4);
    }
    for (const n of [2, 3, 4, 5]) {
      const r = make(n, pool),
        g = r.game!;
      assert.equal(g.cards.length, n * 5);
      assert.equal(new Set(Object.values(g.assignments)).size, n);
      const index = buildIndex(g.cards);
      for (const c of g.cards)
        for (const round of [1, 2, 4]) {
          const opts = offer(c, g.cards, [], round, index);
          assert.equal(new Set(opts.map((c) => c.id)).size, 4);
          assert.ok(opts.every((x) => index.get(x.id)?.includes(c.id)));
        }
    }
  });
test("simultaneous clues, authorized projections and fixed deadlines", () => {
  const r = make(),
    g = r.game!,
    command = (id: string) => ({
      type: "clue",
      clue: g.choices[id].options[0].id,
      round: 1,
      match: g.id,
    });
  const privateId = g.assignments.h1;
  playerAction(r, "a", command("a"), start + 1000);
  assert.equal(view(r, "h1", start + 1000).match!.history.length, 0);
  assert.equal(view(r, null, start, true).match!.own, undefined);
  assert.equal(view(r, "unknown", start).match, null);
  const projected = view(r, "a", start).match!;
  assert.equal("assignments" in projected, false);
  assert.equal("salt" in projected, false);
  assert.notEqual(projected.own!.card, privateId);
  playerAction(r, "h1", command("h1"), start + 2000);
  playerAction(r, "h2", command("h2"), start + 3000);
  assert.equal(g.history.length, 3);
  assert.ok(g.history.every((h) => h.at === start + 3000));
  assert.equal(g.round, 1);
  tick(r, start + 60000);
  assert.equal(g.round, 2);
  tick(r, start + 75000);
  assert.ok(
    g.history
      .filter((h) => h.round === 2)
      .every((h) => g.choices[h.target].options.some((o) => o.id === h.id)),
  );
  assert.throws(() =>
    playerAction(r, "a", { ...command("a"), round: 2 }, start + 75000),
  );
});
test("private revision journal, distinct targets, immutable locks and explicit final submission", () => {
  const r = make(),
    g = r.game!,
    a: Action = {
      type: "predict",
      round: 1,
      match: g.id,
      card: g.assignments.h1,
      confidence: 50,
      target: "h1",
    };
  for (let i = 0; i < 2; i++) playerAction(r, "a", a, start + i);
  assert.equal(g.revisions.a.length, 1);
  assert.throws(() => playerAction(r, "a", { ...a, target: "h2" }, start + 3));
  assert.throws(() =>
    playerAction(r, "a", { ...a, card: g.assignments.a }, start + 3),
  );
  assert.throws(() =>
    playerAction(r, "a", { ...a, confidence: 60 }, start + 3),
  );
  assert.throws(() => playerAction(r, "a", { ...a, type: "lock" }, start + 4));
  playerAction(r, "a", { ...a, type: "lock", confirm: true }, start + 4);
  assert.throws(() => playerAction(r, "a", a, start + 5));
  playerAction(
    r,
    "a",
    { ...a, target: "h2", card: g.assignments.h2 },
    start + 6,
  );
  assert.equal(view(r, "h1", start + 6).match!.own!.predictions.length, 0);
  tick(r, start + 300000);
  assert.equal(g.result!.winner, null);
  assert.equal(g.result!.standings.find((s) => s.id === "a")!.eligible, false);
});
for (const kind of ["scan", "investigate", "dive"])
  test(kind + " is truthful, private and consumed once in Round 3", () => {
    const r = make(),
      g = r.game!,
      target = "h1",
      card = g.cards.find((c) => c.id === g.assignments[target])!;
    const a: Action = {
      type: "lifeline",
      match: g.id,
      round: 3,
      target,
      kind,
      question: "year",
      cards: [
        card.id,
        ...g.cards
          .filter((c) => c.id !== card.id)
          .slice(0, 2)
          .map((c) => c.id),
      ],
    };
    assert.throws(() => playerAction(r, "a", a, start + 1));
    tick(r, start + 120000);
    a.clue = g.history.find((c) => c.target === target)!.id;
    assert.throws(() =>
      playerAction(
        r,
        "a",
        { ...a, kind: "scan", cards: [card.id, card.id, card.id] },
        start + 120001,
      ),
    );
    assert.equal(Object.keys(g.intel).length, 0);
    playerAction(r, "a", a, start + 120002);
    assert.ok(g.intel.a.possible.includes(card.id));
    assert.throws(() => playerAction(r, "a", a, start + 120003));
    assert.equal(view(r, "h2", start + 120003).match!.own!.intel, null);
  });
test("scoring matrix and published tie breaks including negative winners", () => {
  for (let round = 1; round <= 5; round++)
    for (const confidence of CONFIDENCES) {
      const p: Prediction = {
        target: "x",
        round,
        confidence,
        at: 1,
        info: 0,
        locked: true,
        card: "X",
      };
      assert.equal(
        scorePrediction(p, "X"),
        (6 - round) * 100 + confidence * 10,
      );
      assert.equal(scorePrediction(p, "Y"), -confidence * 5);
    }
  const seats = ["a", "b"].map((x) => makeSeat(x, x)),
    a = { a: "A", b: "B" },
    p = (target: string, at: number): Prediction => ({
      target,
      at,
      card: "Z",
      round: 2,
      confidence: 25,
      locked: true,
      info: 0,
    });
  let rows = rank(seats, a, { a: [p("b", 1)], b: [] }, ["b", "a"]);
  assert.equal(rows[0].id, "a");
  assert.equal(rows[0].score, -125);
  rows = rank(seats, a, { a: [p("b", 2)], b: [p("a", 1)] }, ["a", "b"]);
  assert.equal(rows[0].id, "b");
  rows = rank(seats, a, { a: [p("b", 1)], b: [p("a", 1)] }, ["b", "a"]);
  assert.equal(rows[0].id, "b");
  seats[1].forfeited = true;
  assert.equal(
    rank(seats, a, { a: [p("b", 2)], b: [p("a", 1)] }, ["b", "a"])[0].id,
    "a",
  );
});
test("agent games catch up without clients, and choices depend only on the projected evidence", () => {
  for (const size of [3, 4, 5]) {
    const r = make(size, "clubs", true);
    r.seats[0].agent = "IQ-01";
    const g = r.game!,
      v = view(r, r.seats[1].id, start).match!,
      action = decisions(v, r.seats, r.seats[1].agent!, "clue");
    assert.ok(v.own!.options.some((c) => c.id === action[0].clue));
    const restored = JSON.parse(JSON.stringify(r));
    tick(restored, start + 300000);
    assert.ok(restored.game.result.winner);
    assert.equal(
      restored.game.result.standings.filter(
        (s: { eligible: boolean }) => s.eligible,
      ).length,
      size,
    );
    assert.equal(r.game!.id, g.id);
    assert.notEqual(make(size).game!.commitment, g.commitment);
  }
});
test("eligibility, commitments and verified close gate", () => {
  const r = make(),
    g = r.game!;
  assert.equal(marketsFor(r, g.cards, 5).length, 1);
  assert.equal(marketsFor(make(2), [], 5).length, 0);
  const mixed = make(3, "clubs", true);
  assert.equal(marketsFor(mixed, [], 5).length, 0);
  r.status = "lobby";
  r.mode = "arena";
  assert.equal(marketsFor(r, g.cards, 1).length, 0);
  r.seats = [];
  while (r.seats.length < r.size) addAgent(r);
  begin(r, start, true, 3);
  const m = r.game!;
  assert.equal(m.mapping.length, 4);
  assert.equal(m.mapping[1].outcomes.length, 15);
  assert.equal(r.status, "preparing");
  r.status = "playing";
  tick(r, start + 300001);
  assert.equal(m.result, null);
  assert.equal(view(r, null, start + 300001, true).match!.result, null);
  const sum = () =>
    digest(
      commitmentBody(
        m.id,
        m.poolDigest,
        r.seats.map((s) => s.id),
        m.assignments,
        m.order,
        m.mapping,
        m.salt,
      ),
    );
  assert.equal(sum(), m.commitment);
  const saved = m.salt;
  m.salt += "x";
  m.chainClosed = true;
  assert.throws(() => finish(r));
  m.salt = saved;
  assert.ok(finish(r));
});
