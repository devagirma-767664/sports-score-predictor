import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/api-error.js';
import { createRequireStaff } from '../auth/auth.middleware.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import type { SponsorReportServicePort } from './sponsor-report.service.js';

const reportQuerySchema = z.object({
  from: z.string().datetime({ offset: true }).transform((value) => new Date(value)).optional(),
  to: z.string().datetime({ offset: true }).transform((value) => new Date(value)).optional(),
  sponsorId: z.string().uuid().optional(),
  campaignId: z.string().uuid().optional(),
  predictionGameId: z.string().uuid().optional(),
}).strict();

export function createSponsorReportRouter(
  service: SponsorReportServicePort,
  authService: StaffAuthServicePort,
): Router {
  const router = Router();
  router.use(createRequireStaff(authService));
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/', async (request, response) => {
    const parsed = reportQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw new ApiError(400, 'INVALID_SPONSOR_REPORT_QUERY', 'The sponsor report query is invalid.');
    }
    const report = await service.getReport({
      from: parsed.data.from ?? null,
      to: parsed.data.to ?? null,
      sponsorId: parsed.data.sponsorId ?? null,
      campaignId: parsed.data.campaignId ?? null,
      predictionGameId: parsed.data.predictionGameId ?? null,
    });
    response.status(200).json({ data: { report } });
  });

  return router;
}
