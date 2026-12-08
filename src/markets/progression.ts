import type { MatchView, PublicClue } from "../live/types.ts";
import { tradingOpen, type MarketJob } from "./model.ts";

type PublicStage = Pick<
  MatchView,
  "start" | "end" | "round" | "roundEnd" | "phase"
>;
type MarketClock = Pick<MarketJob, "phase" | "end" | "openedAt">;
export const milestones = [
  "First clues revealed",
  "New clues revealed",
  "Investigation complete",
  "Final public clues revealed",
  "Market closed",
] as const;
const closedPhases = new Set([
  "CLOSED",
  "VERIFYING",
  "RESOLVING",
  "CLAIMABLE",
  "CANCELLING",
  "CANCELLED",
]);
export function marketProgress(
  job: MarketClock,
  match: PublicStage | null | undefined,
  now: number,
  funded: boolean,
) {
  const deadline = job.end * 1000;
  const closed = now >= deadline || closedPhases.has(job.phase);
  const open = funded && !closed && tradingOpen(job, now / 1000);
  const remaining = Math.max(0, Math.ceil((deadline - now) / 1000));
  const started = !!match && now >= match.start && match.phase !== "opening";
  const round = started ? Math.min(5, Math.max(1, match.round)) : 0;
  const finished = match?.phase === "verifying" || match?.phase === "results";
  const completed = finished ? 5 : Math.max(0, round - 1);
  const duration = match ? (match.end - match.start) / 5 : 0;
  const fraction =
    round && match && duration > 0
      ? Math.min(0.999, Math.max(0, 1 - (match.roundEnd - now) / duration))
      : 0;
  const progress = closed ? 1 : Math.min(0.999, (completed + fraction) / 5);
  return {
    closed,
    open,
    remaining,
    round,
    completed,
    progress,
    preMatch:
      open && !!match && now < match.start
        ? Math.ceil((match.start - now) / 1000)
        : null,
    urgency: closed
      ? "locked"
      : remaining <= 10
        ? "seconds"
        : remaining <= 60
          ? "minute"
          : "normal",
  };
}
export function evidenceAt(
  history: PublicClue[],
  match: PublicStage,
  round: number,
  now: number,
) {
  const cutoff = Math.min(
    now,
    match.start + ((match.end - match.start) * round) / 5,
  );
  return history.filter((c) => c.round <= round && c.at <= cutoff);
}
export function minuteClock(seconds: number) {
  const whole = Math.max(0, Math.ceil(seconds));
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}
export function settlementStatus(phase: MarketJob["phase"], closed: boolean) {
  if (phase === "CLAIMABLE") return "Settlement confirmed";
  if (phase === "CANCELLED") return "Cancellation confirmed";
  if (phase === "CANCELLING") return "Cancellation in progress";
  if (phase === "RESOLVING") return "Settling on Solana";
  if (phase === "VERIFYING") return "Verifying outcome";
  return closed ? "Trading locked" : null;
}
