import { env, requireFootballDataApiKey } from '../config/env.js';
import { FootballDataClient } from '../modules/matches/football-data.client.js';
import { PostgresFixtureSyncRepository } from '../modules/matches/fixture-sync.repository.js';
import { FixtureSyncService } from '../modules/matches/fixture-sync.service.js';
import { runWorkerLoop } from './worker-loop.js';

const service = new FixtureSyncService(
  new PostgresFixtureSyncRepository(),
  new FootballDataClient(requireFootballDataApiKey(), env.FOOTBALL_DATA_BASE_URL),
);

const worker = {
  async runOnce(): Promise<{ kind: 'synced'; fixturesSeen: number }> {
    const result = await service.syncNow();
    return { kind: 'synced', fixturesSeen: result.fixturesSeen };
  },
};

void runWorkerLoop('fixture-sync-worker', worker, env.FIXTURE_SYNC_INTERVAL_SECONDS * 1_000);
