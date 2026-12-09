import assert from 'node:assert/strict';
import test from 'node:test';
import { competitionRulesVersion, privacyNoticeVersion } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import type {
  GuestPredictionRepository,
  PredictionSubmissionResult,
} from './guest-prediction.repository.js';
import {
  createRequestFingerprint,
  GuestPredictionService,
} from './guest-prediction.service.js';
import type { SubmitPredictionCommand } from './guest-prediction.types.js';

const prediction = {
  id: '11111111-1111-4111-8111-111111111111',
  predictionGameId: '22222222-2222-4222-8222-222222222222',
  participantName: 'Abebe',
  homeScore: 2,
  awayScore: 1,
  submittedAt: '2026-10-16T10:00:00.000Z',
};

const acceptedConsent = {
  acceptedRulesVersion: competitionRulesVersion,
  acceptedPrivacyVersion: privacyNoticeVersion,
};

class FakeGuestPredictionRepository implements GuestPredictionRepository {
  result: PredictionSubmissionResult = { kind: 'created', prediction };
  received: SubmitPredictionCommand | null = null;

  async submitPrediction(command: SubmitPredictionCommand): Promise<PredictionSubmissionResult> {
    this.received = command;
    return this.result;
  }
}

function service(repository: GuestPredictionRepository): GuestPredictionService {
  return new GuestPredictionService(repository, {
    protectPhone: (phoneNumber) => {
      if (phoneNumber === 'invalid') throw new Error('INVALID_PHONE_NUMBER');
      return {
        hash: 'a'.repeat(64),
        encrypted: {
          ciphertext: Buffer.from('ciphertext'),
          iv: Buffer.alloc(12, 1),
          authTag: Buffer.alloc(16, 2),
        },
        last4: '4567',
      };
    },
  });
}

test('protects the phone and submits a canonical idempotent command', async () => {
  const repository = new FakeGuestPredictionRepository();
  const result = await service(repository).submit({
    gameId: prediction.predictionGameId,
    idempotencyKey: '33333333-3333-4333-8333-333333333333',
    input: {
      participantName: ' Abebe ',
      phoneNumber: '+251911234567',
      homeScore: 2,
      awayScore: 1,
      ...acceptedConsent,
    },
  });

  assert.equal(result.replayed, false);
  assert.equal(repository.received?.participantName, 'Abebe');
  assert.equal(repository.received?.phone.last4, '4567');
  assert.equal(repository.received?.requestFingerprint.length, 64);
  assert.equal(
    repository.received?.requestPath,
    `/api/v1/games/${prediction.predictionGameId}/predictions`,
  );
});

test('marks a successful idempotency replay without creating a different public response', async () => {
  const repository = new FakeGuestPredictionRepository();
  repository.result = { kind: 'replayed', prediction };

  const result = await service(repository).submit({
    gameId: prediction.predictionGameId,
    idempotencyKey: '33333333-3333-4333-8333-333333333333',
    input: {
      participantName: 'Abebe',
      phoneNumber: '+251911234567',
      homeScore: 2,
      awayScore: 1,
      ...acceptedConsent,
    },
  });

  assert.equal(result.replayed, true);
  assert.deepEqual(result.prediction, prediction);
});

test('maps repository conflicts to stable public error codes', async () => {
  const repository = new FakeGuestPredictionRepository();
  const predictionService = service(repository);
  const input = {
    gameId: prediction.predictionGameId,
    idempotencyKey: '33333333-3333-4333-8333-333333333333',
    input: {
      participantName: 'Abebe',
      phoneNumber: '+251911234567',
      homeScore: 2,
      awayScore: 1,
      ...acceptedConsent,
    },
  };

  const cases: Array<[PredictionSubmissionResult, string]> = [
    [{ kind: 'game_not_found' }, 'GAME_NOT_FOUND'],
    [{ kind: 'predictions_closed' }, 'PREDICTIONS_CLOSED'],
    [{ kind: 'already_predicted' }, 'ALREADY_PREDICTED'],
    [{ kind: 'idempotency_key_reused' }, 'IDEMPOTENCY_KEY_REUSED'],
    [{ kind: 'idempotency_incomplete' }, 'SUBMISSION_RETRY'],
  ];

  for (const [repositoryResult, expectedCode] of cases) {
    repository.result = repositoryResult;
    await assert.rejects(
      () => predictionService.submit(input),
      (error: unknown) => error instanceof ApiError && error.code === expectedCode,
    );
  }
});

test('turns phone parsing failures into a safe validation error', async () => {
  const repository = new FakeGuestPredictionRepository();
  await assert.rejects(
    () => service(repository).submit({
      gameId: prediction.predictionGameId,
      idempotencyKey: '33333333-3333-4333-8333-333333333333',
      input: { participantName: 'Abebe', phoneNumber: 'invalid', homeScore: 2, awayScore: 1, ...acceptedConsent },
    }),
    (error: unknown) => error instanceof ApiError && error.code === 'INVALID_PHONE_NUMBER',
  );
  assert.equal(repository.received, null);
});

test('request fingerprints are deterministic and change with prediction details', () => {
  const base = {
    gameId: prediction.predictionGameId,
    participantName: 'Abebe',
    phoneHash: 'a'.repeat(64),
    homeScore: 2,
    awayScore: 1,
    ...acceptedConsent,
  };
  assert.equal(createRequestFingerprint(base), createRequestFingerprint({ ...base }));
  assert.notEqual(createRequestFingerprint(base), createRequestFingerprint({ ...base, homeScore: 3 }));
});

test('rejects a stale legal-document version before protecting or storing the phone', async () => {
  const repository = new FakeGuestPredictionRepository();
  await assert.rejects(
    () => service(repository).submit({
      gameId: prediction.predictionGameId,
      idempotencyKey: '33333333-3333-4333-8333-333333333333',
      input: {
        participantName: 'Abebe',
        phoneNumber: '+251911234567',
        homeScore: 2,
        awayScore: 1,
        ...acceptedConsent,
        acceptedRulesVersion: 'rules-old',
      },
    }),
    (error: unknown) => error instanceof ApiError && error.code === 'CONSENT_VERSION_OUTDATED',
  );
  assert.equal(repository.received, null);
});
