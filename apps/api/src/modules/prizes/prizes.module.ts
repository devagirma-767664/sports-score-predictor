import { requirePhoneEncryptionKey } from '../../config/env.js';
import { staffAuthService } from '../auth/auth.module.js';
import { PostgresPrizeRepository } from './prize.repository.js';
import { createAdminPrizeRouter, createAdminWinnerRouter } from './prize.routes.js';
import { PrizeService } from './prize.service.js';

const repository = new PostgresPrizeRepository();
const service = new PrizeService(repository, { phoneEncryptionKey: requirePhoneEncryptionKey });

export const adminPrizesRouter = createAdminPrizeRouter(service, staffAuthService);
export const adminWinnersRouter = createAdminWinnerRouter(service, staffAuthService);
