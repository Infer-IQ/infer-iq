import type { Match, Room } from "../domain/types.ts";
import {
  InMemoryMatchRepository,
  InMemoryRoomRepository,
} from "../repositories/in-memory.ts";
import { GameService } from "./game-service.ts";

interface DevelopmentStoreState {
  rooms: Map<string, Room>;
  matches: Map<string, Match>;
}

const globalGameStore = globalThis as typeof globalThis & {
  __inferIqDevelopmentStore?: DevelopmentStoreState;
};

const store = globalGameStore.__inferIqDevelopmentStore ?? {
  rooms: new Map<string, Room>(),
  matches: new Map<string, Match>(),
};

globalGameStore.__inferIqDevelopmentStore = store;

export const developmentGameService = new GameService({
  rooms: new InMemoryRoomRepository(store.rooms),
  matches: new InMemoryMatchRepository(store.matches),
});
