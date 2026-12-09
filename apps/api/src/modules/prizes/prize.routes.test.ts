import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import test from 'node:test';
import type { AdminPrize, AdminPrizeWinner } from '@kickoff/shared';
import express from 'express';
import { errorHandler } from '../../middleware/error-handler.js';
import { ACCESS_COOKIE_NAME } from '../auth/auth.cookies.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import { createAdminPrizeRouter } from './prize.routes.js';
import type { PrizeServicePort } from './prize.service.js';

const prizeId = '11111111-1111-4111-8111-111111111111';
const prize: AdminPrize = { id: prizeId, predictionGameId: '22222222-2222-4222-8222-222222222222',
  sponsorId: null, title: 'Prize', titleAm: 'ሽልማት', description: 'A useful prize', status: 'active',
  eligibilityRules: {}, createdAt: '2026-10-16T10:00:00.000Z', updatedAt: '2026-10-16T10:00:00.000Z' };
const winner: AdminPrizeWinner = { id: '33333333-3333-4333-8333-333333333333', prizeId,
  participantId: '44444444-4444-4444-8444-444444444444', predictionId: '55555555-5555-4555-8555-555555555555',
  displayName: 'Abebe Kebede', phoneNumber: '+251911234567', predictedHomeScore: 2, predictedAwayScore: 1,
  predictionSubmittedAt: '2026-10-16T16:58:00.000Z',
  status: 'selected', selectedAt: '2026-10-16T17:00:00.000Z', contactedAt: null, contactNotes: null,
  announcedAt: null, bannerId: '66666666-6666-4666-8666-666666666666' };
let selectionCalls = 0;
const service: PrizeServicePort = {
  async shareWinnerToTelegram() { return winner; },
  async shareNoWinnerToTelegram() { return { bannerId: '77777777-7777-4777-8777-777777777777' }; },
  async listPrizes() { return { prizes: [prize], total: 1 }; }, async createPrize() { return prize; },
  async activatePrize() { return prize; }, async selectWinner() { selectionCalls += 1; return { prizeId, winnerLimit: 3, eligibleCount: 4, winners: [winner], noWinnerBannerId: null }; },
  async getWinner() { return winner; }, async markContacted() { return winner; },
  async disqualifyWinner() { return winner; }, async announceWinner() { return winner; },
};
const auth: StaffAuthServicePort = {
  async login() { throw new Error('unused'); }, async refresh() { throw new Error('unused'); }, async logout() {},
  async authenticateAccessToken() { return { sessionId: 'session', staff: { id: 'staff', email: 'a@example.com', displayName: 'Admin', role: 'admin' } }; },
};

test('winner selection requires explicit Amharic review and returns the private admin contact', async () => {
  const app = express(); app.use(express.json()); app.use('/api/v1/admin/prizes', createAdminPrizeRouter(service, auth)); app.use(errorHandler);
  const server = await new Promise<Server>((resolve) => { const value = app.listen(0, '127.0.0.1', () => resolve(value)); });
  const address = server.address(); if (!address || typeof address === 'string') throw new Error('No port');
  try {
    const denied = await fetch(`http://127.0.0.1:${address.port}/api/v1/admin/prizes/${prizeId}/select-winner`, {
      method: 'POST', headers: { 'content-type': 'application/json', cookie: `${ACCESS_COOKIE_NAME}=token` },
      body: JSON.stringify({ confirmAmharicReview: false }),
    });
    assert.equal(denied.status, 400); assert.equal(selectionCalls, 0);
    const accepted = await fetch(`http://127.0.0.1:${address.port}/api/v1/admin/prizes/${prizeId}/select-winner`, {
      method: 'POST', headers: { 'content-type': 'application/json', cookie: `${ACCESS_COOKIE_NAME}=token` },
      body: JSON.stringify({ confirmAmharicReview: true }),
    });
    const body = await accepted.json() as { data: { selection: { winners: { phoneNumber: string }[] } } };
    assert.equal(accepted.status, 200); assert.equal(body.data.selection.winners[0]?.phoneNumber, '+251911234567');
  } finally { await new Promise<void>((resolve) => server.close(() => resolve())); }
});
