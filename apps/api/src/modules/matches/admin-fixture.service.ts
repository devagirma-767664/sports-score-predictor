import type { AdminFixtureSummary } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import type { AdminFixtureRepository, FixtureListResult } from './admin-fixture.repository.js';
import type { CreateManualFixtureInput, FixtureListQuery } from './fixture.types.js';

export interface AdminFixtureServicePort {
  listFixtures(query: FixtureListQuery): Promise<FixtureListResult>;
  createManualFixture(input: CreateManualFixtureInput, actorId: string): Promise<AdminFixtureSummary>;
}

export interface AdminFixtureServiceOptions {
  now?: () => Date;
}

export class AdminFixtureService implements AdminFixtureServicePort {
  private readonly now: () => Date;

  constructor(
    private readonly repository: AdminFixtureRepository,
    options: AdminFixtureServiceOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
  }

  listFixtures(query: FixtureListQuery): Promise<FixtureListResult> {
    return this.repository.listFixtures({
      ...query,
      search: query.search?.trim() || null,
    });
  }

  async createManualFixture(
    input: CreateManualFixtureInput,
    actorId: string,
  ): Promise<AdminFixtureSummary> {
    if (input.homeTeam.name.trim().toLocaleLowerCase() === input.awayTeam.name.trim().toLocaleLowerCase()) {
      throw new ApiError(400, 'FIXTURE_TEAMS_MUST_DIFFER', 'The home and away teams must be different.');
    }
    if (input.kickoffAt.getTime() <= this.now().getTime()) {
      throw new ApiError(400, 'FIXTURE_KICKOFF_MUST_BE_FUTURE', 'A scheduled fixture must start in the future.');
    }

    const fixture = await this.repository.createManualFixture(normalizeInput(input), actorId);
    if (!fixture) {
      throw new ApiError(409, 'FIXTURE_ALREADY_EXISTS', 'This fixture already exists.');
    }
    return fixture;
  }
}

function normalizeInput(input: CreateManualFixtureInput): CreateManualFixtureInput {
  return {
    competition: {
      name: input.competition.name.trim(),
      nameAm: normalizeOptional(input.competition.nameAm),
      country: normalizeOptional(input.competition.country),
    },
    homeTeam: {
      name: input.homeTeam.name.trim(),
      nameAm: normalizeOptional(input.homeTeam.nameAm),
      crestUrl: normalizeOptional(input.homeTeam.crestUrl),
    },
    awayTeam: {
      name: input.awayTeam.name.trim(),
      nameAm: normalizeOptional(input.awayTeam.nameAm),
      crestUrl: normalizeOptional(input.awayTeam.crestUrl),
    },
    kickoffAt: input.kickoffAt,
  };
}

function normalizeOptional(value: string | null): string | null {
  return value?.trim() || null;
}
