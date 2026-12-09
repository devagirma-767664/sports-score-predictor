import type { EncryptedPhoneNumber } from '../participants/phone-identity.js';

export interface ProtectedPhoneIdentity {
  hash: string;
  encrypted: EncryptedPhoneNumber;
  last4: string;
}

export interface SubmitPredictionCommand {
  gameId: string;
  participantName: string;
  phone: ProtectedPhoneIdentity;
  homeScore: number;
  awayScore: number;
  acceptedRulesVersion: string;
  acceptedPrivacyVersion: string;
  idempotencyKey: string;
  requestFingerprint: string;
  requestPath: string;
}
