import { GameDomainError } from "../domain/errors.ts";
import { cloneFootballClubCard } from "../domain/cards.ts";
import type { Match, Room } from "../domain/types.ts";
import type { MatchRepository, RoomRepository } from "./types.ts";

function cloneRoom(room: Room): Room {
  return {
    ...room,
    players: room.players.map((player) => ({ ...player })),
  };
}

function cloneMatch(match: Match): Match {
  return {
    ...match,
    players: match.players.map((player) => ({ ...player })),
    cardPoolSnapshot: match.cardPoolSnapshot.map(cloneFootballClubCard),
    clueRounds: match.clueRounds.map((clueRound) => ({
      ...clueRound,
      players: clueRound.players.map((selection) => ({
        ...selection,
        options: selection.options.map((option) => ({
          ...option,
          matchedCardIds: [...option.matchedCardIds],
        })),
      })),
      developmentWarnings: [...clueRound.developmentWarnings],
    })),
    revealedClues: match.revealedClues.map((clue) => ({ ...clue })),
  };
}

export class InMemoryRoomRepository implements RoomRepository {
  private readonly rooms: Map<string, Room>;

  constructor(rooms: Map<string, Room> = new Map()) {
    this.rooms = rooms;
  }

  async create(room: Room): Promise<void> {
    if (this.rooms.has(room.id)) {
      throw new GameDomainError("ROOM_ALREADY_EXISTS", "That room already exists.");
    }

    this.rooms.set(room.id, cloneRoom(room));
  }

  async findById(roomId: string): Promise<Room | null> {
    const room = this.rooms.get(roomId);
    return room ? cloneRoom(room) : null;
  }

  async save(room: Room): Promise<void> {
    this.rooms.set(room.id, cloneRoom(room));
  }
}

export class InMemoryMatchRepository implements MatchRepository {
  private readonly matches: Map<string, Match>;

  constructor(matches: Map<string, Match> = new Map()) {
    this.matches = matches;
  }

  async create(match: Match): Promise<void> {
    this.matches.set(match.id, cloneMatch(match));
  }

  async findById(matchId: string): Promise<Match | null> {
    const match = this.matches.get(matchId);
    return match ? cloneMatch(match) : null;
  }

  async findByRoomId(roomId: string): Promise<Match | null> {
    for (const match of this.matches.values()) {
      if (match.roomId === roomId) {
        return cloneMatch(match);
      }
    }

    return null;
  }

  async save(match: Match): Promise<void> {
    this.matches.set(match.id, cloneMatch(match));
  }

  async deleteByRoomId(roomId: string): Promise<void> {
    for (const [matchId, match] of this.matches.entries()) {
      if (match.roomId === roomId) {
        this.matches.delete(matchId);
      }
    }
  }
}
