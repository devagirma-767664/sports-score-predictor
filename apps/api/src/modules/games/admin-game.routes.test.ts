import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import test from 'node:test';
import type { AdminPredictionGame, StaffRole } from '@kickoff/shared';
import express from 'express';
import { ApiError } from '../../middleware/api-error.js';
import { errorHandler } from '../../middleware/error-handler.js';
import { ACCESS_COOKIE_NAME } from '../auth/auth.cookies.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import { createAdminGameRouter } from './admin-game.routes.js';
import type { AdminGameServicePort } from './admin-game.service.js';
import type { AdminGameListQuery, CreateGameDraftInput, PatchGameDraftInput } from './admin-game.types.js';

const game: AdminPredictionGame = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Matchday Challenge',
  titleAm: 'የጨዋታ ቀን ውድድር',
  status: 'draft',
  opensAt: '2026-10-16T08:00:00.000Z',
  predictionDeadlineAt: '2026-10-20T15:55:00.000Z',
  isFeatured: true,
  winnerLimit: 1,
  publishedAt: null,
  amharicCopyReviewedAt: null,
  createdAt: '2026-10-15T10:00:00.000Z',
  updatedAt: '2026-10-15T10:00:00.000Z',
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
    kickoffAt: '2026-10-20T16:00:00.000Z',
    status: 'scheduled',
  },
};

function authService(role: StaffRole): StaffAuthServicePort {
  return {
    async login() { throw new Error('Not used.'); },
    async refresh() { throw new Error('Not used.'); },
    async authenticateAccessToken(token) {
      if (token !== 'valid-token') throw new ApiError(401, 'AUTH_REQUIRED', 'A staff session is required.');
      return {
        sessionId: 'session-1',
        staff: {
          id: '55555555-5555-4555-8555-555555555555',
          email: 'staff@example.com',
          displayName: 'Staff User',
          role,
        },
      };
    },
    async logout() {},
  };
}

class FakeAdminGameService implements AdminGameServicePort {
  async editPublishedGame() { return { ...game, status: 'published' as const }; }
  async getArchiveReadiness() { return { gameId: game.id, status: 'ready' as const }; }
  async archiveCompletedGame() {}
  receivedQuery: AdminGameListQuery | null = null;
  receivedCreate: CreateGameDraftInput | null = null;
  receivedPatch: PatchGameDraftInput | null = null;
  publishCalls = 0;

  async listGames(query: AdminGameListQuery) {
    this.receivedQuery = query;
    return { games: [game], total: 1 };
  }
  async getGame() { return game; }
  async createDraft(input: CreateGameDraftInput) {
    this.receivedCreate = input;
    return game;
  }
  async updateDraft(_gameId: string, patch: PatchGameDraftInput) {
    this.receivedPatch = patch;
    return game;
  }
  async publishGame() {
    this.publishCalls += 1;
    return { ...game, status: 'published' as const };
  }
  async lockGame() { return { ...game, status: 'locked' as const }; }
  async cancelGame() { return { ...game, status: 'cancelled' as const }; }
  async deleteGame() {}
}

async function startTestServer(
  games: AdminGameServicePort,
  auth: StaffAuthServicePort,
): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/admin/games', createAdminGameRouter(games, auth));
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

test('an authenticated moderator can search the complete admin game inventory', async () => {
  const service = new FakeAdminGameService();
  const { server, baseUrl } = await startTestServer(service, authService('moderator'));
  try {
    const response = await fetch(`${baseUrl}/api/v1/admin/games?search=Arsenal&status=draft`, {
      headers: { cookie: `${ACCESS_COOKIE_NAME}=valid-token` },
    });
    const body = await response.json() as { data: { pagination: { total: number } } };

    assert.equal(response.status, 200);
    assert.equal(body.data.pagination.total, 1);
    assert.equal(service.receivedQuery?.search, 'Arsenal');
    assert.equal(service.receivedQuery?.status, 'draft');
    assert.equal(response.headers.get('cache-control'), 'no-store');
  } finally {
    await stopTestServer(server);
  }
});

test('an administrator can create a bilingual draft from a fixture', async () => {
  const service = new FakeAdminGameService();
  const { server, baseUrl } = await startTestServer(service, authService('admin'));
  try {
    const response = await fetch(`${baseUrl}/api/v1/admin/games`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${ACCESS_COOKIE_NAME}=valid-token`,
      },
      body: JSON.stringify({
        matchId: game.match.id,
        title: game.title,
        titleAm: game.titleAm,
        opensAt: game.opensAt,
        predictionDeadlineAt: game.predictionDeadlineAt,
        isFeatured: true,
      }),
    });

    assert.equal(response.status, 201);
    assert.equal(service.receivedCreate?.matchId, game.match.id);
    assert.equal(service.receivedCreate?.titleAm, game.titleAm);
  } finally {
    await stopTestServer(server);
  }
});

test('a moderator cannot mutate a prediction game', async () => {
  const service = new FakeAdminGameService();
  const { server, baseUrl } = await startTestServer(service, authService('moderator'));
  try {
    const response = await fetch(`${baseUrl}/api/v1/admin/games`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${ACCESS_COOKIE_NAME}=valid-token`,
      },
      body: JSON.stringify({}),
    });
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 403);
    assert.equal(body.error.code, 'INSUFFICIENT_ROLE');
    assert.equal(service.receivedCreate, null);
  } finally {
    await stopTestServer(server);
  }
});

test('publication requires an explicit reviewed-Amharic confirmation', async () => {
  const service = new FakeAdminGameService();
  const { server, baseUrl } = await startTestServer(service, authService('admin'));
  try {
    const response = await fetch(`${baseUrl}/api/v1/admin/games/${game.id}/publish`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${ACCESS_COOKIE_NAME}=valid-token`,
      },
      body: JSON.stringify({ confirmAmharicReview: false, winnerLimit: 1 }),
    });
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'AMHARIC_REVIEW_CONFIRMATION_REQUIRED');
    assert.equal(service.publishCalls, 0);
  } finally {
    await stopTestServer(server);
  }
});

test('an administrator can move a Telegram-delivered game to records', async () => {
  const service = new FakeAdminGameService();
  const { server, baseUrl } = await startTestServer(service, authService('admin'));
  try {
    const readiness = await fetch(`${baseUrl}/api/v1/admin/games/${game.id}/archive-readiness`, {
      headers: { cookie: `${ACCESS_COOKIE_NAME}=valid-token` },
    });
    const readinessBody = await readiness.json() as { data: { readiness: { status: string } } };
    assert.equal(readiness.status, 200);
    assert.equal(readinessBody.data.readiness.status, 'ready');

    const archived = await fetch(`${baseUrl}/api/v1/admin/games/${game.id}/archive`, {
      method: 'POST',
      headers: { cookie: `${ACCESS_COOKIE_NAME}=valid-token` },
    });
    assert.equal(archived.status, 204);
  } finally {
    await stopTestServer(server);
  }
});
