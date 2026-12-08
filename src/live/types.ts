export type Pool = "players" | "clubs";
export type Confidence = 25 | 50 | 75 | 100;
export const CONFIDENCES = [25, 50, 75, 100] as const;
export const ROUND_NAMES = [
  "First system reveal",
  "Second system reveal",
  "Deduction phase",
  "Final system reveal",
  "Final lock-in",
] as const;
export const RULES_VERSION = "infer-5.1";
export type Card = {
  id: string;
  name: string;
  pool: string;
  source: string;
  year: number;
  month: number;
  facts: Record<string, string[]>;
  football?: Record<string, string[]>;
};
export type Candidate = Pick<Card, "id" | "name">;
export type Seat = {
  id: string;
  name: string;
  agent: string | null;
  ready: boolean;
  forfeited: boolean;
};
export type Clue = { id: string; text: string; field: string };
export type PublicClue = Clue & { target: string; round: number; at: number };
export type Prediction = {
  target: string;
  card: string;
  confidence: Confidence;
  round: number;
  at: number;
  info: number;
  locked: boolean;
};
export type Intel = {
  kind: "investigate" | "scan" | "dive";
  target: string;
  answer: string;
  possible: string[];
  at: number;
};
export type Standing = {
  id: string;
  eligible: boolean;
  score: number;
  correct: number;
  roundSum: number;
  submitted: number | null;
  place: number;
};
export type Result = {
  locked?: Record<string, Prediction[]>;
  standings: Standing[];
  winner: string | null;
  assignments: Record<string, string>;
  order: string[];
  receipt: string;
  salt: string;
  rules: string;
  mapping: MarketSpec[];
  poolDigest: string;
  reveals: PublicClue[];
};
export type MarketSpec = {
  id: string;
  target: string | null;
  outcomes: string[];
};
export type MatchView = {
  id: string;
  start: number;
  end: number;
  round: number;
  roundEnd: number;
  phase: "opening" | "playing" | "verifying" | "results";
  cards: Candidate[];
  history: PublicClue[];
  archiveNotes?: { target: string; card: string; text: string }[];
  info: number;
  commitment: string;
  result: Result | null;
  own?: {
    id: string;
    card: string;
    identity: Pick<Card, "id" | "name" | "pool" | "year">;
    options: Clue[];
    confirmed: string | null;
    predictions: Prediction[];
    revisions: Prediction[];
    intel: Intel | null;
  };
};
export type RoomView = {
  engineering?: boolean;
  marketNote?: string;
  code: string;
  pool: Pool;
  size: number;
  host: string;
  seats: Seat[];
  mode: "practice" | "arena";
  version: number;
  now: number;
  viewer: string | null;
  status: "lobby" | "preparing" | "playing" | "results";
  match: MatchView | null;
  marketRequested: boolean;
  marketStatus: string | null;
};
export type Action = { type: string; [key: string]: unknown };
export class RuleError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
export function requireRule(
  value: unknown,
  message: string,
  status = 400,
): asserts value {
  if (!value) throw new RuleError(message, status);
}
export const creditText = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
