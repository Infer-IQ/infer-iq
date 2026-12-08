import type { MarketSpec } from "../live/types.ts";
export const PROGRAM = "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";
export const MINT = "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ";
export const GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
export const PUBLIC_RPC = "https://api.devnet.solana.com";
export const DIRECTIONS = [
  "usdcToYes",
  "usdcToNo",
  "yesToUsdc",
  "noToUsdc",
  "yesToNo",
  "noToYes",
] as const;
export type Direction = (typeof DIRECTIONS)[number];
export type Leg = {
  key: string;
  label: string;
  numericId: number;
  address: string;
};
export type Group = MarketSpec & {
  address: string;
  numericId: number;
  legs: Leg[];
};
export type MarketJob = {
  createdAt?: number;
  openedAt?: number;
  minimumWindow?: number;
  budget?: { lamports: number; usdcRaw: string };
  continuous?: boolean;
  recycling?: { feePerLeg: number; skipped: string[]; complete: boolean };
  match: string;
  code: string;
  commitment: string;
  builder: string;
  end: number;
  seed: number;
  groups: Group[];
  sigs: Record<string, string>;
  lastObservation: number;
  error: string | null;
  phase:
    | "COMMITTING"
    | "INITIALIZING"
    | "READY"
    | "OPEN"
    | "LIVE"
    | "CLOSED"
    | "VERIFYING"
    | "RESOLVING"
    | "CLAIMABLE"
    | "CANCELLING"
    | "CANCELLED"
    | "FAILED";
};
export type Observation = {
  market: string;
  at: number;
  price: number;
  liquidity: number;
};
export const explorer = (signature: string) =>
  "https://explorer.solana.com/tx/" +
  encodeURIComponent(signature) +
  "?cluster=devnet";
export function tradingFrom(job: Pick<MarketJob, "openedAt" | "end">) {
  return job.openedAt ?? job.end - 360;
}
export function tradingOpen(
  job: Pick<MarketJob, "openedAt" | "end" | "phase">,
  seconds: number,
) {
  return (
    (job.phase === "OPEN" || job.phase === "LIVE") &&
    seconds >= tradingFrom(job) &&
    seconds < job.end
  );
}
export function marketStatusLabel(
  phase: string,
  deadline: number,
  now = Date.now(),
  opens = deadline - 360,
) {
  if (phase === "CLAIMABLE") return "Settled";
  if (phase === "CANCELLED") return "Cancelled";
  if (phase === "FAILED") return "Unavailable";
  if (phase === "OPEN" || phase === "LIVE")
    return now < opens * 1000
      ? "Upcoming"
      : now < deadline * 1000
        ? "Trading open"
        : "Trading closed";
  if (phase === "CANCELLING") return "Cancellation pending";
  if (["CLOSED", "VERIFYING", "RESOLVING"].includes(phase))
    return "Trading closed";
  return "Provisioning markets";
}
export function rawUnits(text: unknown) {
  if (typeof text !== "string" || !/^\d{1,8}(\.\d{1,6})?$/.test(text))
    throw Error("Enter a positive amount with at most six decimals.");
  const [whole, frac = ""] = text.split(".");
  const result = Number(whole) * 1000000 + Number(frac.padEnd(6, "0"));
  if (!Number.isSafeInteger(result) || result < 1)
    throw Error("Amount is too small.");
  return result;
}
