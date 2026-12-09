import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/api-error.js';
import { createRequireStaff, requireStaffRole } from '../auth/auth.middleware.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import type { PrizeServicePort } from './prize.service.js';

const idSchema = z.string().uuid();
const reviewedAmharicText = z.string().trim().min(1).max(160).refine(
  (value) => /[\u1200-\u137F]/u.test(value) && !/[A-Za-z]/u.test(value),
  'Amharic text must contain Ethiopic characters and no Latin letters.',
);
const listSchema = z.object({
  predictionGameId: z.string().uuid().optional(),
  status: z.enum(['draft', 'active', 'closed', 'awarded', 'cancelled']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
}).strict();
const createSchema = z.object({
  predictionGameId: z.string().uuid(),
  sponsorId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(160),
  titleAm: reviewedAmharicText,
  description: z.string().trim().min(1).max(2_000),
}).strict();
const selectSchema = z.object({ confirmAmharicReview: z.literal(true) }).strict();
const contactedSchema = z.object({ notes: z.string().trim().max(500).nullable().optional() }).strict();
const disqualifySchema = z.object({ reason: z.string().trim().min(10).max(500) }).strict();

export function createAdminPrizeRouter(
  service: PrizeServicePort,
  authService: StaffAuthServicePort,
): Router {
  const router = Router();
  router.use(createRequireStaff(authService), requireStaffRole('admin'));
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/', async (request, response) => {
    const parsed = listSchema.safeParse(request.query);
    if (!parsed.success) throw invalid('INVALID_PRIZE_QUERY', 'The prize-list query is invalid.');
    const result = await service.listPrizes({
      predictionGameId: parsed.data.predictionGameId ?? null,
      status: parsed.data.status ?? null,
      limit: parsed.data.limit,
      offset: parsed.data.offset,
    });
    response.status(200).json({
      data: {
        prizes: result.prizes,
        pagination: { total: result.total, limit: parsed.data.limit, offset: parsed.data.offset },
      },
    });
  });
  router.post('/', async (request, response) => {
    const parsed = createSchema.safeParse(request.body);
    if (!parsed.success) throw invalid('INVALID_PRIZE_INPUT', 'The prize details are invalid.');
    const prize = await service.createPrize({
      ...parsed.data,
      sponsorId: parsed.data.sponsorId ?? null,
    }, request.staffAuth!.staff.id);
    response.status(201).json({ data: { prize } });
  });
  router.post('/:prizeId/activate', async (request, response) => {
    const prize = await service.activatePrize(parseId(request.params.prizeId, 'INVALID_PRIZE_ID'), request.staffAuth!.staff.id);
    response.status(200).json({ data: { prize } });
  });
  router.post('/:prizeId/select-winner', async (request, response) => {
    const parsed = selectSchema.safeParse(request.body);
    if (!parsed.success) {
      throw invalid('AMHARIC_REVIEW_CONFIRMATION_REQUIRED', 'Confirm the reviewed Amharic copy before winner selection.');
    }
    const selection = await service.selectWinner(
      parseId(request.params.prizeId, 'INVALID_PRIZE_ID'),
      request.staffAuth!.staff.id,
    );
    response.status(200).json({ data: { selection } });
  });
  router.post('/:prizeId/share-no-winner-telegram', async (request, response) => {
    const result = await service.shareNoWinnerToTelegram(
      parseId(request.params.prizeId, 'INVALID_PRIZE_ID'),
      request.staffAuth!.staff.id,
    );
    response.status(202).json({ data: result });
  });
  return router;
}

export function createAdminWinnerRouter(
  service: PrizeServicePort,
  authService: StaffAuthServicePort,
): Router {
  const router = Router();
  router.use(createRequireStaff(authService), requireStaffRole('admin'));
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/:winnerId', async (request, response) => {
    const winner = await service.getWinner(parseId(request.params.winnerId, 'INVALID_WINNER_ID'));
    response.status(200).json({ data: { winner } });
  });
  router.post('/:winnerId/contacted', async (request, response) => {
    const parsed = contactedSchema.safeParse(request.body);
    if (!parsed.success) throw invalid('INVALID_CONTACT_NOTES', 'The contact notes are invalid.');
    const winner = await service.markContacted(
      parseId(request.params.winnerId, 'INVALID_WINNER_ID'),
      parsed.data.notes ?? null,
      request.staffAuth!.staff.id,
    );
    response.status(200).json({ data: { winner } });
  });
  router.post('/:winnerId/disqualify', async (request, response) => {
    const parsed = disqualifySchema.safeParse(request.body);
    if (!parsed.success) throw invalid('DISQUALIFICATION_REASON_REQUIRED', 'Enter a reason of at least 10 characters.');
    const winner = await service.disqualifyWinner(
      parseId(request.params.winnerId, 'INVALID_WINNER_ID'),
      parsed.data.reason,
      request.staffAuth!.staff.id,
    );
    response.status(200).json({ data: { winner } });
  });
  router.post('/:winnerId/announce', async (request, response) => {
    const winner = await service.announceWinner(
      parseId(request.params.winnerId, 'INVALID_WINNER_ID'),
      request.staffAuth!.staff.id,
    );
    response.status(200).json({ data: { winner } });
  });
  router.post('/:winnerId/share-telegram', async (request, response) => {
    const winner = await service.shareWinnerToTelegram(
      parseId(request.params.winnerId, 'INVALID_WINNER_ID'),
      request.staffAuth!.staff.id,
    );
    response.status(202).json({ data: { winner } });
  });
  return router;
}

function parseId(value: unknown, code: string): string {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw invalid(code, 'The resource ID is invalid.');
  return parsed.data;
}

function invalid(code: string, message: string): ApiError {
  return new ApiError(400, code, message);
}
