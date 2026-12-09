import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import test from 'node:test';
import express from 'express';
import { errorHandler } from '../../middleware/error-handler.js';
import type { RateLimitServicePort } from '../rate-limits/rate-limit.types.js';
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME } from './auth.cookies.js';
import { createAuthRouter } from './auth.routes.js';
import type { StaffAuthServicePort } from './auth.service.js';
import type { AuthResult } from './auth.types.js';

const result: AuthResult = {
  sessionId: '11111111-1111-4111-8111-111111111111',
  staff: {
    id: '22222222-2222-4222-8222-222222222222',
    email: 'admin@example.com',
    displayName: 'Admin User',
    role: 'admin',
  },
  tokens: {
    accessToken: 'access-token',
    accessTokenHash: 'a'.repeat(64),
    accessExpiresAt: new Date('2026-10-15T10:15:00.000Z'),
    refreshToken: 'refresh-token',
    refreshTokenHash: 'b'.repeat(64),
    refreshExpiresAt: new Date('2026-10-22T10:00:00.000Z'),
  },
};

function createFakeService(): StaffAuthServicePort {
  return {
    async login() {
      return result;
    },
    async refresh() {
      return result;
    },
    async authenticateAccessToken(token) {
      if (token !== 'access-token') throw new Error('Unexpected access token.');
      return { sessionId: result.sessionId, staff: result.staff };
    },
    async logout() {},
  };
}

async function startTestServer(
  service: StaffAuthServicePort,
  rateLimiter: RateLimitServicePort | null = null,
): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/auth', createAuthRouter(service, rateLimiter));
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

test('login returns the staff profile and sets two HttpOnly strict cookies', async () => {
  const { server, baseUrl } = await startTestServer(createFakeService());
  try {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin@example.com', password: 'password' }),
    });
    const body = await response.json() as { data: { staff: { role: string } } };
    const cookies = response.headers.get('set-cookie') ?? '';

    assert.equal(response.status, 200);
    assert.equal(body.data.staff.role, 'admin');
    assert.match(cookies, new RegExp(`${ACCESS_COOKIE_NAME}=access-token`));
    assert.match(cookies, new RegExp(`${REFRESH_COOKIE_NAME}=refresh-token`));
    assert.match(cookies, /HttpOnly/i);
    assert.match(cookies, /SameSite=Strict/i);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  } finally {
    await stopTestServer(server);
  }
});

test('login rejects invalid input with a stable error code', async () => {
  const { server, baseUrl } = await startTestServer(createFakeService());
  try {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', password: '' }),
    });
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'INVALID_LOGIN_INPUT');
  } finally {
    await stopTestServer(server);
  }
});

test('me reads the protected access cookie and returns the current staff profile', async () => {
  const { server, baseUrl } = await startTestServer(createFakeService());
  try {
    const response = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { cookie: `${ACCESS_COOKIE_NAME}=access-token` },
    });
    const body = await response.json() as { data: { staff: { email: string } } };

    assert.equal(response.status, 200);
    assert.equal(body.data.staff.email, 'admin@example.com');
  } finally {
    await stopTestServer(server);
  }
});

test('login returns retry guidance when the request is throttled', async () => {
  const rateLimiter: RateLimitServicePort = {
    async consume() {
      return { allowed: false, limit: 30, remaining: 0, retryAfterSeconds: 90 };
    },
  };
  const { server, baseUrl } = await startTestServer(createFakeService(), rateLimiter);
  try {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin@example.com', password: 'password' }),
    });
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 429);
    assert.equal(body.error.code, 'AUTH_RATE_LIMITED');
    assert.equal(response.headers.get('retry-after'), '90');
    assert.equal(response.headers.get('ratelimit-remaining'), '0');
  } finally {
    await stopTestServer(server);
  }
});
