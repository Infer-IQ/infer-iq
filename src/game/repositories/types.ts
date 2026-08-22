import type { Match, Room } from "../domain/types.ts";

export interface RoomRepository {
  create(room: Room): Promise<void>;
  findById(roomId: string): Promise<Room | null>;
  save(room: Room): Promise<void>;
}

export interface MatchRepository {
  create(match: Match): Promise<void>;
  findById(matchId: string): Promise<Match | null>;
  findByRoomId(roomId: string): Promise<Match | null>;
  save(match: Match): Promise<void>;
  deleteByRoomId(roomId: string): Promise<void>;
}
