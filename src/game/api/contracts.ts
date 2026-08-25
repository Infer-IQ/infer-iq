import type { Match, PlayerMatchView, Room } from "../domain/types.ts";
import type { ClueAuditEntry } from "../domain/clues.ts";

export interface DevelopmentAssignment {
  playerId: string;
  displayName: string;
  hiddenCardId: string;
  hiddenCardName: string;
}

export interface DevelopmentDebugState {
  room: Room;
  match: Match | null;
  assignments: readonly DevelopmentAssignment[];
  clueAudit: readonly ClueAuditEntry[];
  clueWarnings: readonly string[];
}

export interface GameRoomSnapshot {
  room: Room;
  match: PlayerMatchView | null;
  viewerPlayerId: string;
  debug?: DevelopmentDebugState;
}

export interface GameApiError {
  error: {
    code: string;
    message: string;
  };
}
