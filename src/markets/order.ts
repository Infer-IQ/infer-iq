import { rawUnits, type Group } from "./model.ts";

export type OrderMode = "Buy" | "Sell";
export type OrderSide = "YES" | "NO";
export type MarketKind = "winner" | "identity";

const directions = {
  Buy: { YES: "usdcToYes", NO: "usdcToNo" },
  Sell: { YES: "yesToUsdc", NO: "noToUsdc" },
} as const;
export const orderDirection = (mode: OrderMode, side: OrderSide) =>
  directions[mode][side];

export function selectedGroup(
  groups: Group[],
  kind: MarketKind,
  target: string,
) {
  return groups.find((g) =>
    kind === "winner" ? g.target === null : g.target === target,
  );
}

export function proposition(outcome: string, target?: string) {
  return target
    ? `Does ${target} hold ${outcome}?`
    : `Will ${outcome} win the match?`;
}

// Prices are complementary only within this particular binary leg.
export function sidePrice(price: number | undefined, side: OrderSide) {
  if (price === undefined || !Number.isFinite(price) || price < 0 || price > 1)
    return null;
  return (
    ((side === "YES" ? price : 1 - price) * 100).toLocaleString("en-US", {
      maximumFractionDigits: 2,
    }) + "¢"
  );
}

export function amountProblem(
  amount: string,
  available: string | null,
  mode: OrderMode,
  side: OrderSide,
) {
  if (!amount) return "";
  let units: number;
  try {
    units = rawUnits(amount);
  } catch {
    return "Enter a positive amount with up to six decimals.";
  }
  if (available !== null && BigInt(units) > BigInt(available))
    return mode === "Buy"
      ? "Not enough mock USDC."
      : `Not enough ${side} shares.`;
  return "";
}

export function fractionAmount(balance: string, percent: number) {
  const raw = (BigInt(balance) * BigInt(percent)) / BigInt(100);
  const decimals = (raw % BigInt(1000000))
    .toString()
    .padStart(6, "0")
    .replace(/0+$/, "");
  return (raw / BigInt(1000000)).toString() + (decimals ? "." + decimals : "");
}
