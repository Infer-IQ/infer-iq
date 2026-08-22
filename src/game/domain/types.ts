export type GameCategory = "football";
export type CardPoolId = "clubs";
export type RoomSize = 3 | 4 | 5;
export type Seat = 1 | 2 | 3 | 4 | 5;

export type PlayerStatus = "joined" | "ready" | "playing" | "finished";
export type RoomStatus = "lobby" | "starting" | "in_match" | "completed";
export type MatchStatus = "active" | "completed";

export type GamePhase =
  | "lobby"
  | "round_1"
  | "round_2"
  | "round_3"
  | "round_4"
  | "round_5"
  | "reveal"
  | "results";

export type MatchPhase = Exclude<GamePhase, "lobby">;
export type MatchRound = 1 | 2 | 3 | 4 | 5;

export interface GameCard {
  id: string;
  category: GameCategory;
  pool: CardPoolId;
  name: string;
}

export interface Player {
  id: string;
  displayName: string;
  seat: Seat;
  status: PlayerStatus;
  isHost: boolean;
}

export interface Room {
  id: string;
  category: GameCategory;
  cardPool: CardPoolId;
  maxPlayers: RoomSize;
  hostPlayerId: string;
  status: RoomStatus;
  players: readonly Player[];
  createdAt: string;
}

export interface MatchPlayer extends Player {
  hiddenCardId: string;
}

export interface Match {
  id: string;
  roomId: string;
  status: MatchStatus;
  currentRound: MatchRound;
  currentPhase: MatchPhase;
  players: readonly MatchPlayer[];
  cardPoolSnapshot: readonly GameCard[];
  startedAt: string;
  completedAt: string | null;
}

type PlayerViewBase = Omit<MatchPlayer, "hiddenCardId">;

export interface ViewerMatchPlayer extends PlayerViewBase {
  isViewer: true;
  hiddenCard: GameCard;
}

export interface OpponentMatchPlayer extends PlayerViewBase {
  isViewer: false;
  hiddenCard: "HIDDEN";
}

export type PlayerVisibleMatchPlayer = ViewerMatchPlayer | OpponentMatchPlayer;

export interface PlayerMatchView
  extends Omit<Match, "players" | "cardPoolSnapshot"> {
  viewerPlayerId: string;
  players: readonly PlayerVisibleMatchPlayer[];
  cardPoolSnapshot: readonly GameCard[];
}
