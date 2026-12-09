import type { AdminPrize, PrizeStatus, WinnerStatus } from '@kickoff/shared';
import type { EncryptedPhoneNumber } from '../participants/phone-identity.js';

export interface CreatePrizeInput {
  predictionGameId: string;
  sponsorId: string | null;
  title: string;
  titleAm: string;
  description: string;
}

export interface PrizeListQuery {
  predictionGameId: string | null;
  status: PrizeStatus | null;
  limit: number;
  offset: number;
}

export interface WinnerPrivateRecord {
  id: string;
  prizeId: string;
  participantId: string;
  predictionId: string;
  displayName: string;
  encryptedPhone: EncryptedPhoneNumber;
  predictedHomeScore: number;
  predictedAwayScore: number;
  predictionSubmittedAt: Date;
  status: WinnerStatus;
  selectedAt: Date;
  contactedAt: Date | null;
  contactNotes: string | null;
  announcedAt: Date | null;
  bannerId: string | null;
}

export interface SelectWinnerInput {
  prizeId: string;
  actorId: string;
  selectedAt: Date;
}

export interface WinnerSelectionRecord {
  prizeId: string;
  winnerLimit: number;
  eligibleCount: number;
  winners: WinnerPrivateRecord[];
  noWinnerBannerId: string | null;
}

export interface PrizeListResult {
  prizes: AdminPrize[];
  total: number;
}
