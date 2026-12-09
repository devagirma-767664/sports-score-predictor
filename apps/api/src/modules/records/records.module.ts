import { staffAuthService } from '../auth/auth.module.js';
import { PostgresGameRecordRepository } from './game-record.repository.js';
import { createGameRecordRouter } from './game-record.routes.js';
import { GameRecordService } from './game-record.service.js';

const repository = new PostgresGameRecordRepository();
const service = new GameRecordService(repository);

export const adminGameRecordsRouter = createGameRecordRouter(service, staffAuthService);
