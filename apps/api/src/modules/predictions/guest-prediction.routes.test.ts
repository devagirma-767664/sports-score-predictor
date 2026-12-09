import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import test from 'node:test';
import { competitionRulesVersion, privacyNoticeVersion } from '@kickoff/shared';
import express from 'express';
import { errorHandler } from '../../middleware/error-handler.js';
import type { RateLimitServicePort } from '../rate-limits/rate-limit.types.js';
import { createGuestPredictionRouter } from './guest-prediction.routes.js';
import type {
  GuestPredictionServicePort,
  SubmitGuestPredictionCommand,
} from './guest-prediction.service.js';

const gameId = '11111111-1111-4111-8111-111111111111';
const idempotencyKey = '22222222-2222-4222-8222-222222222222';

class FakeGuestPredictionService implements GuestPredictionServicePort {
  received: SubmitGuestPredictionCommand | null = null;
  replayed = false;

  async submit(command: SubmitGuestPredictionCommand) {
    this.received = command;
    return {
      replayed: this.replayed,
      prediction: {
        id: '33333333-3333-4333-8333-333333333333',
        predictionGameId: command.gameId,
        participantName: command.input.participantName,
        homeScore: command.input.homeScore,
        awayScore: command.input.awayScore,
        submittedAt: '2026-10-16T10:00:00.000Z',
      },
    };
  }
}

async function startTestServer(
  service: GuestPredictionServicePort,
  rateLimiter: RateLimitServicePort | null = null,
): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/games/:gameId/predictions', createGuestPredictionRouter(service, rateLimiter));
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

function validRequestBody(): Record<string, unknown> {
  return {
    participantName: 'Abebe',
    phoneNumber: '+251911234567',
    homeScore: 2,
    awayScore: 1,
    acceptedRulesVersion: competitionRulesVersion,
    acceptedPrivacyVersion: privacyNoticeVersion,
  };
}

test('accepts a guest prediction without login and returns no phone data', async () => {
  const service = new FakeGuestPredictionService();
  const { server, baseUrl } = await startTestServer(service);
  try {
    const response = await fetch(`${baseUrl}/api/v1/games/${gameId}/predictions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': idempotencyKey,
      },
      body: JSON.stringify(validRequestBody()),
    });
    const body = await response.json() as { data: { prediction: Record<string, unknown> } };

    assert.equal(response.status, 201);
    assert.equal(response.headers.get('idempotency-replayed'), 'false');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(body.data.prediction.participantName, 'Abebe');
    assert.equal('phoneNumber' in body.data.prediction, false);
    assert.equal(service.received?.idempotencyKey, idempotencyKey);
  } finally {
    await stopTestServer(server);
  }
});

test('marks a replayed submission while returning the original success status', async () => {
  const service = new FakeGuestPredictionService();
  service.replayed = true;
  const { server, baseUrl } = await startTestServer(service);
  try {
    const response = await fetch(`${baseUrl}/api/v1/games/${gameId}/predictions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': idempotencyKey,
      },
      body: JSON.stringify(validRequestBody()),
    });

    assert.equal(response.status, 201);
    assert.equal(response.headers.get('idempotency-replayed'), 'true');
  } finally {
    await stopTestServer(server);
  }
});

test('requires a UUID idempotency key before processing a submission', async () => {
  const service = new FakeGuestPredictionService();
  const { server, baseUrl } = await startTestServer(service);
  try {
    const response = await fetch(`${baseUrl}/api/v1/games/${gameId}/predictions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(validRequestBody()),
    });
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'IDEMPOTENCY_KEY_REQUIRED');
    assert.equal(service.received, null);
  } finally {
    await stopTestServer(server);
  }
});

test('rejects invalid scores and unexpected input fields', async () => {
  const service = new FakeGuestPredictionService();
  const { server, baseUrl } = await startTestServer(service);
  try {
    const response = await fetch(`${baseUrl}/api/v1/games/${gameId}/predictions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': idempotencyKey,
      },
      body: JSON.stringify({ ...validRequestBody(), homeScore: -1, accountPassword: 'not-allowed' }),
    });
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'INVALID_PREDICTION_INPUT');
    assert.equal(service.received, null);
  } finally {
    await stopTestServer(server);
  }
});

test('requires explicit rule and privacy versions in every prediction request', async () => {
  const service = new FakeGuestPredictionService();
  const { server, baseUrl } = await startTestServer(service);
  try {
    const { acceptedRulesVersion: _rules, acceptedPrivacyVersion: _privacy, ...withoutConsent } = validRequestBody();
    const response = await fetch(`${baseUrl}/api/v1/games/${gameId}/predictions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': idempotencyKey,
      },
      body: JSON.stringify(withoutConsent),
    });
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'INVALID_PREDICTION_INPUT');
    assert.equal(service.received, null);
  } finally {
    await stopTestServer(server);
  }
});

test('rejects throttled prediction attempts before storing a prediction', async () => {
  const service = new FakeGuestPredictionService();
  const rateLimiter: RateLimitServicePort = {
    async consume() {
      return { allowed: false, limit: 120, remaining: 0, retryAfterSeconds: 75 };
    },
  };
  const { server, baseUrl } = await startTestServer(service, rateLimiter);
  try {
    const response = await fetch(`${baseUrl}/api/v1/games/${gameId}/predictions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': idempotencyKey,
      },
      body: JSON.stringify(validRequestBody()),
    });
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 429);
    assert.equal(body.error.code, 'PREDICTION_RATE_LIMITED');
    assert.equal(response.headers.get('retry-after'), '75');
    assert.equal(service.received, null);
  } finally {
    await stopTestServer(server);
  }
});
