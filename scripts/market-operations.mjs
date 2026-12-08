import { database, write } from "../src/live/db.ts";
import { admissionsPaused } from "../src/markets/operations.ts";

const action = process.argv[2] ?? "status";
if (!["pause", "resume", "status", "release"].includes(action))
  throw Error("Use market:ops with status, pause, resume or release MATCH.");
if (!process.env.INFER_DATABASE_URL && !process.env.TURSO_DATABASE_URL)
  throw Error(
    "Set the intended INFER_DATABASE_URL or TURSO_DATABASE_URL before operating the worker.",
  );
const db = await database();
if (action === "release") {
  const match = process.argv[3];
  if (!match) throw Error("Supply the reconciled match ID.");
  await write(async (tx) => {
    const key = "market-hold/" + match;
    const row = (
      await tx.execute({
        sql: "SELECT value FROM operations WHERE key=?",
        args: [key],
      })
    ).rows[0];
    if (!row) throw Error("No bounded-attempt hold exists for this match.");
    const hold = JSON.parse(String(row.value));
    if (!hold.counter.startsWith("attempt/" + match + "/"))
      throw Error("Unexpected hold key.");
    await tx.execute({
      sql: "INSERT INTO operations VALUES(?,?)",
      args: ["market-release/" + match + "/" + Date.now(), String(row.value)],
    });
    await tx.execute({
      sql: "DELETE FROM operations WHERE key IN (?,?)",
      args: [key, hold.counter],
    });
  });
}
if (action === "pause" || action === "resume")
  await write((tx) =>
    tx.execute({
      sql: "INSERT OR REPLACE INTO operations VALUES('market-admissions',?)",
      args: [action === "pause" ? "paused" : "enabled"],
    }),
  );
const pulse = (
  await db.execute("SELECT value FROM operations WHERE key='heartbeat'")
).rows[0];
const jobs = (
  await db.execute(
    "SELECT code, state, json_extract(body,'$.end') deadline FROM markets WHERE state NOT IN ('CLAIMABLE','CANCELLED','FAILED') ORDER BY deadline",
  )
).rows;
const holds = (
  await db.execute(
    "SELECT code,json_extract(body,'$.marketStatus') reason FROM rooms WHERE json_extract(body,'$.marketStatus') LIKE '%reconciliation%'",
  )
).rows;
console.log(
  JSON.stringify(
    {
      admissions: (await admissionsPaused(db)) ? "paused" : "enabled",
      heartbeatUTC: pulse ? new Date(Number(pulse.value)).toISOString() : null,
      jobs,
      holds,
    },
    null,
    2,
  ),
);
db.close();
