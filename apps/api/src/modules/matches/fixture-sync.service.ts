import type { FixtureProviderStatus } from '@kickoff/shared';
import type { FixtureSyncRepository } from './fixture-sync.repository.js';
import type { FootballFixtureProvider } from './fixture-provider.types.js';
import { supportedCompetitionCodes } from './fixture-provider.types.js';

export interface FixtureSyncServicePort {
  getStatus(): Promise<FixtureProviderStatus>;
  syncNow(): Promise<{ fixturesSeen: number; syncedAt: string }>;
}

export class FixtureSyncService implements FixtureSyncServicePort {
  constructor(
    private readonly repository: FixtureSyncRepository,
    private readonly provider: FootballFixtureProvider | null,
    private readonly now: () => Date = () => new Date(),
  ) {}

  getStatus(): Promise<FixtureProviderStatus> {
    return this.repository.getStatus(this.provider !== null);
  }

  async syncNow(): Promise<{ fixturesSeen: number; syncedAt: string }> {
    if (!this.provider) throw new Error('FOOTBALL_DATA_API_KEY is not configured.');
    const startedAt = this.now();
    await this.repository.beginSync('football-data.org', startedAt);
    try {
      const batches = await Promise.all(
        supportedCompetitionCodes.map((code) => this.provider!.listFixtures(code)),
      );
      const fixtures = batches.flat();
      const syncedAt = this.now();
      const fixturesSeen = await this.repository.saveFixtures(fixtures, syncedAt);
      await this.repository.completeSync('football-data.org', syncedAt, fixturesSeen);
      return { fixturesSeen, syncedAt: syncedAt.toISOString() };
    } catch (error) {
      await this.repository.failSync(
        'football-data.org',
        this.now(),
        error instanceof Error ? error.message : 'Unknown fixture sync failure.',
      );
      throw error;
    }
  }
}
