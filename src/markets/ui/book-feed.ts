"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../live/ui/api";
import type { MarketJob } from "../model";

type Snapshot = { job: MarketJob; revision: number; serverNow: number };
const terminal = (phase: MarketJob["phase"]) =>
  phase === "CLAIMABLE" || phase === "CANCELLED";
export function useBookFeed<T extends Snapshot>(initial: T) {
  const [book, setBook] = useState(initial),
    [fresh, setFresh] = useState(terminal(initial.job.phase));
  const [anchor, setAnchor] = useState<{ at: number; mark: number | null }>({
    at: initial.serverNow,
    mark: null,
  });
  const latest = useRef(initial);
  const now = useCallback(
    () =>
      anchor.at + (anchor.mark === null ? 0 : performance.now() - anchor.mark),
    [anchor],
  );
  useEffect(() => {
    if (terminal(initial.job.phase)) return;
    let disposed = false,
      serial = 0;
    let poll: ReturnType<typeof setTimeout>,
      stale: ReturnType<typeof setTimeout>,
      controller: AbortController | undefined;
    const read = async () => {
      clearTimeout(poll);
      if (
        disposed ||
        document.hidden ||
        !navigator.onLine ||
        terminal(latest.current.job.phase)
      )
        return;
      controller?.abort();
      controller = new AbortController();
      const token = ++serial,
        sent = performance.now();
      try {
        const next = await api<T>(
          "book/" + initial.job.match,
          undefined,
          undefined,
          controller.signal,
        );
        if (disposed || token !== serial) return;
        if (
          next.job.match === initial.job.match &&
          next.revision >= latest.current.revision &&
          next.serverNow >= latest.current.serverNow
        ) {
          const mark = performance.now();
          latest.current = next;
          setBook(next);
          setAnchor({ at: next.serverNow + (mark - sent) / 2, mark });
          setFresh(true);
          clearTimeout(stale);
          if (!terminal(next.job.phase))
            stale = setTimeout(() => setFresh(false), 30000);
        }
      } catch {
        if (!disposed && token === serial) setFresh(false);
      } finally {
        if (
          !disposed &&
          token === serial &&
          !terminal(latest.current.job.phase) &&
          !document.hidden
        ) {
          const j = latest.current.job;
          poll = setTimeout(
            read,
            latest.current.serverNow >= j.end * 1000 ||
              ["CLOSED", "VERIFYING", "RESOLVING", "CANCELLING"].includes(
                j.phase,
              )
              ? 2500
              : 10000,
          );
        }
      }
    };
    const resume = () => {
      if (terminal(latest.current.job.phase)) return;
      ++serial;
      controller?.abort();
      clearTimeout(poll);
      setFresh(false);
      if (!document.hidden && navigator.onLine) void read();
    };
    setAnchor({ at: initial.serverNow, mark: performance.now() });
    void read();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    window.addEventListener("pageshow", resume);
    window.addEventListener("offline", resume);
    return () => {
      disposed = true;
      controller?.abort();
      clearTimeout(poll);
      clearTimeout(stale);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("offline", resume);
    };
  }, [initial]);
  return { book, now, fresh };
}

export function useDisplayTime(now: () => number, running: boolean) {
  const [value, setValue] = useState(now);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      const t = now();
      setValue(t);
      if (running && !document.hidden)
        timer = setTimeout(tick, 1002 - (t % 1000));
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [now, running]);
  return value;
}
