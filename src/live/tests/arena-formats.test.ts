import assert from "node:assert/strict";
import test from "node:test";
import { agents } from "../profiles.ts";
import {
  begin,
  commitmentBody,
  digest,
  makeRoom,
  makeSeat,
  tick,
  view,
} from "../engine.ts";
import { ARENA_SIZES } from "../formats.ts";
import type { Pool } from "../types.ts";
import { checkReservedFunding, requiredBudget } from "../../markets/budget.ts";
import { verifyGroupMapping, winningLeg } from "../../markets/settlement.ts";
import { schedule } from "../scheduler.ts";
import { database } from "../db.ts";
import { discover, marketSummary } from "../discover.ts";
import type { Group } from "../../markets/model.ts";

test("spectator prices and group links are bound to their originating match", async () => {
  const db = await database();
  for (const [match, price] of [
    ["sample-a", 0.2],
    ["sample-b", 0.7],
  ] as const) {
    const body = {
      match,
      code: match,
      phase: "CLAIMABLE",
      sigs: {},
      end: 1,
      groups: [
        {
          id: "winner",
          target: null,
          legs: [
            { address: "same-test-address", key: "agent", label: "Competitor" },
          ],
        },
      ],
    };
    await db.execute({
      sql: "INSERT INTO markets VALUES(?,?,?,?,?)",
      args: [match, match, "CLAIMABLE", JSON.stringify(body), 0],
    });
    await db.execute({
      sql: "INSERT INTO observations VALUES(?,?,?,?,?)",
      args: [match, "same-test-address", 1, price, 1],
    });
  }
  assert.equal((await marketSummary("sample-a"))!.prices[0].price, 0.2);
  assert.equal((await marketSummary("sample-b"))!.prices[0].price, 0.7);
  assert.equal(await marketSummary("absent"), null);
});

const start = 1810000000000;
process.env.INFER_DATABASE_URL = "file::memory:?cache=shared";
function battle(n: number, pool: Pool, code: string) {
  const roster = agents
    .slice(0, n)
    .map((a) => makeSeat("bot-" + a.id, a.name, a.id));
  const room = makeRoom(code, roster[0], n, pool);
  room.seats = roster;
  room.mode = "arena";
  begin(room, start, true, n);
  return room;
}
for (const pool of ["players", "clubs"] as const)
  for (const size of ARENA_SIZES) {
    test(`${size}-agent ${pool} battle binds every leg and seals candidate facts until verified close`, () => {
      const r = battle(size, pool, "A"),
        g = r.game!;
      assert.equal(new Set(Object.values(g.assignments)).size, size);
      assert.equal(new Set(g.cards.map((c) => c.id)).size, size * 5);
      assert.deepEqual(
        g.mapping[0].outcomes,
        r.seats.map((s) => s.id),
      );
      assert.deepEqual(
        g.mapping.slice(1).map((m) => m.target),
        r.seats.map((s) => s.id),
      );
      for (const m of g.mapping.slice(1))
        assert.deepEqual(
          m.outcomes,
          g.cards.map((c) => c.id),
        );
      const sealed = () => {
        const watch = JSON.parse(JSON.stringify(view(r, null, start, true)));
        assert.equal(watch.match.own, undefined);
        assert.equal(watch.match.result, null);
        assert.ok(
          watch.match.cards.every(
            (c: object) => Object.keys(c).sort().join(",") === "id,name",
          ),
        );
        assert.doesNotMatch(
          JSON.stringify(watch),
          /"(source|facts|assignments|salt|month)":/,
        );
        assert.equal(view(r, "visitor", start).match, null);
      };
      sealed();
      r.status = "playing";
      for (const s of r.seats) {
        const m = view(r, s.id, start).match!;
        assert.equal(m.own!.identity.id, g.assignments[s.id]);
        assert.deepEqual(
          m.cards,
          g.cards.map(({ id, name }) => ({ id, name })),
        );
      }
      tick(r, start + 300001);
      sealed();
      g.chainClosed = true;
      tick(r, start + 300002);
      const receipt = view(r, null, start + 300002, true).match!,
        result = receipt.result!;
      assert.equal(digest(receipt.cards), result.poolDigest);
      assert.equal(
        digest(
          commitmentBody(
            g.id,
            result.poolDigest,
            r.seats.map((s) => s.id),
            result.assignments,
            result.order,
            result.mapping,
            result.salt,
          ),
        ),
        g.commitment,
      );
      for (const m of g.mapping)
        assert.equal(
          m.outcomes[winningLeg(m, result)],
          m.target ? g.assignments[m.target] : result.winner,
        );
    });
  }
test("simultaneous matches with identical rosters have isolated commitments, histories and settlement mappings", () => {
  const a = battle(2, "players", "A"),
    b = battle(2, "clubs", "B");
  assert.notEqual(a.game!.id, b.game!.id);
  assert.notEqual(a.game!.commitment, b.game!.commitment);
  const before = JSON.stringify(b);
  a.status = "playing";
  tick(a, start + 20000);
  assert.ok(a.game!.history.length);
  assert.equal(JSON.stringify(b), before);
  const groups = a.game!.mapping.map((m) => ({
    ...m,
    legs: m.outcomes.map((key) => ({ key })),
  })) as Group[];
  verifyGroupMapping(a.game!.mapping, groups);
  assert.throws(() => verifyGroupMapping(b.game!.mapping, groups));
  assert.throws(() =>
    verifyGroupMapping(
      a.game!.mapping,
      groups.map((g) => ({ ...g, target: null })),
    ),
  );
});
test("market budgets include headers, rent, memo, settlement fees and earlier concurrent reservations", () => {
  const estimate = requiredBudget(
    {
      group: 10,
      groupDebits: [10, 20],
      leg: 30,
      fee: 2,
      seed: 10,
      balance: 1000,
      slot: 1,
    },
    2,
    12,
  );
  assert.equal(estimate.total, 420);
  assert.equal(estimate.mockUSDC, 120);
  const existing = [{ lamports: 100, usdcRaw: "10000000" }],
    next = { lamports: 420, usdcRaw: "120000000" };
  checkReservedFunding(
    { sol: 0.00000052, usdcRaw: "130000000" },
    next,
    existing,
  );
  assert.throws(() =>
    checkReservedFunding(
      { sol: 0.000000519, usdcRaw: "130000000" },
      next,
      existing,
    ),
  );
  assert.throws(() =>
    checkReservedFunding(
      { sol: 0.00000052, usdcRaw: "129999999" },
      next,
      existing,
    ),
  );
});
test("scheduler rotates all formats and combinations while holding funded concurrency before any RPC submission", async () => {
  Object.assign(process.env, {
    INFER_ARENA: "on",
    INFER_ACTIVE_BATTLES: "4",
    INFER_ACTIVE_FUNDED: "1",
    INFER_MARKETS: "1",
    INFER_MAX_LEGS: "18",
    INFER_DAILY_MARKETS: "1",
    INFER_IDENTITY_GROUPS: "1",
    INFER_ARENA_SIZE: "",
  });
  await Promise.all([schedule(start), schedule(start)]);
  const db = await database();
  const discovered = await discover();
  assert.equal(discovered.rooms.length, 4);
  assert.deepEqual(
    discovered.rooms
      .filter((r) => r.status === "preparing")
      .map((r) => r.seats.length),
    [2],
  );
  assert.ok(
    discovered.rooms
      .filter((r) => r.seats.length >= 4)
      .every((r) => r.marketNote?.includes("leg budget")),
  );
  for (const n of ARENA_SIZES)
    assert.equal((await discover(n)).rooms.length, 1);
  const seen = new Set<string>();
  for (let i = 0; i < 10; i++) {
    await schedule(start + i * 360001);
    const rooms = (await discover(3)).rooms;
    assert.equal(rooms.length, 1);
    seen.add(
      rooms[0].seats
        .map((s) => s.agent)
        .sort()
        .join("/"),
    );
  }
  assert.equal(seen.size, 10);
  assert.equal(
    (
      await db.execute(
        "SELECT COUNT(*) n FROM markets WHERE state<>'CLAIMABLE'",
      )
    ).rows[0].n,
    0,
  );
  assert.equal(
    (await db.execute("SELECT COUNT(*) n FROM rooms WHERE status='preparing'"))
      .rows[0].n,
    1,
  );
});
