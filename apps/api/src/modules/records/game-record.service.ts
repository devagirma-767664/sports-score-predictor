import type { GameRecordListResult, GameRecordRepository } from './game-record.repository.js';

export interface GameRecordServicePort {
  list(limit: number, offset: number): Promise<GameRecordListResult>;
}

export class GameRecordService implements GameRecordServicePort {
  constructor(private readonly repository: GameRecordRepository) {}

  list(limit: number, offset: number): Promise<GameRecordListResult> {
    return this.repository.list(limit, offset);
  }
}
