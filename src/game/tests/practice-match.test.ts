import assert from "node:assert/strict";
import test from "node:test";

import { GAME_CONFIG } from "../config.ts";
import { doesClueApplyToCard } from "../domain/clues.ts";
import { getPlayerView } from "../domain/match.ts";
import type { FootballClubCard } from "../domain/types.ts";
import { getCurrentClueRound } from "../engine/clue-round.ts";
import {
  advancePracticePlaceholder,
  choosePracticeBotClue,
  confirmPracticeBotClue,
  confirmPracticeHumanClue,
  createPracticeMatchSession,
  getPracticeRoomSnapshot,
  startPracticeMatchSession,
  synchronizePracticeMatchSession,
  type PracticeMatchSession,
} from "../engine/practice-match.ts";
import { FOOTBALL_CLUE_DEFINITIONS } from "../fixtures/football-clues.ts";
import {
  PracticeBotScheduler,
  type PracticeTimerApi,
} from "../ui/practice-bot-scheduler.ts";

const ROUND_ONE_START = "2026-08-26T10:00:00.000Z";

function createSession(
  suffix = "one",
  createdAt = ROUND_ONE_START,
): PracticeMatchSession {
  return createPracticeMatchSession({
    roomId: `room_practice_${suffix}`,
    humanPlayerId: `player_human_${suffix}`,
    botPlayerIds: [`player_atlas_${suffix}`, `player_nova_${suffix}`],
    humanDisplayName: "Joseph",
    createdAt,
  });
}

function startSession(
  suffix = "one",
  randomIndex = (upperExclusive: number) => upperExclusive - 1,
): PracticeMatchSession {
  return startPracticeMatchSession(createSession(suffix), {
    matchId: `match_practice_${suffix}`,
    startedAt: ROUND_ONE_START,
    randomIndex,
  });
}

function lockCurrentRound(
  session: PracticeMatchSession,
  confirmedAt: string,
): PracticeMatchSession {
  const match = session.match;
  assert.ok(match);
  const revealedBefore = match.revealedClues.length;
  let current = session;

  for (const bot of match.players.filter((player) => player.playerType === "bot")) {
    current = confirmPracticeBotClue(current, bot.id, confirmedAt, bot.seat);
  }

  assert.equal(current.match?.revealedClues.length, revealedBefore);

  const humanView = getPracticeRoomSnapshot(current).match;
  const humanClueId = humanView?.currentClueRound?.viewerSelection?.options[0]?.clueId;
  assert.ok(humanClueId);

  return confirmPracticeHumanClue(current, humanClueId, confirmedAt);
}

test("Practice room creates one ready human and two ready bots in unique seats", () => {
  const session = createSession();
  const { room } = session;

  assert.equal(room.mode, "practice");
  assert.equal(room.players.length, 3);
  assert.deepEqual(room.players.map((player) => player.seat), [1, 2, 3]);
  assert.equal(new Set(room.players.map((player) => player.seat)).size, 3);
  assert.deepEqual(
    room.players.map((player) => player.playerType),
    ["human", "bot", "bot"],
  );
  assert.ok(room.players.every((player) => player.status === "ready"));
  assert.deepEqual(room.players.map((player) => player.displayName), ["Joseph", "Atlas", "Nova"]);
});

test("Practice match starts with fifteen candidates and three unique hidden cards", () => {
  const session = startSession();
  const match = session.match;

  assert.ok(match);
  assert.equal(session.room.status, "in_match");
  assert.equal(match.mode, "practice");
  assert.equal(match.cardPoolSnapshot.length, 15);
  assert.equal(new Set(match.players.map((player) => player.hiddenCardId)).size, 3);
});

test("bot cards and private clue choices do not leak to the human player view", () => {
  const session = startSession();
  const match = session.match;
  assert.ok(match);
  const humanView = getPlayerView(match, session.viewerPlayerId);

  for (const bot of humanView.players.filter((player) => player.playerType === "bot")) {
    assert.equal(bot.hiddenCard, "HIDDEN");
    assert.equal(Object.hasOwn(bot, "hiddenCardId"), false);
  }

  assert.equal(Object.hasOwn(humanView, "clueRounds"), false);
  assert.equal(Object.hasOwn(humanView.currentClueRound ?? {}, "players"), false);
});

test("each bot receives four truthful options through its own private player view", () => {
  const session = startSession();
  const match = session.match;
  assert.ok(match);

  for (const bot of match.players.filter((player) => player.playerType === "bot")) {
    const botView = getPlayerView(match, bot.id);
    const options = botView.currentClueRound?.viewerSelection?.options;
    const hiddenCard = match.cardPoolSnapshot.find((card) => (
      card.id === bot.hiddenCardId
    )) as FootballClubCard | undefined;

    assert.ok(hiddenCard);
    assert.equal(options?.length, 4);

    for (const option of options ?? []) {
      const definition = FOOTBALL_CLUE_DEFINITIONS.find((candidate) => (
        candidate.id === option.clueId
      ));
      assert.ok(definition);
      assert.ok(doesClueApplyToCard(definition.predicate, hiddenCard));
    }
  }
});

test("bots select only offered clues and the reveal remains simultaneous", () => {
  let session = startSession();
  const match = session.match;
  assert.ok(match);
  const bots = match.players.filter((player) => player.playerType === "bot");

  for (const bot of bots) {
    const botView = getPlayerView(session.match!, bot.id);
    const offeredIds = botView.currentClueRound?.viewerSelection?.options.map((option) => (
      option.clueId
    )) ?? [];
    const selectedId = choosePracticeBotClue(botView, bot.seat);
    assert.ok(offeredIds.includes(selectedId));

    session = confirmPracticeBotClue(
      session,
      bot.id,
      "2026-08-26T10:00:05.000Z",
      bot.seat,
    );
  }

  assert.equal(session.match?.revealedClues.length, 0);

  const humanOption = getPracticeRoomSnapshot(session)
    .match?.currentClueRound?.viewerSelection?.options[0]?.clueId;
  assert.ok(humanOption);
  session = confirmPracticeHumanClue(
    session,
    humanOption,
    "2026-08-26T10:00:06.000Z",
  );

  assert.equal(session.match?.revealedClues.length, 3);
  assert.ok(session.match?.revealedClues.every((clue) => (
    clue.revealedAt === "2026-08-26T10:00:06.000Z"
  )));
});

test("Practice flow reaches Round 2, Round 4, Reveal, and Results", () => {
  let session = lockCurrentRound(startSession(), "2026-08-26T10:00:05.000Z");
  session = synchronizePracticeMatchSession(
    session,
    "2026-08-26T10:01:00.000Z",
  );
  assert.equal(session.match?.currentPhase, "round_2");
  assert.equal(getCurrentClueRound(session.match!)?.players.length, 3);

  session = lockCurrentRound(session, "2026-08-26T10:01:05.000Z");
  session = synchronizePracticeMatchSession(
    session,
    "2026-08-26T10:02:00.000Z",
  );
  assert.equal(session.match?.currentPhase, "round_3");

  session = advancePracticePlaceholder(session, "2026-08-26T10:02:01.000Z");
  assert.equal(session.match?.currentPhase, "round_4");
  assert.equal(getCurrentClueRound(session.match!)?.players.length, 3);

  session = lockCurrentRound(session, "2026-08-26T10:02:06.000Z");
  session = synchronizePracticeMatchSession(
    session,
    "2026-08-26T10:03:01.000Z",
  );
  assert.equal(session.match?.currentPhase, "round_5");

  session = advancePracticePlaceholder(session, "2026-08-26T10:03:02.000Z");
  assert.equal(session.match?.currentPhase, "reveal");

  session = advancePracticePlaceholder(session, "2026-08-26T10:03:03.000Z");
  assert.equal(session.match?.currentPhase, "results");
  assert.equal(session.match?.status, "completed");
  assert.equal(session.room.status, "completed");
  assert.equal(session.match?.revealedClues.length, 9);
});

test("a replay session creates fresh room, match, and card assignments", () => {
  const first = startSession("first", (upperExclusive) => upperExclusive - 1);
  const second = startSession("second", () => 0);

  assert.notEqual(first.room.id, second.room.id);
  assert.notEqual(first.match?.id, second.match?.id);
  assert.notDeepEqual(
    first.match?.players.map((player) => player.hiddenCardId),
    second.match?.players.map((player) => player.hiddenCardId),
  );
  assert.equal(second.match?.revealedClues.length, 0);
  assert.equal(second.match?.currentPhase, "round_1");
});

interface FakeTimerTask {
  id: number;
  dueAt: number;
  callback: () => void;
}

class FakeTimers implements PracticeTimerApi {
  nowMs: number;
  private nextId = 1;
  private readonly tasks = new Map<number, FakeTimerTask>();

  constructor(nowMs: number) {
    this.nowMs = nowMs;
  }

  setTimeout = (callback: () => void, delayMs: number): number => {
    const id = this.nextId;
    this.nextId += 1;
    this.tasks.set(id, { id, dueAt: this.nowMs + delayMs, callback });
    return id;
  };

  clearTimeout = (handle: unknown): void => {
    this.tasks.delete(handle as number);
  };

  advanceBy(delayMs: number): void {
    const target = this.nowMs + delayMs;

    while (true) {
      const next = [...this.tasks.values()]
        .filter((task) => task.dueAt <= target)
        .sort((left, right) => left.dueAt - right.dueAt || left.id - right.id)[0];

      if (!next) {
        break;
      }

      this.nowMs = next.dueAt;
      this.tasks.delete(next.id);
      next.callback();
    }

    this.nowMs = target;
  }
}

test("bot scheduling uses natural configurable delays without real waiting", () => {
  const session = startSession();
  const match = session.match;
  assert.ok(match);
  const startMs = Date.parse(ROUND_ONE_START);
  const timers = new FakeTimers(startMs);
  const scheduler = new PracticeBotScheduler(timers);
  const decisions: string[] = [];

  scheduler.synchronize(match, startMs, (botPlayerId) => decisions.push(botPlayerId));
  assert.equal(scheduler.pendingCount, 2);

  timers.advanceBy(GAME_CONFIG.practiceBotDecisionDelayMs.seat_2 - 1);
  assert.deepEqual(decisions, []);
  timers.advanceBy(1);
  assert.deepEqual(decisions, ["player_atlas_one"]);
  timers.advanceBy(
    GAME_CONFIG.practiceBotDecisionDelayMs.seat_3
      - GAME_CONFIG.practiceBotDecisionDelayMs.seat_2,
  );
  assert.deepEqual(decisions, ["player_atlas_one", "player_nova_one"]);
});

test("leaving Practice Mode cancels every pending bot action", () => {
  const session = startSession();
  const match = session.match;
  assert.ok(match);
  const startMs = Date.parse(ROUND_ONE_START);
  const timers = new FakeTimers(startMs);
  const scheduler = new PracticeBotScheduler(timers);
  const decisions: string[] = [];

  scheduler.synchronize(match, startMs, (botPlayerId) => decisions.push(botPlayerId));
  assert.equal(scheduler.pendingCount, 2);
  scheduler.cancelAll();
  assert.equal(scheduler.pendingCount, 0);

  timers.advanceBy(10_000);
  assert.deepEqual(decisions, []);
});
