import assert from "node:assert/strict";
import test from "node:test";
import { database } from "../db.ts";
import { schedule } from "../scheduler.ts";
import { discover } from "../discover.ts";
import { affordableFormats } from "../../markets/scheduler-funding.ts";
process.env.INFER_DATABASE_URL = "file::memory:?cache=shared";
test("automatic scheduling keeps all divisions playing and allocates both market types only to affordable divisions", async () => {
  Object.assign(process.env, {
    INFER_MARKETS: "1",
    INFER_LOCAL_REVIEW: "0",
    INFER_ACTIVE_BATTLES: "4",
    INFER_ACTIVE_FUNDED: "2",
    INFER_DAILY_MARKETS: "3",
    INFER_MAX_LEGS: "30",
    INFER_ARENA_SIZE: "",
    INFER_IDENTITY_GROUPS: "1",
    INFER_BUILDER_KEYFILE: "",
  });
  const now = Date.UTC(2026, 11, 7, 18),
    db = await database();
  assert.deepEqual(await affordableFormats(now), []);
  await schedule(now, []);
  assert.equal(
    (await discover()).rooms.filter((r) => r.status === "preparing").length,
    0,
  );
  await schedule(now + 360001, [3, 5]);
  await schedule(now + 422000, [3, 5]);
  const funded = (await discover()).rooms.filter(
    (r) => r.status === "preparing",
  );
  assert.deepEqual(funded.map((r) => r.seats.length).sort(), [3, 5]);
  for (const room of funded) {
    const row = (
      await db.execute({
        sql: "SELECT json_extract(body,'$.game.mapping') mapping FROM rooms WHERE code=?",
        args: [room.code],
      })
    ).rows[0];
    const groups = JSON.parse(String(row.mapping));
    assert.deepEqual(
      groups.map((m: { outcomes: string[] }) => m.outcomes.length),
      [room.seats.length, room.seats.length * 5],
    );
  }
  assert.equal(
    (await db.execute("SELECT COUNT(*) n FROM markets")).rows[0].n,
    0,
  );
});
