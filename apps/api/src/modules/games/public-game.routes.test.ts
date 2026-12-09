import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import test from 'node:test';
import type { PublicPredictionGame } from '@kickoff/shared';
import express from 'express';
import { errorHandler } from '../../middleware/error-handler.js';
import { createPublicGameRouter } from './public-game.routes.js';
import type { PublicGameRepository } from './public-game-repository.js';

const game: PublicPredictionGame = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Matchday Challenge',
  titleAm: 'የጨዋታ ቀን ውድድር',
  status: 'published',
  opensAt: '2026-10-15T08:00:00.000Z',
  predictionDeadlineAt: '2026-10-15T12:25:00.000Z',
  isFeatured: true,
  promotionBannerUrl: null,
  match: {
    id: '22222222-2222-4222-8222-222222222222',
    competitionName: 'Premier League',
    competitionNameAm: 'ፕሪሚየር ሊግ',
    homeTeam: {
      id: '33333333-3333-4333-8333-333333333333',
      name: 'Arsenal',
      nameAm: 'አርሰናል',
      crestUrl: null,
    },
    awayTeam: {
      id: '44444444-4444-4444-8444-444444444444',
      name: 'Chelsea',
      nameAm: 'ቼልሲ',
      crestUrl: null,
    },
    kickoffAt: '2026-10-15T12:30:00.000Z',
    status: 'scheduled',
  },
};

async function startTestServer(repository: PublicGameRepository): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use('/api/v1/games', createPublicGameRouter(repository));
  app.use(errorHandler);

  const server = await new Promise<Server>((resolve) => {
    const listeningServer = app.listen(0, '127.0.0.1', () => resolve(listeningServer));
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');

  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

async function stopTestServer(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

test('lists public games using the validated limit', async () => {
  let receivedLimit = 0;
  const repository: PublicGameRepository = {
    async listPublicGames(limit) {
      receivedLimit = limit;
      return [game];
    },
    async findPublicGameById() {
      return game;
    },
  };
  const { server, baseUrl } = await startTestServer(repository);

  try {
    const response = await fetch(`${baseUrl}/api/v1/games?limit=5`);
    const body = await response.json() as { data: { games: PublicPredictionGame[] } };

    assert.equal(response.status, 200);
    assert.equal(receivedLimit, 5);
    assert.equal(body.data.games[0]?.titleAm, 'የጨዋታ ቀን ውድድር');
    assert.match(response.headers.get('cache-control') ?? '', /max-age=15/);
  } finally {
    await stopTestServer(server);
  }
});

test('rejects an invalid list query with a stable error code', async () => {
  const repository: PublicGameRepository = {
    async listPublicGames() {
      return [];
    },
    async findPublicGameById() {
      return null;
    },
  };
  const { server, baseUrl } = await startTestServer(repository);

  try {
    const response = await fetch(`${baseUrl}/api/v1/games?limit=0`);
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'INVALID_QUERY');
  } finally {
    await stopTestServer(server);
  }
});

test('keeps missing or non-public game IDs behind the public not-found response', async () => {
  const repository: PublicGameRepository = {
    async listPublicGames() {
      return [];
    },
    async findPublicGameById() {
      return null;
    },
  };
  const { server, baseUrl } = await startTestServer(repository);

  try {
    const response = await fetch(`${baseUrl}/api/v1/games/55555555-5555-4555-8555-555555555555`);
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 404);
    assert.equal(body.error.code, 'GAME_NOT_FOUND');
  } finally {
    await stopTestServer(server);
  }
});
