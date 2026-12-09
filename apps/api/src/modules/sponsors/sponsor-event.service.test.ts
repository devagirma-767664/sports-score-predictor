import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../../middleware/api-error.js';
import type {
  RecordSponsorEventInput,
  RecordSponsorEventResult,
  SponsorEventRepository,
} from './sponsor-event.repository.js';
import { SponsorEventService } from './sponsor-event.service.js';
import type { SponsorEventTokenPayload } from './sponsor-event-token.js';

const viewerHash = 'a'.repeat(64);
const payload: SponsorEventTokenPayload = {
  version: 1,
  campaignId: '11111111-1111-4111-8111-111111111111',
  logoId: '22222222-2222-4222-8222-222222222222',
  predictionGameId: '33333333-3333-4333-8333-333333333333',
  placement: 'partner_strip',
  slotIndex: 1,
  viewerHash,
  issuedAt: 1_792_152_000,
  expiresAt: 1_792_238_400,
};

class FakeEventRepository implements SponsorEventRepository {
  result: RecordSponsorEventResult = { kind: 'created' };
  received: RecordSponsorEventInput | null = null;

  async recordEvent(input: RecordSponsorEventInput): Promise<RecordSponsorEventResult> {
    this.received = input;
    return this.result;
  }
}

function service(repository: SponsorEventRepository, hash = viewerHash) {
  return new SponsorEventService(repository, {
    now: () => new Date('2026-10-16T12:00:00.000Z'),
    hashViewer: () => hash,
    verifyToken: (token) => token === 'valid-impression-token' ? payload : null,
  });
}

test('records a signed viewable impression with server-bound context', async () => {
  const repository = new FakeEventRepository();
  const receipt = await service(repository).submit({
    eventKind: 'impression',
    impressionId: 'valid-impression-token',
    viewerToken: 'anonymous-viewer-cookie',
  });

  assert.deepEqual(receipt, { accepted: true, replayed: false });
  assert.equal(repository.received?.campaignId, payload.campaignId);
  assert.equal(repository.received?.placement, 'partner_strip');
  assert.equal(repository.received?.slotIndex, 1);
  assert.match(repository.received?.eventKey ?? '', /^[a-f0-9]{64}$/);
});

test('treats the same signed event kind as an accepted replay', async () => {
  const repository = new FakeEventRepository();
  repository.result = { kind: 'replayed' };
  const receipt = await service(repository).submit({
    eventKind: 'click',
    impressionId: 'valid-impression-token',
    viewerToken: 'anonymous-viewer-cookie',
  });

  assert.deepEqual(receipt, { accepted: true, replayed: true });
});

test('rejects invalid signatures and tokens stolen from another viewer session', async () => {
  const repository = new FakeEventRepository();
  await assert.rejects(
    () => service(repository).submit({
      eventKind: 'impression',
      impressionId: 'invalid-impression-token',
      viewerToken: 'anonymous-viewer-cookie',
    }),
    (error: unknown) => error instanceof ApiError && error.code === 'INVALID_SPONSOR_EVENT',
  );
  await assert.rejects(
    () => service(repository, 'b'.repeat(64)).submit({
      eventKind: 'impression',
      impressionId: 'valid-impression-token',
      viewerToken: 'different-viewer-cookie',
    }),
    (error: unknown) => error instanceof ApiError && error.code === 'INVALID_SPONSOR_EVENT',
  );
  assert.equal(repository.received, null);
});
