"use client";
import Link from "next/link";
import { useState, useEffect, useCallback, useRef } from "react";
import { api, session } from "@/src/live/ui/api";
import {
  activeWallet,
  choose,
  disconnect,
  execute,
  faucet,
  previewPhantomApproval,
  readPhantomProof,
  recover,
  timeQuote,
  walletStorageChanged,
  type Quote,
  type PhantomProof,
} from "./wallet";
import { explorer } from "../model";
import { claimOutstanding } from "../claims";
type Position = {
  address: string;
  match: string;
  group: string;
  label: string;
  yes: string;
  no: string;
  sellableYes: string;
  sellableNo: string;
  resolved: boolean;
  claimable: string;
  realized: string | null;
  unrealized: string | null;
};
export type Positions = {
  owner: string;
  sol: number;
  usdcRaw: string;
  positions: Position[];
  closed: Position[];
  history: {
    signature: string;
    match: string;
    direction: string;
    units: string;
    output: string;
    at: number;
  }[];
};
export const units = (n: string | number) =>
  (Number(n) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 6 });
export function Portfolio({
  inspect,
  localReview = false,
}: {
  inspect?: string;
  localReview?: boolean;
}) {
  const [wallet, setWallet] = useState<ReturnType<typeof activeWallet>>(null),
    [snapshot, setData] = useState<Positions | null>(null),
    [busy, setBusy] = useState(false),
    [proof, setProof] = useState<PhantomProof | null>(null),
    [proofError, setProofError] = useState(""),
    [message, msg] = useState(""),
    [sig, setSig] = useState("");
  const request = useRef(0);
  const data = snapshot?.owner === wallet?.address ? snapshot : null;
  const phantomAddress =
    localReview && !inspect && wallet?.mode === "phantom" ? wallet.address : "";
  useEffect(() => {
    setProof(phantomAddress ? readPhantomProof(phantomAddress) : null);
    setProofError("");
  }, [phantomAddress]);
  const refresh = useCallback(
    async (w = activeWallet()) => {
      const generation = ++request.current;
      if (!w) return;
      await session();
      const positions = await api<Positions>(
        "portfolio?wallet=" + encodeURIComponent(w.address),
      );
      if (
        request.current === generation &&
        (inspect || activeWallet()?.address === w.address)
      )
        setData(positions);
      return positions;
    },
    [inspect],
  );
  useEffect(() => {
    const sync = () => {
      const selected = inspect
        ? { address: inspect, mode: "view" }
        : activeWallet();
      setWallet((w) =>
        w?.address === selected?.address && w?.mode === selected?.mode
          ? w
          : selected,
      );
      if (!selected) setData(null);
      if (!document.hidden) refresh(selected).catch((e) => msg(e.message));
    };
    const storage = (event: StorageEvent) => {
      if (walletStorageChanged(event)) sync();
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("storage", storage);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("storage", storage);
    };
  }, [inspect, refresh]);
  const awaitingSettlement = data?.positions.some((p) => !p.resolved);
  useEffect(() => {
    if (!wallet || !awaitingSettlement) return;
    const timer = setInterval(() => {
      if (!document.hidden) refresh(wallet).catch((e) => msg(e.message));
    }, 20000);
    return () => clearInterval(timer);
  }, [awaitingSettlement, wallet, refresh]);
  async function handle(op: string, address?: string) {
    if (inspect) return;
    setBusy(true);
    msg("");
    let claimed = 0;
    try {
      if (["burner", "phantom", "solflare"].includes(op)) {
        const w = await choose(op);
        setWallet(w);
        await refresh(w);
      } else if (op === "approval" && localReview) {
        setProofError("");
        setProof(await previewPhantomApproval());
      } else if (op === "disconnect") {
        disconnect();
        setWallet(null);
        setData(null);
      } else if (op === "fund" && wallet) {
        const r = await faucet(wallet.address);
        msg(
          "Faucet issued " +
            r.amount +
            " mock USDC and " +
            (r.sol ?? 0) +
            " devnet SOL.",
        );
        setSig(r.signature);
        await refresh();
      } else if (op === "claim" || op === "all") {
        if (!wallet || activeWallet()?.address !== wallet.address)
          throw Error("Reconnect the wallet for these positions.");
        const current = await refresh(wallet);
        if (!current) throw Error("Unable to read current positions.");
        const count = await claimOutstanding(
          current.positions,
          address,
          async (p) => {
            const started = performance.now();
            const q = await api<Quote>("quote", {
              type: "claim",
              wallet: wallet.address,
              match: p.match,
              leg: p.address,
            });
            return execute(timeQuote(q, started), p.match, p.address, {
              kind: "claim",
            });
          },
          (address, signature) => {
            claimed++;
            setSig(signature);
            setData(
              (previous) =>
                previous && {
                  ...previous,
                  positions: previous.positions.map((p) =>
                    p.address === address ? { ...p, claimable: "0" } : p,
                  ),
                },
            );
          },
        );
        msg(count ? "Claims confirmed." : "No winning shares remain to claim.");
        await refresh();
      } else {
        const s = await recover();
        if (s) setSig(s);
        await refresh();
        msg(s ? "Transaction confirmed." : "Balances refreshed.");
      }
    } catch (e) {
      if (op === "approval") setProofError((e as Error).message);
      msg(
        (claimed ? claimed + " position(s) claimed. " : "") +
          (e as Error).message,
      );
      if (op === "claim" || op === "all") await refresh().catch(() => {});
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="studio">
      <div className="studio-intro">
        <p className="kicker">Solana devnet</p>
        <h1>{inspect ? "Wallet activity." : "Your portfolio."}</h1>
        <p>
          Balances, positions and winning shares from your chosen test wallet.
        </p>
      </div>
      <p className="network-label">Devnet · Test funds · No monetary value</p>
      <section className="paper">
        <h2>
          {inspect
            ? "Public devnet address"
            : wallet
              ? "Connected wallet"
              : "Choose your wallet"}
        </h2>
        {inspect ? (
          <>
            <code className="hash">{inspect}</code>
            <p>Read-only portfolio</p>
            <Link href="/portfolio">Open your wallet ↗</Link>
          </>
        ) : wallet ? (
          <>
            <code className="hash">{wallet.address}</code>
            <p>
              {wallet.mode === "burner" ? "Browser burner wallet" : wallet.mode}
            </p>
            <div className="actions">
              <button
                className="linebtn"
                disabled={busy}
                onClick={() => handle("refresh")}
              >
                Refresh / reconcile
              </button>
              <button
                className="linebtn"
                disabled={busy}
                onClick={() => handle("disconnect")}
              >
                Disconnect
              </button>
              {localReview && wallet.mode === "phantom" && (
                <button
                  className="linebtn"
                  disabled={busy}
                  onClick={() => handle("approval")}
                >
                  Verify Phantom approval · unsent memo
                </button>
              )}
            </div>
            {phantomAddress && proof?.address === phantomAddress && (
              <div role="status">
                <p>
                  Phantom signature verified locally. The memo was never
                  broadcast.
                </p>
                <small>
                  Verified{" "}
                  <time dateTime={proof.verifiedAt}>{proof.verifiedAt}</time> ·
                  Signature fingerprint{" "}
                  <code className="hash">{proof.reference}</code>
                </small>
              </div>
            )}
            {phantomAddress && proofError && <p role="alert">{proofError}</p>}
          </>
        ) : (
          <>
            <p>
              A burner key stays in this browser. Clearing site data loses
              access. Use it only for devnet test funds.
            </p>
            <div className="actions">
              {["burner", "phantom", "solflare"].map((mode) => (
                <button
                  className={mode === "burner" ? "primary" : "linebtn"}
                  disabled={busy}
                  key={mode}
                  onClick={() => handle(mode)}
                >
                  {mode === "burner" ? "Use browser burner" : "Connect " + mode}
                </button>
              ))}
            </div>
          </>
        )}
      </section>
      {wallet && (
        <section className="paper">
          <h2>Balances</h2>
          <p className="big-number">
            {data ? units(data.usdcRaw) : "…"} <small>mock USDC</small>
          </p>
          <p>{data ? data.sol : "…"} devnet SOL</p>
          {!inspect && (
            <button
              className="linebtn"
              disabled={busy}
              onClick={() => handle("fund")}
            >
              Request test funds
            </button>
          )}
        </section>
      )}
      <section className="paper">
        <h2>Positions</h2>
        {data?.positions.length ? (
          <>
            {data.positions.map((p) => (
              <div className="event-row" key={p.address}>
                <div>
                  <Link href={"/markets/" + p.match}>
                    <strong>{p.label}</strong>
                  </Link>
                  <small>
                    {units(p.yes)} YES · {units(p.no)} NO
                  </small>
                  <small>
                    {p.realized === null
                      ? "Cost basis unavailable"
                      : "Realized " +
                        units(p.realized) +
                        " · Unrealized " +
                        (p.unrealized === null ? "—" : units(p.unrealized)) +
                        " mock USDC"}
                  </small>
                </div>
                {!inspect && p.claimable !== "0" && (
                  <button
                    disabled={busy}
                    className="linebtn"
                    onClick={() => handle("claim", p.address)}
                  >
                    Claim {units(p.claimable)}
                  </button>
                )}
              </div>
            ))}
            {!inspect && data.positions.some((p) => p.claimable !== "0") && (
              <button
                className="primary"
                disabled={busy}
                onClick={() => handle("all")}
              >
                Claim all winning positions
              </button>
            )}
          </>
        ) : (
          <p>
            {wallet
              ? data
                ? "No recorded Infer-IQ positions in this wallet."
                : message
                  ? "Positions unavailable."
                  : "Reading onchain positions…"
              : "Connect a wallet to read its onchain positions."}
          </p>
        )}
      </section>
      {!!data?.closed?.length && (
        <section className="paper">
          <h2>Closed positions</h2>
          {data.closed.map((p) => (
            <p key={p.address}>
              <Link href={"/markets/" + p.match}>{p.label} ↗</Link> ·{" "}
              {p.realized === null
                ? "Cost basis unavailable"
                : "Realized " + units(p.realized) + " mock USDC"}
            </p>
          ))}
        </section>
      )}
      {!!data?.history?.length && (
        <details className="paper">
          <summary>Confirmed wallet activity</summary>
          {data.history.map((t) => (
            <a
              className="event-row"
              key={t.signature}
              href={explorer(t.signature)}
            >
              <strong>
                {t.direction === "claim"
                  ? "Redemption"
                  : t.direction.replace("To", " → ").toUpperCase()}
              </strong>
              <span>
                {units(t.units)} in · {units(t.output)} out ↗
              </span>
            </a>
          ))}
        </details>
      )}
      {!!data && (data.positions.length > 0 || data.closed.length > 0) && (
        <p className="fine">
          P&amp;L uses recorded app trades and average cost. Open positions use
          the accrued spot price. Network fees and trades outside this app are
          outside this calculation. An incomplete token history leaves the cost
          basis unavailable.
        </p>
      )}
      <p role="status">{busy ? "Working…" : message}</p>
      {sig && <a href={explorer(sig)}>Transaction receipt ↗</a>}
    </main>
  );
}
