"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Lineup } from "../../live/ui/agent-identity";
import type { PublicClue, Seat, MatchView } from "../../live/types";
import { MarketProgression, TradingClock } from "./market-progression";

type Props = {
  match: string;
  code: string;
  openedAt: number;
  start: number;
  gameEnd: number;
  deadline: number;
  seats: Seat[];
  clues: PublicClue[];
};
export function ProgressionReplay({
  match,
  code,
  openedAt,
  start,
  gameEnd,
  deadline,
  seats,
  clues,
}: Props) {
  const opening = openedAt * 1000,
    end = deadline * 1000;
  const [time, setTime] = useState(Math.max(opening, start - 7000)),
    [speed, setSpeed] = useState(0);
  const playhead = useCallback(() => time, [time]);
  useEffect(() => {
    if (!speed) return;
    let previous = performance.now(),
      timer: ReturnType<typeof setTimeout>;
    const advance = () => {
      clearTimeout(timer);
      const current = performance.now(),
        delta = (current - previous) * speed;
      previous = current;
      if (document.hidden) return;
      setTime((t) => Math.min(end, t + delta));
      timer = setTimeout(advance, 250);
    };
    const visibility = () => {
      previous = performance.now();
      advance();
    };
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [speed, end]);
  useEffect(() => {
    if (time >= end) setSpeed(0);
  }, [time, end]);
  const duration = (gameEnd - start) / 5,
    round = Math.max(1, Math.min(5, 1 + Math.floor((time - start) / duration)));
  const phase: MatchView["phase"] =
    time < start ? "opening" : time >= gameEnd ? "verifying" : "playing";
  const timeline = {
    job: {
      phase:
        time >= end
          ? ("CLOSED" as const)
          : time < start
            ? ("OPEN" as const)
            : ("LIVE" as const),
      openedAt,
      end: deadline,
      sigs: {},
      groups: [],
    },
    room: {
      seats,
      marketStatus: null,
      match: {
        start,
        end: gameEnd,
        round,
        roundEnd: start + round * duration,
        phase,
        history: clues.filter((c) => c.at <= time),
        result: null,
      },
    },
    fresh: true,
    funded: true,
    now: playhead,
    replay: true,
  };
  return (
    <main className="studio market-studio market-replay">
      <header className="market-masthead">
        <div className="studio-intro">
          <p className="kicker">Archived devnet replay · {code}</p>
          <h1>Battle replay</h1>
          <p>
            <Lineup seats={seats} />
          </p>
          <p>
            Recorded public clues and the original trading deadline. Orders are
            disabled in replay.
          </p>
        </div>
        <TradingClock {...timeline} jump={false} />
      </header>
      <div className="paper replay-controls">
        <button
          className="linebtn"
          onClick={() => {
            if (speed) {
              setSpeed(0);
            } else {
              if (time >= end) setTime(Math.max(opening, start - 7000));
              setSpeed(10);
            }
          }}
        >
          {speed ? "Pause replay" : "Play at 10×"}
        </button>
        <label>
          Replay time · {new Date(time).toISOString().slice(11, 19)} UTC
          <input
            type="range"
            min={opening}
            max={end}
            step={1000}
            value={Math.round(time / 1000) * 1000}
            onChange={(e) => {
              setSpeed(0);
              setTime(Number(e.target.value));
            }}
          />
        </label>
      </div>
      <MarketProgression {...timeline} />
      <Link className="linebtn" href={"/markets/" + match}>
        View confirmed result and settlement ↗
      </Link>
    </main>
  );
}
