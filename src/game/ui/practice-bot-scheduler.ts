import { GAME_CONFIG } from "../config.ts";
import type { Match, MatchPlayer } from "../domain/types.ts";
import { getCurrentClueRound } from "../engine/clue-round.ts";

export interface PracticeTimerApi {
  setTimeout: (callback: () => void, delayMs: number) => unknown;
  clearTimeout: (handle: unknown) => void;
}

const DEFAULT_TIMER_API: PracticeTimerApi = {
  setTimeout: (callback, delayMs) => globalThis.setTimeout(callback, delayMs),
  clearTimeout: (handle) => globalThis.clearTimeout(
    handle as ReturnType<typeof globalThis.setTimeout>,
  ),
};

export function getPracticeBotDecisionDelayMs(bot: MatchPlayer): number {
  return bot.seat === 2
    ? GAME_CONFIG.practiceBotDecisionDelayMs.seat_2
    : GAME_CONFIG.practiceBotDecisionDelayMs.seat_3;
}

export function getPracticeBotDecisionAt(match: Match, bot: MatchPlayer): number {
  const clueRound = getCurrentClueRound(match);

  if (!clueRound) {
    return Number.POSITIVE_INFINITY;
  }

  const selectionStartedAt = Date.parse(clueRound.selectionDeadlineAt)
    - GAME_CONFIG.clueSelectionSeconds * 1_000;
  return selectionStartedAt + getPracticeBotDecisionDelayMs(bot);
}

export class PracticeBotScheduler {
  private readonly timerApi: PracticeTimerApi;
  private readonly scheduled = new Map<string, unknown>();

  constructor(timerApi: PracticeTimerApi = DEFAULT_TIMER_API) {
    this.timerApi = timerApi;
  }

  synchronize(
    match: Match | null,
    nowMs: number,
    onDecision: (botPlayerId: string) => void,
  ): void {
    const validKeys = new Set<string>();
    const clueRound = match ? getCurrentClueRound(match) : null;

    if (match?.mode === "practice" && clueRound?.status === "selecting") {
      for (const bot of match.players.filter((player) => player.playerType === "bot")) {
        const selection = clueRound.players.find((candidate) => (
          candidate.playerId === bot.id
        ));

        if (!selection || selection.lockedClueId !== null) {
          continue;
        }

        const key = `${match.id}:${clueRound.round}:${bot.id}`;
        validKeys.add(key);

        if (this.scheduled.has(key)) {
          continue;
        }

        const delayMs = Math.max(0, getPracticeBotDecisionAt(match, bot) - nowMs);
        const handle = this.timerApi.setTimeout(() => {
          this.scheduled.delete(key);
          onDecision(bot.id);
        }, delayMs);
        this.scheduled.set(key, handle);
      }
    }

    for (const [key, handle] of this.scheduled) {
      if (!validKeys.has(key)) {
        this.timerApi.clearTimeout(handle);
        this.scheduled.delete(key);
      }
    }
  }

  cancelAll(): void {
    for (const handle of this.scheduled.values()) {
      this.timerApi.clearTimeout(handle);
    }
    this.scheduled.clear();
  }

  get pendingCount(): number {
    return this.scheduled.size;
  }
}
