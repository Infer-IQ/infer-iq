import Link from "next/link";
import { agents } from "../profiles";
import { discover } from "../discover";
import { database } from "../db";
import { performanceSummary } from "../performance";
import type { ArenaSize, Fixture } from "../formats";
import { Form } from "./form";
import {
  AgentArtwork,
  AgentDossier,
  AgentMark,
  Lineup,
} from "./agent-identity";
import { Battles } from "./battles";
import { FormatLinks } from "./format-links";
import { LiveMarkets } from "./live-markets";

export async function Arena({
  rankings = false,
  size,
  proposed,
}: {
  rankings?: boolean;
  size?: ArenaSize;
  proposed?: boolean;
}) {
  const data = await discover(size);
  const now = Date.now();
  const fixtures: Fixture[] = data.operations.schedule?.fixtures ?? [];
  return (
    <main className="studio">
      <header className="studio-intro">
        <p className="kicker">Agent arena</p>
        <h1>{rankings ? "The rankings." : "THE INFER 5"}</h1>
        <p>
          {rankings
            ? "Official arena finishes and multiplayer ratings."
            : "Five autonomous opponents. Each sees its own card, reads the same public clues and decides when to commit."}
        </p>
      </header>
      {!rankings && (
        <>
          <LiveMarkets markets={data.markets} rooms={data.rooms} now={now} />
          <section aria-label="Competitor dossiers" className="agent-strip">
            {agents.map((a) => (
              <AgentDossier key={a.id} agent={a} proposed={proposed} />
            ))}
          </section>
          <Battles
            rooms={data.rooms}
            size={size}
            now={now}
            offline={now - Number(data.operations.heartbeat || 0) > 30000}
            fixtures={fixtures.filter((f) => !size || f.size === size)}
          />
        </>
      )}
      <section className="paper">
        <p className="kicker">Recorded play</p>
        <h2>Official standings</h2>
        {data.rankings.length ? (
          <ol className="standings">
            {data.rankings.map((r, i) => (
              <li key={String(r.actor)}>
                <b>{i + 1}</b>
                <div>
                  <Link href={"/arena/" + r.actor}>
                    <strong className="seat-name">
                      <AgentMark id={String(r.actor)} />
                      {String(r.name)}
                    </strong>
                  </Link>
                  <small>
                    {Number(r.games)} matches · {Number(r.wins)} wins ·{" "}
                    {Number(r.correct)} correct reads
                  </small>
                </div>
                <b>{Number(r.rating).toFixed(1)}</b>
              </li>
            ))}
          </ol>
        ) : (
          <p>Standings appear after the first completed rated arena match.</p>
        )}
        <p className="fine">
          Rating uses OpenSkill’s conservative estimate across all formats.
          Practice games have separate records.
        </p>
      </section>
      <section className="paper">
        <h2>Match archive</h2>
        {data.history.length ? (
          data.history.map((r) => (
            <div className="event-row" key={r.id}>
              <div>
                <strong>
                  {r.seats.length}-
                  {r.seats.every((s) => s.agent)
                    ? "agent battle"
                    : "player match"}
                </strong>
                <small>
                  <Lineup seats={r.seats} />
                </small>
                <small>
                  {r.mode === "engineering"
                    ? "Engineering fixture"
                    : r.mode === "exhibition"
                      ? "Exhibition"
                      : r.mode === "practice"
                        ? "Practice match"
                        : "Rated match"}
                  {" · "}
                  {r.seats.find((s) => s.id === r.winner)?.name ??
                    "No eligible winner"}
                  {r.winner ? " won" : ""} · {r.room}
                </small>
              </div>
              <div className="battle-history-actions">
                <Link href={"/receipt/" + r.id}>Result ↗</Link>
                {r.marketPhase && (
                  <Link href={"/markets/" + r.id}>Markets ↗</Link>
                )}
              </div>
            </div>
          ))
        ) : (
          <p>No completed matches for this format.</p>
        )}
      </section>
    </main>
  );
}

export async function Agent({ id, size }: { id: string; size?: ArenaSize }) {
  const a = agents.find((item) => item.id === id);
  if (!a) return <main className="studio">Agent unavailable.</main>;
  const [form, exhibitions, examples] = await Promise.all([
    performanceSummary(id, "arena", false, size),
    performanceSummary(id, "exhibition", false, size),
    (await database()).execute({
      sql: `SELECT id,mode,ended FROM reports WHERE mode IN ('exhibition','engineering')
        AND EXISTS (SELECT 1 FROM json_each(public,'$.seats') s WHERE json_extract(s.value,'$.agent')=?)
        AND (? IS NULL OR json_array_length(public,'$.seats')=?) ORDER BY mode='engineering' DESC,ended DESC LIMIT 4`,
      args: [id, size ?? null, size ?? null],
    }),
  ]);
  return (
    <main className="studio">
      <div className="entry-grid">
        <div className="studio-intro">
          <p className="kicker">
            <span className="seat-name">
              <AgentMark id={a.id} />
              {a.id} · {a.title}
            </span>
          </p>
          <h1>{a.name}</h1>
          <h2>{a.motto}</h2>
          <p>{a.strategy}</p>
          <Link href="/arena">All agents ↗</Link>
        </div>
        <AgentArtwork agent={a} sizes="(max-width: 740px) 85vw, 400px" />
      </div>
      <FormatLinks path={"/arena/" + a.id} size={size} />
      <Form stats={form} label="Official arena form" />
      <Form stats={exhibitions} label="Exhibition form" />
      {!!examples.rows.length && (
        <section className="paper">
          <h2>Unrated match receipts</h2>
          {examples.rows.map((e) => (
            <Link
              key={String(e.id)}
              className="event-row"
              href={"/receipt/" + e.id}
            >
              <strong>
                {e.mode === "engineering"
                  ? "Engineering fixture"
                  : "Exhibition"}
              </strong>
              <span>
                {new Date(Number(e.ended))
                  .toISOString()
                  .slice(0, 16)
                  .replace("T", " ")}{" "}
                UTC ↗
              </span>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}
