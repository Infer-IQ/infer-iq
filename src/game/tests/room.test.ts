import assert from "node:assert/strict";
import test from "node:test";

import { GameDomainError } from "../domain/errors.ts";
import { joinRoom } from "../engine/join-room.ts";
import { makeRoom, makeThreePlayerRoom } from "./helpers.ts";

test("creates a valid three-player prototype room", () => {
  const room = makeThreePlayerRoom(false);

  assert.equal(room.maxPlayers, 3);
  assert.equal(room.category, "football");
  assert.equal(room.cardPool, "clubs");
  assert.equal(room.mode, "standard");
  assert.equal(room.players.length, 3);
  assert.deepEqual(room.players.map((player) => player.seat), [1, 2, 3]);
  assert.ok(room.players.every((player) => player.playerType === "human"));
});

test("a room cannot exceed its maximum player count", () => {
  const room = makeThreePlayerRoom(false);

  assert.throws(
    () => joinRoom(room, { playerId: "player_four", displayName: "Player Four" }),
    (error) => error instanceof GameDomainError && error.code === "ROOM_FULL",
  );
});

test("the host identity is preserved as players join", () => {
  const room = makeThreePlayerRoom(false);
  const host = room.players.find((player) => player.id === room.hostPlayerId);

  assert.ok(host);
  assert.equal(host.displayName, "Joseph");
  assert.equal(host.isHost, true);
  assert.equal(room.players.filter((player) => player.isHost).length, 1);
});

test("two players cannot occupy the same seat", () => {
  const room = makeRoom();

  assert.throws(
    () => joinRoom(room, {
      playerId: "player_two",
      displayName: "Player Two",
      seat: 1,
    }),
    (error) => error instanceof GameDomainError && error.code === "SEAT_TAKEN",
  );
});
