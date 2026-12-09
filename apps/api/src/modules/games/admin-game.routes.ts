import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/api-error.js';
import { createRequireStaff, requireStaffRole } from '../auth/auth.middleware.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import type { AdminGameServicePort } from './admin-game.service.js';

const gameStatuses = ['draft', 'published', 'locked', 'completed', 'cancelled'] as const;
const gameIdSchema = z.string().uuid();
const reviewedAmharicText = z.string()
  .trim()
  .min(1)
  .max(160)
  .refine(
    (value) => /[\u1200-\u137F]/u.test(value) && !/[A-Za-z]/u.test(value),
    'Amharic display text must contain Ethiopic characters and no Latin letters.',
  );
const dateField = z.string().datetime({ offset: true }).transform((value) => new Date(value));

const listGamesSchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(gameStatuses).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
}).strict();

const createGameSchema = z.object({
  matchId: z.string().uuid(),
  title: z.string().trim().min(1).max(160),
  titleAm: reviewedAmharicText.nullable().optional(),
  opensAt: dateField,
  predictionDeadlineAt: dateField,
  isFeatured: z.boolean().default(false),
}).strict();

const updateGameSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  titleAm: reviewedAmharicText.nullable().optional(),
  opensAt: dateField.optional(),
  predictionDeadlineAt: dateField.optional(),
  isFeatured: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one game field is required.');

const publishGameSchema = z.object({
  confirmAmharicReview: z.literal(true),
  winnerLimit: z.coerce.number().int().min(1).max(5),
}).strict();

const cancelGameSchema = z.object({
  reason: z.string().trim().min(3).max(500),
}).strict();

const editPublishedGameSchema = z.object({
  competitionName: z.string().trim().min(1).max(120),
  competitionNameAm: reviewedAmharicText,
  homeTeamName: z.string().trim().min(1).max(120),
  homeTeamNameAm: reviewedAmharicText,
  homeTeamCrestUrl: z.string().trim().url().max(2_000).nullable(),
  awayTeamName: z.string().trim().min(1).max(120),
  awayTeamNameAm: reviewedAmharicText,
  awayTeamCrestUrl: z.string().trim().url().max(2_000).nullable(),
  kickoffAt: dateField,
}).strict();

export function createAdminGameRouter(
  service: AdminGameServicePort,
  authService: StaffAuthServicePort,
): Router {
  const router = Router();
  const requireStaff = createRequireStaff(authService);
  const requireAdmin = requireStaffRole('admin');

  router.use(requireStaff);
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/', async (request, response) => {
    const parsed = listGamesSchema.safeParse(request.query);
    if (!parsed.success) throw invalidInput('INVALID_GAME_QUERY', 'The game-list query is invalid.');

    const result = await service.listGames({
      search: parsed.data.search || null,
      status: parsed.data.status ?? null,
      limit: parsed.data.limit,
      offset: parsed.data.offset,
    });
    response.status(200).json({
      data: {
        games: result.games,
        pagination: {
          total: result.total,
          limit: parsed.data.limit,
          offset: parsed.data.offset,
        },
      },
    });
  });

  router.get('/:gameId', async (request, response) => {
    const game = await service.getGame(parseGameId(request.params.gameId));
    response.status(200).json({ data: { game } });
  });

  router.get('/:gameId/archive-readiness', async (request, response) => {
    const readiness = await service.getArchiveReadiness(parseGameId(request.params.gameId));
    response.status(200).json({ data: { readiness } });
  });

  router.post('/', requireAdmin, async (request, response) => {
    const parsed = createGameSchema.safeParse(request.body);
    if (!parsed.success) throw invalidInput('INVALID_GAME_INPUT', 'The prediction-game details are invalid.');

    const game = await service.createDraft({
      matchId: parsed.data.matchId,
      title: parsed.data.title,
      titleAm: parsed.data.titleAm ?? null,
      opensAt: parsed.data.opensAt,
      predictionDeadlineAt: parsed.data.predictionDeadlineAt,
      isFeatured: parsed.data.isFeatured,
    }, request.staffAuth!.staff.id);
    response.status(201).json({ data: { game } });
  });

  router.patch('/:gameId', requireAdmin, async (request, response) => {
    const gameId = parseGameId(request.params.gameId);
    const parsed = updateGameSchema.safeParse(request.body);
    if (!parsed.success) throw invalidInput('INVALID_GAME_INPUT', 'The prediction-game changes are invalid.');

    const game = await service.updateDraft(gameId, parsed.data, request.staffAuth!.staff.id);
    response.status(200).json({ data: { game } });
  });

  router.post('/:gameId/publish', requireAdmin, async (request, response) => {
    const gameId = parseGameId(request.params.gameId);
    const parsed = publishGameSchema.safeParse(request.body);
    if (!parsed.success) {
      throw invalidInput(
        'AMHARIC_REVIEW_CONFIRMATION_REQUIRED',
        'Confirm the reviewed Amharic copy before publication.',
      );
    }

    const game = await service.publishGame(gameId, parsed.data.winnerLimit, request.staffAuth!.staff.id);
    response.status(200).json({ data: { game } });
  });

  router.put('/:gameId/published-details', requireAdmin, async (request, response) => {
    const parsed = editPublishedGameSchema.safeParse(request.body);
    if (!parsed.success) throw invalidInput('INVALID_PUBLISHED_GAME_EDIT', 'The updated game details are invalid.');
    const game = await service.editPublishedGame(
      parseGameId(request.params.gameId),
      parsed.data,
      request.staffAuth!.staff.id,
    );
    response.status(200).json({ data: { game } });
  });

  router.post('/:gameId/lock', requireAdmin, async (request, response) => {
    const game = await service.lockGame(parseGameId(request.params.gameId), request.staffAuth!.staff.id);
    response.status(200).json({ data: { game } });
  });

  router.post('/:gameId/cancel', requireAdmin, async (request, response) => {
    const gameId = parseGameId(request.params.gameId);
    const parsed = cancelGameSchema.safeParse(request.body);
    if (!parsed.success) throw invalidInput('CANCELLATION_REASON_REQUIRED', 'Enter a cancellation reason.');

    const game = await service.cancelGame(gameId, parsed.data.reason, request.staffAuth!.staff.id);
    response.status(200).json({ data: { game } });
  });

  router.post('/:gameId/archive', requireAdmin, async (request, response) => {
    await service.archiveCompletedGame(
      parseGameId(request.params.gameId),
      request.staffAuth!.staff.id,
    );
    response.status(204).send();
  });

  router.delete('/:gameId', requireAdmin, async (request, response) => {
    await service.deleteGame(parseGameId(request.params.gameId), request.staffAuth!.staff.id);
    response.status(204).send();
  });

  return router;
}

function parseGameId(value: unknown): string {
  const parsed = gameIdSchema.safeParse(value);
  if (!parsed.success) throw invalidInput('INVALID_GAME_ID', 'The game ID is invalid.');
  return parsed.data;
}

function invalidInput(code: string, message: string): ApiError {
  return new ApiError(400, code, message);
}
