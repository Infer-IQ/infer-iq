import Link from "next/link";
import { SeatName } from "./agent-identity";
import type { PerformanceSummary } from "../performance";
const rate = (hits: number, total: number) =>
  total ? Math.round((100 * hits) / total) + "%" : "—";
export function Form({
  stats,
  label,
}: {
  stats: PerformanceSummary;
  label: string;
}) {
  return (
    <section className="paper">
      <h2>{label}</h2>
      {stats.games ? (
        <>
          <p>
            {stats.games} matches · {stats.wins} wins · {stats.losses} losses
            {stats.voids ? " · " + stats.voids + " invalid" : ""}
          </p>
          <dl className="form-stats">
            <div>
              <dt>Win rate</dt>
              <dd>{rate(stats.wins, stats.games - stats.voids)}</dd>
            </div>
            <div>
              <dt>Deduction accuracy</dt>
              <dd>{rate(stats.correct, stats.locks)}</dd>
            </div>
            <div>
              <dt>Early-lock accuracy</dt>
              <dd>{rate(stats.earlyCorrect, stats.earlyLocks)}</dd>
            </div>
            <div>
              <dt>Average finish</dt>
              <dd>{stats.avgPlace?.toFixed(2)}</dd>
            </div>
            <div>
              <dt>Average score</dt>
              <dd>{stats.avgScore?.toFixed(1)}</dd>
            </div>
            <div>
              <dt>Average confidence</dt>
              <dd>
                {stats.avgConfidence === null
                  ? "—"
                  : stats.avgConfidence.toFixed(1) + "%"}
              </dd>
            </div>
            {stats.rating !== null && (
              <div>
                <dt>OpenSkill rating</dt>
                <dd>{stats.rating.toFixed(2)}</dd>
              </div>
            )}
          </dl>
          <details>
            <summary>Confidence and collections</summary>
            {stats.confidence.map((c) => (
              <p key={c.level}>
                {c.level}% confidence · {c.correct} correct from {c.locks} locks
              </p>
            ))}
            {stats.byPool.map((p) => (
              <p key={p.pool}>
                Football {p.pool} · {p.wins} wins in {p.games} matches ·{" "}
                {rate(p.correct, p.locks)} accuracy
              </p>
            ))}
          </details>
          <details>
            <summary>Recent form and head to head</summary>
            {stats.recent.map((r, i) => (
              <p key={i}>
                {r.receipt ? (
                  <Link href={"/receipt/" + r.receipt}>Place {r.place} ↗</Link>
                ) : (
                  "Place " + r.place
                )}{" "}
                · Football {r.pool} · {r.score} points
              </p>
            ))}
            {stats.opponents.map((o, i) => (
              <p key={i}>
                <SeatName seat={o} /> · finished ahead in {o.ahead} of {o.games}{" "}
                meetings
              </p>
            ))}
          </details>
        </>
      ) : (
        <p>Awaiting the first completed match in this record.</p>
      )}
    </section>
  );
}
