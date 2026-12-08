import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import assert from "node:assert/strict";
import { createClient } from "@libsql/client";
import { schedule } from "../src/live/scheduler.ts";
import { database } from "../src/live/db.ts";

if (process.argv[2] === "--tick") {
  await schedule(Number(process.argv[3]));
  (await database()).close();
} else {
  const env = {
    ...process.env,
    INFER_DATABASE_URL: "file:.infer-iq/recovery-" + randomUUID() + ".db",
    INFER_ARENA: "on",
    INFER_MARKETS: "0",
    INFER_ACTIVE_BATTLES: "2",
    INFER_BUILDER_KEYFILE: "",
  };
  const tick = (at) =>
    promisify(execFile)(
      process.execPath,
      [process.argv[1], "--tick", String(at)],
      { env },
    );
  const t = Date.now();
  await tick(t);
  const db = createClient({ url: env.INFER_DATABASE_URL });
  const rooms = async () =>
    (
      await db.execute(
        "SELECT code,status, json_extract(body,'$.game.commitment') commitment FROM rooms ORDER BY rowid",
      )
    ).rows;
  const [first] = await rooms();
  await Promise.all([tick(t + 1000), tick(t + 1000)]);
  assert.equal((await rooms()).length, 2);
  await tick(t + 300001);
  assert.equal((await rooms())[0].status, "results");
  await tick(t + 359999);
  assert.equal((await rooms()).length, 2);
  await Promise.all([tick(t + 360002), tick(t + 360002)]);
  const after = await rooms();
  assert.equal(after.length, 4);
  assert.equal(after[2].status, "playing");
  assert.equal(after[3].status, "playing");
  assert.notEqual(first.commitment, after[2].commitment);
  assert.equal(new Set(after.map((r) => r.commitment)).size, 4);
  const formats = (
    await db.execute(
      "SELECT json_extract(body,'$.size') size FROM rooms ORDER BY rowid",
    )
  ).rows.map((r) => r.size);
  assert.deepEqual(formats, [2, 3, 4, 5]);
  assert.equal(
    (await db.execute("SELECT COUNT(*) n FROM reports")).rows[0].n,
    2,
  );
  assert.equal(
    (await db.execute("SELECT COUNT(*) n FROM markets")).rows[0].n,
    0,
  );
  db.close();
  const existing = await database();
  const records = (
    await existing.execute(
      "SELECT id,room,ended,json_extract(public,'$.match.start') start,json_extract(public,'$.match.end') finish,json_array_length(public,'$.seats') seats FROM reports WHERE mode='exhibition' ORDER BY ended",
    )
  ).rows;
  const gaps = records
    .slice(1)
    .map((row, i) => ({
      previous: records[i].id,
      next: row.id,
      gapMs: Number(row.start) - Number(records[i].ended),
      seats: row.seats,
    }))
    .filter((v) => v.gapMs >= 60000 && v.gapMs < 70000);
  const report = {
    checkedAt: new Date().toISOString(),
    controlledRecovery: {
      separateProcesses: true,
      overlappingTicks: true,
      completedReports: 2,
      roomsAfterCooldown: 4,
      formats,
      fundedJobs: 0,
    },
    persistedExhibitions: records.length,
    realIntervalsWithin70Seconds: gaps.length,
    examples: gaps.slice(-4),
  };
  await writeFile(
    "docs/review/format-scheduling.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  existing.close();
  console.log(JSON.stringify(report));
}
