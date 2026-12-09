import { z } from 'zod';
import type { MatchStatus } from '@kickoff/shared';
import type {
  FootballFixtureProvider,
  ProviderFixture,
  SupportedCompetitionCode,
} from './fixture-provider.types.js';

const nullableScore = z.number().int().min(0).nullable();
const matchSchema = z.object({
  id: z.number().int().positive(),
  utcDate: z.string().datetime({ offset: true }),
  status: z.string(),
  competition: z.object({
    id: z.number().int().positive(),
    name: z.string().min(1),
    code: z.string().nullable().optional(),
    emblem: z.string().url().nullable().optional(),
    area: z.object({ name: z.string().min(1) }).optional(),
  }),
  homeTeam: z.object({
    id: z.number().int().positive(),
    name: z.string().min(1),
    shortName: z.string().nullable().optional(),
    crest: z.string().url().nullable().optional(),
  }),
  awayTeam: z.object({
    id: z.number().int().positive(),
    name: z.string().min(1),
    shortName: z.string().nullable().optional(),
    crest: z.string().url().nullable().optional(),
  }),
  score: z.object({
    fullTime: z.object({ home: nullableScore, away: nullableScore }),
  }),
});

const matchesSchema = z.object({ matches: z.array(matchSchema) });

type ProviderMatch = z.infer<typeof matchSchema>;
type FetchLike = typeof fetch;

export class FootballDataClient implements FootballFixtureProvider {
  constructor(
    private readonly apiKey: string,
    private readonly baseUrl = 'https://api.football-data.org/v4',
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  async listFixtures(code: SupportedCompetitionCode): Promise<ProviderFixture[]> {
    const response = await this.request(`/competitions/${code}/matches`);
    const parsed = matchesSchema.parse(response);
    return parsed.matches.map((match) => mapMatch(match, code));
  }

  async getFixture(providerId: string): Promise<ProviderFixture> {
    const numericId = providerId.replace(/^football-data:/u, '');
    if (!/^\d+$/u.test(numericId)) throw new Error('Unsupported football-data.org match identifier.');
    const match = matchSchema.parse(await this.request(`/matches/${numericId}`));
    const code = match.competition.code;
    if (code !== 'PL' && code !== 'CL' && code !== 'PD') {
      throw new Error(`Competition ${code ?? 'unknown'} is not enabled for automation.`);
    }
    return mapMatch(match, code);
  }

  private async request(path: string): Promise<unknown> {
    const response = await this.fetchImpl(`${this.baseUrl.replace(/\/$/u, '')}${path}`, {
      headers: { 'X-Auth-Token': this.apiKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      const retryAfter = response.headers.get('retry-after');
      throw new Error(
        `football-data.org request failed (${response.status})${retryAfter ? `; retry after ${retryAfter}s` : ''}.`,
      );
    }
    return response.json();
  }
}

function mapMatch(match: ProviderMatch, code: SupportedCompetitionCode): ProviderFixture {
  const mappedStatus = mapProviderStatus(match.status);
  const finalScoreAvailable = mappedStatus === 'finished_pending_verification'
    && match.score.fullTime.home !== null
    && match.score.fullTime.away !== null;

  return {
    provider: 'football-data.org',
    providerId: `football-data:${match.id}`,
    providerStatus: match.status,
    competition: {
      providerId: `football-data:${match.competition.id}`,
      code,
      name: match.competition.name,
      country: match.competition.area?.name ?? (code === 'PL' ? 'England' : code === 'PD' ? 'Spain' : 'Europe'),
      logoUrl: match.competition.emblem ?? null,
    },
    homeTeam: {
      providerId: `football-data:${match.homeTeam.id}`,
      name: match.homeTeam.name,
      shortName: match.homeTeam.shortName ?? null,
      crestUrl: match.homeTeam.crest ?? null,
    },
    awayTeam: {
      providerId: `football-data:${match.awayTeam.id}`,
      name: match.awayTeam.name,
      shortName: match.awayTeam.shortName ?? null,
      crestUrl: match.awayTeam.crest ?? null,
    },
    kickoffAt: new Date(match.utcDate),
    status: finalScoreAvailable ? 'finished_pending_verification' : mappedStatus,
    homeScore: finalScoreAvailable ? match.score.fullTime.home : null,
    awayScore: finalScoreAvailable ? match.score.fullTime.away : null,
  };
}

function mapProviderStatus(status: string): MatchStatus {
  if (['IN_PLAY', 'PAUSED', 'EXTRA_TIME', 'PENALTY_SHOOTOUT'].includes(status)) return 'live';
  if (['FINISHED', 'AWARDED'].includes(status)) return 'finished_pending_verification';
  if (['POSTPONED', 'SUSPENDED'].includes(status)) return 'postponed';
  if (status === 'CANCELLED') return 'cancelled';
  return 'scheduled';
}
