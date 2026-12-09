import { env, requireFootballDataApiKey } from '../config/env.js';
import { PostgresMatchAutomationRepository } from '../modules/automation/match-automation.repository.js';
import { MatchAutomationService } from '../modules/automation/match-automation.service.js';
import { FootballDataClient } from '../modules/matches/football-data.client.js';
import { PostgresPrizeRepository } from '../modules/prizes/prize.repository.js';
import { PostgresResultRepository } from '../modules/results/result.repository.js';
import { ResultService } from '../modules/results/result.service.js';
import { runWorkerLoop } from './worker-loop.js';

const worker = new MatchAutomationService(
  new PostgresMatchAutomationRepository(),
  new FootballDataClient(requireFootballDataApiKey(), env.FOOTBALL_DATA_BASE_URL),
  new ResultService(new PostgresResultRepository()),
  new PostgresPrizeRepository(),
  {
    liveRefreshMs: env.MATCH_LIVE_REFRESH_SECONDS * 1_000,
    scheduledRefreshMs: env.MATCH_SCHEDULED_REFRESH_SECONDS * 1_000,
  },
);

void runWorkerLoop(
  'match-automation-worker',
  worker,
  env.MATCH_AUTOMATION_POLL_INTERVAL_SECONDS * 1_000,
);
