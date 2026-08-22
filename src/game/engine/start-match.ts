import { createCardPoolSnapshot } from "../domain/cards.ts";
import { assertRoomCanStart } from "../domain/room.ts";
import type { GameCard, Match, Player, Room } from "../domain/types.ts";
import { assignCards, type RandomIndexSource } from "./assign-cards.ts";

export interface StartMatchInput {
  matchId: string;
  startedAt: string;
  randomIndex?: RandomIndexSource;
}

export interface StartMatchResult {
  startingRoom: Room;
  room: Room;
  match: Match;
}

export function startMatch(
  room: Room,
  sourceCards: readonly GameCard[],
  input: StartMatchInput,
): StartMatchResult {
  assertRoomCanStart(room);

  const cardPoolSnapshot = createCardPoolSnapshot(
    sourceCards,
    room.category,
    room.cardPool,
  );
  const matchPlayers = assignCards(room.players, cardPoolSnapshot, input.randomIndex);
  const playingPlayers = room.players.map((player): Player => ({
    ...player,
    status: "playing",
  }));

  return {
    startingRoom: {
      ...room,
      status: "starting",
      players: room.players.map((player) => ({ ...player })),
    },
    room: {
      ...room,
      status: "in_match",
      players: playingPlayers,
    },
    match: {
      id: input.matchId,
      roomId: room.id,
      status: "active",
      currentRound: 1,
      currentPhase: "round_1",
      players: matchPlayers,
      cardPoolSnapshot,
      startedAt: input.startedAt,
      completedAt: null,
    },
  };
}
