import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/api-error.js';
import { enforceRateLimit, getClientAddress } from '../rate-limits/rate-limit.http.js';
import { rateLimitPolicies } from '../rate-limits/rate-limit.policies.js';
import type { RateLimitServicePort } from '../rate-limits/rate-limit.types.js';
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  clearAuthCookies,
  readCookie,
  setAuthCookies,
} from './auth.cookies.js';
import { createRequireStaff } from './auth.middleware.js';
import type { StaffAuthServicePort } from './auth.service.js';

const loginSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(200),
}).strict();

export function createAuthRouter(
  service: StaffAuthServicePort,
  rateLimiter: RateLimitServicePort | null = null,
): Router {
  const router = Router();
  const requireStaff = createRequireStaff(service);

  router.post('/login', async (request, response) => {
    const clientAddress = getClientAddress(request);
    await enforceRateLimit({
      limiter: rateLimiter,
      policy: rateLimitPolicies.staffLoginAddress,
      subject: clientAddress,
      response,
      errorCode: 'AUTH_RATE_LIMITED',
      errorMessage: 'Too many sign-in attempts. Try again later.',
    });
    const submittedEmail = typeof request.body?.email === 'string'
      ? request.body.email.trim().toLowerCase()
      : 'invalid-email';
    await enforceRateLimit({
      limiter: rateLimiter,
      policy: rateLimitPolicies.staffLoginCredential,
      subject: `${clientAddress}|${submittedEmail}`,
      response,
      errorCode: 'AUTH_RATE_LIMITED',
      errorMessage: 'Too many sign-in attempts. Try again later.',
    });

    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) throw new ApiError(400, 'INVALID_LOGIN_INPUT', 'Enter a valid email and password.');

    const result = await service.login({
      ...parsed.data,
      userAgent: request.get('user-agent') ?? null,
    });
    setAuthCookies(response, result.tokens);
    response.set('Cache-Control', 'no-store');
    response.status(200).json({
      data: {
        staff: result.staff,
        accessExpiresAt: result.tokens.accessExpiresAt.toISOString(),
        refreshExpiresAt: result.tokens.refreshExpiresAt.toISOString(),
      },
    });
  });

  router.post('/refresh', async (request, response) => {
    const result = await service.refresh(
      readCookie(request, REFRESH_COOKIE_NAME),
      request.get('user-agent') ?? null,
    );
    setAuthCookies(response, result.tokens);
    response.set('Cache-Control', 'no-store');
    response.status(200).json({
      data: {
        staff: result.staff,
        accessExpiresAt: result.tokens.accessExpiresAt.toISOString(),
        refreshExpiresAt: result.tokens.refreshExpiresAt.toISOString(),
      },
    });
  });

  router.post('/logout', async (request, response) => {
    await service.logout(
      readCookie(request, ACCESS_COOKIE_NAME),
      readCookie(request, REFRESH_COOKIE_NAME),
    );
    clearAuthCookies(response);
    response.set('Cache-Control', 'no-store');
    response.status(204).send();
  });

  router.get('/me', requireStaff, (request, response) => {
    response.set('Cache-Control', 'no-store');
    response.status(200).json({ data: { staff: request.staffAuth?.staff } });
  });

  return router;
}
