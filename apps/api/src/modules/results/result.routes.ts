import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/api-error.js';
import { createRequireStaff, requireStaffRole } from '../auth/auth.middleware.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import type { ResultServicePort } from './result.service.js';

const idSchema = z.string().uuid();
const scoreSchema = z.object({
  homeScore: z.number().int().min(0).max(99),
  awayScore: z.number().int().min(0).max(99),
}).strict();
const correctionSchema = scoreSchema.extend({
  reason: z.string().trim().min(10).max(500),
}).strict();
const leaderboardQuerySchema = z.object({
  periodType: z.enum(['weekly', 'monthly']).default('weekly'),
  at: z.string().datetime({ offset: true }).optional().transform((value) => value ? new Date(value) : new Date()),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
}).strict();

export function createAdminResultRouter(
  service: ResultServicePort,
  authService: StaffAuthServicePort,
): Router {
  const router = Router();
  const requireStaff = createRequireStaff(authService);
  const requireAdmin = requireStaffRole('admin');
  router.use(requireStaff, requireAdmin);
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/:gameId/result', async (request, response) => {
    const gameId = parseId(request.params.gameId, 'INVALID_GAME_ID', 'The game ID is invalid.');
    const result = await service.getVerifiedResult(gameId);
    response.status(200).json({ data: { result } });
  });

  router.post('/:gameId/result/verify', async (request, response) => {
    const gameId = parseId(request.params.gameId, 'INVALID_GAME_ID', 'The game ID is invalid.');
    const parsed = scoreSchema.safeParse(request.body);
    if (!parsed.success) throw invalid('INVALID_RESULT', 'Enter valid home and away scores from 0 to 99.');
    const result = await service.verifyResult(gameId, parsed.data, request.staffAuth!.staff.id);
    response.status(200).json({ data: { result } });
  });

  router.post('/:gameId/result/correct', async (request, response) => {
    const gameId = parseId(request.params.gameId, 'INVALID_GAME_ID', 'The game ID is invalid.');
    const parsed = correctionSchema.safeParse(request.body);
    if (!parsed.success) {
      throw invalid('INVALID_RESULT_CORRECTION', 'Enter valid scores and a correction reason of at least 10 characters.');
    }
    const result = await service.correctResult(
      gameId,
      { homeScore: parsed.data.homeScore, awayScore: parsed.data.awayScore },
      parsed.data.reason,
      request.staffAuth!.staff.id,
    );
    response.status(200).json({ data: { result } });
  });

  return router;
}

export function createAdminLeaderboardRouter(
  service: ResultServicePort,
  authService: StaffAuthServicePort,
): Router {
  const router = Router();
  router.use(createRequireStaff(authService));
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/', async (request, response) => {
    const parsed = leaderboardQuerySchema.safeParse(request.query);
    if (!parsed.success) throw invalid('INVALID_LEADERBOARD_QUERY', 'The leaderboard query is invalid.');
    const result = await service.listLeaderboard(parsed.data);
    response.status(200).json({
      data: {
        ...result,
        periodType: parsed.data.periodType,
        pagination: { limit: parsed.data.limit, offset: parsed.data.offset, total: result.total },
      },
    });
  });
  return router;
}

function parseId(value: unknown, code: string, message: string): string {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw invalid(code, message);
  return parsed.data;
}

function invalid(code: string, message: string): ApiError {
  return new ApiError(400, code, message);
}
