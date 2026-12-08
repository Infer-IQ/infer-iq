import { presentRoom } from "./public-clues.ts";
import { randomBytes } from "node:crypto";
import { rate, rating } from "openskill";
import { database, limit, write, type Database } from "./db.ts";
import { balance, hash, journal } from "./accounts.ts";
import {
  addAgent,
  begin,
  refreshPendingOffers,
  makeRoom,
  makeSeat,
  playerAction,
  tick,
  view,
  visibleVersion,
  type LiveRoom,
} from "./engine.ts";
import { requireRule, type Action, type Pool } from "./types.ts";
export const newCode = () => randomBytes(5).toString("hex").toUpperCase();
export async function readRoom(db: Database, code: string) {
  const row = (
    await db.execute({
      sql: "SELECT body FROM rooms WHERE code=?",
      args: [code],
    })
  ).rows[0];
  requireRule(row, "Room not found. Check the invitation code.", 404);
  const room = JSON.parse(String(row.body)) as LiveRoom;
  refreshPendingOffers(room);
  return room;
}
export async function save(
  db: Database,
  r: LiveRoom,
  at: number,
  privateActors?: string[],
) {
  r.publicVersion ??= r.version;
  r.version++;
  if (privateActors) {
    r.privateVersions ??= {};
    for (const id of privateActors) r.privateVersions[id] = r.version;
  } else r.publicVersion = r.version;
  await db.execute({
    sql: "INSERT INTO rooms VALUES(?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET status=excluded.status,version=excluded.version,body=excluded.body,updated=excluded.updated",
    args: [r.code, r.mode, r.status, r.version, JSON.stringify(r), at],
  });
}
export async function reserve(db: Database, r: LiveRoom) {
  if (r.mode !== "practice") return;
  for (const seat of r.seats) {
    const key = r.game!.id + "/" + seat.id,
      owner = seat.agent ? "practice/" + key : seat.id;
    if (seat.agent)
      await journal(db, key + "/supply", owner, 500, "Practice bot allocation");
    requireRule(
      (await balance(db, owner)) >= 500,
      "A participant needs more Practice IQ Credits.",
    );
    await journal(db, key + "/entry", owner, -500, "Practice entry");
  }
}
export async function refund(db: Database, r: LiveRoom) {
  if (r.mode !== "practice") return;
  for (const s of r.seats) {
    const key = r.game!.id + "/" + s.id;
    await journal(
      db,
      key + "/refund",
      s.agent ? "practice/" + key : s.id,
      500,
      "Returned entry",
    );
  }
}
export async function record(db: Database, r: LiveRoom, at: number) {
  const g = r.game,
    z = g?.result;
  if (!g || !z) return;
  const recordMode = r.engineering
    ? "engineering"
    : r.mode === "arena" && !g.mapping.length
      ? "exhibition"
      : r.mode;
  const insert = await db.execute({
    sql: "INSERT OR IGNORE INTO reports VALUES(?,?,?,?,?)",
    args: [
      g.id,
      r.code,
      recordMode,
      at,
      JSON.stringify(view(r, null, at, true)),
    ],
  });
  if (!insert.rowsAffected) return;
  if (r.mode === "practice") {
    if (!z.winner) await refund(db, r);
    else {
      const pot = r.seats.length * 500,
        fee = pot / 20,
        key = g.id + "/" + z.winner;
      await journal(
        db,
        key + "/award",
        r.seats.find((s) => s.id === z.winner)?.agent
          ? "practice/" + key
          : z.winner,
        pot - fee,
        "Winner reward",
      );
      await journal(db, g.id + "/fee", "practice-fees", fee, "Simulated fee");
    }
  }
  for (const row of z.standings) {
    const seat = r.seats.find((s) => s.id === row.id)!;
    const predictions = (g.predictions[seat.id] || []).filter((p) => p.locked),
      early = predictions.filter((p) => p.round < 5);
    const byConfidence = predictions.map((p) => [
      p.confidence,
      p.card === g.assignments[p.target],
    ]);
    await db.execute({
      sql: "INSERT INTO performances VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      args: [
        g.id,
        seat.agent ?? seat.id,
        seat.name,
        r.mode === "practice" && seat.agent ? "practice-bot" : recordMode,
        r.pool,
        row.score,
        row.place,
        row.correct,
        predictions.length,
        Number(row.id === z.winner),
        Number(row.eligible),
        early.filter((p) => p.card === g.assignments[p.target]).length,
        early.length,
        JSON.stringify(byConfidence),
      ],
    });
  }
  if (recordMode === "arena" && z.winner) {
    const players = z.standings.map(
      (s) => r.seats.find((seat) => seat.id === s.id)!.agent!,
    );
    const prior = await Promise.all(
      players.map(async (id) => {
        const row = (
          await db.execute({
            sql: "SELECT mu,sigma FROM ratings WHERE actor=?",
            args: [id],
          })
        ).rows[0];
        return [
          row
            ? rating({ mu: Number(row.mu), sigma: Number(row.sigma) })
            : rating(),
        ];
      }),
    );
    for (const [i, [next]] of rate(prior).entries())
      await db.execute({
        sql: "INSERT OR REPLACE INTO ratings VALUES(?,?,?)",
        args: [players[i], next.mu, next.sigma],
      });
  }
}
export async function advance(db: Database, r: LiveRoom, now: number) {
  const state = [r.status, r.game?.round, r.game?.info, r.game?.finished].join(
    "/",
  );
  if (tick(r, now)) {
    const changed =
      state !==
      [r.status, r.game?.round, r.game?.info, r.game?.finished].join("/");
    await save(
      db,
      r,
      now,
      changed ? undefined : r.seats.filter((s) => s.agent).map((s) => s.id),
    );
    await record(db, r, now);
  }
}
export async function command(
  id: string,
  key: string,
  c: string | null,
  a: Action,
  now = Date.now(),
) {
  requireRule(
    typeof key === "string" && /^[a-zA-Z0-9-]{12,80}$/.test(key),
    "Action identifier required.",
  );
  return write(async (db) => {
    const fingerprint = hash(JSON.stringify([c, a]));
    const seen = (
      await db.execute({
        sql: "SELECT room,hash FROM commands WHERE actor=? AND key=?",
        args: [id, key],
      })
    ).rows[0];
    if (seen) {
      requireRule(
        seen.hash === fingerprint,
        "That action identifier already exists.",
        409,
      );
      return presentRoom(view(await readRoom(db, String(seen.room)), id, now));
    }
    await limit(db, "commands/" + id, 100, 60000);
    let r: LiveRoom;
    let privateActors: string[] | undefined;
    if (!c) {
      requireRule(a.type === "create", "Unknown action.");
      await limit(db, "rooms/" + id, 12, 3600000);
      r = makeRoom(
        newCode(),
        makeSeat(id, String(a.name || "Guest")),
        Number(a.size),
        a.pool as Pool,
      );
      if (a.solo === true) while (r.seats.length < r.size) addAgent(r);
    } else {
      r = await readRoom(db, c);
      await advance(db, r, now);
      const seat = r.seats.find((s) => s.id === id);
      if (a.type === "join") {
        requireRule(
          r.mode === "practice" && r.status === "lobby",
          "Room has already started.",
          409,
        );
        if (!seat) {
          requireRule(r.seats.length < r.size, "Room is full.", 409);
          r.seats.push(makeSeat(id, String(a.name || "Guest")));
        }
      } else {
        requireRule(seat && !seat.agent, "Room membership required.", 403);
        requireRule(
          a.version === visibleVersion(r, id),
          "The room changed. Review it and try again.",
          409,
        );
        if (a.type === "ready") {
          requireRule(
            r.status === "lobby" && typeof a.ready === "boolean",
            "Ready state unavailable.",
          );
          seat.ready = a.ready;
        } else if (a.type === "cancel-preparation") {
          requireRule(
            id === r.host && r.status === "preparing" && r.game,
            "Only the host can cancel a pending request.",
            403,
          );
          const started = await db.execute({
            sql: "SELECT match FROM markets WHERE match=?",
            args: [r.game.id],
          });
          requireRule(
            !started.rows.length,
            "Market initialization has begun.",
            409,
          );
          await refund(db, r);
          r.game = null;
          r.status = "lobby";
          r.marketStatus = null;
          r.marketRequested = false;
        } else if (["bot", "start", "rematch"].includes(a.type)) {
          requireRule(id === r.host, "Host control.", 403);
          if (a.type === "bot") addAgent(r);
          if (a.type === "start") {
            requireRule(
              a.markets !== true || process.env.INFER_MARKETS === "1",
              "Devnet market scheduling is offline.",
              503,
            );
            r.marketRequested = a.markets === true;
            begin(r, now, r.marketRequested);
            await reserve(db, r);
          }
          if (a.type === "rematch") {
            requireRule(
              r.status === "results" &&
                r.game?.result &&
                (!r.game.mapping.length ||
                  ["CLAIMABLE", "CANCELLED"].includes(r.marketStatus ?? "")),
              "Wait for settlement before starting a rematch.",
              409,
            );
            r.game = null;
            r.status = "lobby";
            r.marketStatus = null;
            r.marketRequested = false;
            for (const s of r.seats) {
              s.forfeited = false;
              s.ready = !!s.agent || s.id === id;
            }
          }
        } else if (a.type === "leave") {
          if (r.status === "lobby") {
            r.seats = r.seats.filter((s) => s.id !== id);
            if (id === r.host) {
              r.host = r.seats.find((s) => !s.agent)?.id ?? "";
              if (!r.host) r.status = "results";
            }
          } else if (r.status === "playing" || r.status === "preparing") {
            seat.forfeited = true;
          }
        } else {
          const info = r.game?.info;
          playerAction(r, id, a, now);
          if (info === r.game?.info) privateActors = [id];
        }
      }
    }
    await save(db, r, now, privateActors);
    await db.execute({
      sql: "INSERT INTO commands VALUES(?,?,?,?)",
      args: [id, key, fingerprint, r.code],
    });
    return presentRoom(view(r, id, now));
  });
}
export async function snapshot(
  code: string,
  id: string | null,
  spectator = false,
  since = -1,
) {
  const db = await database(),
    now = Date.now();
  let r = await readRoom(db, code);
  requireRule(
    !spectator || r.mode === "arena" || !!r.game?.mapping.length,
    "Private practice room.",
    403,
  );
  if (r.status === "playing" && r.game) {
    // A pure in-memory probe avoids a database write lock between scheduled events.
    if (tick(r, now))
      r = await write(async (tx) => {
        const current = await readRoom(tx, code);
        await advance(tx, current, Date.now());
        return current;
      });
  }
  const version = visibleVersion(r, spectator ? null : id);
  if (since === version) return { unchanged: true, now: Date.now(), version };
  return presentRoom(view(r, id, Date.now(), spectator));
}
