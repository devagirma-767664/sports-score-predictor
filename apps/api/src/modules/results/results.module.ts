import { staffAuthService } from '../auth/auth.module.js';
import { PostgresResultRepository } from './result.repository.js';
import { createAdminLeaderboardRouter, createAdminResultRouter } from './result.routes.js';
import { ResultService } from './result.service.js';

const repository = new PostgresResultRepository();
const service = new ResultService(repository);

export const adminResultsRouter = createAdminResultRouter(service, staffAuthService);
export const adminLeaderboardsRouter = createAdminLeaderboardRouter(service, staffAuthService);
