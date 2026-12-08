"use client";
import { ArchiveNotes } from "../../live/ui/archive-notes";
import { AgentMark, Lineup } from "../../live/ui/agent-identity";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, session, useRoom } from "@/src/live/ui/api";
import { Dossier } from "@/src/live/ui/match";
import { TradingClock, MarketProgression } from "./market-progression";
import { useBookFeed } from "./book-feed";
import type { RoomView } from "@/src/live/types";
import { agents } from "../../live/profiles";
import { activeWallet, walletStorageChanged } from "./wallet";
import { OrderTicket } from "./order-ticket";
import { PriceHistory } from "./price-history";
import type { HistoryPage } from "../history";
import type { OrderSide } from "../order";
import { selectedGroup, type MarketKind } from "../order";
import { fundedGroup, marketHref, watchHref } from "../navigation";
import {
  marketStatusLabel,
  explorer,
  tradingFrom,
  tradingOpen,
  type Direction,
  type MarketJob,
  type Observation,
} from "../model";
import { units, type Positions } from "./portfolio";
type Trade = {
  owner: string;
  signature: string;
  direction: string;
  units: string;
  output: string;
  engineering: number;
  at: number;
};
type Book = {
  job: MarketJob;
  revision: number;
  serverNow: number;
  observations: Observation[];
  trades: Trade[];
  collateral: Record<string, number>;
  archive: RoomView | null;
  publicRoom?: RoomView | null;
};
const labels: Record<Direction, string> = {
  usdcToYes: "Buy YES",
  usdcToNo: "Buy NO",
  yesToUsdc: "Sell YES",
  noToUsdc: "Sell NO",
  yesToNo: "YES → NO",
  noToYes: "NO → YES",
};
export function BookUI({
  initial,
  initialGroup,
  initialOutcome,
  initialHistory,
  localReview = false,
}: {
  initial: Book;
  initialGroup?: string;
  initialOutcome?: string;
  initialHistory?: HistoryPage;
  localReview?: boolean;
}) {
  const { book, now, fresh } = useBookFeed(initial),
    j = book.job,
    terminal = j.phase === "CLAIMABLE" || j.phase === "CANCELLED",
    { room: activeRoom } = useRoom(j.code, true, !terminal && !book.archive),
    room =
      book.archive ??
      (activeRoom?.match?.id === j.match
        ? activeRoom
        : (initial.publicRoom ?? null));
  const first = j.groups.find((g) => g.id === initialGroup) ?? j.groups[0];
  const [kind, setKind] = useState<MarketKind>(
    first?.target ? "identity" : "winner",
  );
  const [target, setTarget] = useState(
    first?.target ?? j.groups.find((g) => g.target)?.target ?? "",
  );
  const [selected, setLeg] = useState(
    first?.legs.find((l) => l.address === initialOutcome)?.address ??
      first?.legs[0]?.address ??
      "",
  );
  const winnerGroup = selectedGroup(j.groups, "winner", "");
  const participants =
    room?.seats.map((s) => ({ id: s.id, name: s.name, agent: s.agent })) ??
    winnerGroup?.legs.map((l) => ({ id: l.key, name: l.label, agent: null })) ??
    j.groups.flatMap((g) => {
      if (!g.target) return [];
      const profile = agents.find((a) => "bot-" + a.id === g.target);
      return [
        {
          id: g.target,
          name: profile?.name ?? g.target,
          agent: profile?.id ?? null,
        },
      ];
    });
  const agent = participants.find((p) => p.id === target);
  const group = selectedGroup(j.groups, kind, target);
  const leg = group?.legs.find((l) => l.address === selected) ?? group?.legs[0];
  const funded = !!group && fundedGroup(j, group);
  function remember(next: typeof group, address?: string) {
    const url = marketHref(
      j.match,
      next?.id,
      address ?? next?.legs[0]?.address,
    );
    if (window.location.pathname + window.location.search !== url)
      window.history.replaceState(null, "", url);
  }
  useEffect(() => {
    const restore = () => {
      const url = new URL(window.location.href);
      if (url.pathname !== marketHref(initial.job.match)) return;
      const restored = initial.job.groups.find(
        (g) => g.id === url.searchParams.get("group"),
      );
      if (!restored) return;
      setKind(restored.target ? "identity" : "winner");
      if (restored.target) setTarget(restored.target);
      setLeg(
        restored.legs.find((l) => l.address === url.searchParams.get("outcome"))
          ?.address ??
          restored.legs[0]?.address ??
          "",
      );
    };
    restore();
    window.addEventListener("popstate", restore);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("pageshow", restore);
    };
  }, [initial.job]);
  const [wallet, setWallet] = useState(""),
    [busy, setBusy] = useState(false),
    [tab, setTab] = useState("Market");
  const [snapshot, setSnapshot] = useState<Positions | null>(null),
    [positionError, setPositionError] = useState("");
  const positions = snapshot?.owner === wallet ? snapshot : null;
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const [clock, setClock] = useState(initial.serverNow);
  const opens = tradingFrom(j);
  useEffect(() => {
    const tick = () => setClock(now());
    const timers = [opens * 1000, j.end * 1000]
      .map((t) => t - now())
      .filter((ms) => ms >= 0 && ms < 2147483646)
      .map((ms) => setTimeout(tick, ms + 1));
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      timers.forEach(clearTimeout);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [opens, j.end, now]);
  const live = tradingOpen(j, clock / 1000);
  const needBalances =
    tab === "Positions" || (tab === "Market" && (live || terminal));
  useEffect(() => {
    if (!wallet || !needBalances) return;
    const controller = new AbortController();
    let reading = false;
    const read = async () => {
      if (reading || document.hidden) return;
      reading = true;
      try {
        await session();
        const p = await api<Positions>(
          "portfolio?wallet=" + encodeURIComponent(wallet),
          undefined,
          undefined,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setSnapshot(p);
          setPositionError("");
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          setSnapshot(null);
          setPositionError((e as Error).message);
        }
      } finally {
        reading = false;
      }
    };
    setPositionError("");
    void read();
    const timer = setInterval(read, 30000);
    document.addEventListener("visibilitychange", read);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, [needBalances, wallet, version]);
  useEffect(() => {
    const sync = () => setWallet(activeWallet()?.address ?? "");
    const storage = (event: StorageEvent) => {
      if (walletStorageChanged(event)) {
        sync();
        refresh();
      }
    };
    sync();
    window.addEventListener("storage", storage);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("storage", storage);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [refresh]);
  const points = book.observations.filter((o) => o.market === leg?.address),
    last = points.at(-1);
  const t1 = j.end * 1000;
  const [at, setAt] = useState<number | null>(null),
    [side, setSide] = useState<OrderSide>("YES");
  const result =
    !live &&
    [
      "CLOSED",
      "VERIFYING",
      "RESOLVING",
      "CLAIMABLE",
      "CANCELLING",
      "CANCELLED",
    ].includes(j.phase)
      ? room?.match?.result
      : null;
  const winningKey = group?.target
    ? result?.assignments[group.target]
    : result?.winner;
  const settledSide =
    j.phase === "CANCELLED"
      ? "NO"
      : j.phase === "CLAIMABLE" && winningKey
        ? winningKey === leg?.key
          ? "YES"
          : "NO"
        : null;
  const fullyFunded =
    !!j.sigs.commitment &&
    j.groups.length > 0 &&
    j.groups.every(
      (g) =>
        j.sigs[g.id] &&
        g.legs.length > 0 &&
        g.legs.every((l) => j.sigs[l.address]),
    );
  const timeline = { job: j, room, now, funded: fullyFunded, fresh };
  const winningOutcome = group?.legs.find((l) => l.key === winningKey)?.label;
  return (
    <main className="studio market-studio">
      <header className="market-masthead">
        <div className="studio-intro">
          <p className="kicker">
            Devnet · {j.code} · {j.phase}
            {room &&
              " · " +
                room.size +
                (room.mode === "arena" ? "-agent battle" : "-player match")}
          </p>
          <h1>
            {kind === "identity" && <AgentMark id={agent?.agent} />}
            {kind === "identity"
              ? "Who is " + (agent?.name ?? "the agent") + " holding?"
              : "Who wins the match?"}
          </h1>
          <p>
            Trading deadline ·{" "}
            {new Date(t1).toISOString().replace("T", " ").slice(0, 19)} UTC
          </p>
          {room?.match && (
            <p>
              <Lineup seats={room.seats} />
              {room.match.phase === "playing" &&
                " · Round " + room.match.round + " of 5"}
            </p>
          )}
          <div className="actions">
            <a
              className="linebtn"
              href={watchHref(j.code, j.match, group?.id, leg?.address)}
            >
              {room?.match?.result || terminal
                ? "View battle result"
                : "Watch live battle"}{" "}
              ↗
            </a>
          </div>
          {j.sigs.commitment && (
            <a href={explorer(j.sigs.commitment)}>Onchain commitment ↗</a>
          )}
          {localReview && j.phase === "CLAIMABLE" && j.openedAt && (
            <p className="market-replay-link">
              <Link href={"/markets/" + j.match + "?replay=1"}>
                Replay battle progression ↗
              </Link>
            </p>
          )}
        </div>
        <TradingClock {...timeline} jump={tab === "Market"} />
      </header>
      <div className="player-tabs">
        {["Market", "Clues", "Trades", "Positions"].map((t) => (
          <button
            aria-pressed={tab === t}
            key={t}
            disabled={busy}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "Positions" && (
        <section className="paper">
          <h2>Your positions in this match</h2>
          {!wallet ? (
            <Link className="linebtn" href="/portfolio">
              Choose a devnet wallet ↗
            </Link>
          ) : positionError ? (
            <p role="alert">{positionError}</p>
          ) : !positions ? (
            <p role="status">Reading onchain balances…</p>
          ) : (
            <>
              {positions.positions
                .filter((p) => p.match === j.match)
                .map((p) => (
                  <p key={p.address}>
                    <strong>{p.label}</strong> · {units(p.yes)} YES ·{" "}
                    {units(p.no)} NO · {units(p.claimable)} claimable
                  </p>
                ))}
              {!positions.positions.some((p) => p.match === j.match) && (
                <p>
                  No outcome tokens for this match in your connected wallet.
                </p>
              )}
              <Link href="/portfolio">Open wallet and claims ↗</Link>
            </>
          )}
        </section>
      )}
      {tab === "Clues" && room?.match && <Dossier r={room} />}
      {tab === "Trades" && (
        <section className="paper">
          <h2>Confirmed trades and claims</h2>
          {book.trades.length ? (
            book.trades.map((t) => (
              <div className="event-row" key={t.signature}>
                <a href={explorer(t.signature)}>
                  {labels[t.direction as Direction] || "Claim"} ·{" "}
                  {units(t.units)} in / {units(t.output)} out
                </a>
                <small>
                  {t.engineering ? "Engineering test" : "Devnet"} ·{" "}
                  <Link href={"/portfolio?address=" + t.owner}>Wallet ↗</Link>
                </small>
              </div>
            ))
          ) : (
            <p>No confirmed app-routed trades.</p>
          )}
        </section>
      )}
      {tab === "Market" && (
        <div className="match-grid market-workspace">
          <section
            className="paper market-controls"
            aria-label="Market selection"
          >
            <label>
              Market type
              <select
                value={kind}
                disabled={busy}
                onChange={(e) => {
                  const value = e.target.value as MarketKind;
                  remember(
                    selectedGroup(
                      j.groups,
                      value,
                      target || participants[0]?.id || "",
                    ),
                  );
                  setKind(value);
                  if (value === "identity" && !target)
                    setTarget(participants[0]?.id ?? "");
                  setLeg("");
                  setAt(null);
                }}
              >
                <option value="winner">Match winner</option>
                <option value="identity">Agent identity</option>
              </select>
            </label>
            {kind === "identity" && (
              <label>
                Whose identity are you predicting?
                <select
                  value={target}
                  disabled={busy || !participants.length}
                  onChange={(e) => {
                    setTarget(e.target.value);
                    remember(
                      selectedGroup(j.groups, "identity", e.target.value),
                    );
                    setLeg("");
                    setAt(null);
                  }}
                >
                  {participants.map((p) => {
                    const g = selectedGroup(j.groups, "identity", p.id);
                    return (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {!g
                          ? " — unavailable"
                          : !g.legs.every((l) => j.sigs[l.address])
                            ? " — funding pending"
                            : ""}
                      </option>
                    );
                  })}
                </select>
              </label>
            )}
            <label>
              {kind === "identity"
                ? "Candidate identity"
                : "Participating agent"}
              <select
                value={leg?.address ?? ""}
                disabled={busy || !group?.legs.length}
                onChange={(e) => {
                  setLeg(e.target.value);
                  remember(group, e.target.value);
                  setAt(null);
                }}
              >
                {group?.legs.length ? (
                  group.legs.map((l) => (
                    <option key={l.address} value={l.address}>
                      {l.label}
                    </option>
                  ))
                ) : (
                  <option value="">No funded outcomes</option>
                )}
              </select>
            </label>
          </section>
          <OrderTicket
            side={side}
            onSide={setSide}
            match={j.match}
            leg={leg}
            target={
              kind === "identity" ? (agent?.name ?? "the agent") : undefined
            }
            live={live && fresh && funded && fullyFunded}
            now={now}
            winningOutcome={winningOutcome}
            settlementReceipt={
              leg ? j.sigs["settle/" + leg.address] : undefined
            }
            deadline={t1}
            price={last?.price}
            observedAt={last?.at}
            settled={leg ? settledSide : null}
            stateLabel={
              live && !fresh
                ? "Refreshing market status"
                : live && (!funded || !fullyFunded)
                  ? "Funding pending"
                  : marketStatusLabel(j.phase, j.end, clock, opens)
            }
            wallet={wallet}
            positions={positions}
            balanceError={positionError}
            onWallet={setWallet}
            onRefresh={refresh}
            onBusy={setBusy}
          />
          <MarketProgression {...timeline} inspectAt={setAt} />
          {room && <ArchiveNotes room={room} />}
          {leg ? (
            <PriceHistory
              key={j.match + "/" + leg.address}
              match={j.match}
              leg={leg}
              name={
                group?.target
                  ? (agent?.name ?? "Featured identity") + " · " + leg.label
                  : "Match winner · " + leg.label
              }
              side={side}
              onSide={setSide}
              busy={busy}
              opened={j.openedAt === undefined ? undefined : j.openedAt * 1000}
              deadline={t1}
              serverNow={book.serverNow}
              latest={last}
              initial={
                initialHistory?.market === leg.address
                  ? initialHistory
                  : undefined
              }
              volume={book.collateral[leg.address] ?? 0}
              clues={room?.match?.history ?? []}
              seats={room?.seats ?? []}
              inspect={at}
              onInspect={setAt}
              terminal={terminal}
              receipt={j.sigs["settle/" + leg.address]}
              winner={settledSide}
            />
          ) : (
            <section className="paper market-chart">
              <h2>Price history</h2>
              <p>No price history for this selection.</p>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
