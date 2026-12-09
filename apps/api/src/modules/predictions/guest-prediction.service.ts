import { createHash } from 'node:crypto';
import {
  competitionRulesVersion,
  privacyNoticeVersion,
  type GuestPredictionReceipt,
} from '@kickoff/shared';
import { requirePhoneEncryptionKey, requirePhoneHashSecret } from '../../config/env.js';
import { ApiError } from '../../middleware/api-error.js';
import {
  decodePhoneEncryptionKey,
  encryptPhoneNumber,
  getPhoneLast4,
  hashPhoneNumber,
  normalizePhoneNumber,
} from '../participants/phone-identity.js';
import type { GuestPredictionRepository } from './guest-prediction.repository.js';
import type { GuestPredictionInput } from './guest-prediction-input.js';
import type { ProtectedPhoneIdentity } from './guest-prediction.types.js';

export interface GuestPredictionResult {
  prediction: GuestPredictionReceipt;
  replayed: boolean;
}

export interface SubmitGuestPredictionCommand {
  gameId: string;
  idempotencyKey: string;
  input: GuestPredictionInput;
}

export interface GuestPredictionServicePort {
  submit(command: SubmitGuestPredictionCommand): Promise<GuestPredictionResult>;
}

export interface GuestPredictionServiceOptions {
  protectPhone?: (phoneNumber: string) => ProtectedPhoneIdentity;
}

export class GuestPredictionService implements GuestPredictionServicePort {
  private readonly protectPhone: (phoneNumber: string) => ProtectedPhoneIdentity;

  constructor(
    private readonly repository: GuestPredictionRepository,
    options: GuestPredictionServiceOptions = {},
  ) {
    this.protectPhone = options.protectPhone ?? protectPhoneWithEnvironmentSecrets;
  }

  async submit(command: SubmitGuestPredictionCommand): Promise<GuestPredictionResult> {
    if (
      command.input.acceptedRulesVersion !== competitionRulesVersion
      || command.input.acceptedPrivacyVersion !== privacyNoticeVersion
    ) {
      throw new ApiError(
        409,
        'CONSENT_VERSION_OUTDATED',
        'The competition rules or privacy notice changed. Review the current versions and try again.',
      );
    }

    let phone: ProtectedPhoneIdentity;
    try {
      phone = this.protectPhone(command.input.phoneNumber);
    } catch (error) {
      if (error instanceof Error && error.message === 'INVALID_PHONE_NUMBER') {
        throw new ApiError(400, 'INVALID_PHONE_NUMBER', 'Enter a valid Ethiopian phone number.');
      }
      throw error;
    }

    const participantName = command.input.participantName.trim();
    const requestPath = `/api/v1/games/${command.gameId}/predictions`;
    const requestFingerprint = createRequestFingerprint({
      gameId: command.gameId,
      participantName,
      phoneHash: phone.hash,
      homeScore: command.input.homeScore,
      awayScore: command.input.awayScore,
      acceptedRulesVersion: command.input.acceptedRulesVersion,
      acceptedPrivacyVersion: command.input.acceptedPrivacyVersion,
    });
    const result = await this.repository.submitPrediction({
      gameId: command.gameId,
      participantName,
      phone,
      homeScore: command.input.homeScore,
      awayScore: command.input.awayScore,
      acceptedRulesVersion: command.input.acceptedRulesVersion,
      acceptedPrivacyVersion: command.input.acceptedPrivacyVersion,
      idempotencyKey: command.idempotencyKey,
      requestFingerprint,
      requestPath,
    });

    switch (result.kind) {
      case 'created':
        return { prediction: result.prediction, replayed: false };
      case 'replayed':
        return { prediction: result.prediction, replayed: true };
      case 'game_not_found':
        throw new ApiError(404, 'GAME_NOT_FOUND', 'The prediction game was not found.');
      case 'predictions_closed':
        throw new ApiError(409, 'PREDICTIONS_CLOSED', 'Predictions are not open for this game.');
      case 'already_predicted':
        throw new ApiError(409, 'ALREADY_PREDICTED', 'This phone number already submitted a prediction for this game.');
      case 'idempotency_key_reused':
        throw new ApiError(
          409,
          'IDEMPOTENCY_KEY_REUSED',
          'Use a new submission key when changing prediction details.',
        );
      case 'idempotency_incomplete':
        throw new ApiError(409, 'SUBMISSION_RETRY', 'The earlier submission is incomplete. Try again shortly.');
    }
  }
}

export function createRequestFingerprint(input: {
  gameId: string;
  participantName: string;
  phoneHash: string;
  homeScore: number;
  awayScore: number;
  acceptedRulesVersion: string;
  acceptedPrivacyVersion: string;
}): string {
  return createHash('sha256').update(JSON.stringify(input), 'utf8').digest('hex');
}

function protectPhoneWithEnvironmentSecrets(phoneNumber: string): ProtectedPhoneIdentity {
  const normalizedPhoneNumber = normalizePhoneNumber(phoneNumber);
  return {
    hash: hashPhoneNumber(normalizedPhoneNumber, requirePhoneHashSecret()),
    encrypted: encryptPhoneNumber(
      normalizedPhoneNumber,
      decodePhoneEncryptionKey(requirePhoneEncryptionKey()),
    ),
    last4: getPhoneLast4(normalizedPhoneNumber),
  };
}
