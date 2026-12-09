import { staffAuthService } from '../auth/auth.module.js';
import { PostgresAdminFixtureRepository } from './admin-fixture.repository.js';
import { createAdminFixtureRouter } from './admin-fixture.routes.js';
import { AdminFixtureService } from './admin-fixture.service.js';
import { env } from '../../config/env.js';
import { FootballDataClient } from './football-data.client.js';
import { PostgresFixtureSyncRepository } from './fixture-sync.repository.js';
import { FixtureSyncService } from './fixture-sync.service.js';
import { createTeamLogoStorage } from '../assets/asset-storage.module.js';

const fixtureRepository = new PostgresAdminFixtureRepository();
const fixtureService = new AdminFixtureService(fixtureRepository);
const provider = env.FOOTBALL_DATA_API_KEY
  ? new FootballDataClient(env.FOOTBALL_DATA_API_KEY, env.FOOTBALL_DATA_BASE_URL)
  : null;
export const fixtureSyncService = new FixtureSyncService(new PostgresFixtureSyncRepository(), provider);
const teamLogoStorage = env.PUBLIC_ASSET_BASE_URL ? createTeamLogoStorage() : null;

export const adminFixturesRouter = createAdminFixtureRouter(
  fixtureService,
  staffAuthService,
  fixtureSyncService,
  teamLogoStorage,
);
