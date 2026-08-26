import type {
  CardPoolId,
  GameCategory,
  MatchRound,
  RoomSize,
} from "./domain/types.ts";

interface GameConfiguration {
  supportedRoomSizes: readonly RoomSize[];
  currentPrototypeRoomSize: RoomSize;
  category: GameCategory;
  pool: CardPoolId;
  rounds: MatchRound;
  clueSelectionSeconds: number;
  practiceSessionHours: number;
  practiceBotDecisionDelayMs: Readonly<{
    seat_2: number;
    seat_3: number;
  }>;
  roundDurationsSeconds: Readonly<{
    round_1: number;
    round_2: number;
    round_3: number;
    round_4: number;
    round_5: number | null;
  }>;
}

export const GAME_CONFIG = {
  supportedRoomSizes: [3],
  currentPrototypeRoomSize: 3,
  category: "football",
  pool: "clubs",
  rounds: 5,
  clueSelectionSeconds: 15,
  practiceSessionHours: 6,
  practiceBotDecisionDelayMs: {
    seat_2: 2_500,
    seat_3: 4_500,
  },
  roundDurationsSeconds: {
    round_1: 60,
    round_2: 60,
    round_3: 60,
    round_4: 60,
    round_5: null,
  },
} as const satisfies GameConfiguration;
