import assert from 'node:assert/strict';
import test from 'node:test';
import type { AdminPrize } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import { encryptPhoneNumber } from '../participants/phone-identity.js';
import type {
  ActivatePrizeOutcome,
  CreatePrizeOutcome,
  PrizeRepository,
  SelectWinnerOutcome,
  WinnerMutationOutcome,
} from './prize.repository.js';
import { PrizeService } from './prize.service.js';
import type { CreatePrizeInput, PrizeListQuery, PrizeListResult, SelectWinnerInput, WinnerPrivateRecord } from './prize.types.js';

const rawKey = Buffer.alloc(32, 7);
const base64Key = rawKey.toString('base64');
const prize: AdminPrize = {
  id: '11111111-1111-4111-8111-111111111111',
  predictionGameId: '22222222-2222-4222-8222-222222222222',
  sponsorId: null,
  title: 'Coffee hamper',
  titleAm: 'የቡና ስጦታ',
  description: 'A sponsor-funded prize.',
  status: 'draft',
  eligibilityRules: { kind: 'exact_score' },
  createdAt: '2026-10-16T10:00:00.000Z',
  updatedAt: '2026-10-16T10:00:00.000Z',
};
const winner: WinnerPrivateRecord = {
  id: '33333333-3333-4333-8333-333333333333',
  prizeId: prize.id,
  participantId: '44444444-4444-4444-8444-444444444444',
  predictionId: '55555555-5555-4555-8555-555555555555',
  displayName: 'Abebe Kebede',
  encryptedPhone: encryptPhoneNumber('+251911234567', rawKey),
  predictedHomeScore: 2,
  predictedAwayScore: 1,
  predictionSubmittedAt: new Date('2026-10-16T16:58:00.000Z'),
  status: 'selected',
  selectedAt: new Date('2026-10-16T17:00:00.000Z'),
  contactedAt: null,
  contactNotes: null,
  announcedAt: null,
  bannerId: '66666666-6666-4666-8666-666666666666',
};

class FakeRepository implements PrizeRepository {
  async queueWinnerTelegram() { return { kind: 'telegram_not_configured' as const }; }
  async queueNoWinnerTelegram() { return { kind: 'telegram_not_configured' as const }; }
  createOutcome: CreatePrizeOutcome = { kind: 'created', prize };
  activateOutcome: ActivatePrizeOutcome = { kind: 'activated', prize: { ...prize, status: 'active' } };
  selectOutcome: SelectWinnerOutcome = { kind: 'selected', selection: { prizeId: prize.id, winnerLimit: 3, eligibleCount: 4, winners: [winner], noWinnerBannerId: null } };
  mutationOutcome: WinnerMutationOutcome = { kind: 'updated', winner };
  receivedSelection: SelectWinnerInput | null = null;
  async listPrizes(_query: PrizeListQuery): Promise<PrizeListResult> { return { prizes: [prize], total: 1 }; }
  async createPrize(_input: CreatePrizeInput): Promise<CreatePrizeOutcome> { return this.createOutcome; }
  async activatePrize(): Promise<ActivatePrizeOutcome> { return this.activateOutcome; }
  async selectWinner(input: SelectWinnerInput): Promise<SelectWinnerOutcome> {
    this.receivedSelection = input;
    return this.selectOutcome;
  }
  async findWinner(): Promise<WinnerPrivateRecord | null> { return winner; }
  async markContacted(): Promise<WinnerMutationOutcome> { return this.mutationOutcome; }
  async disqualifyWinner(): Promise<WinnerMutationOutcome> { return this.mutationOutcome; }
  async announceWinner(): Promise<WinnerMutationOutcome> { return this.mutationOutcome; }
}

function service(repository: FakeRepository): PrizeService {
  return new PrizeService(repository, {
    now: () => new Date('2026-10-16T17:00:00.000Z'),
    phoneEncryptionKey: () => base64Key,
  });
}

test('selects the earliest exact-score winner and decrypts phone for admin only', async () => {
  const repository = new FakeRepository();
  const result = await service(repository).selectWinner(prize.id, 'staff-1');
  assert.equal(repository.receivedSelection?.actorId, 'staff-1');
  assert.equal(result.winners[0]?.phoneNumber, '+251911234567');
  assert.equal(result.winners[0]?.bannerId, winner.bannerId);
  assert.equal(result.winnerLimit, 3);
});

test('reports when a completed game has no exact prediction', async () => {
  const repository = new FakeRepository();
  repository.selectOutcome = {
    kind: 'no_exact_prediction',
    selection: { prizeId: prize.id, winnerLimit: 3, eligibleCount: 0, winners: [], noWinnerBannerId: '77777777-7777-4777-8777-777777777777' },
  };
  const result = await service(repository).selectWinner(prize.id, 'staff-1');
  assert.deepEqual(result.winners, []);
  assert.equal(result.noWinnerBannerId, '77777777-7777-4777-8777-777777777777');
});

test('requires a ready banner before announcement', async () => {
  const repository = new FakeRepository();
  repository.mutationOutcome = { kind: 'invalid_state' };
  await assert.rejects(
    () => service(repository).announceWinner(winner.id, 'staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'WINNER_STATE_INVALID',
  );
});
