import Link from "next/link";
import { notFound } from "next/navigation";
import { RuleError } from "@/src/live/types";
import { publicReceipt } from "@/src/live/discover";
import { commitmentBody, digest } from "@/src/live/engine";
import { Results } from "@/src/live/ui/match";
import { database } from "@/src/live/db";
import { type MarketJob, explorer } from "@/src/markets/model";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params,
    r = await publicReceipt(id).catch((error: unknown) => {
      if (error instanceof RuleError && [403, 404].includes(error.status))
        notFound();
      throw error;
    }),
    m = r.match!,
    z = m.result!;
  const computed = digest(
    commitmentBody(
      m.id,
      digest(m.cards),
      r.seats.map((s) => s.id),
      z.assignments,
      z.order,
      z.mapping,
      z.salt,
    ),
  );
  const row = (
      await (
        await database()
      ).execute({ sql: "SELECT body FROM markets WHERE match=?", args: [id] })
    ).rows[0],
    job: MarketJob | null = row ? JSON.parse(String(row.body)) : null;
  return (
    <main className="studio">
      <div className="studio-intro">
        <p className="kicker">Match receipt · {r.code}</p>
        <h1>The reveal.</h1>
        <p>
          {computed === m.commitment
            ? "Recomputed assignment digest matches the commitment."
            : "Verification failed."}
        </p>
      </div>
      <Results r={r} />
      {!!z.mapping.length && (
        <nav aria-label="Participant profiles" className="player-tabs">
          {r.seats.map((s) => (
            <Link
              key={s.id}
              href={s.agent ? "/arena/" + s.agent : "/profile/" + s.id}
            >
              {s.name} ↗
            </Link>
          ))}
        </nav>
      )}
      <section className="paper">
        <h2>Verify this match</h2>
        <p>
          Rules {z.rules} · {r.seats.length} seats · {m.cards.length} identities
        </p>
        <code className="hash">{m.commitment}</code>
        <p>
          Fallback order ·{" "}
          {z.order
            .map((id) => r.seats.find((s) => s.id === id)?.name)
            .join(" → ")}
        </p>
        <a href={"/api/live/receipts/" + id}>
          Open reproducible JSON evidence ↗
        </a>
        {job && (
          <>
            <p>Market deadline · {new Date(job.end * 1000).toISOString()}</p>
            <p>Settlement · {job.phase}</p>
            {Object.entries(job.sigs).map(([k, s]) => (
              <a className="event-row hash" href={explorer(s)} key={k}>
                {k} ↗
              </a>
            ))}
            <Link href={"/markets/" + id}>Market archive ↗</Link>
          </>
        )}
      </section>
    </main>
  );
}
