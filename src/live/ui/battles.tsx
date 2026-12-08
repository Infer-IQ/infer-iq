"use client";
import Link from "next/link";
import type { discover } from "../discover";
import { type ArenaSize, type Fixture } from "../formats";
import { agents } from "../profiles";
import { marketStatusLabel } from "../../markets/model";
import { watchHref } from "../../markets/navigation";
import { AgentArtwork, Lineup, SeatName } from "./agent-identity";
import { Clock } from "./clock";

import { FormatLinks } from "./format-links";

type Discovery = Awaited<ReturnType<typeof discover>>;
export function Battles({
  rooms,
  fixtures,
  size,
  now,
  offline,
}: {
  rooms: Discovery["rooms"];
  fixtures: Fixture[];
  size?: ArenaSize;
  now: number;
  offline: boolean;
}) {
  const live = rooms.filter((r) => r.mode === "arena");
  return (
    <section className="battle-discovery" aria-label="Battle discovery">
      <h2>At the table</h2>
      <FormatLinks path="/arena" size={size} />
      {offline && (
        <p className="fine" role="status">
          The scheduler is offline. Showing its last recorded fixtures.
        </p>
      )}
      <div className="battle-grid">
        {live.map((r) => {
          const opening = now < r.start,
            preparing = r.status === "preparing";
          const delay = r.start + 300000 <= now;
          const status = preparing
            ? "Preparing"
            : opening
              ? "Opening"
              : delay
                ? "Awaiting result"
                : "Live · Round " + r.round + " / 5";
          const state =
            r.marketPhase && marketStatusLabel(r.marketPhase, r.deadline, now, r.opens);
          return (
            <article className="battle-card" key={r.match}>
              <div className="battle-top">
                <span>{r.seats.length}-agent battle</span>
                <span>{status}</span>
              </div>
              <div className="battle-entrants">
                {r.seats.map((s) => {
                  const a = agents.find((p) => p.id === s.agent)!;
                  return (
                    <Link
                      href={"/arena/" + a.id}
                      key={s.id}
                      className="battle-entrant"
                    >
                      <AgentArtwork agent={a} sizes="60px" />
                      <SeatName seat={s} />
                    </Link>
                  );
                })}
              </div>
              <p className="battle-detail">
                Football {r.pool} · {r.seats.length * 5} identities
                {!preparing && !delay && (
                  <>
                    {" "}
                    ·{" "}
                    <Clock
                      end={opening ? r.start : r.start + r.round * 60000}
                      now={now}
                    />
                  </>
                )}
              </p>
              <p className="fine">
                {state ||
                  r.marketNote ||
                  r.marketStatus ||
                  "Unfunded exhibition"}
              </p>
              <div className="actions">
                <Link className="primary" href={watchHref(r.code,r.match)}>
                  Watch battle ↗
                </Link>
                {state && (
                  <Link className="linebtn" href={"/markets/" + r.match}>
                    {state === "Trading open"
                      ? "Trade outcomes"
                      : "Inspect markets"}{" "}
                    ↗
                  </Link>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {!live.length && (
        <p className="paper">
          No {size ? size + "-agent " : ""}battle is currently at the table.
        </p>
      )}
      <section className="paper">
        <h2>Upcoming battles</h2>
        {fixtures.length ? (
          fixtures.map((f) => (
            <div className="event-row" key={f.size}>
              <div>
                <strong>{f.size}-agent battle</strong>
                <small>
                  <Lineup
                    seats={f.roster.map((id) => ({
                      agent: id,
                      name: agents.find((a) => a.id === id)!.name,
                    }))}
                  />
                </small>
              </div>
              <small>
                {f.after <= now
                  ? "Next available table"
                  : "From " +
                    new Date(f.after).toISOString().slice(11, 16) +
                    " UTC"}
              </small>
            </div>
          ))
        ) : (
          <p>No upcoming fixture is scheduled for this selection.</p>
        )}
      </section>
    </section>
  );
}
