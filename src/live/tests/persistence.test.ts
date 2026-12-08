import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { guest, account, balance } from "../accounts.ts";
import { database, write } from "../db.ts";
import { command, readRoom, advance } from "../service.ts";
import { rawUnits } from "../../markets/model.ts";
process.env.INFER_DATABASE_URL = "file::memory:?cache=shared";
after(async () => {
  (await database()).close();
});
test("shared room command race, replay and invalid match refund are atomic", async () => {
  const [a, b, c] = await Promise.all([guest("qa"), guest("qa"), guest("qa")]),
    at = Date.now(),
    key = randomUUID();
  const args = { type: "create", pool: "clubs", size: 2, name: "A" };
  const first = await command(a.id, key, null, args, at);
  assert.equal((await command(a.id, key, null, args, at)).code, first.code);
  const joins = await Promise.allSettled(
    [b, c].map((u, i) =>
      command(
        u.id,
        randomUUID(),
        first.code,
        { type: "join", name: "Guest" + i },
        at,
      ),
    ),
  );
  assert.equal(joins.filter((x) => x.status === "fulfilled").length, 1);
  const row = await readRoom(await database(), first.code),
    other = row.seats[1].id;
  const ready = await command(
    other,
    randomUUID(),
    row.code,
    { type: "ready", ready: true, version: row.version },
    at,
  );
  await assert.rejects(
    command(
      other,
      randomUUID(),
      row.code,
      { type: "start", version: ready.version },
      at,
    ),
  );
  const id = randomUUID(),
    start = { type: "start", version: ready.version };
  await Promise.all([
    command(a.id, id, row.code, start, at),
    command(a.id, id, row.code, start, at),
  ]);
  assert.equal((await account(a.id)).credits, 99500);
  assert.equal((await account(other)).credits, 99500);
  for (let i = 0; i < 2; i++)
    await write(async (tx) =>
      advance(tx, await readRoom(tx, row.code), at + 300001),
    );
  assert.equal((await account(a.id)).credits, 100000);
  assert.equal((await account(other)).credits, 100000);
  assert.equal(await balance(await database(), "practice-fees"), 0);
});
test("valid two-player practice pays 950 subunits once", async () => {
  const a = await guest("qa");
  const at = Date.now();
  let r = await command(
    a.id,
    randomUUID(),
    null,
    { type: "create", pool: "players", size: 2, name: "A", solo: true },
    at,
  );
  r = await command(
    a.id,
    randomUUID(),
    r.code,
    { type: "start", version: r.version },
    at,
  );
  const game = (await readRoom(await database(), r.code)).game!,
    target = r.seats[1].id;
  await command(
    a.id,
    randomUUID(),
    r.code,
    {
      type: "lock",
      confirm: true,
      version: r.version,
      round: 1,
      match: game.id,
      info: 0,
      target,
      card: game.assignments[target],
      confidence: 100,
    },
    at + 10,
  );
  for (let i = 0; i < 2; i++)
    await write(async (tx) =>
      advance(tx, await readRoom(tx, r.code), at + 300001),
    );
  assert.equal((await account(a.id)).credits, 100450);
  assert.equal(await balance(await database(), "practice-fees"), 50);
});
test("six decimal exact units and configured funding boundaries", () => {
  assert.equal(rawUnits("0.000001"), 1);
  assert.equal(rawUnits("10.01"), 10010000);
  for (const x of ["0", "-1", "1e2", "1.0000001", "NaN"])
    assert.throws(() => rawUnits(x));
});
