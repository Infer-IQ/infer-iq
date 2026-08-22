import type { Match, PlayerMatchView, Room } from "../domain/types.ts";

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
