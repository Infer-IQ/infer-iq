import { randomUUID } from "node:crypto";

import type {
  DevelopmentAssignment,
  DevelopmentDebugState,
  GameRoomSnapshot,
} from "../api/contracts.ts";
import { getCardById } from "../domain/cards.ts";
import { GameDomainError, assertGameRule } from "../domain/errors.ts";
import { getPlayerView } from "../domain/match.ts";
import { markRoomCompleted, markRoomInMatch } from "../domain/room.ts";
import { advanceMatchPhase, resetMatchState } from "../domain/state-machine.ts";
import type { Match, Room } from "../domain/types.ts";
import { createRoom as buildRoom } from "../engine/create-room.ts";
import { joinRoom } from "../engine/join-room.ts";
import { readyPlayer } from "../engine/ready-player.ts";
import { startMatch as buildMatch } from "../engine/start-match.ts";
import { FOOTBALL_CLUB_CARDS } from "../fixtures/football-clubs.ts";
import type { MatchRepository, RoomRepository } from "../repositories/types.ts";

interface GameServiceDependencies {
  rooms: RoomRepository;
  matches: MatchRepository;
  now?: () => string;
  createId?: (prefix: "room" | "player" | "match") => string;
}

interface SnapshotOptions {
  viewerPlayerId?: string;
  includeDebug?: boolean;
}

const defaultCreateId = (prefix: "room" | "player" | "match") => (
  `${prefix}_${randomUUID().replaceAll("-", "").slice(0, 12)}`
);

export class GameService {
  private readonly rooms: RoomRepository;
  private readonly matches: MatchRepository;
  private readonly now: () => string;
  private readonly createId: (prefix: "room" | "player" | "match") => string;

  constructor(dependencies: GameServiceDependencies) {
    this.rooms = dependencies.rooms;
    this.matches = dependencies.matches;
    this.now = dependencies.now ?? (() => new Date().toISOString());
    this.createId = dependencies.createId ?? defaultCreateId;
  }

  async createPrototypeRoom(
    hostDisplayName: string,
    options: SnapshotOptions = {},
  ): Promise<GameRoomSnapshot> {
    const room = buildRoom({
      roomId: this.createId("room"),
      hostPlayerId: this.createId("player"),
      hostDisplayName,
      createdAt: this.now(),
    });

    await this.rooms.create(room);
    return this.getRoomSnapshot(room.id, options);
  }

  async addPlayer(
    roomId: string,
    displayName: string,
    options: SnapshotOptions = {},
  ): Promise<GameRoomSnapshot> {
    const room = await this.requireRoom(roomId);
    const updatedRoom = joinRoom(room, {
      playerId: this.createId("player"),
      displayName,
    });

    await this.rooms.save(updatedRoom);
    return this.getRoomSnapshot(roomId, options);
  }

  async setPlayerReady(
    roomId: string,
    playerId: string,
    isReady: boolean,
    options: SnapshotOptions = {},
  ): Promise<GameRoomSnapshot> {
    const room = await this.requireRoom(roomId);
    const updatedRoom = readyPlayer(room, playerId, isReady);

    await this.rooms.save(updatedRoom);
    return this.getRoomSnapshot(roomId, options);
  }

  async startRoomMatch(
    roomId: string,
    actorPlayerId: string,
    options: SnapshotOptions = {},
  ): Promise<GameRoomSnapshot> {
    const room = await this.requireRoom(roomId);
    this.assertHost(room, actorPlayerId);

    const result = buildMatch(room, FOOTBALL_CLUB_CARDS, {
      matchId: this.createId("match"),
      startedAt: this.now(),
    });

    await this.rooms.save(result.startingRoom);
    await this.matches.create(result.match);
    await this.rooms.save(result.room);

    return this.getRoomSnapshot(roomId, options);
  }

  async advancePhase(
    roomId: string,
    actorPlayerId: string,
    options: SnapshotOptions = {},
  ): Promise<GameRoomSnapshot> {
    const room = await this.requireRoom(roomId);
    this.assertHost(room, actorPlayerId);
    const match = await this.requireMatchForRoom(roomId);
    const advancedMatch = advanceMatchPhase(match, this.now());

    await this.matches.save(advancedMatch);

    if (advancedMatch.status === "completed") {
      await this.rooms.save(markRoomCompleted(room));
    }

    return this.getRoomSnapshot(roomId, options);
  }

  async resetMatch(
    roomId: string,
    actorPlayerId: string,
    options: SnapshotOptions = {},
  ): Promise<GameRoomSnapshot> {
    const room = await this.requireRoom(roomId);
    this.assertHost(room, actorPlayerId);
    const match = await this.requireMatchForRoom(roomId);

    await this.matches.save(resetMatchState(match, this.now()));
    await this.rooms.save(markRoomInMatch(room));

    return this.getRoomSnapshot(roomId, options);
  }

  async getRoomSnapshot(
    roomId: string,
    options: SnapshotOptions = {},
  ): Promise<GameRoomSnapshot> {
    const room = await this.requireRoom(roomId);
    const viewerPlayerId = options.viewerPlayerId ?? room.hostPlayerId;
    assertGameRule(
      room.players.some((player) => player.id === viewerPlayerId),
      "PLAYER_NOT_FOUND",
      "The selected viewer is not in this room.",
    );

    const authoritativeMatch = await this.matches.findByRoomId(roomId);
    const match = authoritativeMatch
      ? getPlayerView(authoritativeMatch, viewerPlayerId)
      : null;

    const response: GameRoomSnapshot = {
      room,
      match,
      viewerPlayerId,
    };

    if (options.includeDebug) {
      response.debug = this.createDebugState(room, authoritativeMatch);
    }

    return response;
  }

  private async requireRoom(roomId: string): Promise<Room> {
    const room = await this.rooms.findById(roomId);

    if (!room) {
      throw new GameDomainError("ROOM_NOT_FOUND", "The requested room does not exist.");
    }

    return room;
  }

  private async requireMatchForRoom(roomId: string): Promise<Match> {
    const match = await this.matches.findByRoomId(roomId);

    if (!match) {
      throw new GameDomainError("MATCH_NOT_FOUND", "This room does not have a match.");
    }

    return match;
  }

  private assertHost(room: Room, actorPlayerId: string): void {
    assertGameRule(
      room.hostPlayerId === actorPlayerId,
      "NOT_HOST",
      "Only the host can perform this action.",
    );
  }

  private createDebugState(room: Room, match: Match | null): DevelopmentDebugState {
    const assignments: readonly DevelopmentAssignment[] = match
      ? match.players.map((player) => ({
        playerId: player.id,
        displayName: player.displayName,
        hiddenCardId: player.hiddenCardId,
        hiddenCardName: getCardById(match.cardPoolSnapshot, player.hiddenCardId)?.name
          ?? "Missing card",
      }))
      : [];

    return {
      room,
      match,
      assignments,
    };
  }
}
