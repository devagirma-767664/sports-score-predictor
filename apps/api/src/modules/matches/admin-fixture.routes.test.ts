import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import test from 'node:test';
import type { AdminFixtureSummary, StaffRole } from '@kickoff/shared';
import express from 'express';
import { errorHandler } from '../../middleware/error-handler.js';
import { ApiError } from '../../middleware/api-error.js';
import { ACCESS_COOKIE_NAME } from '../auth/auth.cookies.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import { createAdminFixtureRouter } from './admin-fixture.routes.js';
import type { AdminFixtureServicePort } from './admin-fixture.service.js';
import type { CreateManualFixtureInput, FixtureListQuery } from './fixture.types.js';

const fixture: AdminFixtureSummary = {
  id: '11111111-1111-4111-8111-111111111111',
  competition: {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Premier League',
    nameAm: 'ፕሪሚየር ሊግ',
    country: 'England',
  },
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
  officialHomeScore: null,
  officialAwayScore: null,
  createdAt: '2026-10-15T10:00:00.000Z',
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

class FakeFixtureService implements AdminFixtureServicePort {
  receivedQuery: FixtureListQuery | null = null;
  receivedActorId: string | null = null;

  async listFixtures(query: FixtureListQuery) {
    this.receivedQuery = query;
    return { fixtures: [fixture], total: 1 };
  }

  async createManualFixture(_input: CreateManualFixtureInput, actorId: string) {
    this.receivedActorId = actorId;
    return fixture;
  }
}

async function startTestServer(
  fixtures: AdminFixtureServicePort,
  auth: StaffAuthServicePort,
): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/admin/fixtures', createAdminFixtureRouter(fixtures, auth));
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

test('an authenticated moderator can search the fixture inventory', async () => {
  const service = new FakeFixtureService();
  const { server, baseUrl } = await startTestServer(service, authService('moderator'));
  try {
    const response = await fetch(`${baseUrl}/api/v1/admin/fixtures?search=Arsenal&status=scheduled&limit=10`, {
      headers: { cookie: `${ACCESS_COOKIE_NAME}=valid-token` },
    });
    const body = await response.json() as { data: { pagination: { total: number } } };

    assert.equal(response.status, 200);
    assert.equal(body.data.pagination.total, 1);
    assert.equal(service.receivedQuery?.search, 'Arsenal');
    assert.equal(service.receivedQuery?.status, 'scheduled');
    assert.equal(response.headers.get('cache-control'), 'no-store');
  } finally {
    await stopTestServer(server);
  }
});

test('an administrator can create a bilingual manual fixture', async () => {
  const service = new FakeFixtureService();
  const { server, baseUrl } = await startTestServer(service, authService('admin'));
  try {
    const response = await fetch(`${baseUrl}/api/v1/admin/fixtures`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${ACCESS_COOKIE_NAME}=valid-token`,
      },
      body: JSON.stringify({
        competition: { name: 'Premier League', nameAm: 'ፕሪሚየር ሊግ', country: 'England' },
        homeTeam: { name: 'Arsenal', nameAm: 'አርሰናል' },
        awayTeam: { name: 'Chelsea', nameAm: 'ቼልሲ' },
        kickoffAt: '2026-10-20T16:00:00.000Z',
      }),
    });

    assert.equal(response.status, 201);
    assert.equal(service.receivedActorId, '55555555-5555-4555-8555-555555555555');
  } finally {
    await stopTestServer(server);
  }
});

test('a moderator cannot create a fixture', async () => {
  const service = new FakeFixtureService();
  const { server, baseUrl } = await startTestServer(service, authService('moderator'));
  try {
    const response = await fetch(`${baseUrl}/api/v1/admin/fixtures`, {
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
    assert.equal(service.receivedActorId, null);
  } finally {
    await stopTestServer(server);
  }
});

test('fixture creation rejects unreviewable Amharic fields', async () => {
  const service = new FakeFixtureService();
  const { server, baseUrl } = await startTestServer(service, authService('admin'));
  try {
    const response = await fetch(`${baseUrl}/api/v1/admin/fixtures`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${ACCESS_COOKIE_NAME}=valid-token`,
      },
      body: JSON.stringify({
        competition: { name: 'Premier League', nameAm: 'Premier ሊግ' },
        homeTeam: { name: 'Arsenal', nameAm: 'አርሰናል' },
        awayTeam: { name: 'Chelsea', nameAm: 'ቼልሲ' },
        kickoffAt: '2026-10-20T16:00:00.000Z',
      }),
    });
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'INVALID_FIXTURE_INPUT');
  } finally {
    await stopTestServer(server);
  }
});
