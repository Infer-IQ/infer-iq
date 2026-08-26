import {
  PRACTICE_SESSION_VERSION,
  createPracticeMatchSession,
  isPracticeSessionExpired,
  type PracticeMatchSession,
} from "../engine/practice-match.ts";

const PRACTICE_SESSION_STORAGE_PREFIX = "infer-iq-practice-session:";

export type PracticeSessionLoadResult =
  | Readonly<{ status: "active"; session: PracticeMatchSession }>
  | Readonly<{ status: "missing" | "expired" | "invalid" }>;

function createBrowserId(prefix: "room" | "player" | "match"): string {
  return `${prefix}_${globalThis.crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
}

export function createBrowserPracticeMatchId(): string {
  return createBrowserId("match");
}

function storageKey(roomId: string): string {
  return `${PRACTICE_SESSION_STORAGE_PREFIX}${roomId}`;
}

function hasPracticeSessionShape(value: unknown, roomId: string): value is PracticeMatchSession {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const session = value as Partial<PracticeMatchSession>;
  return session.version === PRACTICE_SESSION_VERSION
    && session.viewerPlayerId === session.room?.hostPlayerId
    && session.room?.id === roomId
    && session.room.mode === "practice"
    && (session.match === null || session.match?.mode === "practice")
    && typeof session.createdAt === "string"
    && typeof session.updatedAt === "string"
    && typeof session.expiresAt === "string";
}

export function createBrowserPracticeSession(
  humanDisplayName: string,
  createdAt = new Date().toISOString(),
): PracticeMatchSession {
  return createPracticeMatchSession({
    roomId: createBrowserId("room"),
    humanPlayerId: createBrowserId("player"),
    botPlayerIds: [createBrowserId("player"), createBrowserId("player")],
    humanDisplayName,
    createdAt,
  });
}

export function savePracticeSession(session: PracticeMatchSession): void {
  window.sessionStorage.setItem(storageKey(session.room.id), JSON.stringify(session));
}

export function loadPracticeSession(
  roomId: string,
  now = new Date().toISOString(),
): PracticeSessionLoadResult {
  let serialized: string | null;

  try {
    serialized = window.sessionStorage.getItem(storageKey(roomId));
  } catch {
    return { status: "invalid" };
  }

  if (!serialized) {
    return { status: "missing" };
  }

  try {
    const value: unknown = JSON.parse(serialized);

    if (!hasPracticeSessionShape(value, roomId)) {
      clearPracticeSession(roomId);
      return { status: "invalid" };
    }

    if (isPracticeSessionExpired(value, now)) {
      clearPracticeSession(roomId);
      return { status: "expired" };
    }

    return { status: "active", session: value };
  } catch {
    clearPracticeSession(roomId);
    return { status: "invalid" };
  }
}

export function clearPracticeSession(roomId: string): void {
  try {
    window.sessionStorage.removeItem(storageKey(roomId));
  } catch {}
}
