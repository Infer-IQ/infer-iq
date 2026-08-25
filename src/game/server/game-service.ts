import { randomUUID } from "node:crypto";

import type {
  DevelopmentAssignment,
  DevelopmentDebugState,
  GameRoomSnapshot,
} from "../api/contracts.ts";
import { getCardById } from "../domain/cards.ts";
import { createClueAudit, isSystemClueRound } from "../domain/clues.ts";
import { GameDomainError, assertGameRule } from "../domain/errors.ts";
import { getPlayerView } from "../domain/match.ts";
import { markRoomCompleted, markRoomInMatch } from "../domain/room.ts";
import { advanceMatchPhase, resetMatchState } from "../domain/state-machine.ts";
import type { ClueDefinition, Match, Room } from "../domain/types.ts";
import type { RandomIndexSource } from "../engine/assign-cards.ts";
import {
  completeClueRoundForAdvance,
  confirmClueSelection,
  initializeSystemClueRound,
  resolveClueSelectionTimeout,
  synchronizeClueRoundTime,
} from "../engine/clue-round.ts";
import { createRoom as buildRoom } from "../engine/create-room.ts";
import { joinRoom } from "../engine/join-room.ts";
import { readyPlayer } from "../engine/ready-player.ts";
import { startMatch as buildMatch } from "../engine/start-match.ts";
import { FOOTBALL_CLUB_CARDS } from "../fixtures/football-clubs.ts";
import { FOOTBALL_CLUE_DEFINITIONS } from "../fixtures/football-clues.ts";
import type { MatchRepository, RoomRepository } from "../repositories/types.ts";

interface GameServiceDependencies {
  rooms: RoomRepository;
  matches: MatchRepository;
  now?: () => string;
  createId?: (prefix: "room" | "player" | "match") => string;
  randomIndex?: RandomIndexSource;
  clueDefinitions?: readonly ClueDefinition[];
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
  private readonly randomIndex: RandomIndexSource | undefined;
  private readonly clueDefinitions: readonly ClueDefinition[];

  constructor(dependencies: GameServiceDependencies) {
    this.rooms = dependencies.rooms;
    this.matches = dependencies.matches;
    this.now = dependencies.now ?? (() => new Date().toISOString());
    this.createId = dependencies.createId ?? defaultCreateId;
    this.randomIndex = dependencies.randomIndex;
    this.clueDefinitions = dependencies.clueDefinitions ?? FOOTBALL_CLUE_DEFINITIONS;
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
      randomIndex: this.randomIndex,
      clueDefinitions: this.clueDefinitions,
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
    const now = this.now();
    const match = await this.requireMatchForRoom(roomId);
    const synchronizedMatch = synchronizeClueRoundTime(match, now, this.randomIndex);
    const completedClueRound = completeClueRoundForAdvance(synchronizedMatch);
    let advancedMatch = advanceMatchPhase(completedClueRound, now);

    if (isSystemClueRound(advancedMatch.currentRound)) {
      advancedMatch = initializeSystemClueRound(
        advancedMatch,
        advancedMatch.currentRound,
        now,
        this.clueDefinitions,
      );
    }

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

    const restartedAt = this.now();
    const resetMatch = resetMatchState(match, restartedAt);
    await this.matches.save(initializeSystemClueRound(
      resetMatch,
      1,
      restartedAt,
      this.clueDefinitions,
    ));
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

    const storedMatch = await this.matches.findByRoomId(roomId);
    const authoritativeMatch = storedMatch
      ? synchronizeClueRoundTime(storedMatch, this.now(), this.randomIndex)
      : null;

    if (storedMatch && authoritativeMatch && authoritativeMatch !== storedMatch) {
      await this.matches.save(authoritativeMatch);
    }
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

  async confirmPlayerClue(
    roomId: string,
    actorPlayerId: string,
    clueId: string,
    options: SnapshotOptions = {},
  ): Promise<GameRoomSnapshot> {
    const room = await this.requireRoom(roomId);
    assertGameRule(
      room.players.some((player) => player.id === actorPlayerId),
      "PLAYER_NOT_FOUND",
      "Only a player in this room may confirm a clue.",
    );
    const now = this.now();
    const match = await this.requireMatchForRoom(roomId);
    const synchronizedMatch = synchronizeClueRoundTime(match, now, this.randomIndex);

    if (synchronizedMatch !== match) {
      await this.matches.save(synchronizedMatch);
    }

    const confirmedMatch = confirmClueSelection(
      synchronizedMatch,
      actorPlayerId,
      clueId,
      now,
    );
    await this.matches.save(confirmedMatch);

    return this.getRoomSnapshot(roomId, options);
  }

  async resolveCurrentClueRound(
    roomId: string,
    actorPlayerId: string,
    options: SnapshotOptions = {},
  ): Promise<GameRoomSnapshot> {
    const room = await this.requireRoom(roomId);
    this.assertHost(room, actorPlayerId);
    const match = await this.requireMatchForRoom(roomId);
    const resolvedMatch = resolveClueSelectionTimeout(
      match,
      this.now(),
      this.randomIndex,
      true,
    );
    await this.matches.save(resolvedMatch);

    return this.getRoomSnapshot(roomId, options);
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
      clueAudit: match
        ? createClueAudit(this.clueDefinitions, match.cardPoolSnapshot)
        : [],
      clueWarnings: match
        ? match.clueRounds.flatMap((clueRound) => clueRound.developmentWarnings)
        : [],
    };
  }
}
