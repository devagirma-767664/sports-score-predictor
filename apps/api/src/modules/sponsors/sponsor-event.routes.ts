import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/api-error.js';
import { enforceRateLimit, getClientAddress } from '../rate-limits/rate-limit.http.js';
import { rateLimitPolicies } from '../rate-limits/rate-limit.policies.js';
import type { RateLimitServicePort } from '../rate-limits/rate-limit.types.js';
import type { SponsorEventServicePort } from './sponsor-event.service.js';
import { readSponsorViewer } from './public-sponsor-viewer.js';

const eventSchema = z.object({
  eventKind: z.enum(['impression', 'click']),
  impressionId: z.string().min(40).max(2_000),
}).strict();

export function createSponsorEventRouter(
  service: SponsorEventServicePort,
  rateLimiter: RateLimitServicePort | null = null,
): Router {
  const router = Router();

  router.post('/', async (request, response) => {
    await enforceRateLimit({
      limiter: rateLimiter,
      policy: rateLimitPolicies.sponsorEventAddress,
      subject: getClientAddress(request),
      response,
      errorCode: 'SPONSOR_EVENT_RATE_LIMITED',
      errorMessage: 'Too many sponsor events. Try again later.',
    });
    const parsed = eventSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ApiError(400, 'INVALID_SPONSOR_EVENT', 'The sponsor event could not be accepted.');
    }
    const viewerToken = readSponsorViewer(request);
    if (!viewerToken) {
      throw new ApiError(400, 'SPONSOR_VIEWER_REQUIRED', 'A sponsor viewer session is required.');
    }
    await enforceRateLimit({
      limiter: rateLimiter,
      policy: rateLimitPolicies.sponsorEventViewer,
      subject: viewerToken,
      response,
      errorCode: 'SPONSOR_EVENT_RATE_LIMITED',
      errorMessage: 'Too many sponsor events. Try again later.',
    });

    const result = await service.submit({ ...parsed.data, viewerToken });
    response.set('Cache-Control', 'no-store');
    response.set('Sponsor-Event-Replayed', result.replayed ? 'true' : 'false');
    response.status(202).json({ data: { accepted: result.accepted } });
  });

  return router;
}
