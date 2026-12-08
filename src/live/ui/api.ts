"use client";
import { useEffect, useRef, useState } from "react";
import type { Action, RoomView } from "../types";
let guest: Promise<void> | undefined;
const requestId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
export async function api<T>(
  path: string,
  body?: Record<string, unknown>,
  key?: string,
  signal?: AbortSignal,
): Promise<T> {
  const r = await fetch("/api/live/" + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    signal,
    headers: body
      ? {
          "Content-Type": "application/json",
          "Idempotency-Key": key ?? requestId(),
        }
      : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "Unable to connect.");
  return data;
}
export async function session() {
  guest ??= api("session", {})
    .then(() => undefined)
    .catch((e) => {
      guest = undefined;
      throw e;
    });
  await guest;
}
export function useRoom(code: string, spectator = false, enabled = true) {
  const [room, setRoom] = useState<RoomView | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const current = useRef<RoomView | null>(null),
    currentCode = useRef(code.toUpperCase()),
    active = useRef(false),
    posting = useRef(false);
  const accept = (r: RoomView) => {
    if (
      active.current &&
      r.code === currentCode.current &&
      (!current.current || r.version >= current.current.version)
    ) {
      current.current = r;
      setRoom(r);
    }
  };
  useEffect(() => {
    if (!enabled) return;
    currentCode.current = code.toUpperCase();
    active.current = true;
    current.current = null;
    setRoom(null);
    let disposed = false,
      timer: ReturnType<typeof setTimeout>,
      loading = false;
    const refresh = async () => {
      clearTimeout(timer);
      if (disposed || loading) return;
      loading = true;
      try {
        if (!spectator) await session();
        const r = await api<RoomView | { unchanged: true }>(
          "rooms/" +
            code +
            "?watch=" +
            Number(spectator) +
            "&since=" +
            (current.current?.version ?? -1),
        );
        if (!disposed && !("unchanged" in r)) accept(r);
      } catch (e) {
        if (!disposed) setError((e as Error).message);
      } finally {
        loading = false;
        if (!disposed)
          timer = setTimeout(
            refresh,
            document.hidden
              ? 12000
              : current.current?.status === "results"
                ? 7000
                : 1500,
          );
      }
    };
    void refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      disposed = true;
      active.current = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [code, spectator, enabled]);
  async function act(action: Action) {
    if (posting.current || !current.current) return false;
    posting.current = true;
    setBusy(true);
    setError("");
    const r = current.current;
    try {
      const body = {
          ...action,
          version: r.version,
          match: r.match?.id,
          round: r.match?.round,
          info: r.match?.info,
        },
        key = requestId();
      let next: RoomView;
      try {
        next = await api("rooms/" + code, body, key);
      } catch (e) {
        if (!(e instanceof TypeError)) throw e;
        next = await api("rooms/" + code, body, key);
      }
      accept(next);
      return true;
    } catch (e) {
      setError((e as Error).message);
      try {
        accept(await api("rooms/" + code));
      } catch {}
      return false;
    } finally {
      posting.current = false;
      setBusy(false);
    }
  }
  return { room, error, busy, act };
}
