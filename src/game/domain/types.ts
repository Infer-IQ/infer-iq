export type GameCategory = "football";
export type CardPoolId = "clubs";
export type RoomSize = 3 | 4 | 5;
export type Seat = 1 | 2 | 3 | 4 | 5;
export type RoomMode = "standard" | "practice";
export type PlayerType = "human" | "bot";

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
export type SystemClueRound = 1 | 2 | 4;

export type FootballCountry =
  | "England"
  | "Spain"
  | "Italy"
  | "Germany"
  | "France";

export type FootballColor = "red" | "blue" | "white" | "black" | "yellow";
export type FootballHomePattern =
  | "solid"
  | "striped"
  | "contrast_sleeves"
  | "central_stripe"
  | "diagonal"
  | "mixed";

export interface FootballClubFacts {
  country: FootballCountry;
  league: string;
  city: string;
  foundedYear: number;
  traditionalColors: readonly FootballColor[];
  traditionalHomePattern: FootballHomePattern;
  stadiumCapacity: number;
  geography: Readonly<{
    nationalCapital: boolean;
    coastalOrMajorPort: boolean;
  }>;
  honors: Readonly<{
    europeanCupTitles: number;
    reachedEuropeanCupFinal: boolean;
    uefaCupOrEuropaWinner: boolean;
    continentalTrebleWinner: boolean;
    allEuropeanCupTitlesInChampionsLeagueEra: boolean;
  }>;
  identity: Readonly<{
    workerOrCompanyOrigins: boolean;
    commonNameMatchesHomePlace: boolean;
    sharesCityWithAnotherClub: boolean;
    sharesStadiumWithAnotherClub: boolean;
  }>;
}

export interface GameCard {
  id: string;
  category: GameCategory;
  pool: CardPoolId;
  name: string;
}

export interface FootballClubCard extends GameCard {
  category: "football";
  pool: "clubs";
  facts: FootballClubFacts;
}

export type ClueFamily =
  | "geography"
  | "colors"
  | "history"
  | "honors"
  | "stadium"
  | "identity";

export type CluePredicate =
  | Readonly<{ kind: "campaign"; clubs: readonly string[] }>
  | Readonly<{
    kind: "all";
    predicates: readonly CluePredicate[];
  }>
  | Readonly<{
    kind: "country";
    values: readonly FootballCountry[];
  }>
  | Readonly<{
    kind: "color";
    values: readonly FootballColor[];
    mode: "any" | "all";
  }>
  | Readonly<{
    kind: "home_pattern";
    values: readonly FootballHomePattern[];
  }>
  | Readonly<{
    kind: "founded";
    minInclusive?: number;
    maxInclusive?: number;
  }>
  | Readonly<{
    kind: "geography";
    fact: keyof FootballClubFacts["geography"];
    value: boolean;
  }>
  | Readonly<{
    kind: "stadium_capacity";
    minInclusive?: number;
    maxExclusive?: number;
  }>
  | Readonly<{
    kind: "european_cup_titles";
    minInclusive?: number;
    maxInclusive?: number;
  }>
  | Readonly<{
    kind: "honors";
    fact: Exclude<keyof FootballClubFacts["honors"], "europeanCupTitles">;
    value: boolean;
  }>
  | Readonly<{
    kind: "identity";
    fact: keyof FootballClubFacts["identity"];
    value: boolean;
  }>;

export interface ClueDefinition {
  id: string;
  family: ClueFamily;
  factKey: string;
  text: string;
  predicate: CluePredicate;
  allowedRounds: readonly SystemClueRound[];
  validation: "curated" | "unverified";
}

export interface ClueOption {
  clueId: string;
  family: ClueFamily;
  factKey: string;
  text: string;
  matchingCandidateCount: number;
  informationGain: number;
  matchedCardIds: readonly string[];
}

export type ClueLockSource = "player" | "timeout";

export interface PlayerClueSelection {
  playerId: string;
  options: readonly ClueOption[];
  lockedClueId: string | null;
  lockedAt: string | null;
  lockSource: ClueLockSource | null;
}

export type ClueRoundStatus = "selecting" | "revealed" | "complete";

export interface ClueRoundState {
  round: SystemClueRound;
  status: ClueRoundStatus;
  selectionDeadlineAt: string;
  roundEndsAt: string;
  revealedAt: string | null;
  players: readonly PlayerClueSelection[];
  developmentWarnings: readonly string[];
}

export interface RevealedClue {
  round: SystemClueRound;
  playerId: string;
  clueId: string;
  family: ClueFamily;
  text: string;
  revealedAt: string;
}

export interface Player {
  id: string;
  displayName: string;
  seat: Seat;
  status: PlayerStatus;
  isHost: boolean;
  playerType: PlayerType;
}

export interface Room {
  id: string;
  mode: RoomMode;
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
  mode: RoomMode;
  status: MatchStatus;
  currentRound: MatchRound;
  currentPhase: MatchPhase;
  players: readonly MatchPlayer[];
  cardPoolSnapshot: readonly FootballClubCard[];
  clueRounds: readonly ClueRoundState[];
  revealedClues: readonly RevealedClue[];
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

export interface ViewerClueSelection {
  options: readonly ClueOption[];
  lockedClue: ClueOption | null;
  lockedAt: string | null;
  lockSource: ClueLockSource | null;
}

export interface PlayerClueRoundView {
  round: SystemClueRound;
  status: ClueRoundStatus;
  selectionDeadlineAt: string;
  roundEndsAt: string;
  revealedAt: string | null;
  viewerSelection: ViewerClueSelection | null;
}

export interface PlayerMatchView
  extends Omit<Match, "players" | "cardPoolSnapshot" | "clueRounds"> {
  viewerPlayerId: string;
  players: readonly PlayerVisibleMatchPlayer[];
  cardPoolSnapshot: readonly GameCard[];
  currentClueRound: PlayerClueRoundView | null;
}
