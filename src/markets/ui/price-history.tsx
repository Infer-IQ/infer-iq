"use client";
import Link from "next/link";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { api } from "../../live/ui/api";
import type { PublicClue, RoomView } from "../../live/types";
import {
  atOrBefore,
  nearestObservation,
  priceSegments,
  type HistoryPage,
  type PricePoint,
} from "../history";
import { sidePrice, type OrderSide } from "../order";
import { explorer, type Leg, type Observation } from "../model";

const utc = (t: number) =>
  new Date(t).toISOString().replace("T", " ").slice(0, 19) + " UTC";
const money = (units: number) =>
  (units / 1e6).toLocaleString("en-US", { maximumFractionDigits: 6 });
const empty: PricePoint[] = [];
function useSeries(
  match: string,
  market: string,
  latestAt: number,
  volume: number,
  initial?: HistoryPage,
) {
  const cache = useRef({
    points: initial?.points ?? empty,
    more: initial?.more ?? true,
    volume,
  });
  const [points, setPoints] = useState(cache.current.points),
    [status, setStatus] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const previous = cache.current;
    if (
      previous.volume === volume &&
      !previous.more &&
      (previous.points.at(-1)?.at ?? 0) >= latestAt
    )
      return;
    async function read() {
      let all = previous.volume === volume ? previous.points : empty;
      try {
        setStatus("Loading price observations…");
        let more = true;
        while (more) {
          const after = all.at(-1)?.at ?? 0;
          const page = await api<HistoryPage>(
            "price-history/" +
              encodeURIComponent(match) +
              "?market=" +
              encodeURIComponent(market) +
              "&after=" +
              after,
            undefined,
            undefined,
            controller.signal,
          );
          if (controller.signal.aborted) return;
          if (
            page.match !== match ||
            page.market !== market ||
            (page.more && !page.points.length) ||
            page.points.some((p) => p.at <= after)
          )
            throw Error("Mismatched history");
          all = all.concat(page.points);
          more = page.more;
        }
        cache.current = { points: all, more: false, volume };
        setPoints(all);
        setStatus("");
      } catch {
        if (!controller.signal.aborted)
          setStatus("Price history could not be refreshed.");
      }
    }
    void read();
    return () => controller.abort();
  }, [match, market, latestAt, volume]);
  return { points, status };
}
type Props = {
  match: string;
  leg: Leg;
  name: string;
  side: OrderSide;
  onSide: (side: OrderSide) => void;
  busy: boolean;
  opened?: number;
  deadline: number;
  serverNow: number;
  latest?: Observation;
  initial?: HistoryPage;
  volume: number;
  clues: PublicClue[];
  seats: RoomView["seats"];
  inspect: number | null;
  onInspect: (at: number | null) => void;
  terminal: boolean;
  receipt?: string;
  winner?: string | null;
};
export function PriceHistory({
  match,
  leg,
  name,
  side,
  onSide,
  busy,
  opened,
  deadline,
  serverNow,
  latest,
  initial,
  volume,
  clues,
  seats,
  inspect,
  onInspect,
  terminal,
  receipt,
  winner,
}: Props) {
  const { points, status } = useSeries(
    match,
    leg.address,
    latest?.at ?? 0,
    volume,
    initial,
  );
  const id = useId(),
    [event, setEvent] = useState<number | null>(null),
    [hover, setHover] = useState<number | null>(null);
  const actual = points.at(-1),
    first = points[0],
    last = latest && (!actual || latest.at > actual.at) ? latest : actual;
  const start = Math.min(
    opened ?? Infinity,
    first?.at ?? Infinity,
    Math.min(serverNow, deadline),
  );
  const end = Math.max(start + 1, Math.min(deadline, serverNow), last?.at ?? 0);
  const publicEvents = useMemo(() => {
    const byTime = new Map<number, PublicClue[]>();
    for (const c of clues)
      if (c.at <= serverNow && c.at <= deadline)
        byTime.set(c.at, [...(byTime.get(c.at) ?? []), c]);
    return [...byTime].sort((a, b) => a[0] - b[0]);
  }, [clues, serverNow, deadline]);
  const pinned = hover ?? inspect;
  const index =
    event !== null
      ? atOrBefore(points, event)
      : pinned === null
        ? points.length - 1
        : atOrBefore(points, pinned);
  const observed = points[index];
  const eventClues = publicEvents.find(([t]) => t === event)?.[1];
  const known =
    eventClues ??
    (observed
      ? publicEvents.filter(([t]) => t <= observed.at).flatMap(([, cs]) => cs)
      : []);
  const x = (t: number) =>
    Math.max(0, Math.min(100, ((t - start) / Math.max(1, end - start)) * 100));
  const y = (p: number) => 100 * (side === "YES" ? 1 - p : p);
  const paths = useMemo(
    () => priceSegments(points, start, end),
    [points, start, end],
  );
  const change =
    first && last
      ? (last.price - first.price) * (side === "YES" ? 100 : -100)
      : null;
  const priceRange = useMemo(
    () =>
      points.reduce(
        (r, p) => [Math.min(r[0], p.price), Math.max(r[1], p.price)],
        [1, 0],
      ),
    [points],
  );
  function pointAt(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect(),
      fraction = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    return points[nearestObservation(points, start + fraction * (end - start))]
      ?.at;
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    if ((e.target as Element).closest("button")) return;
    if (
      e.pointerType !== "mouse" &&
      !e.currentTarget.hasPointerCapture(e.pointerId)
    )
      return;
    const t = pointAt(e);
    if (t !== undefined) {
      setEvent(null);
      setHover(t);
    }
  }
  function pin(t: number) {
    setEvent(null);
    setHover(null);
    onInspect(t);
  }
  function selectClue(t: number) {
    setHover(null);
    setEvent(event === t ? null : t);
    onInspect(null);
  }
  const tick = (t: number) =>
    new Date(t)
      .toISOString()
      .slice(end - start >= 86400000 ? 5 : 11, 16)
      .replace("T", " ");
  return (
    <section
      className="paper market-chart history-panel"
      aria-label="Price history and clues"
    >
      <header>
        <p className="kicker">{name}</p>
        <h2>Price history</h2>
      </header>
      <div
        className="history-prices"
        role="group"
        aria-label="Price history side"
      >
        {(["YES", "NO"] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={side === s}
            disabled={busy}
            onClick={() => onSide(s)}
          >
            <span>{s}</span>
            <strong>{sidePrice(last?.price, s) ?? "—"}</strong>
          </button>
        ))}
      </div>
      <div className="history-metrics">
        <span>
          {change !== null && points.length > 1 ? (
            <>
              <b>
                {change > 0 ? "+" : ""}
                {Number(change.toFixed(2))}¢
              </b>{" "}
              {first.at === opened
                ? "since opening"
                : "since first observation"}
            </>
          ) : (
            "Change unavailable"
          )}
        </span>
        <span>
          <b>{money(volume)}</b> mock USDC · app-routed volume
        </span>
      </div>
      {points.length > 0 && (
        <>
          <div className="history-frame">
            <div className="history-scale" aria-hidden="true">
              {[100, 75, 50, 25, 0].map((n) => (
                <span key={n}>{n}¢</span>
              ))}
            </div>
            <div
              className="history-field"
              role="group"
              aria-label={side + " observed price chart"}
              onPointerDown={(e) => {
                if (!e.isPrimary || (e.target as Element).closest("button")) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag(e);
              }}
              onPointerMove={drag}
              onPointerUp={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                  const t = pointAt(e);
                  if (t !== undefined) pin(t);
                }
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === "mouse") setHover(null);
              }}
              onPointerCancel={() => setHover(null)}
            >
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                role="img"
                aria-labelledby={id + "-plot"}
              >
                <title id={id + "-plot"}>
                  {side+" prices for "+leg.label+", from 0 to 100 cents"}
                </title>
                <defs>
                  <linearGradient id={id + "-fill"} x1="0" x2="0" y1="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor="currentColor"
                      stopOpacity=".19"
                    />
                    <stop
                      offset="100%"
                      stopColor="currentColor"
                      stopOpacity=".01"
                    />
                  </linearGradient>
                </defs>
                <path
                  d="M0 .3H100 M0 50H100 M0 99.7H100"
                  className="history-grid"
                />
                {paths.map((ps, i) => {
                  const d = ps
                    .map(
                      (p, n) =>
                        (n ? "L" : "M") +
                        x(p.at).toFixed(4) +
                        " " +
                        y(p.price).toFixed(4),
                    )
                    .join(" ");
                  return ps.length === 1 ? (
                    <path
                      key={i}
                      className="history-single"
                      d={d + " l0 .001"}
                    />
                  ) : (
                    <g key={i}>
                      <path
                        fill={"url(#" + id + "-fill)"}
                        d={
                          d +
                          " L" +
                          x(ps[ps.length - 1].at) +
                          " 100 L" +
                          x(ps[0].at) +
                          " 100 Z"
                        }
                      />
                      <path className="history-line" d={d} />
                    </g>
                  );
                })}
              </svg>
              {observed && (
                <div
                  className="history-cursor"
                  style={{
                    left: x(observed.at) + "%",
                    top: y(observed.price) + "%",
                  }}
                />
              )}
              {observed &&
                (hover !== null || inspect !== null || event !== null) && (
                  <div
                    className="history-tooltip"
                    aria-hidden="true"
                    style={{
                      left:
                        "clamp(48px, " +
                        x(observed.at) +
                        "%, calc(100% - 48px))",
                      top: y(observed.price) > 36 ? "4%" : "63%",
                    }}
                  >
                    <b>
                      {sidePrice(observed.price, side)} {side}
                    </b>
                    <time>{utc(observed.at).slice(11, 19)} UTC</time>
                  </div>
                )}
              {publicEvents.map(([t, cluesAtTime], i) => {
                const position = x(t);
                const gap = Math.min(
                  i ? position - x(publicEvents[i - 1][0]) : 100,
                  i + 1 < publicEvents.length ? x(publicEvents[i + 1][0]) - position : 100,
                );
                const label = "Round " + cluesAtTime[0].round + " public clues at " + utc(t);
                return (
                  <button
                    type="button"
                    className="history-event-tick"
                    key={t}
                    aria-label={label}
                    title={label}
                    aria-pressed={event === t}
                    style={{ left: position + "%", width: "min(24px, " + gap + "%)" }}
                    onClick={() => selectClue(t)}
                  />
                );
              })}
            </div>
            <div className="history-times" aria-label="Time axis in UTC">
              {[start, (start + end) / 2, end].map((t, i) => (
                <span key={i}>
                  {tick(t)}
                  {i === 2 ? " UTC" : ""}
                </span>
              ))}
            </div>
          </div>
          <label className="history-scrub">
            Inspect observation
            <input
              type="range"
              min="0"
              max={Math.max(0, points.length - 1)}
              value={Math.max(0, index)}
              disabled={points.length < 2}
              aria-valuetext={
                observed
                  ? utc(observed.at) + " · " + sidePrice(observed.price, side)
                  : "No earlier observation"
              }
              onChange={(e) => pin(points[Number(e.target.value)].at)}
            />
          </label>
        </>
      )}
      {status && (
        <p role="status" className="fine">
          {status}
        </p>
      )}
      {!points.length && !status && (
        <p>No price observations have been recorded for this outcome.</p>
      )}
      {points.length === 1 && (
        <p className="fine">
          One observation recorded. Price change requires a second observation.
        </p>
      )}
      {points.length > 1 && priceRange[1] - priceRange[0] < 0.000001 && (
        <p className="fine">
          The recorded price was flat across{" "}
          {points.length.toLocaleString("en-US")} observations.
        </p>
      )}
      {!!publicEvents.length && (
        <div
          className="history-events"
          role="group"
          aria-label="Public clue events"
        >
          <strong>Public clue events</strong>
          <div>
            {publicEvents.map(([t, cs]) => (
              <button
                key={t}
                aria-pressed={event === t}
                onClick={() => selectClue(t)}
              >
                <span aria-hidden="true">◆</span> R{cs[0].round} ·{" "}
                {utc(t).slice(11, 19)}
              </button>
            ))}
          </div>
        </div>
      )}
      {(observed || eventClues) && (
        <div className="history-readout" aria-label="Observation details">
          {eventClues && (
            <p className="kicker">
              Round {eventClues[0].round} reveal · {utc(event!)}
            </p>
          )}
          {observed ? (
            <>
              <div>
                <b>
                  {sidePrice(observed.price, side)} {side}
                </b>
                <time dateTime={new Date(observed.at).toISOString()}>
                  {event !== null && observed.at !== event
                    ? "Last observed before the clue · "
                    : ""}
                  {utc(observed.at)}
                </time>
              </div>
              <p>
                Effective liquidity{" "}
                {observed.liquidity.toLocaleString("en-US", {
                  maximumFractionDigits: 6,
                })}{" "}
                · Routed volume to this time {money(observed.volumeRaw)} mock
                USDC
              </p>
            </>
          ) : (
            <p>No price observation at or before this clue.</p>
          )}
          {eventClues ? (
            <ul>
              {known.map((c) => (
                <li key={c.round + c.target}>
                  <b>
                    {seats.find((s) => s.id === c.target)?.name ??
                      "Participant"}
                  </b>{" "}
                  · {c.text}
                </li>
              ))}
            </ul>
          ) : (
            <details>
              <summary>
                Public clues at this observation ({known.length})
              </summary>
              {known.length ? (
                <ul>
                  {known.map((c) => (
                    <li key={c.round + c.target}>
                      R{c.round} ·{" "}
                      <b>
                        {seats.find((s) => s.id === c.target)?.name ??
                          "Participant"}
                      </b>{" "}
                      · {c.text}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No public clues had been released.</p>
              )}
            </details>
          )}
        </div>
      )}
      <div className="history-bounds">
        <span>
          Opened <b>{opened === undefined ? "Time unrecorded" : utc(opened)}</b>
        </span>
        <span>
          Trading deadline <b>{utc(deadline)}</b>
        </span>
      </div>
      <p className="fine">
        NO is the complement of this leg’s recorded YES price. Volume includes
        confirmed Infer-IQ collateral swaps.
      </p>
      {terminal && (
        <div className="actions">
          {receipt && (
            <a href={explorer(receipt)}>{winner} settlement receipt ↗</a>
          )}
          <Link href={"/receipt/" + match}>Match result ↗</Link>
        </div>
      )}
    </section>
  );
}
