import { publicSponsorPlacementKeys } from '@kickoff/shared';
import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/api-error.js';
import type { PublicSponsorPlacementServicePort } from './public-sponsor-placement.service.js';
import { readOrIssueSponsorViewer } from './public-sponsor-viewer.js';

const paramsSchema = z.object({
  gameId: z.string().uuid(),
  placementKey: z.enum(publicSponsorPlacementKeys),
}).strict();

const querySchema = z.object({
  device: z.enum(['mobile', 'desktop']).default('mobile'),
}).strict();

export function createPublicSponsorPlacementRouter(
  service: PublicSponsorPlacementServicePort,
): Router {
  const router = Router({ mergeParams: true });

  router.get('/:placementKey', async (request, response) => {
    const params = paramsSchema.safeParse(request.params);
    if (!params.success) {
      throw new ApiError(400, 'INVALID_SPONSOR_PLACEMENT', 'The sponsor placement request is invalid.');
    }
    const query = querySchema.safeParse(request.query);
    if (!query.success) {
      throw new ApiError(400, 'INVALID_SPONSOR_PLACEMENT_QUERY', 'The sponsor placement query is invalid.');
    }

    const viewerToken = readOrIssueSponsorViewer(request, response);
    const placement = await service.getPlacement({
      gameId: params.data.gameId,
      placement: params.data.placementKey,
      device: query.data.device,
      viewerToken,
    });

    response.set('Cache-Control', 'private, no-store');
    response.set('Vary', 'Cookie');
    response.status(200).json({ data: placement });
  });

  return router;
}
