import { retiredClue } from "./public-clues.ts";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import {
  buildIndex,
  cardsFor,
  describe,
  investigation,
  offer,
} from "./content.ts";
import { rank } from "./scoring.ts";
import { agents } from "./profiles.ts";
import { decisions } from "./reason.ts";
import {
  CONFIDENCES,
  RULES_VERSION,
  requireRule,
  type Action,
  type Card,
  type Clue,
  type Confidence,
  type Intel,
  type MarketSpec,
  type MatchView,
  type Pool,
  type Prediction,
  type PublicClue,
  type Result,
  type RoomView,
  type Seat,
} from "./types.ts";

export const ROUND_MS = 60000,
  CHOICE_MS = 15000;
export const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function shuffled<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
type Choice = { options: Clue[]; selected: string | null };
export type Game = {
  id: string;
  cards: Card[];
  assignments: Record<string, string>;
  order: string[];
  salt: string;
  commitment: string;
  poolDigest: string;
  mapping: MarketSpec[];
  start: number;
  round: number;
  choices: Record<string, Choice>;
  history: PublicClue[];
  info: number;
  predictions: Record<string, Prediction[]>;
  revisions: Record<string, Prediction[]>;
  intel: Record<string, Intel>;
  acted: string[];
  revealed: boolean;
  result: Result | null;
  finished: boolean;
  chainClosed: boolean;
};
export type LiveRoom = {
  marketDeadline?: number;
  engineering?: boolean;
  marketNote?: string;
  publicVersion?: number;
  privateVersions?: Record<string, number>;
  code: string;
  mode: "practice" | "arena";
  size: number;
  pool: Pool;
  host: string;
  seats: Seat[];
  status: RoomView["status"];
  version: number;
  marketRequested: boolean;
  marketStatus: string | null;
  game: Game | null;
};
export function makeSeat(
  id: string,
  name: string,
  agent: string | null = null,
): Seat {
  requireRule(
    typeof name === "string" &&
      name.trim().length >= 1 &&
      name.trim().length <= 30,
    "Use a name between 1 and 30 characters.",
  );
  return { id, name: name.trim(), agent, ready: !!agent, forfeited: false };
}
export function makeRoom(
  code: string,
  host: Seat,
  size: number,
  pool: Pool,
): LiveRoom {
  requireRule(
    Number.isInteger(size) && size >= 2 && size <= 5,
    "Choose 2 to 5 seats.",
  );
  requireRule(
    pool === "clubs" || pool === "players",
    "Choose a football deck.",
  );
  return {
    code,
    mode: "practice",
    size,
    pool,
    host: host.id,
    seats: [{ ...host, ready: true }],
    status: "lobby",
    version: 1,
    marketRequested: false,
    marketStatus: null,
    game: null,
  };
}
export function addAgent(room: LiveRoom) {
  requireRule(
    room.status === "lobby" && room.seats.length < room.size,
    "The room has no open seat.",
  );
  const agent = shuffled(
    agents.filter((a) => !room.seats.some((s) => s.agent === a.id)),
  )[0];
  room.seats.push(makeSeat("bot-" + agent.id, agent.name, agent.id));
}
export function marketsFor(
  room: LiveRoom,
  cards: Card[],
  identityCount: number,
): MarketSpec[] {
  if (
    room.seats.length !== room.size ||
    room.size < 2 ||
    room.size > 5 ||
    (room.mode === "practice" &&
      (room.size < 3 || room.seats.some((s) => s.agent))) ||
    (room.mode === "arena" && room.seats.some((s) => !s.agent))
  )
    return [];
  const winner = {
    id: "winner",
    target: null,
    outcomes: room.seats.map((s) => s.id),
  };
  if (room.mode === "practice") return [winner];
  return [
    winner,
    ...room.seats.slice(0, identityCount).map((s) => ({
      id: "identity-" + s.id,
      target: s.id,
      outcomes: cards.map((c) => c.id),
    })),
  ];
}
export function commitmentBody(
  id: string,
  poolDigest: string,
  seats: string[],
  assignments: Record<string, string>,
  order: string[],
  mapping: MarketSpec[],
  salt: string,
) {
  return [
    RULES_VERSION,
    id,
    poolDigest,
    seats,
    seats.map((s) => [s, assignments[s]]),
    order,
    mapping.map((m) => [m.id, m.target, m.outcomes]),
    salt,
  ];
}
export function begin(
  room: LiveRoom,
  now: number,
  markets = false,
  identityCount = 1,
  identityOnly = false,
) {
  requireRule(
    room.status === "lobby" &&
      room.seats.length === room.size &&
      room.seats.every((p) => p.ready),
    "Fill every seat and mark everyone ready.",
  );
  if (room.mode === "arena") {
    requireRule(
      room.size >= 2 &&
        room.size <= 5 &&
        new Set(room.seats.map((s) => s.agent)).size === room.size &&
        room.seats.every((s) => agents.some((a) => a.id === s.agent)),
      "Choose distinct official agents for this format.",
    );
  }
  const cards = shuffled(cardsFor(room.pool)).slice(0, room.size * 5);
  requireRule(cards.length === room.size * 5, "Deck unavailable.", 503);
  const ids = room.seats.map((p) => p.id),
    assigned = shuffled(cards);
  const assignments = Object.fromEntries(
    ids.map((id, i) => [id, assigned[i].id]),
  );
  requireRule(
    !identityOnly ||
      (room.engineering &&
        room.mode === "arena" &&
        markets &&
        identityCount === 1),
    "Identity-only runs require an engineering arena.",
  );
  const eligible = markets ? marketsFor(room, cards, identityCount) : [];
  const mapping = identityOnly
    ? eligible.filter((market) => market.target !== null)
    : eligible;
  requireRule(
    !markets || mapping.length > 0,
    "This match is ineligible for markets.",
  );
  const game: Game = {
    id: randomUUID(),
    cards,
    assignments,
    order: shuffled(ids),
    salt: randomBytes(32).toString("hex"),
    poolDigest: digest(cards),
    commitment: "",
    mapping,
    start: now,
    round: 1,
    choices: {},
    history: [],
    info: 0,
    predictions: {},
    revisions: {},
    intel: {},
    acted: [],
    revealed: false,
    result: null,
    finished: false,
    chainClosed: false,
  };
  game.commitment = digest(
    commitmentBody(
      game.id,
      game.poolDigest,
      ids,
      assignments,
      game.order,
      mapping,
      game.salt,
    ),
  );
  room.game = game;
  room.status = markets ? "preparing" : "playing";
  room.marketStatus = markets ? "Preparing" : null;
  prepareRound(room);
}
const startOfRound = (g: Game) => g.start + (g.round - 1) * ROUND_MS;
function prepareRound(room: LiveRoom) {
  const g = room.game!;
  g.acted = [];
  g.choices = {};
  g.revealed = false;
  if (![1, 2, 4].includes(g.round)) return;
  const index = buildIndex(g.cards);
  for (const s of room.seats) {
    const card = g.cards.find((c) => c.id === g.assignments[s.id])!;
    g.choices[s.id] = {
      options: offer(
        card,
        g.cards,
        g.history.filter((c) => c.target === s.id),
        g.round,
        index,
      ),
      selected: null,
    };
  }
}
// Re-offer only unchosen menus left open by the previous release.
export function refreshPendingOffers(room: LiveRoom) {
  const g = room.game;
  if (!g || g.finished || g.revealed) return;
  const pending = Object.entries(g.choices).filter(([, choice]) =>
    !choice.selected && choice.options.some(retiredClue),
  );
  if (!pending.length) return;
  const index = buildIndex(g.cards);
  for (const [id, choice] of pending) {
    const card = g.cards.find((c) => c.id === g.assignments[id])!;
    choice.options = offer(card, g.cards, g.history.filter((c) => c.target === id), g.round, index);
  }
}
function revealIfReady(g: Game, at: number) {
  if (
    g.revealed ||
    !Object.keys(g.choices).length ||
    Object.values(g.choices).some((c) => !c.selected)
  )
    return;
  for (const [target, c] of Object.entries(g.choices)) {
    const clue = c.options.find((o) => o.id === c.selected)!;
    g.history.push({ ...clue, target, round: g.round, at });
  }
  g.revealed = true;
  g.info++;
}
export function playerAction(
  room: LiveRoom,
  id: string,
  a: Action,
  at: number,
) {
  const s = room.seats.find((p) => p.id === id),
    g = room.game;
  requireRule(
    s && !s.forfeited && room.status === "playing" && g && !g.finished,
    "You cannot act in this match.",
    409,
  );
  requireRule(
    at >= startOfRound(g) && at < startOfRound(g) + ROUND_MS,
    "The round has closed.",
    409,
  );
  requireRule(
    a.round === g.round && a.match === g.id,
    "The match advanced. Review the current round.",
    409,
  );
  if (a.type === "clue") {
    const choice = g.choices[id];
    requireRule(
      choice && !choice.selected && at < startOfRound(g) + CHOICE_MS,
      "Clue selection closed.",
      409,
    );
    requireRule(
      typeof a.clue === "string" && choice.options.some((x) => x.id === a.clue),
      "Choose one offered clue.",
    );
    choice.selected = a.clue;
    revealIfReady(g, at);
    return;
  }
  const target = a.target;
  requireRule(
    typeof target === "string" &&
      target !== id &&
      room.seats.some((x) => x.id === target),
    "Choose an opponent.",
  );
  if (a.type === "predict" || a.type === "lock") {
    requireRule(
      typeof a.card === "string" &&
        a.card !== g.assignments[id] &&
        g.cards.some((c) => c.id === a.card),
      "Choose an available candidate.",
    );
    requireRule(
      CONFIDENCES.includes(a.confidence as Confidence),
      "Choose a valid confidence level.",
    );
    const predictions = (g.predictions[id] ??= []);
    const old = predictions.find((p) => p.target === target);
    requireRule(!old?.locked, "Already locked.", 409);
    requireRule(
      !predictions.some((p) => p.target !== target && p.card === a.card),
      "That identity is assigned to another opponent.",
    );
    if (a.type === "lock")
      requireRule(a.confirm === true, "Confirm the irreversible lock.");
    if (
      old &&
      old.card === a.card &&
      old.confidence === a.confidence &&
      a.type === "predict"
    )
      return;
    const next: Prediction = {
      target,
      card: a.card,
      confidence: a.confidence as Confidence,
      round: g.round,
      at,
      info: g.info + (g.intel[id] ? 1 : 0),
      locked: a.type === "lock",
    };
    g.predictions[id] = [
      ...predictions.filter((p) => p.target !== target),
      next,
    ];
    (g.revisions[id] ??= []).push(next);
    return;
  }
  requireRule(
    a.type === "lifeline" && g.round === 3 && !g.intel[id],
    "One lifeline is available in Round 3.",
    409,
  );
  const card = g.cards.find((c) => c.id === g.assignments[target])!;
  let evidence: { answer: string; possible: string[] };
  if (a.kind === "investigate") {
    requireRule(
      ["year", "decade", "association"].includes(String(a.question)),
      "Choose a listed question.",
    );
    evidence = investigation(card, String(a.question), g.cards);
  } else if (a.kind === "scan") {
    const list = a.cards;
    requireRule(
      Array.isArray(list) &&
        list.length === 3 &&
        new Set(list).size === 3 &&
        list.every((t) => g.cards.some((c) => c.id === t)),
      "Choose three different candidates.",
    );
    const eliminated = shuffled(list.filter((x) => x !== card.id))[0];
    evidence = {
      answer: "Eliminated Â· " + g.cards.find((c) => c.id === eliminated)!.name,
      possible: g.cards.filter((c) => c.id !== eliminated).map((c) => c.id),
    };
  } else {
    requireRule(a.kind === "dive", "Choose an available lifeline.");
    const clue = g.history.find((c) => c.id === a.clue && c.target === target);
    requireRule(clue, "Select a public clue from this opponent.");
    const index = buildIndex(g.cards),
      original = index.get(clue.id);
    requireRule(original, "Choose a current football clue for a deep dive.");
    const refinement = describe(card)
      .filter(
        (c) =>
          c.id !== clue.id &&
          !g.history.some((old) => old.target === target && old.id === c.id),
      )
      .map((c) => ({
        c,
        ids: original.filter((x) => index.get(c.id)?.includes(x)),
      }))
      .filter((x) => x.ids.length < original.length)
      .sort(
        (a, b) =>
          Number(b.c.field === clue.field) - Number(a.c.field === clue.field) ||
          b.ids.length - a.ids.length,
      )[0];
    evidence = refinement
      ? {
          answer: clue.text + " Â· " + refinement.c.text,
          possible: refinement.ids,
        }
      : {
          answer:
            clue.text +
            " Â· " +
            (card.pool === "players" ? "Birth year " : "Founding year ") +
            card.year,
          possible: original.filter(
            (id) => g.cards.find((c) => c.id === id)?.year === card.year,
          ),
        };
  }
  g.intel[id] = { kind: a.kind, target, at, ...evidence };
}
export const visibleVersion = (room: LiveRoom, id: string | null) =>
  Math.max(
    room.publicVersion ?? room.version,
    id ? (room.privateVersions?.[id] ?? 0) : 0,
  );
export function view(
  room: LiveRoom,
  id: string | null,
  now: number,
  spectator = false,
): RoomView {
  const member = room.seats.some((s) => s.id === id),
    g = room.game;
  let match: MatchView | null = null;
  if (
    g &&
    (member || spectator) &&
    (room.status !== "preparing" || spectator)
  ) {
    const exposed = g.result;
    match = {
      id: g.id,
      start: g.start,
      end: g.start + 5 * ROUND_MS,
      round: g.round,
      roundEnd: startOfRound(g) + ROUND_MS,
      // The final receipt contains the original deck so its digest can be verified.
      cards: exposed ? g.cards : g.cards.map(({ id, name }) => ({ id, name })),
      history: g.history,
      info: g.info,
      phase: exposed
        ? "results"
        : g.finished
          ? "verifying"
          : room.status === "preparing" || now < g.start
            ? "opening"
            : "playing",
      commitment: g.commitment,
      result: exposed,
    };
    if (
      member &&
      id &&
      !spectator &&
      room.status !== "preparing" &&
      now >= g.start
    ) {
      const { name, pool, year } = g.cards.find(
        (c) => c.id === g.assignments[id],
      )!;
      match.own = {
        id,
        card: g.assignments[id],
        identity: { id: g.assignments[id], name, pool, year },
        options: g.choices[id]?.options ?? [],
        confirmed: g.choices[id]?.selected ?? null,
        predictions: g.predictions[id] ?? [],
        revisions: g.revisions[id] ?? [],
        intel: g.intel[id] ?? null,
      };
    }
  }
  return {
    engineering: !!room.engineering,
    ...(room.marketNote && { marketNote: room.marketNote }),
    code: room.code,
    mode: room.mode,
    size: room.size,
    pool: room.pool,
    host: room.host,
    status: room.status,
    seats: room.seats.map((s) => ({ ...s })),
    version: visibleVersion(room, spectator ? null : id),
    now,
    viewer: member && !spectator ? id : null,
    match,
    marketRequested: room.marketRequested,
    marketStatus: room.marketStatus,
  };
}
export function finish(room: LiveRoom) {
  const g = room.game!;
  if (g.result || !g.finished || (g.mapping.length && !g.chainClosed))
    return false;
  requireRule(
    digest(g.cards) === g.poolDigest &&
      digest(
        commitmentBody(
          g.id,
          g.poolDigest,
          room.seats.map((p) => p.id),
          g.assignments,
          g.order,
          g.mapping,
          g.salt,
        ),
      ) === g.commitment,
    "Commitment verification failed.",
    503,
  );
  const standings = rank(room.seats, g.assignments, g.predictions, g.order);
  g.result = {
    standings,
    locked: Object.fromEntries(
      room.seats.map((s) => [
        s.id,
        (g.predictions[s.id] ?? []).filter((p) => p.locked),
      ]),
    ),
    winner: standings.find((s) => s.eligible)?.id ?? null,
    assignments: g.assignments,
    order: g.order,
    salt: g.salt,
    rules: RULES_VERSION,
    mapping: g.mapping,
    poolDigest: g.poolDigest,
    receipt: g.commitment,
    reveals: g.history,
  };
  room.status = "results";
  return true;
}
export function tick(room: LiveRoom, now: number) {
  const g = room.game;
  if (!g || room.status !== "playing" || now < g.start) return false;
  let changed = false;
  while (!g.finished) {
    const start = startOfRound(g);
    for (const [i, seat] of room.seats.entries()) {
      const choice = g.choices[seat.id],
        at = start + 2200 + i * 1400;
      if (
        !seat.agent ||
        seat.forfeited ||
        !choice ||
        choice.selected ||
        now < at
      )
        continue;
      const visible = view(room, seat.id, at).match!;
      const preferred = decisions(visible, room.seats, seat.agent, "clue")[0];
      playerAction(
        room,
        seat.id,
        { ...preferred, match: g.id, round: g.round },
        at,
      );
      changed = true;
    }
    if (
      !g.revealed &&
      Object.keys(g.choices).length &&
      now >= start + CHOICE_MS
    ) {
      for (const choice of Object.values(g.choices))
        choice.selected ??= choice.options[randomInt(choice.options.length)].id;
      revealIfReady(g, start + CHOICE_MS);
      changed = true;
    }
    for (const [i, seat] of room.seats.entries()) {
      const at = start + 18500 + i * 1600;
      if (
        !seat.agent ||
        seat.forfeited ||
        g.acted.includes(seat.id) ||
        now < at
      )
        continue;
      const act = (a: Action) =>
        playerAction(room, seat.id, { ...a, round: g.round, match: g.id }, at);
      if (g.round === 3)
        for (const a of decisions(
          view(room, seat.id, at).match!,
          room.seats,
          seat.agent,
          "intel",
        ))
          act(a);
      for (const a of decisions(
        view(room, seat.id, at).match!,
        room.seats,
        seat.agent,
        "predict",
      ))
        act(a);
      g.acted.push(seat.id);
      changed = true;
    }
    if (now < start + ROUND_MS) break;
    changed = true;
    if (g.round === 5) {
      g.finished = true;
      break;
    }
    g.round++;
    prepareRound(room);
  }
  return finish(room) || changed;
}
