import type { Match, Room } from "../domain/types.ts";
import { createRoom } from "../engine/create-room.ts";
import { joinRoom } from "../engine/join-room.ts";
import { readyPlayer } from "../engine/ready-player.ts";
import { startMatch } from "../engine/start-match.ts";
import { FOOTBALL_CLUB_CARDS } from "../fixtures/football-clubs.ts";

export function makeRoom(): Room {
  return createRoom({
    roomId: "room_test",
    hostPlayerId: "player_host",
    hostDisplayName: "Joseph",
    createdAt: "2026-08-22T10:00:00.000Z",
  });
}

export function makeThreePlayerRoom(allReady = true): Room {
  let room = makeRoom();
  room = joinRoom(room, {
    playerId: "player_two",
    displayName: "Player Two",
  });
  room = joinRoom(room, {
    playerId: "player_three",
    displayName: "Player Three",
  });

  if (allReady) {
    for (const player of room.players) {
      room = readyPlayer(room, player.id, true);
    }
  }

  return room;
}

export function makeStartedMatch(): Match {
  return startMatch(makeThreePlayerRoom(), FOOTBALL_CLUB_CARDS, {
    matchId: "match_test",
    startedAt: "2026-08-22T10:01:00.000Z",
    randomIndex: (upperExclusive) => upperExclusive - 1,
  }).match;
}
