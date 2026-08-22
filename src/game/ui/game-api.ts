import type {
  GameApiError,
  GameRoomSnapshot,
} from "../api/contracts.ts";

function isGameApiError(value: unknown): value is GameApiError {
  if (typeof value !== "object" || value === null || !("error" in value)) {
    return false;
  }

  const error = value.error;
  return typeof error === "object"
    && error !== null
    && "message" in error
    && typeof error.message === "string";
}

async function readResponse(response: Response): Promise<GameRoomSnapshot> {
  const payload: unknown = await response.json();

  if (!response.ok) {
    throw new Error(
      isGameApiError(payload) ? payload.error.message : "The game room request failed.",
    );
  }

  return payload as GameRoomSnapshot;
}

export async function createPrototypeRoom(
  hostDisplayName: string,
): Promise<GameRoomSnapshot> {
  const response = await fetch("/api/game/rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hostDisplayName }),
  });

  return readResponse(response);
}

export async function loadRoom(
  roomId: string,
  viewerPlayerId?: string,
): Promise<GameRoomSnapshot> {
  const query = viewerPlayerId
    ? `?viewerPlayerId=${encodeURIComponent(viewerPlayerId)}`
    : "";
  const response = await fetch(`/api/game/rooms/${encodeURIComponent(roomId)}${query}`, {
    cache: "no-store",
  });

  return readResponse(response);
}

export async function postRoomAction(
  path: string,
  body: Record<string, unknown>,
): Promise<GameRoomSnapshot> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  return readResponse(response);
}
