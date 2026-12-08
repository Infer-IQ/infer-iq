"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, session } from "./api";
import { creditText } from "../types";
import type { PerformanceSummary } from "../performance";
import { Form } from "./form";
type Account = {
  id: string;
  credits: number;
  email: string | null;
  emailEnabled: boolean;
  stats: PerformanceSummary;
  ledger: { created: number; kind: string; cents: number }[];
};
export function Profile() {
  const [data, set] = useState<Account | null>(null),
    [effects, setEffects] = useState("auto"),
    [email, setEmail] = useState(""),
    [code, setCode] = useState(""),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [message, msg] = useState("");
  useEffect(() => {
    session()
      .then(() => api<Account>("account"))
      .then(set)
      .catch((e) => msg(e.message));
    setEffects(document.documentElement.dataset.effects || "auto");
  }, []);
  async function act(which: string) {
    setBusy(true);
    msg("");
    try {
      if (which === "refill") set(await api("replenish", {}));
      else if (which === "request") {
        await api("email", { type: which, email });
        setSent(true);
        msg("Check your inbox.");
      } else {
        await api("email", { type: which, email, code });
        set(await api("account"));
      }
    } catch (e) {
      msg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="studio">
      <div className="studio-intro">
        <p className="kicker">Player profile</p>
        <h1>Your record.</h1>
        <p>{data?.email ?? "Guest profile on this browser"}</p>
      </div>
      <div className="entry-grid">
        <section className="paper">
          <h2>Practice account</h2>
          <p className="big-number">
            {data ? creditText(data.credits) : "…"} <small>IQ</small>
          </p>
          <p>Free, non-redeemable practice credits.</p>
          <button
            className="primary"
            disabled={busy || !data}
            onClick={() => act("refill")}
          >
            Refill 1,000 IQ
          </button>
          <ul className="roster">
            {data?.ledger.map((l, i) => (
              <li key={i}>
                <span>{l.kind}</span>
                <b>
                  {l.cents > 0 ? "+" : ""}
                  {creditText(l.cents)}
                </b>
              </li>
            ))}
          </ul>
        </section>
        <div>
          {data && <Form stats={data.stats} label="Practice form" />}
          <section className="paper">
            <Link href="/play">Play a match ↗</Link>
            <h3>Portfolio</h3>
            <Link href="/portfolio">Devnet wallet and positions ↗</Link>
          </section>
        </div>
      </div>
      <section className="paper">
        <h2>Appearance</h2>
        <label>
          Material detail
          <select
            value={effects}
            onChange={(e) => {
              const v = e.target.value;
              setEffects(v);
              document.documentElement.dataset.effects = v;
              try {
                localStorage.setItem("infer-effects", v);
              } catch {}
            }}
          >
            {["auto", "high", "balanced", "lightweight"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </section>
      <section className="paper">
        <h2>Email sign-in</h2>
        {data?.email ? (
          <>
            <p>Signed in as {data.email}</p>
            <button
              className="linebtn"
              onClick={async () => {
                try {
                  await api("logout", {});
                  location.reload();
                } catch (e) {
                  msg((e as Error).message);
                }
              }}
            >
              Sign out
            </button>
          </>
        ) : data?.emailEnabled ? (
          <>
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            {sent && (
              <label>
                Six-digit code
                <input
                  inputMode="numeric"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </label>
            )}
            <button
              className="linebtn"
              disabled={busy}
              onClick={() => act(sent ? "verify" : "request")}
            >
              {sent ? "Verify code" : "Send code"}
            </button>
          </>
        ) : (
          <p>
            Email delivery is unconfigured on this preview. Guest play is
            available.
          </p>
        )}
      </section>
      <p role="status">{message}</p>
    </main>
  );
}
