"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { discover } from "../discover";
import { marketStatusLabel } from "../../markets/model";
import { marketHref, watchHref } from "../../markets/navigation";
import { Lineup, SeatName } from "./agent-identity";
import { Clock } from "./clock";

type Discovery = Awaited<ReturnType<typeof discover>>;
export function LiveMarkets({
  markets,
  rooms,
  now,
}: {
  markets: Discovery["markets"];
  rooms: Discovery["rooms"];
  now: number;
}) {
  const router = useRouter();
  const [clock, setClock] = useState(now);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) router.refresh();
    };
    const active = markets.some((m) => ["OPEN", "LIVE"].includes(m.state));
    const nextBoundary = markets
      .flatMap((m) => [m.opens, m.end])
      .map((s) => s * 1000)
      .filter((ms) => ms > Math.max(clock, now))
      .sort((a, b) => a - b)[0];
    const transition =
      active && nextBoundary
        ? setTimeout(
            () => setClock(nextBoundary),
            nextBoundary - Math.max(clock, now) + 1,
          )
        : undefined;
    const poll = setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(poll);
      clearTimeout(transition);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router, markets, clock, now]);
  const at = Math.max(now, clock);
  const open = markets.filter(
    (m) =>
      m.groups.some((g) => g.funded) &&
      marketStatusLabel(m.state, m.end, at, m.opens) === "Trading open",
  );
  const pending = rooms.filter((room) => room.status === "preparing");
  return (
    <section className="paper" aria-label="Live trading">
      <h2>Open for trading</h2>
      {open.map((m) => (
        <article className="market-listing" key={m.match}>
          <div className="battle-top">
            <strong>
              {m.seats.length}-
              {m.seats.every((s) => s.agent) ? "agent battle" : "player match"}
            </strong>
            <span>
              Trading closes in <Clock end={m.end * 1000} now={now} />
            </span>
          </div>
          <p>
            <Lineup seats={m.seats} />
          </p>
          {rooms
            .filter((r) => r.match === m.match)
            .map((r) => (
              <p className="fine" key={r.match}>
                {at < r.start
                  ? "Before the first clue"
                  : "Round " + r.round + " of 5"}{" "}
                · {r.code}
              </p>
            ))}
          <div className="actions">
            {m.groups
              .filter((g) => g.funded)
              .map((g) => (
                <Link
                  className={g.target ? "linebtn" : "primary"}
                  key={g.id}
                  href={marketHref(m.match, g.id)}
                >
                  {g.target ? (
                    <>
                      Identity ·{" "}
                      <SeatName seat={m.seats.find((s) => s.id === g.target)} />
                    </>
                  ) : (
                    "Trade match winner"
                  )}{" "}
                  ↗
                </Link>
              ))}
            <Link className="linebtn" href={watchHref(m.code, m.match)}>
              Watch battle ↗
            </Link>
          </div>
        </article>
      ))}
      {!open.length && <p>No funded market is accepting trades right now.</p>}
      {pending.map((r) => (
        <Link
          key={r.match}
          href={watchHref(r.code, r.match)}
          className="event-row"
        >
          <Lineup seats={r.seats} />
          <span>{r.marketStatus || "Provisioning"} ↗</span>
        </Link>
      ))}
    </section>
  );
}
