"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { RoomView, MatchView } from "../../live/types";
import type { MarketJob } from "../model";
import {
  evidenceAt,
  marketProgress,
  milestones,
  minuteClock,
  settlementStatus,
} from "../progression";
import { useDisplayTime } from "./book-feed";

type Props = {
  job: Pick<MarketJob, "phase" | "end" | "openedAt" | "sigs"> & {
    groups: { legs: { address: string }[] }[];
  };
  room:
    | (Pick<RoomView, "seats" | "marketStatus"> & {
        match: Pick<
          MatchView,
          | "start"
          | "end"
          | "round"
          | "roundEnd"
          | "phase"
          | "history"
          | "result"
        > | null;
      })
    | null;
  now: () => number;
  funded: boolean;
  fresh: boolean;
  replay?: boolean;
};
function LockMark() {
  return (
    <svg
      className="market-lock"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    >
      <path className="lock-shackle" d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3" />
      <rect x="4.5" y="10" width="15" height="11" rx="2.5" />
      <path d="M12 14v3" />
    </svg>
  );
}
export function TradingClock({
  job,
  room,
  now,
  funded,
  fresh,
  jump,
  replay,
}: Props & { jump: boolean }) {
  const terminal = ["CLAIMABLE", "CANCELLED", "FAILED"].includes(job.phase);
  const time = useDisplayTime(now, !terminal && !replay);
  const state = marketProgress(job, room?.match, time, funded);
  const label = state.closed
    ? "Trading locked"
    : !fresh && !terminal
      ? "Updating market status"
      : state.open
        ? replay
          ? "Market was live"
          : "Market is live"
        : job.phase === "FAILED"
          ? "Market unavailable"
          : "Awaiting market opening";
  return (
    <aside
      className="trade-clock"
      data-urgency={state.urgency}
      data-live={state.open && fresh}
      aria-label="Market trading status"
    >
      <strong className="market-status" role="status">
        {state.closed ? <LockMark /> : <i aria-hidden="true" />}
        {label}
      </strong>
      <span className="clock-caption">
        {state.closed
          ? "Market closed"
          : state.open
            ? "Time remaining to trade"
            : "Trading deadline"}
      </span>
      {state.open ? (
        <time
          className="clock-figure"
          aria-live="off"
          dateTime={"PT" + state.remaining + "S"}
        >
          {minuteClock(state.remaining)}
        </time>
      ) : (
        <span className="clock-fixed">
          {new Date(job.end * 1000).toISOString().slice(11, 19)} UTC
        </span>
      )}
      {state.open && (
        <span className="clock-sub">
          {state.urgency === "seconds"
            ? "Final seconds to trade"
            : state.urgency === "minute"
              ? "Final minute to trade"
              : state.preMatch !== null
                ? "Battle starts in " + minuteClock(state.preMatch)
                : state.round
                  ? "Round " + state.round + " of 5"
                  : "Awaiting battle start"}
        </span>
      )}
      {state.closed && <span className="clock-sub">Trading has ended.</span>}
      {jump && (
        <a className="timeline-jump" href="#battle-timeline-title">
          Match progression ↓
        </a>
      )}
    </aside>
  );
}
const utc = (n: number) => new Date(n).toISOString().slice(11, 19) + " UTC";
export function MarketProgression({
  job,
  room,
  now,
  funded,
  fresh,
  inspectAt,
  replay,
}: Props & { inspectAt?: (cutoff: number) => void }) {
  const match = room?.match,
    time = useDisplayTime(
      now,
      !replay && !["CLAIMABLE", "CANCELLED", "FAILED"].includes(job.phase),
    );
  const state = marketProgress(job, match, time, funded);
  const [inspect, setInspect] = useState<number | null>(null),
    [announcement, announce] = useState("");
  const history = match?.history,
    last = history?.at(-1);
  const event = useRef<{ round: number; last: number; closed: boolean } | null>(
    null,
  );
  useEffect(() => {
    if (!match) return;
    const next = {
        round: state.completed,
        last: last?.at ?? 0,
        closed: state.closed,
      },
      prior = event.current;
    event.current = next;
    if (!prior) return;
    const message =
      next.closed && !prior.closed
        ? "Trading locked. Market closed."
        : next.round > prior.round && next.round <= 4
          ? "Round " +
            next.round +
            " complete · " +
            (next.round === 3 || history?.some((c) => c.round === next.round)
              ? milestones[next.round - 1]
              : "Round complete")
          : next.last > prior.last && last
            ? "Round " + last.round + " · New public clues"
            : "";
    if (message) announce(message);
  }, [state.completed, state.closed, last, history, match]);
  useEffect(() => {
    if (!announcement) return;
    const timer = setTimeout(() => announce(""), 3200);
    return () => clearTimeout(timer);
  }, [announcement]);
  const selected = inspect ?? last?.round ?? (state.round || 1);
  const clues = match ? evidenceAt(match.history, match, selected, time) : [];
  const latest = clues.filter((c) => c.round === selected);
  const status = settlementStatus(job.phase, state.closed);
  const progress = state.progress,
    endpoint = progress <= 0.2 ? progress * 50 : 10 + (progress - 0.2) * 100;
  const confirmed = job.groups
    .flatMap((g) => g.legs)
    .filter((l) => job.sigs["settle/" + l.address]).length;
  const total = job.groups.reduce((n, g) => n + g.legs.length, 0);
  const names = new Map(room?.seats.map((s) => [s.id, s.name]));
  return (
    <section
      className="paper market-timeline"
      aria-labelledby="battle-timeline-title"
      data-locked={state.closed}
    >
      <div className="timeline-heading">
        <div>
          <p className="kicker">Battle progression</p>
          <h2 id="battle-timeline-title">
            {state.closed
              ? "Trading locked"
              : state.preMatch !== null
                ? "Before the first clue"
                : state.round
                  ? "Round " + state.round + " of 5"
                  : "Awaiting the battle"}
          </h2>
        </div>
        {state.closed ? (
          <LockMark />
        ) : state.preMatch !== null ? (
          <span className="pre-clock">
            Starts in {minuteClock(state.preMatch)}
          </span>
        ) : null}
      </div>
      <div className="timeline-track" aria-label="Match progression">
        <svg
          className="timeline-line"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 79 L90 16"
            className="timeline-baseline"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <svg
          className="timeline-line timeline-active"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{
            clipPath: state.closed
              ? "none"
              : "inset(0 " + (100 - endpoint) + "% 0 0)",
          }}
        >
          <path
            d="M0 79 L90 16"
            className="timeline-fill"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <ol>
          {milestones.map((caption, i) => {
            const n = i + 1,
              complete = n === 5 ? state.closed : state.completed >= n,
              evidence = history?.some((c) => c.round === n);
            const text =
              n === 3 || n === 5 || evidence ? caption : "Round complete";
            return (
              <li
                key={n}
                style={{ "--round": i } as CSSProperties}
                data-done={complete}
                data-inspect={inspect === n}
              >
                <button
                  type="button"
                  disabled={!complete && !evidence && state.round !== n}
                  aria-controls="market-public-evidence"
                  aria-pressed={inspect === n}
                  onClick={() => {
                    setInspect(n);
                    if (match)
                      inspectAt?.(
                        Math.min(
                          time,
                          match.start + ((match.end - match.start) * n) / 5,
                        ),
                      );
                  }}
                >
                  <small>{n === 5 ? "Decision" : "Round " + n}</small>
                  <strong>{n === 5 ? "Locked" : n * 20 + "%"}</strong>
                  <i aria-hidden="true" />
                </button>
                {complete && <span>{text}</span>}
              </li>
            );
          })}
        </ol>
      </div>
      <p className="timeline-announcement" role="status">
        {announcement}
      </p>
      <div className="market-evidence" id="market-public-evidence">
        <div className="evidence-head">
          <strong>
            {inspect
              ? "Public evidence through round " + inspect
              : "Latest public clues"}
          </strong>
          {inspect && (
            <button type="button" onClick={() => setInspect(null)}>
              Latest
            </button>
          )}
        </div>
        {(inspect ? clues : latest).length ? (
          <ul>
            {(inspect ? clues : latest).map((c) => (
              <li key={c.target + "/" + c.round + "/" + c.at}>
                <span>
                  <b>{names.get(c.target) ?? c.target}</b> · R{c.round} ·{" "}
                  <time dateTime={new Date(c.at).toISOString()}>
                    {utc(c.at)}
                  </time>
                </span>
                <p>{c.text}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            {state.preMatch !== null
              ? "The first public clues appear during Round 1."
              : "No public football clues listed for this stage."}
          </p>
        )}
        {inspect === 3 && state.completed >= 3 && (
          <p>Round 3 investigation complete. Only public clues appear here.</p>
        )}
      </div>
      {status && (
        <div className="settlement-progress" role="status">
          {match?.result && <span>Results revealed · Commitment verified</span>}
          <strong>{status}</strong>
          {job.phase === "RESOLVING" && (
            <p>
              {confirmed} of {total} outcome confirmations recorded. Settlement
              is in progress.
            </p>
          )}
          {job.phase === "VERIFYING" && (
            <p>Checking the match commitment before settling the outcomes.</p>
          )}
          {job.phase === "CLAIMABLE" && (
            <p>Winning shares are available to claim.</p>
          )}
          {room?.marketStatus &&
            /held|retry pending|waiting for/i.test(room.marketStatus) &&
            !["CLAIMABLE", "CANCELLED"].includes(job.phase) && (
              <p>{room.marketStatus}</p>
            )}
        </div>
      )}
      {!fresh && !state.closed && (
        <p className="timeline-reconnect">Refreshing market status…</p>
      )}
    </section>
  );
}
