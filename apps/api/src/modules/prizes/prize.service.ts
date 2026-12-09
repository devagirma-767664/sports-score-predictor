import type { AdminPrize, AdminPrizeWinner, AdminWinnerSelection, PrizeStatus } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import { decodePhoneEncryptionKey, decryptPhoneNumber } from '../participants/phone-identity.js';
import type { PrizeRepository } from './prize.repository.js';
import type { CreatePrizeInput, PrizeListResult, WinnerPrivateRecord, WinnerSelectionRecord } from './prize.types.js';

export interface PrizeServicePort {
  listPrizes(query: {
    predictionGameId: string | null;
    status: PrizeStatus | null;
    limit: number;
    offset: number;
  }): Promise<PrizeListResult>;
  createPrize(input: CreatePrizeInput, actorId: string): Promise<AdminPrize>;
  activatePrize(prizeId: string, actorId: string): Promise<AdminPrize>;
  selectWinner(prizeId: string, actorId: string): Promise<AdminWinnerSelection>;
  getWinner(winnerId: string): Promise<AdminPrizeWinner>;
  markContacted(winnerId: string, notes: string | null, actorId: string): Promise<AdminPrizeWinner>;
  disqualifyWinner(winnerId: string, reason: string, actorId: string): Promise<AdminPrizeWinner>;
  announceWinner(winnerId: string, actorId: string): Promise<AdminPrizeWinner>;
  shareWinnerToTelegram(winnerId: string, actorId: string): Promise<AdminPrizeWinner>;
  shareNoWinnerToTelegram(prizeId: string, actorId: string): Promise<{ bannerId: string }>;
}

export interface PrizeServiceOptions {
  now?: () => Date;
  phoneEncryptionKey?: () => string;
}

export class PrizeService implements PrizeServicePort {
  private readonly now: () => Date;
  private readonly phoneEncryptionKey: () => string;

  constructor(private readonly repository: PrizeRepository, options: PrizeServiceOptions = {}) {
    this.now = options.now ?? (() => new Date());
    this.phoneEncryptionKey = options.phoneEncryptionKey ?? (() => {
      throw new Error('A phone-encryption key provider was not configured.');
    });
  }

  listPrizes(query: {
    predictionGameId: string | null;
    status: PrizeStatus | null;
    limit: number;
    offset: number;
  }): Promise<PrizeListResult> {
    return this.repository.listPrizes(query);
  }

  async createPrize(input: CreatePrizeInput, actorId: string): Promise<AdminPrize> {
    const outcome = await this.repository.createPrize({
      ...input,
      title: input.title.trim(),
      titleAm: input.titleAm.trim(),
      description: input.description.trim(),
    }, actorId);
    if (outcome.kind === 'created') return outcome.prize;
    if (outcome.kind === 'game_not_found') {
      throw new ApiError(404, 'GAME_NOT_FOUND', 'The prediction game was not found.');
    }
    throw new ApiError(404, 'SPONSOR_NOT_FOUND', 'The active sponsor was not found.');
  }

  async activatePrize(prizeId: string, actorId: string): Promise<AdminPrize> {
    const outcome = await this.repository.activatePrize(prizeId, actorId);
    if (outcome.kind === 'activated') return outcome.prize;
    if (outcome.kind === 'not_found') throw prizeNotFound();
    throw new ApiError(409, 'PRIZE_STATE_INVALID', 'Only a draft prize can be activated.');
  }

  async selectWinner(prizeId: string, actorId: string): Promise<AdminWinnerSelection> {
    const outcome = await this.repository.selectWinner({
      prizeId,
      actorId,
      selectedAt: this.now(),
    });
    if (outcome.kind === 'selected' || outcome.kind === 'existing' || outcome.kind === 'no_exact_prediction') {
      return this.toAdminSelection(outcome.selection);
    }
    if (outcome.kind === 'not_found') throw prizeNotFound();
    if (outcome.kind === 'prize_inactive') {
      throw new ApiError(409, 'PRIZE_NOT_ACTIVE', 'Activate the prize before selecting a winner.');
    }
    if (outcome.kind === 'game_incomplete') {
      throw new ApiError(409, 'GAME_NOT_COMPLETED', 'Verify the final score before selecting a winner.');
    }
    if (outcome.kind === 'missing_amharic') {
      throw new ApiError(
        409,
        'AMHARIC_COPY_REQUIRED',
        'Reviewed Amharic game, team and prize names are required for the winner banner.',
      );
    }
    throw new ApiError(409, 'WINNER_SELECTION_FAILED', 'The winner selection could not be completed.');
  }

  async getWinner(winnerId: string): Promise<AdminPrizeWinner> {
    const winner = await this.repository.findWinner(winnerId);
    if (!winner) throw winnerNotFound();
    return this.toAdminWinner(winner);
  }

  async markContacted(winnerId: string, notes: string | null, actorId: string): Promise<AdminPrizeWinner> {
    const outcome = await this.repository.markContacted(winnerId, notes?.trim() || null, actorId, this.now());
    return this.mapMutation(outcome, 'Only a selected winner can be marked as contacted.');
  }

  async disqualifyWinner(winnerId: string, reason: string, actorId: string): Promise<AdminPrizeWinner> {
    const outcome = await this.repository.disqualifyWinner(winnerId, reason.trim(), actorId);
    return this.mapMutation(outcome, 'Only an unannounced selected winner can be disqualified.');
  }

  async announceWinner(winnerId: string, actorId: string): Promise<AdminPrizeWinner> {
    const outcome = await this.repository.announceWinner(winnerId, actorId, this.now());
    return this.mapMutation(outcome, 'The winner must be contacted and the banner must be ready before announcement.');
  }

  async shareWinnerToTelegram(winnerId: string, actorId: string): Promise<AdminPrizeWinner> {
    const outcome = await this.repository.queueWinnerTelegram(winnerId, actorId);
    if (outcome.kind === 'queued') return this.toAdminWinner(outcome.winner);
    if (outcome.kind === 'not_found') throw winnerNotFound();
    if (outcome.kind === 'banner_not_ready') {
      throw new ApiError(409, 'WINNER_BANNER_NOT_READY', 'Prepare the winner banner and wait until it is ready.');
    }
    throw new ApiError(409, 'TELEGRAM_NOT_CONFIGURED', 'Connect an admin Telegram chat before sharing.');
  }

  async shareNoWinnerToTelegram(prizeId: string, actorId: string): Promise<{ bannerId: string }> {
    const outcome = await this.repository.queueNoWinnerTelegram(prizeId, actorId);
    if (outcome.kind === 'queued') return { bannerId: outcome.bannerId };
    if (outcome.kind === 'not_found') throw prizeNotFound();
    if (outcome.kind === 'banner_not_ready') {
      throw new ApiError(409, 'RESULT_BANNER_NOT_READY', 'Prepare the result banner and wait until it is ready.');
    }
    throw new ApiError(409, 'TELEGRAM_NOT_CONFIGURED', 'Connect an admin Telegram chat before sharing.');
  }

  private mapMutation(
    outcome: Awaited<ReturnType<PrizeRepository['markContacted']>>,
    invalidMessage: string,
  ): AdminPrizeWinner {
    if (outcome.kind === 'updated') return this.toAdminWinner(outcome.winner);
    if (outcome.kind === 'not_found') throw winnerNotFound();
    throw new ApiError(409, 'WINNER_STATE_INVALID', invalidMessage);
  }

  private toAdminWinner(winner: WinnerPrivateRecord): AdminPrizeWinner {
    let phoneNumber: string;
    try {
      phoneNumber = decryptPhoneNumber(
        winner.encryptedPhone,
        decodePhoneEncryptionKey(this.phoneEncryptionKey()),
      );
    } catch {
      throw new ApiError(500, 'PHONE_DECRYPTION_FAILED', 'The winner phone number could not be decrypted.');
    }
    return {
      id: winner.id,
      prizeId: winner.prizeId,
      participantId: winner.participantId,
      predictionId: winner.predictionId,
      displayName: winner.displayName,
      phoneNumber,
      predictedHomeScore: winner.predictedHomeScore,
      predictedAwayScore: winner.predictedAwayScore,
      predictionSubmittedAt: winner.predictionSubmittedAt.toISOString(),
      status: winner.status,
      selectedAt: winner.selectedAt.toISOString(),
      contactedAt: winner.contactedAt?.toISOString() ?? null,
      contactNotes: winner.contactNotes,
      announcedAt: winner.announcedAt?.toISOString() ?? null,
      bannerId: winner.bannerId,
    };
  }

  private toAdminSelection(selection: WinnerSelectionRecord): AdminWinnerSelection {
    return {
      prizeId: selection.prizeId,
      winnerLimit: selection.winnerLimit,
      eligibleCount: selection.eligibleCount,
      winners: selection.winners.map((winner) => this.toAdminWinner(winner)),
      noWinnerBannerId: selection.noWinnerBannerId,
    };
  }
}

function prizeNotFound(): ApiError {
  return new ApiError(404, 'PRIZE_NOT_FOUND', 'The prize was not found.');
}

function winnerNotFound(): ApiError {
  return new ApiError(404, 'WINNER_NOT_FOUND', 'The winner was not found.');
}
