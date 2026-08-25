export type GameErrorCode =
  | "CARD_POOL_INVALID"
  | "CLUE_ALREADY_LOCKED"
  | "CLUE_NOT_OFFERED"
  | "CLUE_OPTIONS_INSUFFICIENT"
  | "CLUE_ROUND_NOT_ACTIVE"
  | "CLUE_ROUND_NOT_REVEALED"
  | "CLUE_SELECTION_CLOSED"
  | "DEVELOPMENT_ONLY"
  | "DUPLICATE_PLAYER"
  | "INVALID_INPUT"
  | "INVALID_RANDOM_VALUE"
  | "MATCH_ALREADY_AT_RESULTS"
  | "MATCH_NOT_FOUND"
  | "NOT_ENOUGH_CARDS"
  | "NOT_HOST"
  | "PLAYER_NOT_FOUND"
  | "ROOM_ALREADY_EXISTS"
  | "ROOM_FULL"
  | "ROOM_NOT_FOUND"
  | "ROOM_NOT_IN_LOBBY"
  | "ROOM_NOT_READY"
  | "SEAT_TAKEN"
  | "VIEWER_NOT_IN_MATCH";

export class GameDomainError extends Error {
  readonly code: GameErrorCode;

  constructor(code: GameErrorCode, message: string) {
    super(message);
    this.name = "GameDomainError";
    this.code = code;
  }
}

export function assertGameRule(
  condition: boolean,
  code: GameErrorCode,
  message: string,
): asserts condition {
  if (!condition) {
    throw new GameDomainError(code, message);
  }
}
