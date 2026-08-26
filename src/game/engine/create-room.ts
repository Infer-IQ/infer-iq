import { GAME_CONFIG } from "../config.ts";
import { assertGameRule } from "../domain/errors.ts";
import type { Room, RoomMode } from "../domain/types.ts";

export interface CreateRoomInput {
  roomId: string;
  hostPlayerId: string;
  hostDisplayName: string;
  createdAt: string;
  mode?: RoomMode;
}

export function createRoom(input: CreateRoomInput): Room {
  const displayName = input.hostDisplayName.trim();
  assertGameRule(displayName.length > 0, "INVALID_INPUT", "A host name is required.");

  return {
    id: input.roomId,
    mode: input.mode ?? "standard",
    category: GAME_CONFIG.category,
    cardPool: GAME_CONFIG.pool,
    maxPlayers: GAME_CONFIG.currentPrototypeRoomSize,
    hostPlayerId: input.hostPlayerId,
    status: "lobby",
    players: [
      {
        id: input.hostPlayerId,
        displayName,
        seat: 1,
        status: "joined",
        isHost: true,
        playerType: "human",
      },
    ],
    createdAt: input.createdAt,
  };
}
