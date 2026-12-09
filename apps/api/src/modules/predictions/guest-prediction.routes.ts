import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/api-error.js';
import { normalizePhoneNumber } from '../participants/phone-identity.js';
import { enforceRateLimit, getClientAddress } from '../rate-limits/rate-limit.http.js';
import { rateLimitPolicies } from '../rate-limits/rate-limit.policies.js';
import type { RateLimitServicePort } from '../rate-limits/rate-limit.types.js';
import { guestPredictionInputSchema } from './guest-prediction-input.js';
import type { GuestPredictionServicePort } from './guest-prediction.service.js';

const gameIdSchema = z.string().uuid();
const idempotencyKeySchema = z.string().uuid();

export function createGuestPredictionRouter(
  service: GuestPredictionServicePort,
  rateLimiter: RateLimitServicePort | null = null,
): Router {
  const router = Router({ mergeParams: true });

  router.post('/', async (request, response) => {
    const routeParams = request.params as { gameId?: unknown };
    const rawGameId = typeof routeParams.gameId === 'string' ? routeParams.gameId : 'invalid-game';
    await enforceRateLimit({
      limiter: rateLimiter,
      policy: rateLimitPolicies.predictionAddress,
      subject: `${getClientAddress(request)}|${rawGameId}`,
      response,
      errorCode: 'PREDICTION_RATE_LIMITED',
      errorMessage: 'Too many prediction attempts. Try again later.',
    });
    const gameId = gameIdSchema.safeParse(routeParams.gameId);
    if (!gameId.success) throw new ApiError(400, 'INVALID_GAME_ID', 'The game ID is invalid.');

    const idempotencyKey = idempotencyKeySchema.safeParse(request.get('idempotency-key'));
    if (!idempotencyKey.success) {
      throw new ApiError(
        400,
        'IDEMPOTENCY_KEY_REQUIRED',
        'A valid UUID Idempotency-Key header is required.',
      );
    }

    const input = guestPredictionInputSchema.safeParse(request.body);
    if (!input.success) {
      throw new ApiError(400, 'INVALID_PREDICTION_INPUT', 'Enter a valid name, phone number and score.');
    }
    let phoneSubject = input.data.phoneNumber.trim();
    try {
      phoneSubject = normalizePhoneNumber(phoneSubject);
    } catch {
      // The prediction service returns the stable invalid-phone response after throttling.
    }
    await enforceRateLimit({
      limiter: rateLimiter,
      policy: rateLimitPolicies.predictionPhone,
      subject: `${gameId.data}|${phoneSubject}`,
      response,
      errorCode: 'PREDICTION_RATE_LIMITED',
      errorMessage: 'Too many prediction attempts. Try again later.',
    });

    const result = await service.submit({
      gameId: gameId.data,
      idempotencyKey: idempotencyKey.data,
      input: input.data,
    });
    response.set('Cache-Control', 'no-store');
    response.set('Idempotency-Replayed', result.replayed ? 'true' : 'false');
    response.status(201).json({ data: { prediction: result.prediction } });
  });

  return router;
}
