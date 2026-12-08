"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { api, session } from "../../live/ui/api";
import { explorer, rawUnits, type Leg } from "../model";
import {
  amountProblem,
  fractionAmount,
  orderDirection,
  proposition,
  sidePrice,
  type OrderMode,
  type OrderSide,
} from "../order";
import {
  activeWallet,
  choose,
  execute,
  hasPendingTransaction,
  recover,
  timeQuote,
  quoteRemaining,
  walletStorageChanged,
  type Quote,
  type TransactionStage,
} from "./wallet";
import { units, type Positions } from "./portfolio";

type QuoteRequest = {
  type: "swap";
  match: string;
  leg: string;
  wallet: string;
  direction: ReturnType<typeof orderDirection>;
  amount: string;
  slippage: number;
};
type QuoteResult = {
  request: QuoteRequest;
  quote?: Quote;
  error?: string;
  expired?: boolean;
};

function useOrderQuote(request: QuoteRequest | null) {
  const [result, setResult] = useState<QuoteResult | null>(null);
  const [attempt, retry] = useState(0);
  const nextRequest = useRef(0);
  useEffect(() => {
    setResult(null);
    if (!request) return;
    const controller = new AbortController();
    let expiry: ReturnType<typeof setTimeout>;
    const debounce = setTimeout(
      async () => {
        try {
          await session();
          if (controller.signal.aborted) return;
          const started = performance.now();
          nextRequest.current = started + 2800;
          const quote = timeQuote(
            await api<Quote>("quote", request, undefined, controller.signal),
            started,
          );
          if (controller.signal.aborted) return;
          const remaining = quoteRemaining(quote);
          if (remaining <= 0) {
            setResult({ request, expired: true });
            return;
          }
          setResult({ request, quote });
          expiry = setTimeout(
            () => setResult({ request, expired: true }),
            remaining,
          );
        } catch (error) {
          if (!controller.signal.aborted)
            setResult({ request, error: (error as Error).message });
        }
      },
      Math.max(650, nextRequest.current - performance.now()),
    );
    return () => {
      controller.abort();
      clearTimeout(debounce);
      clearTimeout(expiry);
    };
  }, [request, attempt]);
  return {
    result: result?.request === request ? result : null,
    refresh: () => {
      setResult(null);
      retry((n) => n + 1);
    },
  };
}

const progressText: Record<TransactionStage, string> = {
  approval: "Awaiting wallet approval…",
  submitted: "Transaction submitted.",
  confirming: "Transaction submitted. Confirming…",
};
type Props = {
  side: OrderSide;
  onSide: (side: OrderSide) => void;
  match: string;
  leg?: Leg;
  target?: string;
  live: boolean;
  deadline: number;
  now: () => number;
  winningOutcome?: string;
  settlementReceipt?: string;
  price?: number;
  observedAt?: number;
  settled: "YES" | "NO" | null;
  stateLabel: string;
  wallet: string;
  positions: Positions | null;
  balanceError: string;
  onWallet: (address: string) => void;
  onRefresh: () => void;
  onBusy: (value: boolean) => void;
};
export function OrderTicket({
  side,
  onSide,
  match,
  leg,
  target,
  live,
  deadline,
  now,
  winningOutcome,
  settlementReceipt,
  price,
  observedAt,
  settled,
  stateLabel,
  wallet,
  positions,
  balanceError,
  onWallet,
  onRefresh,
  onBusy,
}: Props) {
  const [mode, setMode] = useState<OrderMode>("Buy");
  const [amount, setAmount] = useState(""),
    [slip, setSlip] = useState(100);
  const [review, setReview] = useState<Quote | null>(null),
    [message, setMessage] = useState(""),
    [signature, setSignature] = useState("");
  const [busy, setBusy] = useState(false),
    [pending, setPending] = useState(false);
  const id = useId(),
    tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const sync = () => setPending(hasPendingTransaction());
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setReview(null);
        sync();
      }
    };
    const storage = (event: StorageEvent) => {
      if (walletStorageChanged(event)) sync();
    };
    sync();
    window.addEventListener("pageshow", resume);
    window.addEventListener("storage", storage);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("pageshow", resume);
      mounted.current = false;
      window.removeEventListener("storage", storage);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  const buy = mode === "Buy";
  const holding = positions?.positions.find(
    (p) => p.match === match && p.address === leg?.address,
  );
  const available =
    positions?.owner === wallet
      ? buy
        ? positions.usdcRaw
        : ((side === "YES" ? holding?.sellableYes : holding?.sellableNo) ?? "0")
      : null;
  const problem = amountProblem(amount, available, mode, side);
  const direction = orderDirection(mode, side);
  const legAddress = leg?.address;
  const request = useMemo<QuoteRequest | null>(
    () =>
      live &&
      legAddress &&
      wallet &&
      amount &&
      available !== null &&
      !problem &&
      !pending
        ? {
            type: "swap",
            match,
            leg: legAddress,
            wallet,
            direction,
            amount,
            slippage: slip,
          }
        : null,
    [
      live,
      legAddress,
      wallet,
      amount,
      available,
      problem,
      pending,
      match,
      direction,
      slip,
    ],
  );
  const { result, refresh } = useOrderQuote(request);
  const quote = result?.quote;
  const reviewing = !!quote && review === quote;
  const denomination = buy ? "mock USDC" : side + " shares";
  const outputUnit = buy ? side + " shares" : "mock USDC";
  const reset = () => {
    setReview(null);
    setMessage("");
    setSignature("");
  };
  useEffect(() => {
    setReview(null);
    setMessage("");
    setSignature("");
    setAmount("");
  }, [legAddress, wallet]);
  function pickMode(value: OrderMode) {
    if (value !== mode) {
      reset();
      setMode(value);
      setAmount("");
    }
  }
  function pickSide(value: OrderSide) {
    if (value !== side) {
      reset();
      onSide(value);
      if (!buy) setAmount("");
    }
  }
  const setWorking = (value: boolean) => {
    setBusy(value);
    onBusy(value);
  };
  async function act(action: "connect" | "confirm" | "recover" | "claim") {
    if (busy) return;
    setWorking(true);
    setMessage("");
    setSignature("");
    const progress = (stage: TransactionStage) => {
      if (mounted.current) setMessage(progressText[stage]);
    };
    try {
      if (action === "connect") {
        const selected = await choose("phantom");
        onWallet(selected.address);
        return;
      }
      let sig: string | null;
      if (action === "recover") {
        setMessage("Checking transaction…");
        sig = await recover(progress);
      } else if (action === "claim") {
        if (
          !settled ||
          !leg ||
          !holding?.resolved ||
          BigInt(holding.claimable) <= 0 ||
          activeWallet()?.address !== wallet
        )
          throw Error("Refresh your winning position before claiming.");
        setMessage("Checking winning shares…");
        const started = performance.now();
        const q = timeQuote(
          await api<Quote>("quote", {
            type: "claim",
            match,
            leg: leg.address,
            wallet,
          }),
          started,
        );
        if (BigInt(q.expected) !== BigInt(holding.claimable)) {
          onRefresh();
          throw Error(
            "Your winning position changed. Review the updated balance before claiming.",
          );
        }
        sig = await execute(q, match, leg.address, { kind: "claim" }, progress);
      } else {
        if (
          !request ||
          !quote ||
          !reviewing ||
          !leg ||
          problem ||
          activeWallet()?.address !== wallet
        )
          throw Error("Review a fresh quote for this wallet and outcome.");
        if (now() >= deadline || quoteRemaining(quote) <= 0) {
          setReview(null);
          setMessage("Quote expired. Refresh to review a new price.");
          return;
        }
        setMessage("Verifying order…");
        sig = await execute(
          quote,
          match,
          leg.address,
          { kind: "swap", direction, amount, slippage: slip },
          progress,
        );
      }
      if (mounted.current) {
        setReview(null);
        setAmount("");
        setSignature(sig || "");
        setMessage(
          sig
            ? action === "recover"
              ? "Transaction confirmed."
              : action === "claim"
                ? "Claim confirmed."
                : "Trade successful."
            : "No pending transaction.",
        );
      }
      onRefresh();
    } catch (e) {
      if (mounted.current) {
        const detail = (e as Error).message;
        setReview(null);
        setMessage(
          hasPendingTransaction()
            ? "Confirmation is pending. Check this transaction before placing another order."
            : /expired/i.test(detail)
              ? "Quote expired. Refresh to review a new price."
              : (action === "confirm" ? "Trade failed. " : "") + detail,
        );
      }
    } finally {
      if (mounted.current) {
        setPending(hasPendingTransaction());
        setWorking(false);
      }
    }
  }
  function reviewOrder() {
    if (!quote || now() >= deadline || quoteRemaining(quote) <= 0) {
      setReview(null);
      refresh();
      return;
    }
    setReview(quote);
    setMessage("");
  }
  const subject = target
    ? target + " holds " + leg?.label
    : leg?.label + " wins";
  const opposite = target
    ? target + " does not hold " + leg?.label
    : leg?.label + " does not win";
  const resultText = settled
    ? (stateLabel === "Cancelled" ? "Cancelled · settled to " : "Settled to ") +
      settled
    : stateLabel;
  return (
    <section className="paper order-ticket" aria-label="Order ticket">
      <div className="ticket-meta">
        <span>Order ticket</span>
        <span>Devnet · Test funds</span>
      </div>
      <h2 className="ticket-question">
        {leg
          ? proposition(leg.label, target)
          : (target ? "Identity" : "Winner") + " market unavailable"}
      </h2>
      {!leg ? (
        <p>
          {target
            ? "There is no funded identity market for " +
              target +
              " in this match."
            : "This market has no funded outcome."}
        </p>
      ) : (
        <>
          {winningOutcome && (
            <div className="ticket-winner">
              <small>
                {target ? target + "'s revealed identity" : "Match winner"}
              </small>
              <b>{winningOutcome}</b>
              <span>
                {settled ? resultText : "Result revealed · Settlement pending"}
              </span>
            </div>
          )}
          <div className="ticket-tabs" role="tablist" aria-label="Trade action">
            {(["Buy", "Sell"] as const).map((m, i) => (
              <button
                key={m}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={id + "-tab-" + m}
                aria-selected={m === mode}
                aria-controls={id + "-panel"}
                tabIndex={m === mode ? 0 : -1}
                disabled={busy || !live}
                onClick={() => pickMode(m)}
                onKeyDown={(e) => {
                  if (
                    !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
                  )
                    return;
                  e.preventDefault();
                  const n = e.key === "Home" ? 0 : e.key === "End" ? 1 : 1 - i;
                  pickMode(n === 0 ? "Buy" : "Sell");
                  tabRefs.current[n]?.focus();
                }}
              >
                {m}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            id={id + "-panel"}
            aria-labelledby={id + "-tab-" + mode}
          >
            <fieldset className="ticket-sides" disabled={busy || !live}>
              <legend className="ticket-sr">Choose YES or NO</legend>
              {(["YES", "NO"] as const).map((s) => (
                <label
                  key={s}
                  className="ticket-side"
                  data-side={s}
                  data-selected={s === side}
                >
                  <input
                    type="radio"
                    name={id + "-side"}
                    checked={s === side}
                    value={s}
                    aria-label={s}
                    onChange={() => pickSide(s)}
                  />
                  <span className="side-title">
                    {s}
                    <span className="side-check" aria-hidden="true">
                      {s === side ? "✓" : ""}
                    </span>
                  </span>
                  <span className="side-price">
                    {sidePrice(price, s) ?? "—"}
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="ticket-prices-note">
              {price === undefined
                ? "Awaiting a recorded price."
                : (live ? "Indicative prices" : "Last recorded prices") +
                  " per share"}
              {observedAt !== undefined &&
                " · " +
                  new Date(observedAt).toISOString().slice(11, 19) +
                  " UTC"}
            </div>
            {!winningOutcome && (
              <p className="ticket-meaning">
                {buy
                  ? side +
                    " pays if " +
                    (side === "YES" ? subject : opposite) +
                    "."
                  : "Sell your existing " + side + " shares in this outcome."}
              </p>
            )}
            {live ? (
              <>
                <div className="ticket-amount-head">
                  <label htmlFor={id + "-amount"}>
                    {buy ? "Spend" : "Shares to sell"}
                  </label>
                  {wallet && (
                    <span>
                      {available !== null
                        ? "Available " + units(available) + " " + denomination
                        : balanceError
                          ? "Balance unavailable"
                          : "Reading balance…"}
                    </span>
                  )}
                </div>
                <div className="ticket-amount">
                  <input
                    id={id + "-amount"}
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    value={amount}
                    disabled={busy || pending}
                    aria-invalid={!!problem}
                    aria-describedby={problem ? id + "-problem" : undefined}
                    onChange={(e) => {
                      reset();
                      setAmount(e.target.value);
                    }}
                  />
                  <span>{denomination}</span>
                </div>
                <div className="ticket-shortcuts" aria-label="Quick amounts">
                  {(buy ? [1, 5, 10, 100] : [25, 50, 75, 100]).map((n) => {
                    const fraction = !buy || n === 100;
                    const value =
                      fraction && available !== null
                        ? fractionAmount(available, n)
                        : String(n);
                    return (
                      <button
                        type="button"
                        key={n}
                        disabled={
                          busy ||
                          pending ||
                          (fraction && available === null) ||
                          value === "0" ||
                          !!amountProblem(value, available, mode, side)
                        }
                        onClick={() => {
                          reset();
                          setAmount(value);
                        }}
                      >
                        {n === 100 ? "Max" : buy ? String(n) : n + "%"}
                      </button>
                    );
                  })}
                </div>
                {problem && (
                  <p
                    className="ticket-error"
                    role="status"
                    id={id + "-problem"}
                  >
                    {problem}
                  </p>
                )}
                {wallet && balanceError && (
                  <button
                    type="button"
                    className="ticket-text-action"
                    onClick={onRefresh}
                  >
                    Retry balance check
                  </button>
                )}
                <details className="ticket-advanced">
                  <summary>Advanced settings</summary>
                  <label>
                    Maximum slippage
                    <select
                      value={slip}
                      disabled={busy || pending}
                      onChange={(e) => {
                        reset();
                        setSlip(Number(e.target.value));
                      }}
                    >
                      {[50, 100, 200].map((n) => (
                        <option key={n} value={n}>
                          {n / 100}%
                        </option>
                      ))}
                    </select>
                  </label>
                  <p>
                    Your order can only execute at or above the minimum shown.
                  </p>
                </details>
                {quote && (
                  <div
                    className="ticket-quote"
                    aria-label={reviewing ? "Order review" : "Quote details"}
                  >
                    {reviewing && <h3>Review your {mode.toLowerCase()}</h3>}
                    <dl>
                      {reviewing && (
                        <>
                          <dt>{buy ? "You spend" : "You sell"}</dt>
                          <dd>
                            {units(rawUnits(amount))} {denomination}
                          </dd>
                        </>
                      )}
                      <dt>{buy ? "Estimated shares" : "Estimated proceeds"}</dt>
                      <dd>
                        {units(quote.expected)} {outputUnit}
                      </dd>
                      <dt>Minimum received</dt>
                      <dd>
                        {units(quote.minimum)} {outputUnit}
                      </dd>
                      <dt>
                        Protocol fee <small>included</small>
                      </dt>
                      <dd>{units(quote.fee)} mock USDC</dd>
                      {reviewing && (
                        <>
                          <dt>Network fee</dt>
                          <dd>
                            {(quote.networkFeeLamports / 1e9).toLocaleString(
                              "en-US",
                              { maximumFractionDigits: 9 },
                            )}{" "}
                            devnet SOL
                          </dd>
                        </>
                      )}
                      {buy && (
                        <>
                          <dt className="ticket-payout">
                            Payout if {side} wins
                          </dt>
                          <dd className="ticket-payout">
                            {units(quote.expected)} mock USDC
                          </dd>
                        </>
                      )}
                    </dl>
                    {reviewing && (
                      <p>
                        Quote valid until{" "}
                        {new Date(quote.expires).toISOString().slice(11, 19)}{" "}
                        UTC. Your wallet shows any token account setup deposit.
                      </p>
                    )}
                  </div>
                )}
                {!pending &&
                  (!wallet ? (
                    <div className="ticket-connect">
                      <button
                        type="button"
                        className="primary ticket-primary"
                        disabled={busy}
                        onClick={() => act("connect")}
                      >
                        Connect Phantom
                      </button>
                      <Link href="/portfolio" target="_blank" rel="noopener">
                        Other wallets ↗
                      </Link>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="primary ticket-primary"
                      disabled={
                        busy ||
                        !!problem ||
                        available === null ||
                        !amount ||
                        (!quote && !result?.error && !result?.expired)
                      }
                      onClick={() => {
                        if (reviewing) {
                          void act("confirm");
                        } else if (result?.error || result?.expired) {
                          reset();
                          refresh();
                        } else reviewOrder();
                      }}
                    >
                      {busy
                        ? "Processing…"
                        : result?.expired || result?.error
                          ? "Refresh quote"
                          : reviewing
                            ? "Confirm " + mode.toLowerCase() + " " + side
                            : "Review " + mode.toLowerCase() + " " + side}
                    </button>
                  ))}
                {reviewing && !busy && (
                  <button
                    type="button"
                    className="ticket-text-action"
                    onClick={() => setReview(null)}
                  >
                    Back to order
                  </button>
                )}
              </>
            ) : (
              <div className="ticket-settlement">
                {!winningOutcome && <strong>{resultText}</strong>}
                <p>
                  {settled
                    ? "Each winning share redeems for 1 mock USDC."
                    : stateLabel === "Trading closed"
                      ? "Trading has ended. Settlement is pending."
                      : stateLabel === "Unavailable" ||
                          stateLabel === "Cancellation pending"
                        ? "Trading is unavailable for this market."
                        : stateLabel === "Refreshing market status"
                          ? "Checking the latest trading state."
                          : stateLabel === "Settled"
                            ? "See the settlement receipt for the confirmed result."
                            : "Orders open after funding and market verification."}
                </p>
                {settled &&
                  wallet &&
                  holding?.resolved &&
                  BigInt(holding.claimable) > 0 && (
                    <div className="ticket-claim">
                      <p>
                        Your winning position · {units(holding.claimable)}{" "}
                        {settled} shares
                      </p>
                      <button
                        className="primary ticket-primary"
                        disabled={busy || pending}
                        onClick={() => act("claim")}
                      >
                        Claim {units(holding.claimable)} mock USDC
                      </button>
                    </div>
                  )}
                {settlementReceipt && (
                  <p>
                    <a href={explorer(settlementReceipt)}>
                      Onchain settlement receipt ↗
                    </a>
                  </p>
                )}
                {settled && (
                  <Link href="/portfolio">View portfolio and claims ↗</Link>
                )}
              </div>
            )}
          </div>
        </>
      )}
      {pending && (
        <div className="ticket-recovery">
          <strong>Pending wallet transaction</strong>
          <button
            type="button"
            className="linebtn"
            disabled={busy}
            onClick={() => act("recover")}
          >
            Check transaction
          </button>
        </div>
      )}
      <p role="status" className="ticket-status">
        {message ||
          (request
            ? result?.expired
              ? "Quote expired."
              : result?.error
                ? result.error
                : quote
                  ? reviewing
                    ? "Ready for confirmation."
                    : "Ready to review."
                  : "Getting quote…"
            : "")}
      </p>
      {signature && <a href={explorer(signature)}>View transaction ↗</a>}
    </section>
  );
}
