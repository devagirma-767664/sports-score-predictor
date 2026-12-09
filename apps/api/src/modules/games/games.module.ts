import { staffAuthService } from '../auth/auth.module.js';
import { PostgresAdminGameRepository } from './admin-game.repository.js';
import { createAdminGameRouter } from './admin-game.routes.js';
import { AdminGameService } from './admin-game.service.js';
import { createPublicGameRouter } from './public-game.routes.js';
import { PostgresPublicGameRepository } from './public-game-repository.js';

const publicGameRepository = new PostgresPublicGameRepository();
const adminGameRepository = new PostgresAdminGameRepository();
const adminGameService = new AdminGameService(adminGameRepository);

export const publicGamesRouter = createPublicGameRouter(publicGameRepository);
export const adminGamesRouter = createAdminGameRouter(adminGameService, staffAuthService);
