import { assertGameRule } from "../domain/errors.ts";
import { getAvailableSeat } from "../domain/room.ts";
import type { Player, PlayerType, Room, Seat } from "../domain/types.ts";

export interface JoinRoomInput {
  playerId: string;
  displayName: string;
  seat?: Seat;
  playerType?: PlayerType;
}

export function joinRoom(room: Room, input: JoinRoomInput): Room {
  assertGameRule(
    room.status === "lobby",
    "ROOM_NOT_IN_LOBBY",
    "Players can only join while the room is in the lobby.",
  );
  assertGameRule(
    room.players.length < room.maxPlayers,
    "ROOM_FULL",
    "The room is already full.",
  );
  assertGameRule(
    !room.players.some((player) => player.id === input.playerId),
    "DUPLICATE_PLAYER",
    "That player is already in the room.",
  );

  const displayName = input.displayName.trim();
  assertGameRule(displayName.length > 0, "INVALID_INPUT", "A display name is required.");

  const seat = input.seat ?? getAvailableSeat(room);
  assertGameRule(seat !== null, "ROOM_FULL", "The room has no available seats.");
  assertGameRule(
    seat >= 1 && seat <= room.maxPlayers,
    "INVALID_INPUT",
    `Seat ${seat} is not available in this room.`,
  );
  assertGameRule(
    !room.players.some((player) => player.seat === seat),
    "SEAT_TAKEN",
    `Seat ${seat} is already occupied.`,
  );

  const joiningPlayer: Player = {
    id: input.playerId,
    displayName,
    seat,
    status: "joined",
    isHost: false,
    playerType: input.playerType ?? "human",
  };

  return {
    ...room,
    players: [...room.players, joiningPlayer]
      .sort((left, right) => left.seat - right.seat),
  };
}
