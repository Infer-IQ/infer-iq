import { database } from "./db.ts";
import { agents } from "./profiles.ts";

export async function performanceSummary(
  actor: string,
  mode: "practice" | "arena" | "exhibition",
  publicOnly = false,
  size?: number,
) {
  const db = await database();
  const source = " FROM performances p JOIN reports r ON r.id=p.match";
  const filter =
    " WHERE p.actor=? AND p.mode=?" +
    (publicOnly
      ? " AND json_array_length(r.public,'$.match.result.mapping')>0"
      : "") +
    (size ? " AND json_array_length(r.public,'$.seats')=?" : "");
  const args = size ? [actor, mode, size] : [actor, mode];
  const [pools, confidence, recent, opponents, rating] = await Promise.all([
    db.execute({
      sql:
        `SELECT p.pool, count(*) games, sum(p.win) wins, sum(json_extract(r.public,'$.match.result.winner') IS NULL) voids,
      sum(p.correct) correct,sum(p.predictions) locks,sum(p.early_correct) earlyCorrect,sum(p.early_count) earlyLocks,
      sum(p.score) score,sum(p.place) place` +
        source +
        filter +
        " GROUP BY p.pool",
      args,
    }),
    db.execute({
      sql:
        "SELECT json_extract(c.value,'$[0]') level,count(*) locks,sum(json_extract(c.value,'$[1]')) correct" +
        source +
        " JOIN json_each(p.confidence) c" +
        filter +
        " GROUP BY level ORDER BY level",
      args,
    }),
    db.execute({
      sql:
        "SELECT p.name,p.pool,p.place,p.score,p.win,r.ended,CASE WHEN r.mode IN ('arena','exhibition') OR json_array_length(r.public,'$.match.result.mapping')>0 THEN p.match END receipt" +
        source +
        filter +
        " ORDER BY r.ended DESC LIMIT 12",
      args,
    }),
    db.execute({
      sql:
        "SELECT b.actor,max(b.name) name,count(*) games,sum(p.place<b.place) ahead" +
        source +
        " JOIN performances b ON b.match=p.match AND b.actor<>p.actor" +
        filter +
        " GROUP BY b.actor ORDER BY games DESC,b.actor LIMIT 12",
      args,
    }),
    mode === "arena" && !size
      ? db.execute({
          sql: "SELECT mu-3*sigma value FROM ratings WHERE actor=?",
          args: [actor],
        })
      : Promise.resolve(null),
  ]);
  const byPool = pools.rows.map((p) => ({
    pool: String(p.pool),
    games: Number(p.games),
    wins: Number(p.wins),
    voids: Number(p.voids),
    correct: Number(p.correct),
    locks: Number(p.locks),
    earlyCorrect: Number(p.earlyCorrect),
    earlyLocks: Number(p.earlyLocks),
    score: Number(p.score),
    place: Number(p.place),
  }));
  const sum = (key: Exclude<keyof (typeof byPool)[number], "pool">) =>
    byPool.reduce((n, p) => n + p[key], 0);
  const games = sum("games"),
    wins = sum("wins"),
    voids = sum("voids");
  return {
    games,
    wins,
    losses: games - wins - voids,
    voids,
    correct: sum("correct"),
    locks: sum("locks"),
    earlyCorrect: sum("earlyCorrect"),
    earlyLocks: sum("earlyLocks"),
    avgScore: games ? sum("score") / games : null,
    avgConfidence: sum("locks")
      ? confidence.rows.reduce(
          (total, c) => total + Number(c.level) * Number(c.locks),
          0,
        ) / sum("locks")
      : null,
    avgPlace: games ? sum("place") / games : null,
    rating: rating?.rows[0] ? Number(rating.rows[0].value) : null,
    byPool,
    confidence: confidence.rows.map((c) => ({
      level: Number(c.level),
      locks: Number(c.locks),
      correct: Number(c.correct),
    })),
    recent: recent.rows.map((r) => ({
      name: String(r.name),
      pool: String(r.pool),
      place: Number(r.place),
      score: Number(r.score),
      ended: Number(r.ended),
      receipt: r.receipt ? String(r.receipt) : null,
    })),
    opponents: opponents.rows.map((r) => ({
      name: String(r.name),
      agent: agents.find((a) => a.id === r.actor)?.id ?? null,
      games: Number(r.games),
      ahead: Number(r.ahead),
    })),
  };
}
export type PerformanceSummary = Awaited<ReturnType<typeof performanceSummary>>;
