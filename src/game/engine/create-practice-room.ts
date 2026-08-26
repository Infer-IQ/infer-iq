import { assertGameRule } from "../domain/errors.ts";
import type { Room } from "../domain/types.ts";
import { createRoom } from "./create-room.ts";
import { joinRoom } from "./join-room.ts";
import { readyPlayer } from "./ready-player.ts";

export const PRACTICE_BOT_NAMES = ["Atlas", "Nova"] as const;

export interface CreatePracticeRoomInput {
  roomId: string;
  humanPlayerId: string;
  botPlayerIds: readonly [string, string];
  humanDisplayName: string;
  createdAt: string;
}

export function createPracticeRoom(input: CreatePracticeRoomInput): Room {
  assertGameRule(
    new Set([input.humanPlayerId, ...input.botPlayerIds]).size === 3,
    "DUPLICATE_PLAYER",
    "Practice participants must have unique player IDs.",
  );

  let room = createRoom({
    roomId: input.roomId,
    hostPlayerId: input.humanPlayerId,
    hostDisplayName: input.humanDisplayName,
    createdAt: input.createdAt,
    mode: "practice",
  });

  room = joinRoom(room, {
    playerId: input.botPlayerIds[0],
    displayName: PRACTICE_BOT_NAMES[0],
    seat: 2,
    playerType: "bot",
  });
  room = joinRoom(room, {
    playerId: input.botPlayerIds[1],
    displayName: PRACTICE_BOT_NAMES[1],
    seat: 3,
    playerType: "bot",
  });

  for (const player of room.players) {
    room = readyPlayer(room, player.id, true);
  }

  return room;
}
