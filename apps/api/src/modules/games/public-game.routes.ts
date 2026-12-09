import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/api-error.js';
import type { PublicGameRepository } from './public-game-repository.js';

const listGamesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const gameParamsSchema = z.object({
  gameId: z.string().uuid(),
});

export function createPublicGameRouter(repository: PublicGameRepository): Router {
  const router = Router();

  router.get('/', async (request, response) => {
    const query = listGamesQuerySchema.safeParse(request.query);
    if (!query.success) {
      throw new ApiError(400, 'INVALID_QUERY', 'The game-list query is invalid.');
    }

    const games = await repository.listPublicGames(query.data.limit);
    response.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
    response.status(200).json({ data: { games } });
  });

  router.get('/:gameId', async (request, response) => {
    const params = gameParamsSchema.safeParse(request.params);
    if (!params.success) {
      throw new ApiError(400, 'INVALID_GAME_ID', 'The game ID is invalid.');
    }

    const game = await repository.findPublicGameById(params.data.gameId);
    if (!game) {
      throw new ApiError(404, 'GAME_NOT_FOUND', 'The prediction game was not found.');
    }

    response.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
    response.status(200).json({ data: { game } });
  });

  return router;
}
