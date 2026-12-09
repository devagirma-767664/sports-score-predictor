import assert from 'node:assert/strict';
import test from 'node:test';
import type { FootballFixtureProvider, ProviderFixture, SupportedCompetitionCode } from '../matches/fixture-provider.types.js';
import type {
  ActivatePrizeOutcome,
  CreatePrizeOutcome,
  PrizeRepository,
  SelectWinnerOutcome,
  WinnerMutationOutcome,
} from '../prizes/prize.repository.js';
import type { CreatePrizeInput, PrizeListQuery, PrizeListResult, SelectWinnerInput, WinnerPrivateRecord } from '../prizes/prize.types.js';
import type { ResultRepository, VerifyResultRepositoryOutcome } from '../results/result.repository.js';
import { ResultService } from '../results/result.service.js';
import type { ResultGameContext, VerifyResultInput } from '../results/result.types.js';
import type { AutomationGameJob, MatchAutomationRepository } from './match-automation.repository.js';
import { MatchAutomationService } from './match-automation.service.js';

const now = new Date('2026-10-17T18:00:00.000Z');
const job: AutomationGameJob = {
  gameId: '11111111-1111-4111-8111-111111111111',
  providerId: 'football-data:12345',
  kickoffAt: new Date('2026-10-17T16:00:00.000Z'),
  gameStatus: 'locked',
  actorId: '22222222-2222-4222-8222-222222222222',
};
const fixture: ProviderFixture = {
  provider: 'football-data.org',
  providerId: job.providerId,
  providerStatus: 'FINISHED',
  competition: { providerId: 'football-data:2021', code: 'PL', name: 'Premier League', country: 'England', logoUrl: null },
  homeTeam: { providerId: 'football-data:1', name: 'Arsenal', shortName: 'Arsenal', crestUrl: null },
  awayTeam: { providerId: 'football-data:2', name: 'Liverpool', shortName: 'Liverpool', crestUrl: null },
  kickoffAt: job.kickoffAt,
  status: 'finished_pending_verification',
  homeScore: 2,
  awayScore: 1,
};

class FakeAutomationRepository implements MatchAutomationRepository {
  completed: string | null = null;
  snapshotStatus: string | null = null;
  async claimDue(): Promise<AutomationGameJob | null> { return job; }
  async recordSnapshot(input: Parameters<MatchAutomationRepository['recordSnapshot']>[0]): Promise<void> {
    this.snapshotStatus = input.automationStatus;
  }
  async listActivePrizeIds(): Promise<string[]> { return ['prize-1']; }
  async complete(_gameId: string, status: 'winner_queued' | 'completed_no_winner'): Promise<void> { this.completed = status; }
  async fail(): Promise<void> { throw new Error('Unexpected failure.'); }
  async cancel(): Promise<void> { throw new Error('Unexpected cancellation.'); }
}

class FakeProvider implements FootballFixtureProvider {
  async listFixtures(_code: SupportedCompetitionCode): Promise<ProviderFixture[]> { return [fixture]; }
  async getFixture(): Promise<ProviderFixture> { return fixture; }
}

class FakeResultRepository implements ResultRepository {
  received: VerifyResultInput | null = null;
  async findContext(): Promise<ResultGameContext> {
    return {
      predictionGameId: job.gameId,
      matchId: 'match-1',
      gameStatus: 'locked',
      matchStatus: 'finished_pending_verification',
      kickoffAt: job.kickoffAt,
      officialHomeScore: null,
      officialAwayScore: null,
    };
  }
  async findVerifiedResult(): Promise<null> { return null; }
  async verify(input: VerifyResultInput): Promise<VerifyResultRepositoryOutcome> {
    this.received = input;
    return {
      kind: 'verified',
      result: {
        predictionGameId: job.gameId,
        matchId: 'match-1',
        homeScore: 2,
        awayScore: 1,
        scoredPredictions: 4,
        exactPredictions: 1,
        correctOutcomePredictions: 2,
        resultRevision: 1,
        completedAt: now.toISOString(),
      },
    };
  }
  async listLeaderboard(): Promise<null> { return null; }
}

const winner: WinnerPrivateRecord = {
  id: 'winner-1',
  prizeId: 'prize-1',
  participantId: 'person-1',
  predictionId: 'prediction-1',
  displayName: 'Abel',
  encryptedPhone: { ciphertext: Buffer.alloc(1), iv: Buffer.alloc(1), authTag: Buffer.alloc(1) },
  predictedHomeScore: 2,
  predictedAwayScore: 1,
  predictionSubmittedAt: now,
  status: 'selected',
  selectedAt: now,
  contactedAt: null,
  contactNotes: null,
  announcedAt: null,
  bannerId: 'banner-1',
};

class FakePrizeRepository implements PrizeRepository {
  async queueNoWinnerTelegram() { return { kind: 'telegram_not_configured' as const }; }
  async queueWinnerTelegram() { return { kind: 'telegram_not_configured' as const }; }
  received: SelectWinnerInput | null = null;
  async listPrizes(_query: PrizeListQuery): Promise<PrizeListResult> { return { prizes: [], total: 0 }; }
  async createPrize(_input: CreatePrizeInput): Promise<CreatePrizeOutcome> { return { kind: 'game_not_found' }; }
  async activatePrize(): Promise<ActivatePrizeOutcome> { return { kind: 'not_found' }; }
  async selectWinner(input: SelectWinnerInput): Promise<SelectWinnerOutcome> {
    this.received = input;
    return { kind: 'selected', selection: { prizeId: winner.prizeId, winnerLimit: 1, eligibleCount: 1, winners: [winner], noWinnerBannerId: null } };
  }
  async findWinner(): Promise<WinnerPrivateRecord | null> { return null; }
  async markContacted(): Promise<WinnerMutationOutcome> { return { kind: 'not_found' }; }
  async disqualifyWinner(): Promise<WinnerMutationOutcome> { return { kind: 'not_found' }; }
  async announceWinner(): Promise<WinnerMutationOutcome> { return { kind: 'not_found' }; }
}

test('final provider score is verified and the winner banner is queued automatically', async () => {
  const automationRepository = new FakeAutomationRepository();
  const resultRepository = new FakeResultRepository();
  const prizeRepository = new FakePrizeRepository();
  const service = new MatchAutomationService(
    automationRepository,
    new FakeProvider(),
    new ResultService(resultRepository, () => now),
    prizeRepository,
    { now: () => now },
  );

  const result = await service.runOnce();

  assert.equal(result.kind, 'winner_queued');
  assert.equal(automationRepository.snapshotStatus, 'awaiting_result');
  assert.equal(automationRepository.completed, 'winner_queued');
  assert.equal(resultRepository.received?.resultSource, 'football-data.org');
  assert.equal(prizeRepository.received?.actorId, job.actorId);
});
