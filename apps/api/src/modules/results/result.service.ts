import type { AdminLeaderboardEntry, VerifiedGameResult } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import { getLeaderboardPeriods } from './leaderboard-periods.js';
import type { ResultRepository } from './result.repository.js';

export interface ResultServicePort {
  getVerifiedResult(gameId: string): Promise<VerifiedGameResult | null>;
  verifyResult(
    gameId: string,
    score: { homeScore: number; awayScore: number },
    actorId: string,
  ): Promise<VerifiedGameResult>;
  correctResult(
    gameId: string,
    score: { homeScore: number; awayScore: number },
    reason: string,
    actorId: string,
  ): Promise<VerifiedGameResult>;
  listLeaderboard(input: {
    periodType: 'weekly' | 'monthly';
    at: Date;
    limit: number;
    offset: number;
  }): Promise<{ entries: AdminLeaderboardEntry[]; total: number; startsAt: string; endsAt: string }>;
}

export class ResultService implements ResultServicePort {
  constructor(
    private readonly repository: ResultRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getVerifiedResult(gameId: string): Promise<VerifiedGameResult | null> {
    const context = await this.repository.findContext(gameId);
    if (!context) throw new ApiError(404, 'GAME_NOT_FOUND', 'The prediction game was not found.');
    return this.repository.findVerifiedResult(gameId);
  }

  verifyResult(
    gameId: string,
    score: { homeScore: number; awayScore: number },
    actorId: string,
  ): Promise<VerifiedGameResult> {
    return this.finalize(gameId, score, null, actorId, 'manual_admin');
  }

  correctResult(
    gameId: string,
    score: { homeScore: number; awayScore: number },
    reason: string,
    actorId: string,
  ): Promise<VerifiedGameResult> {
    return this.finalize(gameId, score, reason.trim(), actorId, 'manual_admin');
  }

  verifyProviderResult(
    gameId: string,
    score: { homeScore: number; awayScore: number },
    actorId: string,
    provider: string,
  ): Promise<VerifiedGameResult> {
    return this.finalize(gameId, score, null, actorId, provider);
  }

  async listLeaderboard(input: {
    periodType: 'weekly' | 'monthly';
    at: Date;
    limit: number;
    offset: number;
  }): Promise<{ entries: AdminLeaderboardEntry[]; total: number; startsAt: string; endsAt: string }> {
    const result = await this.repository.listLeaderboard(input);
    if (!result) {
      const periods = getLeaderboardPeriods(input.at);
      const period = periods.find((item) => item.periodType === input.periodType)!;
      return {
        entries: [],
        total: 0,
        startsAt: period.startsAt.toISOString(),
        endsAt: period.endsAt.toISOString(),
      };
    }
    return result;
  }

  private async finalize(
    gameId: string,
    score: { homeScore: number; awayScore: number },
    correctionReason: string | null,
    actorId: string,
    resultSource: string,
  ): Promise<VerifiedGameResult> {
    const context = await this.repository.findContext(gameId);
    if (!context) throw new ApiError(404, 'GAME_NOT_FOUND', 'The prediction game was not found.');
    const confirmedAt = this.now();
    if (confirmedAt.getTime() < context.kickoffAt.getTime()) {
      throw new ApiError(409, 'MATCH_NOT_STARTED', 'A result cannot be verified before kickoff.');
    }

    const outcome = await this.repository.verify({
      predictionGameId: gameId,
      ...score,
      actorId,
      confirmedAt,
      periods: getLeaderboardPeriods(context.kickoffAt),
      correctionReason,
      resultSource,
    });
    if (outcome.kind === 'verified' || outcome.kind === 'unchanged') return outcome.result;
    if (outcome.kind === 'not_found') {
      throw new ApiError(404, 'GAME_NOT_FOUND', 'The prediction game was not found.');
    }
    if (outcome.kind === 'correction_required') {
      throw new ApiError(
        409,
        'RESULT_CORRECTION_REQUIRED',
        'This result is already final. Use the correction action and provide a reason.',
      );
    }
    if (outcome.kind === 'winner_exists') {
      throw new ApiError(
        409,
        'WINNER_ALREADY_SELECTED',
        'Disqualify the current winner before correcting this result.',
      );
    }
    throw new ApiError(409, 'RESULT_STATE_INVALID', 'This game is not ready for result verification.');
  }
}
