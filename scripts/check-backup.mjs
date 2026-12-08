import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rmdir, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { DatabaseSync, backup } from "node:sqlite";

const url = process.env.INFER_DATABASE_URL || "file:.infer-iq/rooms.db";
assert(url.startsWith("file:"), "This rehearsal requires a local SQLite file.");
const scratchRoot = resolve(".infer-iq");
await mkdir(scratchRoot, { recursive: true, mode: 0o700 });
const folder = await mkdtemp(join(scratchRoot, "backup-check-"));
const snapshot = join(folder, "backup.db"),
  restored = join(folder, "restored.db");

function fingerprints(db) {
  const result = {};
  for (const { name } of db
    .prepare(
      "SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all()) {
    const hash = createHash("sha256");
    const table = '"' + name.replaceAll('"', '""') + '"';
    const statement = db.prepare("SELECT * FROM " + table + " ORDER BY rowid");
    statement.setReadBigInts(true);
    for (const row of statement.iterate())
      hash
        .update(
          JSON.stringify(row, (_, value) =>
            typeof value === "bigint" ? { integer: String(value) } : value,
          ),
        )
        .update("\n");
    result[name] = hash.digest("hex");
  }
  return result;
}

let expected, result;
try {
  const source = new DatabaseSync(resolve(url.slice(5)), { readOnly: true });
  try {
    source.exec("BEGIN");
    expected = fingerprints(source);
    await backup(source, snapshot);
  } finally {
    source.close();
  }
  const copy = new DatabaseSync(snapshot, { readOnly: true });
  try {
    await backup(copy, restored);
  } finally {
    copy.close();
  }
  const db = new DatabaseSync(restored, { readOnly: true });
  try {
    assert.equal(
      db.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok",
    );
    assert.deepEqual(fingerprints(db), expected);
    result = {
      checkedAt: new Date().toISOString(),
      source: "local SQLite WAL",
      readOnlySource: true,
      integrityCheck: "ok",
      allTableRowsMatched: true,
      tables: Object.keys(expected),
    };
  } finally {
    db.close();
  }
} finally {
  // Only discard the two databases this run created and their SQLite sidecars.
  for (const file of [snapshot, restored])
    for (const suffix of ["", "-wal", "-shm", "-journal"]) {
      try {
        await unlink(file + suffix);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
  await rmdir(folder);
}
await writeFile(
  "docs/review/local-backup.json",
  JSON.stringify(result, null, 2) + "\n",
);
console.log(JSON.stringify(result));
