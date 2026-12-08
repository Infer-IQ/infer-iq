"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, useRoom } from "./api";
import { Dossier, Results } from "./match";
import { Clock } from "./clock";
import { ROUND_NAMES, type RoomView } from "../types";
import { Lineup, SeatName } from "./agent-identity";
import type { marketSummary } from "../discover";
import { marketHref, watchMarketState } from "../../markets/navigation";
import { minuteClock } from "../../markets/progression";
import { useDisplayTime } from "../../markets/ui/book-feed";

type Summary = Awaited<ReturnType<typeof marketSummary>>;
type Selection = { group?: string; outcome?: string };
function SpectatorMarkets({
  room,
  initial,
  selection,
}: {
  room: RoomView;
  initial: Summary;
  selection: Selection;
}) {
  const match = room.match!.id;
  const [summary, setSummary] = useState(initial);
  const [anchor, setAnchor] = useState({
    at: initial?.serverNow ?? room.now,
    mark: null as number | null,
  });
  const [fresh, setFresh] = useState(false);
  const terminal =
    !!summary && ["CLAIMABLE", "CANCELLED", "FAILED"].includes(summary.phase);
  useEffect(() => {
    if (terminal) return;
    let stopped = false,
      serial = 0,
      revision = initial?.revision ?? 0,
      stamp = initial?.serverNow ?? 0,
      deadline = initial?.end ?? Infinity;
    let timer: ReturnType<typeof setTimeout>,
      stale: ReturnType<typeof setTimeout>,
      controller: AbortController | undefined;
    const refresh = async () => {
      clearTimeout(timer);
      if (document.hidden || !navigator.onLine) return;
      const id = ++serial,
        sent = performance.now();
      controller?.abort();
      controller = new AbortController();
      try {
        const next = await api<Summary>(
          "market-summary/" + match,
          undefined,
          undefined,
          controller.signal,
        );
        if (stopped || id !== serial) return;
        if (
          next &&
          next.match === match &&
          next.code === room.code &&
          next.revision >= revision &&
          next.serverNow >= stamp
        ) {
          const mark = performance.now();
          revision = next.revision;
          stamp = next.serverNow;
          deadline = next.end;
          setAnchor({ at: stamp + (mark - sent) / 2, mark });
          setSummary(next);
          setFresh(true);
          clearTimeout(stale);
          stale = setTimeout(() => setFresh(false), 25000);
        } else if (!next) setFresh(false);
      } catch {
        if (!stopped && id === serial) setFresh(false);
      } finally {
        if (!stopped && id === serial)
          timer = setTimeout(refresh, stamp >= deadline * 1000 ? 2500 : 8000);
      }
    };
    const resume = () => {
      ++serial;
      controller?.abort();
      clearTimeout(timer);
      setFresh(false);
      void refresh();
    };
    void refresh();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("offline", resume);
    window.addEventListener("online", resume);
    window.addEventListener("pageshow", resume);
    return () => {
      stopped = true;
      controller?.abort();
      clearTimeout(timer);
      clearTimeout(stale);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("offline", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("pageshow", resume);
    };
  }, [match, room.code, terminal, initial]);
  const now = useCallback(
    () =>
      anchor.at + (anchor.mark === null ? 0 : performance.now() - anchor.mark),
    [anchor],
  );
  const at = useDisplayTime(now, !terminal);
  const groups = summary?.groups.filter((g) => g.funded) ?? [];
  const preferred =
    groups.find((g) => g.id === selection.group) ??
    groups.find((g) => !g.target) ??
    groups[0];
  const href = (g: NonNullable<typeof preferred>) =>
    marketHref(
      match,
      g.id,
      g.id === selection.group && g.outcomes.includes(selection.outcome ?? "")
        ? selection.outcome
        : undefined,
    );
  const state = summary
    ? watchMarketState(
        { phase: summary.phase, end: summary.end, openedAt: summary.opens },
        groups.length > 0,
        at,
        fresh,
      )
    : "Preparing markets";
  const open = state === "Trading open",
    settled = state === "Settled" || state === "Cancelled";
  return (
    <>
      <div
        className="watch-trade-bar"
        data-closed={
          !!summary && !open && (at >= summary.end * 1000 || settled)
        }
      >
        <div>
          <strong role="status">{state}</strong>
          {open && summary && (
            <time aria-label="Trading time remaining">
              {minuteClock(summary.end - at / 1000)} remaining
            </time>
          )}
        </div>
        {preferred && (open || settled) ? (
          <a className="primary" href={href(preferred)}>
            {open ? "Trade this battle" : "View settled markets"} ↗
          </a>
        ) : (
          <button className="linebtn" disabled>
            {state === "Preparing markets"
              ? "Trading pending"
              : "Trading locked"}
          </button>
        )}
      </div>
      {summary && (
        <section
          className="paper watch-markets"
          aria-label="Battle prediction markets"
        >
          <h2>What’s your prediction?</h2>
          {summary.groups.map((g) => {
            const name = g.target
              ? room.seats.find((s) => s.id === g.target)?.name
              : null;
            const title = name
              ? "Identity · " + name
              : g.target
                ? "Featured identity"
                : "Match winner";
            const detail = g.target
              ? "Which identity is the agent holding?"
              : "Which participant will win?";
            return (
              <div key={g.id} className="event-row">
                <div>
                  <strong>{title}</strong>
                  <small>{detail}</small>
                </div>
                {g.funded && (open || settled) ? (
                  <a
                    className="linebtn"
                    href={href(g)}
                    aria-label={(open ? "Trade " : "View ") + title}
                  >
                    {g.count} outcomes ↗
                  </a>
                ) : (
                  <small>{g.funded ? state : "Funding pending"}</small>
                )}
              </div>
            );
          })}
          {!!summary.prices.length && (
            <details>
              <summary>Recorded YES prices</summary>
              {summary.prices.map((p) => (
                <p key={p.key}>
                  {summary.priceGroup === "winner" ? (
                    <SeatName seat={room.seats.find((s) => s.id === p.key)} />
                  ) : (
                    p.label
                  )}{" "}
                  · {(p.price * 100).toFixed(1)}¢
                </p>
              ))}
            </details>
          )}
          {settled && (
            <Link href="/portfolio">Your positions and claims ↗</Link>
          )}
        </section>
      )}
    </>
  );
}
export function Watch({
  code,
  expected,
  initialRoom,
  summary,
  selection,
}: {
  code: string;
  expected?: string;
  initialRoom: RoomView | null;
  summary: Summary;
  selection: Selection;
}) {
  const { room, error } = useRoom(code, true, !initialRoom?.match?.result);
  const current = room ?? initialRoom,
    r =
      current?.code === code && (!expected || current.match?.id === expected)
        ? current
        : null,
    m = r?.match;
  return (
    <main className="studio watch-table">
      <header className="studio-intro">
        <p className="kicker">
          Spectator table · {code}
          {r &&
            " · " +
              r.size +
              (r.mode === "arena" ? "-agent battle" : "-player match")}
        </p>
        <h1>{m?.result ? "Final reveal." : "Read the field."}</h1>
        {r && (
          <p>
            <Lineup seats={r.seats} />
          </p>
        )}
        <Link href={r ? "/arena?size=" + r.size : "/arena"}>
          Back to Arena ↗
        </Link>
      </header>
      {error && <p role="alert">{error}</p>}
      {r && m ? (
        <>
          {r.marketRequested || r.marketStatus || summary ? (
            <SpectatorMarkets
              key={m.id}
              room={r}
              initial={summary?.match === m.id ? summary : null}
              selection={selection}
            />
          ) : (
            <p>{r.marketNote || "Exhibition · no funded markets"}</p>
          )}
          <div className="event-row">
            <b>
              {m.phase === "playing"
                ? "R" + m.round + " · " + ROUND_NAMES[m.round - 1]
                : m.phase === "opening"
                  ? "Opening period"
                  : m.phase === "results"
                    ? "Match complete"
                    : "Checking onchain close"}
            </b>
            {m.phase === "playing" && <Clock end={m.roundEnd} now={r.now} />}
            {m.phase === "opening" && r.status === "playing" && (
              <span>
                First clues in <Clock end={m.start} now={r.now} />
              </span>
            )}
          </div>
          {m.result ? <Results r={r} /> : <Dossier r={r} />}
          {m.result && (
            <Link className="linebtn" href={"/receipt/" + m.id}>
              Match receipt
            </Link>
          )}
        </>
      ) : (
        <p>
          {current && expected
            ? "This battle is no longer at this table."
            : "Opening the table…"}
        </p>
      )}
    </main>
  );
}
