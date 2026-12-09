import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import test from 'node:test';
import express from 'express';
import { errorHandler } from '../../middleware/error-handler.js';
import type { RateLimitServicePort } from '../rate-limits/rate-limit.types.js';
import { SPONSOR_VIEWER_COOKIE_NAME } from './public-sponsor-viewer.js';
import { createSponsorEventRouter } from './sponsor-event.routes.js';
import type {
  SponsorEventServicePort,
  SubmitSponsorEventInput,
} from './sponsor-event.service.js';

class FakeEventService implements SponsorEventServicePort {
  received: SubmitSponsorEventInput | null = null;
  replayed = false;

  async submit(input: SubmitSponsorEventInput) {
    this.received = input;
    return { accepted: true as const, replayed: this.replayed };
  }
}

async function startTestServer(
  service: SponsorEventServicePort,
  rateLimiter: RateLimitServicePort | null = null,
): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/sponsor-events', createSponsorEventRouter(service, rateLimiter));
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

test('accepts an idempotent sponsor impression from its bound viewer cookie', async () => {
  const service = new FakeEventService();
  service.replayed = true;
  const { server, baseUrl } = await startTestServer(service);
  try {
    const response = await fetch(`${baseUrl}/api/v1/sponsor-events`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${SPONSOR_VIEWER_COOKIE_NAME}=${'a'.repeat(43)}`,
      },
      body: JSON.stringify({
        eventKind: 'impression',
        impressionId: 'x'.repeat(80),
      }),
    });

    assert.equal(response.status, 202);
    assert.equal(response.headers.get('sponsor-event-replayed'), 'true');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(service.received?.eventKind, 'impression');
    assert.equal(service.received?.viewerToken, 'a'.repeat(43));
  } finally {
    await stopTestServer(server);
  }
});

test('rejects sponsor events without the viewer session that received the placement', async () => {
  const service = new FakeEventService();
  const { server, baseUrl } = await startTestServer(service);
  try {
    const response = await fetch(`${baseUrl}/api/v1/sponsor-events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        eventKind: 'click',
        impressionId: 'x'.repeat(80),
      }),
    });
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'SPONSOR_VIEWER_REQUIRED');
    assert.equal(service.received, null);
  } finally {
    await stopTestServer(server);
  }
});

test('drops a throttled sponsor event before analytics ingestion', async () => {
  const service = new FakeEventService();
  const rateLimiter: RateLimitServicePort = {
    async consume() {
      return { allowed: false, limit: 1_200, remaining: 0, retryAfterSeconds: 15 };
    },
  };
  const { server, baseUrl } = await startTestServer(service, rateLimiter);
  try {
    const response = await fetch(`${baseUrl}/api/v1/sponsor-events`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${SPONSOR_VIEWER_COOKIE_NAME}=${'a'.repeat(43)}`,
      },
      body: JSON.stringify({ eventKind: 'click', impressionId: 'x'.repeat(80) }),
    });
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 429);
    assert.equal(body.error.code, 'SPONSOR_EVENT_RATE_LIMITED');
    assert.equal(response.headers.get('retry-after'), '15');
    assert.equal(service.received, null);
  } finally {
    await stopTestServer(server);
  }
});
