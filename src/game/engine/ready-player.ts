import { assertGameRule } from "../domain/errors.ts";
import type { Player, Room } from "../domain/types.ts";

export function readyPlayer(room: Room, playerId: string, isReady: boolean): Room {
  assertGameRule(
    room.status === "lobby",
    "ROOM_NOT_IN_LOBBY",
    "Readiness can only change while the room is in the lobby.",
  );
  assertGameRule(
    room.players.some((player) => player.id === playerId),
    "PLAYER_NOT_FOUND",
    "The player is not in this room.",
  );

  return {
    ...room,
    players: room.players.map((player): Player => (
      player.id === playerId
        ? { ...player, status: isReady ? "ready" : "joined" }
        : { ...player }
    )),
  };
}
