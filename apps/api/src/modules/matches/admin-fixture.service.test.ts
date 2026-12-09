import assert from 'node:assert/strict';
import test from 'node:test';
import type { AdminFixtureSummary } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import type {
  AdminFixtureRepository,
  FixtureListResult,
} from './admin-fixture.repository.js';
import { AdminFixtureService } from './admin-fixture.service.js';
import type { CreateManualFixtureInput, FixtureListQuery } from './fixture.types.js';

const fixture: AdminFixtureSummary = {
  id: '11111111-1111-4111-8111-111111111111',
  competition: {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Premier League',
    nameAm: 'ፕሪሚየር ሊግ',
    country: 'England',
  },
  homeTeam: {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Arsenal',
    nameAm: 'አርሰናል',
    crestUrl: null,
  },
  awayTeam: {
    id: '44444444-4444-4444-8444-444444444444',
    name: 'Chelsea',
    nameAm: 'ቼልሲ',
    crestUrl: null,
  },
  kickoffAt: '2026-10-20T16:00:00.000Z',
  status: 'scheduled',
  officialHomeScore: null,
  officialAwayScore: null,
  createdAt: '2026-10-15T10:00:00.000Z',
};

const input: CreateManualFixtureInput = {
  competition: { name: ' Premier League ', nameAm: ' ፕሪሚየር ሊግ ', country: ' England ' },
  homeTeam: { name: ' Arsenal ', nameAm: ' አርሰናል ', crestUrl: null },
  awayTeam: { name: ' Chelsea ', nameAm: ' ቼልሲ ', crestUrl: null },
  kickoffAt: new Date('2026-10-20T16:00:00.000Z'),
};

class FakeFixtureRepository implements AdminFixtureRepository {
  createdResult: AdminFixtureSummary | null = fixture;
  receivedInput: CreateManualFixtureInput | null = null;
  receivedActorId: string | null = null;
  receivedQuery: FixtureListQuery | null = null;

  async listFixtures(query: FixtureListQuery): Promise<FixtureListResult> {
    this.receivedQuery = query;
    return { fixtures: [fixture], total: 1 };
  }

  async createManualFixture(
    createInput: CreateManualFixtureInput,
    actorId: string,
  ): Promise<AdminFixtureSummary | null> {
    this.receivedInput = createInput;
    this.receivedActorId = actorId;
    return this.createdResult;
  }
}

function service(repository: AdminFixtureRepository): AdminFixtureService {
  return new AdminFixtureService(repository, {
    now: () => new Date('2026-10-15T10:00:00.000Z'),
  });
}

test('normalizes and creates a future fixture for the acting administrator', async () => {
  const repository = new FakeFixtureRepository();
  const result = await service(repository).createManualFixture(input, 'staff-1');

  assert.equal(result.id, fixture.id);
  assert.equal(repository.receivedActorId, 'staff-1');
  assert.equal(repository.receivedInput?.competition.name, 'Premier League');
  assert.equal(repository.receivedInput?.homeTeam.nameAm, 'አርሰናል');
});

test('normalizes the optional fixture search before repository access', async () => {
  const repository = new FakeFixtureRepository();
  await service(repository).listFixtures({ search: ' Arsenal ', status: null, limit: 25, offset: 0 });
  assert.equal(repository.receivedQuery?.search, 'Arsenal');
});

test('rejects a fixture whose home and away teams are the same', async () => {
  const repository = new FakeFixtureRepository();
  await assert.rejects(
    () => service(repository).createManualFixture({
      ...input,
      awayTeam: { ...input.awayTeam, name: 'arsenal' },
    }, 'staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'FIXTURE_TEAMS_MUST_DIFFER',
  );
  assert.equal(repository.receivedInput, null);
});

test('rejects past scheduled fixtures and duplicate fixture identities', async () => {
  const repository = new FakeFixtureRepository();
  const fixtureService = service(repository);

  await assert.rejects(
    () => fixtureService.createManualFixture({
      ...input,
      kickoffAt: new Date('2026-10-15T09:59:59.000Z'),
    }, 'staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'FIXTURE_KICKOFF_MUST_BE_FUTURE',
  );

  repository.createdResult = null;
  await assert.rejects(
    () => fixtureService.createManualFixture(input, 'staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'FIXTURE_ALREADY_EXISTS',
  );
});
