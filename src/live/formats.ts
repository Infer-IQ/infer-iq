export const ARENA_SIZES = [2, 3, 4, 5] as const;
export type ArenaSize = (typeof ARENA_SIZES)[number];
export type Fixture = { size: ArenaSize; roster: string[]; after: number };

export function arenaSize(value: unknown): ArenaSize | undefined {
  return ARENA_SIZES.find((n) => String(n) === String(value));
}

export function continuousMarkets() {
  return (
    process.env.INFER_MARKET_MODE === "continuous" &&
    process.env.INFER_LOCAL_REVIEW !== "1"
  );
}
export function fundingLimits() {
  const continuous = continuousMarkets();
  const read = (key: string, fallback: number, min: number, max: number) => {
    const n = Number(process.env[key] || fallback);
    if (!Number.isSafeInteger(n) || n < min || n > max)
      throw Error("Invalid configuration for " + key);
    return n;
  };
  return {
    active: read("INFER_ACTIVE_BATTLES", continuous ? 8 : 2, 1, 16),
    funded: read("INFER_ACTIVE_FUNDED", continuous ? 8 : 1, 0, 16),
    daily: read("INFER_DAILY_MARKETS", continuous ? 100 : 1, 0, 1000),
    legs: read("INFER_MAX_LEGS", continuous ? 30 : 18, 2, 130),
    features: read("INFER_IDENTITY_GROUPS", 1, 1, 5),
    perDivision: read("INFER_ACTIVE_PER_DIVISION", 2, 1, 4),
    groups: read("INFER_FUNDED_GROUP_LIMIT", 16, 0, 96),
    cadence: read("INFER_DIVISION_CADENCE_SECONDS", 3600, 1800, 691200),
    stagger: read("INFER_DIVISION_STAGGER_SECONDS", 900, 30, 86400),
    lead: read("INFER_SUCCESSOR_LEAD_SECONDS", 900, 60, 86400),
    minimumWindow: read("INFER_MIN_TRADING_SECONDS", 1200, 301, 604800),
    reserve: read("INFER_MIN_BUILDER_LAMPORTS", 10000000, 0, 1e12),
    recovery: read("INFER_MATCH_RECOVERY_LAMPORTS", 100000, 0, 1e8),
    // The two rolling spending caps require an explicit operator allocation.
    dailyLamports: read("INFER_ROLLING_LAMPORT_CAP", 0, 0, 1e15),
    dailyUsdc: read("INFER_ROLLING_MOCK_USDC_CAP", 0, 0, 1e8),
    attempts: read("INFER_TX_MAX_ATTEMPTS", 3, 1, 10),
  };
}
