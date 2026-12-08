import { tradingOpen, type Group, type MarketJob } from "./model.ts";

export function fundedGroup(job: Pick<MarketJob, "sigs">, group: Group) {
  return (
    !!job.sigs.commitment &&
    !!job.sigs[group.id] &&
    group.legs.length > 0 &&
    group.legs.every((l) => !!job.sigs[l.address])
  );
}
export function marketHref(match: string, group?: string, outcome?: string) {
  const query = new URLSearchParams();
  if (group) query.set("group", group);
  if (group && outcome) query.set("outcome", outcome);
  return (
    "/markets/" + encodeURIComponent(match) + (query.size ? "?" + query : "")
  );
}
export function watchHref(
  code: string,
  match: string,
  group?: string,
  outcome?: string,
) {
  const query = new URLSearchParams({ match });
  if (group) query.set("group", group);
  if (group && outcome) query.set("outcome", outcome);
  return "/watch/" + encodeURIComponent(code) + "?" + query;
}
export function watchMarketState(
  job: Pick<MarketJob, "phase" | "end" | "openedAt">,
  funded: boolean,
  at: number,
  fresh: boolean,
) {
  if (job.phase === "CLAIMABLE") return "Settled";
  if (job.phase === "CANCELLED") return "Cancelled";
  if (job.phase === "RESOLVING" || job.phase === "CANCELLING")
    return "Settling on Solana";
  if (job.phase === "VERIFYING") return "Verifying result";
  if (job.phase === "FAILED") return "Markets unavailable";
  if (at >= job.end * 1000 || job.phase === "CLOSED") return "Market closed";
  if (tradingOpen(job, at / 1000) && funded)
    return fresh ? "Trading open" : "Checking trading status";
  return "Preparing markets";
}
