type Side = "yes" | "no";
export type Fill = { direction: string; units: string; output: string };
export function positionPerformance(
  fills: Fill[],
  yes: string,
  no: string,
  yesPrice: number | null,
) {
  const held = { yes: BigInt(0), no: BigInt(0) },
    cost = { yes: BigInt(0), no: BigInt(0) };
  let realized = BigInt(0);
  const unknown = { realized: null, unrealized: null };
  for (const f of fills) {
    const input = BigInt(f.units),
      output = BigInt(f.output);
    if (f.direction === "claim") {
      if (input !== output || (held.yes !== input && held.no !== input))
        return unknown;
      realized += output - cost.yes - cost.no;
      held.yes = held.no = cost.yes = cost.no = BigInt(0);
      continue;
    }
    const pair = /^((?:usdc|yes|no))To(Usdc|Yes|No)$/.exec(f.direction);
    if (!pair) return unknown;
    const from = pair[1] as Side | "usdc",
      to = pair[2].toLowerCase() as Side | "usdc";
    if (from === to || input <= BigInt(0) || output <= BigInt(0))
      return unknown;
    let basis = input;
    if (from !== "usdc") {
      if (held[from] < input) return unknown;
      basis = (cost[from] * input) / held[from];
      cost[from] -= basis;
      held[from] -= input;
    }
    if (to === "usdc") realized += output - basis;
    else {
      held[to] += output;
      cost[to] += basis;
    }
  }
  if (!fills.length || held.yes !== BigInt(yes) || held.no !== BigInt(no))
    return unknown;
  const price =
    yesPrice !== null &&
    Number.isFinite(yesPrice) &&
    yesPrice >= 0 &&
    yesPrice <= 1
      ? BigInt(Math.round(yesPrice * 1e6))
      : null;
  const mark =
    price === null
      ? null
      : (held.yes * price + held.no * (BigInt(1000000) - price)) /
        BigInt(1000000);
  return {
    realized: String(realized),
    unrealized: mark === null ? null : String(mark - cost.yes - cost.no),
  };
}
