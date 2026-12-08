import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { guest } from "../accounts.ts";
import { command, snapshot } from "../service.ts";
process.env.INFER_DATABASE_URL = "file::memory:?cache=shared";
test("one player's private update leaves the other player's command version valid", async () => {
  const [a, b] = await Promise.all([guest("qa"), guest("qa")]);
  const now = Date.now();
  const r = await command(
    a.id,
    randomUUID(),
    null,
    { type: "create", pool: "players", size: 2 },
    now,
  );
  const joined = await command(
    b.id,
    randomUUID(),
    r.code,
    { type: "join", name: "Second" },
    now,
  );
  const ready = await command(
    b.id,
    randomUUID(),
    r.code,
    { type: "ready", version: joined.version, ready: true },
    now,
  );
  const start = await command(
    a.id,
    randomUUID(),
    r.code,
    { type: "start", version: ready.version },
    now,
  );
  const other = await snapshot(r.code, b.id);
  assert.ok("match" in other && other.match?.own);
  const body = {
    match: start.match!.id,
    round: 1,
    info: 0,
    confidence: 50,
    confirm: true,
    version: start.version,
    type: "lock",
  };
  await command(
    a.id,
    randomUUID(),
    r.code,
    { ...body, target: b.id, card: other.match.own.card },
    now + 20,
  );
  const poll = await snapshot(r.code, b.id, false, start.version);
  assert.ok("unchanged" in poll);
  const locked = await command(
    b.id,
    randomUUID(),
    r.code,
    { ...body, target: a.id, card: start.match!.own!.card },
    now + 50,
  );
  assert.ok(locked.match!.own!.predictions[0].locked);
});
