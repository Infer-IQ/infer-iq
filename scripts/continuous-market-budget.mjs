import { readFile, writeFile } from "node:fs/promises";
const dir = "docs/review/";
const quote = JSON.parse(
  await readFile(dir + "continuous-market-pricing.json", "utf8"),
);
const wave = quote.configurations.reduce((s, c) => s + BigInt(c.total), 0n);
const legs = quote.configurations.reduce((s, c) => s + c.legs, 0);
const builder = BigInt(Math.round(quote.balance.sol * 1e9)),
  balance = BigInt(quote.balance.usdcRaw);
const seed =
  BigInt(quote.configurations.reduce((s, c) => s + c.mockUSDC, 0)) * 1000000n;
const sol = (x) =>
  x / 1000000000n + "." + String(x % 1000000000n).padStart(9, "0");
const usdc = (x) => x / 1000000n + "." + String(x % 1000000n).padStart(6, "0");
const shortfall = (required, available) =>
  required > available ? required - available : 0n;
const limits = { floor: 10000000n, perWave: 400000n, probe: 1000000n };
function cost(n) {
  const waves = BigInt(n),
    treasury = waves * (wave + limits.perWave) + limits.floor,
    collateral = waves * seed + limits.probe,
    recycleFees = waves * BigInt(legs) * 5000n;
  return {
    waves: n,
    lifecycleSOL: sol(wave * waves),
    seedMockUsdc: usdc(waves * seed),
    requiredSOL: sol(treasury),
    shortfallSOL: sol(shortfall(treasury, builder)),
    requiredMockUsdc: usdc(collateral),
    shortfallMockUsdc: usdc(shortfall(collateral, balance)),
    additionalOptionalLpFeesSOL: sol(recycleFees),
    requiredSOLWithLpFees: sol(treasury + recycleFees),
    shortfallSOLWithLpFees: sol(shortfall(treasury + recycleFees, builder)),
  };
}
const report = {
  sourceQuote: quote.at,
  balances: quote.balance,
  scope:
    "One winner group and one featured identity group per division. 10 mock USDC per leg. Five minutes of gameplay.",
  reserves:
    "0.010000000 SOL treasury, 0.000100000 SOL per match, 1 mock USDC retained for unsigned readiness probes. No collateral credits before finalized recovery.",
  hourly: {
    startup: cost(1),
    startupPlusSuccessors: cost(2),
    rolling24h: cost(24),
    rolling72h: cost(72),
    rolling7d: cost(168),
    rolling8d: cost(192),
    prefunded24h: cost(25),
    prefunded72h: cost(73),
    prefunded7d: cost(169),
    prefunded8d: cost(193),
  },
  daily: { prefunded8d: cost(9) },
  onePerJudgingPeriod: { prefunded8d: cost(2) },
};
await writeFile(
  dir + "continuous-operating-budget.json",
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify(report.hourly.prefunded8d));
