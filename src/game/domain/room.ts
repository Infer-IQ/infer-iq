import { assertGameRule } from "./errors.ts";
import type { Player, Room, Seat } from "./types.ts";

export function getAvailableSeat(room: Room): Seat | null {
  const occupiedSeats = new Set(room.players.map((player) => player.seat));

  for (let seat = 1; seat <= room.maxPlayers; seat += 1) {
    if (!occupiedSeats.has(seat as Seat)) {
      return seat as Seat;
    }
  }

  return null;
}

export function isRoomReadyToStart(room: Room): boolean {
  return room.status === "lobby"
    && room.players.length === room.maxPlayers
    && room.players.every((player) => player.status === "ready");
}

export function assertRoomCanStart(room: Room): void {
  assertGameRule(
    room.status === "lobby",
    "ROOM_NOT_IN_LOBBY",
    "Only a lobby room can start a match.",
  );
  assertGameRule(
    room.players.length === room.maxPlayers,
    "ROOM_NOT_READY",
    `The room requires exactly ${room.maxPlayers} players.`,
  );
  assertGameRule(
    room.players.every((player) => player.status === "ready"),
    "ROOM_NOT_READY",
    "Every player must be ready before the match starts.",
  );
}

export function markRoomCompleted(room: Room): Room {
  return {
    ...room,
    status: "completed",
    players: room.players.map((player): Player => ({
      ...player,
      status: "finished",
    })),
  };
}

export function markRoomInMatch(room: Room): Room {
  return {
    ...room,
    status: "in_match",
    players: room.players.map((player): Player => ({
      ...player,
      status: "playing",
    })),
  };
}
