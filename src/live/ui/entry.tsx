"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, session } from "./api";
import type { Pool, RoomView } from "../types";
export function Entry() {
  const router = useRouter(),
    [pool, setPool] = useState<Pool>("players"),
    [size, setSize] = useState(3),
    [solo, setSolo] = useState(true),
    [name, setName] = useState(""),
    [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function create() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await session();
      const r = await api<RoomView>("rooms", {
        type: "create",
        pool,
        size,
        solo,
        name: name.trim() || "Guest",
      });
      router.push("/play/room/" + r.code);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <main className="studio">
      <div className="studio-intro">
        <p className="kicker">Football · Practice</p>
        <h1>Read the room.</h1>
        <p>
          Choose the truth you reveal. Identify every opponent before the fifth
          round ends.
        </p>
      </div>
      <div className="entry-grid">
        <section className="paper setup">
          <h2>Set up a match</h2>
          <fieldset>
            <legend>Card collection</legend>
            <div className="options">
              {(["players", "clubs"] as const).map((p) => (
                <button
                  className="deck-choice"
                  aria-pressed={pool === p}
                  onClick={() => setPool(p)}
                  key={p}
                >
                  <i className={"mini-art " + p} aria-hidden="true" />
                  <b>Football {p}</b>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Participants</legend>
            <div className="segments">
              {[2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  aria-pressed={size === n}
                  onClick={() => setSize(n)}
                >
                  {n} seats
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Room type</legend>
            <div className="segments">
              <button aria-pressed={solo} onClick={() => setSolo(true)}>
                Solo practice
              </button>
              <button aria-pressed={!solo} onClick={() => setSolo(false)}>
                With friends
              </button>
            </div>
          </fieldset>
          <label>
            Your display name
            <input
              maxLength={30}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Guest"
              autoComplete="nickname"
            />
          </label>
          <button className="primary" disabled={busy} onClick={create}>
            {busy ? "Creating room…" : "Create practice room"}{" "}
            <span aria-hidden="true">↗</span>
          </button>
          <p role="alert">{error}</p>
        </section>
        <aside className="entry-side">
          <div className="playing-card sample">
            <span>INFER-IQ</span>
            <i className="cipher-mark" aria-hidden="true" />
            <div>
              <small>{size * 5} candidate identities</small>
              <strong>Football {pool}</strong>
            </div>
          </div>
          <div className="paper">
            <h2>Have a room code?</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                router.push("/play/room/" + code.trim().toUpperCase());
              }}
            >
              <label>
                Invitation code
                <input
                  required
                  maxLength={10}
                  minLength={10}
                  pattern="[a-fA-F0-9]{10}"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoCapitalize="characters"
                />
              </label>
              <button className="linebtn">Find room</button>
            </form>
          </div>
        </aside>
      </div>
      <p className="fine">
        Five one-minute rounds · 5 free Practice IQ Credits per seat · 95% of
        the pool goes to the winner. Credits have no monetary value.{" "}
        <Link href="/profile">Your credits</Link>
      </p>
    </main>
  );
}
