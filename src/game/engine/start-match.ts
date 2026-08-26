import { assertRoomCanStart } from "../domain/room.ts";
import type {
  ClueDefinition,
  FootballClubCard,
  Match,
  Player,
  Room,
} from "../domain/types.ts";
import { FOOTBALL_CLUE_DEFINITIONS } from "../fixtures/football-clues.ts";
import { assignCards, type RandomIndexSource } from "./assign-cards.ts";
import { buildCandidatePool } from "./build-candidate-pool.ts";
import { initializeSystemClueRound } from "./clue-round.ts";

export interface StartMatchInput {
  matchId: string;
  startedAt: string;
  randomIndex?: RandomIndexSource;
  clueDefinitions?: readonly ClueDefinition[];
}

export interface StartMatchResult {
  startingRoom: Room;
  room: Room;
  match: Match;
}

export function startMatch(
  room: Room,
  sourceCards: readonly FootballClubCard[],
  input: StartMatchInput,
): StartMatchResult {
  assertRoomCanStart(room);

  const cardPoolSnapshot = buildCandidatePool({
    category: room.category,
    poolType: room.cardPool,
    playerCount: room.maxPlayers,
    sourceCards,
    strategy: "curated_confusable",
  });
  const matchPlayers = assignCards(room.players, cardPoolSnapshot, input.randomIndex);
  const playingPlayers = room.players.map((player): Player => ({
    ...player,
    status: "playing",
  }));

  const match: Match = {
    id: input.matchId,
    roomId: room.id,
    mode: room.mode,
    status: "active",
    currentRound: 1,
    currentPhase: "round_1",
    players: matchPlayers,
    cardPoolSnapshot,
    clueRounds: [],
    revealedClues: [],
    startedAt: input.startedAt,
    completedAt: null,
  };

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
    match: initializeSystemClueRound(
      match,
      1,
      input.startedAt,
      input.clueDefinitions ?? FOOTBALL_CLUE_DEFINITIONS,
    ),
  };
}
