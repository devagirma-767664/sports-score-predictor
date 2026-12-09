import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import test from 'node:test';
import express from 'express';
import { errorHandler } from '../../middleware/error-handler.js';
import { ACCESS_COOKIE_NAME } from '../auth/auth.cookies.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import { createAdminResultRouter } from './result.routes.js';
import type { ResultServicePort } from './result.service.js';

const gameId = '11111111-1111-4111-8111-111111111111';
let receivedCorrection: string | null = null;
const service: ResultServicePort = {
  async getVerifiedResult(id) {
    return { predictionGameId: id, matchId: '22222222-2222-4222-8222-222222222222', homeScore: 2, awayScore: 1,
      scoredPredictions: 5, exactPredictions: 1, correctOutcomePredictions: 2,
      resultRevision: 1, completedAt: '2026-10-16T17:00:00.000Z' };
  },
  async verifyResult(id, score) {
    return { predictionGameId: id, matchId: '22222222-2222-4222-8222-222222222222', ...score,
      scoredPredictions: 5, exactPredictions: 1, correctOutcomePredictions: 2,
      resultRevision: 1, completedAt: '2026-10-16T17:00:00.000Z' };
  },
  async correctResult(id, score, reason) {
    receivedCorrection = reason;
    return { predictionGameId: id, matchId: '22222222-2222-4222-8222-222222222222', ...score,
      scoredPredictions: 5, exactPredictions: 2, correctOutcomePredictions: 1,
      resultRevision: 2, completedAt: '2026-10-16T17:00:00.000Z' };
  },
  async listLeaderboard() { return { entries: [], total: 0, startsAt: '', endsAt: '' }; },
};
const auth: StaffAuthServicePort = {
  async login() { throw new Error('unused'); }, async refresh() { throw new Error('unused'); }, async logout() {},
  async authenticateAccessToken() {
    return { sessionId: 'session', staff: { id: 'staff-1', email: 'a@example.com', displayName: 'Admin', role: 'admin' } };
  },
};

async function server(): Promise<{ value: Server; url: string }> {
  const app = express(); app.use(express.json());
  app.use('/api/v1/admin/games', createAdminResultRouter(service, auth)); app.use(errorHandler);
  const value = await new Promise<Server>((resolve) => { const current = app.listen(0, '127.0.0.1', () => resolve(current)); });
  const address = value.address(); if (!address || typeof address === 'string') throw new Error('No port');
  return { value, url: `http://127.0.0.1:${address.port}` };
}

test('admin verifies a final score through the protected result endpoint', async () => {
  const started = await server();
  try {
    const response = await fetch(`${started.url}/api/v1/admin/games/${gameId}/result/verify`, {
      method: 'POST', headers: { 'content-type': 'application/json', cookie: `${ACCESS_COOKIE_NAME}=token` },
      body: JSON.stringify({ homeScore: 2, awayScore: 1 }),
    });
    const body = await response.json() as { data: { result: { resultRevision: number } } };
    assert.equal(response.status, 200); assert.equal(body.data.result.resultRevision, 1);
  } finally { await new Promise<void>((resolve) => started.value.close(() => resolve())); }
});

test('admin reloads a previously verified result', async () => {
  const started = await server();
  try {
    const response = await fetch(`${started.url}/api/v1/admin/games/${gameId}/result`, {
      headers: { cookie: `${ACCESS_COOKIE_NAME}=token` },
    });
    const body = await response.json() as { data: { result: { homeScore: number; exactPredictions: number } } };
    assert.equal(response.status, 200);
    assert.equal(body.data.result.homeScore, 2);
    assert.equal(body.data.result.exactPredictions, 1);
  } finally { await new Promise<void>((resolve) => started.value.close(() => resolve())); }
});

test('result correction requires a meaningful audit reason', async () => {
  const started = await server();
  try {
    const invalid = await fetch(`${started.url}/api/v1/admin/games/${gameId}/result/correct`, {
      method: 'POST', headers: { 'content-type': 'application/json', cookie: `${ACCESS_COOKIE_NAME}=token` },
      body: JSON.stringify({ homeScore: 3, awayScore: 1, reason: 'typo' }),
    });
    assert.equal(invalid.status, 400); assert.equal(receivedCorrection, null);
  } finally { await new Promise<void>((resolve) => started.value.close(() => resolve())); }
});
