import assert from 'node:assert/strict';
import test from 'node:test';
import type { VerifiedGameResult } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import type { ResultRepository, VerifyResultRepositoryOutcome } from './result.repository.js';
import { ResultService } from './result.service.js';
import type { ResultGameContext, VerifyResultInput } from './result.types.js';

const context: ResultGameContext = {
  predictionGameId: '11111111-1111-4111-8111-111111111111',
  matchId: '22222222-2222-4222-8222-222222222222',
  gameStatus: 'locked',
  matchStatus: 'finished_pending_verification',
  kickoffAt: new Date('2026-10-16T15:00:00.000Z'),
  officialHomeScore: null,
  officialAwayScore: null,
};
const verified: VerifiedGameResult = {
  predictionGameId: context.predictionGameId,
  matchId: context.matchId,
  homeScore: 2,
  awayScore: 1,
  scoredPredictions: 10,
  exactPredictions: 2,
  correctOutcomePredictions: 5,
  resultRevision: 1,
  completedAt: '2026-10-16T17:00:00.000Z',
};

class FakeRepository implements ResultRepository {
  context: ResultGameContext | null = context;
  outcome: VerifyResultRepositoryOutcome = { kind: 'verified', result: verified };
  received: VerifyResultInput | null = null;
  async findContext(): Promise<ResultGameContext | null> { return this.context; }
  async findVerifiedResult(): Promise<VerifiedGameResult | null> { return verified; }
  async verify(input: VerifyResultInput): Promise<VerifyResultRepositoryOutcome> {
    this.received = input;
    return this.outcome;
  }
  async listLeaderboard(): Promise<null> { return null; }
}

test('loads a previously verified result for a returning admin', async () => {
  const result = await new ResultService(new FakeRepository()).getVerifiedResult(context.predictionGameId);
  assert.deepEqual(result, verified);
});

test('does not treat a missing game as a result awaiting verification', async () => {
  const repository = new FakeRepository();
  repository.context = null;
  await assert.rejects(
    () => new ResultService(repository).getVerifiedResult(context.predictionGameId),
    (error: unknown) => error instanceof ApiError && error.code === 'GAME_NOT_FOUND',
  );
});

test('verifies a post-kickoff result and supplies leaderboard windows', async () => {
  const repository = new FakeRepository();
  const service = new ResultService(repository, () => new Date('2026-10-16T17:00:00.000Z'));
  const result = await service.verifyResult(context.predictionGameId, { homeScore: 2, awayScore: 1 }, 'staff-1');
  assert.equal(result.exactPredictions, 2);
  assert.equal(repository.received?.periods.length, 2);
  assert.equal(repository.received?.correctionReason, null);
  assert.equal(repository.received?.resultSource, 'manual_admin');
});

test('blocks verification before kickoff', async () => {
  const repository = new FakeRepository();
  const service = new ResultService(repository, () => new Date('2026-10-16T14:59:59.000Z'));
  await assert.rejects(
    () => service.verifyResult(context.predictionGameId, { homeScore: 2, awayScore: 1 }, 'staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'MATCH_NOT_STARTED',
  );
  assert.equal(repository.received, null);
});

test('requires the explicit correction workflow for a different final score', async () => {
  const repository = new FakeRepository();
  repository.outcome = { kind: 'correction_required' };
  const service = new ResultService(repository, () => new Date('2026-10-16T17:00:00.000Z'));
  await assert.rejects(
    () => service.verifyResult(context.predictionGameId, { homeScore: 3, awayScore: 1 }, 'staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'RESULT_CORRECTION_REQUIRED',
  );
});

test('returns an empty privacy-safe admin leaderboard when no period has scores', async () => {
  const repository = new FakeRepository();
  const result = await new ResultService(repository).listLeaderboard({
    periodType: 'monthly',
    at: new Date('2026-10-16T17:00:00.000Z'),
    limit: 25,
    offset: 0,
  });
  assert.deepEqual(result.entries, []);
  assert.equal(result.startsAt, '2026-09-30T21:00:00.000Z');
});
