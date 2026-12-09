import { env } from '../../config/env.js';
import { requestRateLimiter } from '../rate-limits/rate-limit.module.js';
import { PostgresStaffAuthRepository } from './auth.repository.js';
import { createAuthRouter } from './auth.routes.js';
import { StaffAuthService } from './auth.service.js';

const repository = new PostgresStaffAuthRepository();

export const staffAuthService = new StaffAuthService(repository, {
  accessTtlSeconds: env.STAFF_ACCESS_TOKEN_TTL_SECONDS,
  refreshTtlSeconds: env.STAFF_REFRESH_TOKEN_TTL_SECONDS,
});

export const authRouter = createAuthRouter(staffAuthService, requestRateLimiter);
