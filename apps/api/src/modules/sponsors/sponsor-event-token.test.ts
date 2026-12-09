import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hashSponsorViewer,
  issueSponsorEventToken,
  verifySponsorEventToken,
  type SponsorEventTokenPayload,
} from './sponsor-event-token.js';

const secret = 'a-test-secret-with-at-least-32-characters';
const now = new Date('2026-10-16T12:00:00.000Z');
const payload: SponsorEventTokenPayload = {
  version: 1,
  campaignId: '11111111-1111-4111-8111-111111111111',
  logoId: '22222222-2222-4222-8222-222222222222',
  predictionGameId: '33333333-3333-4333-8333-333333333333',
  placement: 'partner_strip',
  slotIndex: 0,
  viewerHash: 'a'.repeat(64),
  issuedAt: Math.floor(now.getTime() / 1_000),
  expiresAt: Math.floor(now.getTime() / 1_000) + 3600,
};

test('hashes anonymous viewer tokens without exposing the cookie value', () => {
  const first = hashSponsorViewer('viewer-token', secret);
  assert.equal(first, hashSponsorViewer('viewer-token', secret));
  assert.notEqual(first, hashSponsorViewer('viewer-token', `${secret}-different`));
  assert.match(first, /^[a-f0-9]{64}$/);
});

test('issues a signed sponsor event token and verifies its bound context', () => {
  const token = issueSponsorEventToken(payload, secret);
  assert.deepEqual(verifySponsorEventToken(token, secret, now), payload);
  assert.equal(verifySponsorEventToken(`${token}changed`, secret, now), null);
  assert.equal(
    verifySponsorEventToken(token, secret, new Date('2026-10-16T14:00:00.000Z')),
    null,
  );
});
