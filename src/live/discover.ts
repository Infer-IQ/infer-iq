import { presentRoom } from "./public-clues.ts";
import { database } from "./db.ts";
import { requireRule, type RoomView } from "./types.ts";
import { tradingFrom, type MarketJob } from "../markets/model.ts";
import type { ArenaSize } from "./formats.ts";
import { fundedGroup } from "../markets/navigation.ts";
export async function discover(size?: ArenaSize) {
  const db = await database();
  const [rooms, history, markets, ranks, ops] = await Promise.all([
    db.execute({
      sql: `SELECT r.code,r.mode,r.status,json_extract(r.body,'$.pool') pool,json_extract(r.body,'$.seats') seats,
        json_extract(r.body,'$.game.id') match_id,json_extract(r.body,'$.game.start') start,json_extract(r.body,'$.game.round') round,
        json_extract(r.body,'$.marketStatus') marketStatus,json_extract(r.body,'$.marketNote') note,m.state,
        json_extract(m.body,'$.end') deadline,json_extract(m.body,'$.openedAt') opened FROM rooms r LEFT JOIN markets m ON m.match=json_extract(r.body,'$.game.id')
        WHERE (r.mode='arena' OR json_array_length(r.body,'$.game.mapping')>0) AND r.status IN ('playing','preparing')
        AND (? IS NULL OR json_extract(r.body,'$.size')=?) ORDER BY r.updated DESC LIMIT 20`,
      args: [size ?? null, size ?? null],
    }),
    db.execute({
      sql: `SELECT h.id,h.room,h.ended,h.mode,json_extract(h.public,'$.seats') seats,
        json_extract(h.public,'$.match.result.winner') winner,m.state FROM reports h LEFT JOIN markets m ON m.match=h.id
        WHERE (h.mode IN ('arena','exhibition','engineering') OR json_array_length(h.public,'$.match.result.mapping')>0)
        AND (? IS NULL OR json_array_length(h.public,'$.seats')=?) ORDER BY h.ended DESC LIMIT 15`,
      args: [size ?? null, size ?? null],
    }),
    db.execute({
      sql: `SELECT m.body,COALESCE(json_extract(h.public,'$.seats'),json_extract(r.body,'$.seats'),'[]') seats
      FROM markets m LEFT JOIN reports h ON h.id=m.match LEFT JOIN rooms r ON r.code=m.code AND json_extract(r.body,'$.game.id')=m.match
      WHERE (? IS NULL OR json_array_length(COALESCE(json_extract(h.public,'$.seats'),json_extract(r.body,'$.seats'),'[]'))=?)
      ORDER BY CASE WHEN m.state IN ('OPEN','LIVE') THEN 0 WHEN m.state IN ('CLAIMABLE','CANCELLED','FAILED') THEN 2 ELSE 1 END,m.updated DESC LIMIT 32`,
      args: [size ?? null, size ?? null],
    }),
    db.execute(
      "SELECT p.actor,p.name,COUNT(*) games,SUM(win) wins,ROUND(AVG(place),2) avgPlace,ROUND(AVG(score),1) avgScore,SUM(correct) correct,SUM(predictions) predictions,ROUND(r.mu-3*r.sigma,2) rating FROM performances p LEFT JOIN ratings r ON r.actor=p.actor WHERE mode='arena' GROUP BY p.actor ORDER BY rating DESC",
    ),
    db.execute(
      "SELECT key,value FROM operations WHERE key IN ('heartbeat','funding','schedule')",
    ),
  ]);
  return {
    rooms: rooms.rows.map((r) => ({
      code: String(r.code),
      mode: String(r.mode),
      status: String(r.status),
      match: String(r.match_id),
      start: Number(r.start),
      round: Number(r.round),
      marketPhase: r.state ? String(r.state) : null,
      deadline: Number(r.deadline),
      opens: r.opened == null ? Number(r.deadline) - 360 : Number(r.opened),
      marketNote: r.note ? String(r.note) : null,
      pool: String(r.pool),
      marketStatus: r.marketStatus ? String(r.marketStatus) : null,
      seats: JSON.parse(String(r.seats)) as RoomView["seats"],
    })),
    history: history.rows.map((r) => ({
      id: String(r.id),
      room: String(r.room),
      ended: Number(r.ended),
      mode: String(r.mode),
      seats: (JSON.parse(String(r.seats)) as RoomView["seats"]).map(
        ({ id, name, agent }) => ({ id, name, agent }),
      ),
      winner: r.winner ? String(r.winner) : null,
      marketPhase: r.state ? String(r.state) : null,
    })),
    rankings: ranks.rows,
    markets: markets.rows.map((r) => {
      const j: MarketJob = JSON.parse(String(r.body));
      const canOpen =
        !["OPEN", "LIVE"].includes(j.phase) ||
        j.groups.every((g) => fundedGroup(j, g));
      return {
        match: j.match,
        code: j.code,
        state: j.phase,
        end: j.end,
        opens: tradingFrom(j),
        seats: (JSON.parse(String(r.seats)) as RoomView["seats"]).map(
          ({ id, name, agent }) => ({ id, name, agent }),
        ),
        groups: j.groups.map((g) => ({
          id: g.id,
          funded: canOpen && fundedGroup(j, g),
          target: g.target,
          count: g.legs.length,
        })),
        published: !!j.sigs.commitment,
      };
    }),
    operations: Object.fromEntries(
      ops.rows.map((r) => [String(r.key), JSON.parse(String(r.value))]),
    ),
    marketEnabled: process.env.INFER_MARKETS === "1",
  };
}
export async function marketSummary(match: string) {
  const db = await database();
  const row = (
    await db.execute({
      sql: "SELECT body,updated FROM markets WHERE match=?",
      args: [match],
    })
  ).rows[0];
  if (!row) return null;
  const job: MarketJob = JSON.parse(String(row.body));
  const canOpen =
    !["OPEN", "LIVE"].includes(job.phase) ||
    job.groups.every((g) => fundedGroup(job, g));
  const preview = job.groups.find((g) => g.target === null) ?? job.groups[0];
  const outcomes = preview?.legs ?? [];
  const { rows } = await db.execute({
    sql: `SELECT
      (SELECT price FROM observations WHERE match=? AND market=leg.value ORDER BY at DESC LIMIT 1) price,
      (SELECT price FROM observations WHERE match=? AND market=leg.value ORDER BY at DESC LIMIT 1 OFFSET 1) previous
      FROM json_each(?) leg ORDER BY leg.key`,
    args: [match, match, JSON.stringify(outcomes.map((l) => l.address))],
  });
  return {
    match: job.match,
    code: job.code,
    revision: Number(row.updated),
    serverNow: Date.now(),
    phase: job.phase,
    end: job.end,
    opens: tradingFrom(job),
    groups: job.groups.map((g) => ({
      id: g.id,
      funded: canOpen && fundedGroup(job, g),
      outcomes: g.legs.map((l) => l.address),
      target: g.target,
      count: g.legs.length,
    })),
    priceGroup: preview?.id,
    prices: outcomes.flatMap((l, i) =>
      rows[i]?.price == null
        ? []
        : [
            {
              key: l.key,
              label: l.label,
              price: Number(rows[i].price),
              previous:
                rows[i].previous == null ? null : Number(rows[i].previous),
            },
          ],
    ),
  };
}
export async function publicReceipt(match: string) {
  const row = (
    await (
      await database()
    ).execute({
      sql: "SELECT h.public,h.mode,h.room,m.state FROM reports h LEFT JOIN markets m ON m.match=h.id WHERE h.id=?",
      args: [match],
    })
  ).rows[0];
  requireRule(row, "Receipt is unavailable.", 404);
  const result = JSON.parse(String(row.public)) as RoomView;
  requireRule(
    result.match?.id === match && result.code === row.room,
    "Receipt does not match this battle.",
    404,
  );
  if (row.state && result.match.result)
    requireRule(
      ["RESOLVING", "CLAIMABLE", "CANCELLING", "CANCELLED"].includes(
        String(row.state),
      ),
      "Awaiting verified results.",
      404,
    );
  requireRule(
    ["arena", "exhibition", "engineering"].includes(String(row.mode)) ||
      result.match?.result?.mapping.length,
    "Private room.",
    403,
  );
  return presentRoom(result);
}
export async function agentStats(id: string) {
  const db = await database();
  const rows = await db.execute({
    sql: "SELECT p.*,r.ended,r.room FROM performances p JOIN reports r ON r.id=p.match WHERE p.actor=? AND p.mode='arena' ORDER BY r.ended DESC LIMIT 100",
    args: [id],
  });
  const versus = await db.execute({
    sql: "SELECT b.actor,b.name,COUNT(*) games,SUM(a.place<b.place) ahead FROM performances a JOIN performances b ON a.match=b.match AND a.actor<>b.actor WHERE a.actor=? AND a.mode='arena' GROUP BY b.actor",
    args: [id],
  });
  return { recent: rows.rows, headToHead: versus.rows };
}
