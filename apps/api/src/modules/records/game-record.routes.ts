import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/api-error.js';
import { createRequireStaff } from '../auth/auth.middleware.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import type { GameRecordServicePort } from './game-record.service.js';

const listSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
}).strict();

export function createGameRecordRouter(
  service: GameRecordServicePort,
  authService: StaffAuthServicePort,
): Router {
  const router = Router();
  router.use(createRequireStaff(authService));
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/', async (request, response) => {
    const parsed = listSchema.safeParse(request.query);
    if (!parsed.success) throw new ApiError(400, 'INVALID_RECORD_QUERY', 'The records query is invalid.');
    const result = await service.list(parsed.data.limit, parsed.data.offset);
    response.status(200).json({
      data: {
        records: result.records,
        pagination: { total: result.total, limit: parsed.data.limit, offset: parsed.data.offset },
      },
    });
  });
  return router;
}
