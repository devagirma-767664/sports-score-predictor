import type { FootballFixtureProvider } from '../matches/fixture-provider.types.js';
import type { PrizeRepository } from '../prizes/prize.repository.js';
import type { ResultService } from '../results/result.service.js';
import type { MatchAutomationRepository } from './match-automation.repository.js';

export type MatchAutomationResult =
  | { kind: 'idle' }
  | { kind: 'scheduled' | 'live' | 'awaiting_result'; gameId: string }
  | { kind: 'winner_queued' | 'completed_no_winner' | 'cancelled'; gameId: string }
  | { kind: 'retry_scheduled'; gameId: string; error: string };

export interface MatchAutomationOptions {
  now?: () => Date;
  liveRefreshMs?: number;
  scheduledRefreshMs?: number;
  retryMs?: number;
}

export class MatchAutomationService {
  private readonly now: () => Date;
  private readonly liveRefreshMs: number;
  private readonly scheduledRefreshMs: number;
  private readonly retryMs: number;

  constructor(
    private readonly repository: MatchAutomationRepository,
    private readonly provider: FootballFixtureProvider,
    private readonly resultService: ResultService,
    private readonly prizeRepository: PrizeRepository,
    options: MatchAutomationOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
    this.liveRefreshMs = options.liveRefreshMs ?? 45_000;
    this.scheduledRefreshMs = options.scheduledRefreshMs ?? 900_000;
    this.retryMs = options.retryMs ?? 300_000;
  }

  async runOnce(): Promise<MatchAutomationResult> {
    const now = this.now();
    const job = await this.repository.claimDue(now, new Date(now.getTime() + this.retryMs));
    if (!job) return { kind: 'idle' };

    try {
      const fixture = await this.provider.getFixture(job.providerId);
      const checkedAt = this.now();

      if (fixture.status === 'cancelled') {
        await this.repository.cancel(job.gameId, fixture.providerStatus, checkedAt);
        return { kind: 'cancelled', gameId: job.gameId };
      }

      const atOrAfterKickoff = checkedAt.getTime() >= fixture.kickoffAt.getTime();
      const isFinal = fixture.status === 'finished_pending_verification'
        && fixture.homeScore !== null
        && fixture.awayScore !== null;
      const automationStatus = isFinal
        ? 'awaiting_result'
        : fixture.status === 'live'
          ? 'live'
          : atOrAfterKickoff
            ? 'awaiting_result'
            : 'scheduled';
      const refreshMs = atOrAfterKickoff || fixture.status === 'live'
        ? this.liveRefreshMs
        : this.scheduledRefreshMs;
      const nextCheckAt = before(
        new Date(checkedAt.getTime() + refreshMs),
        fixture.kickoffAt,
        checkedAt,
      );

      await this.repository.recordSnapshot({
        job,
        fixture,
        checkedAt,
        nextCheckAt,
        automationStatus,
        lockGame: atOrAfterKickoff || fixture.status === 'live' || isFinal,
      });

      if (!isFinal) return { kind: automationStatus, gameId: job.gameId };

      await this.resultService.verifyProviderResult(
        job.gameId,
        { homeScore: fixture.homeScore!, awayScore: fixture.awayScore! },
        job.actorId,
        'football-data.org',
      );

      const prizeIds = await this.repository.listActivePrizeIds(job.gameId);
      let winnerQueued = false;
      for (const prizeId of prizeIds) {
        const outcome = await this.prizeRepository.selectWinner({
          prizeId,
          actorId: job.actorId,
          selectedAt: this.now(),
        });
        if (outcome.kind === 'selected' || outcome.kind === 'existing') winnerQueued = true;
        else if (outcome.kind !== 'no_exact_prediction') {
          throw new Error(`Winner selection stopped with ${outcome.kind}.`);
        }
      }

      const completedStatus = winnerQueued ? 'winner_queued' : 'completed_no_winner';
      await this.repository.complete(job.gameId, completedStatus, this.now());
      return { kind: completedStatus, gameId: job.gameId };
    } catch (error) {
      const failedAt = this.now();
      const message = error instanceof Error ? error.message : 'Unknown match automation failure.';
      await this.repository.fail(job.gameId, message, failedAt, new Date(failedAt.getTime() + this.retryMs));
      return { kind: 'retry_scheduled', gameId: job.gameId, error: message };
    }
  }
}

function before(candidate: Date, kickoff: Date, now: Date): Date {
  return now.getTime() < kickoff.getTime() && candidate.getTime() > kickoff.getTime()
    ? kickoff
    : candidate;
}
