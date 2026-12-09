import type { MatchStatus } from '@kickoff/shared';

export const supportedCompetitionCodes = ['PL', 'CL', 'PD'] as const;
export type SupportedCompetitionCode = (typeof supportedCompetitionCodes)[number];

export interface ProviderFixture {
  provider: 'football-data.org';
  providerId: string;
  providerStatus: string;
  competition: {
    providerId: string;
    code: SupportedCompetitionCode;
    name: string;
    country: string | null;
    logoUrl: string | null;
  };
  homeTeam: {
    providerId: string;
    name: string;
    shortName: string | null;
    crestUrl: string | null;
  };
  awayTeam: {
    providerId: string;
    name: string;
    shortName: string | null;
    crestUrl: string | null;
  };
  kickoffAt: Date;
  status: MatchStatus;
  homeScore: number | null;
  awayScore: number | null;
}

export interface FootballFixtureProvider {
  listFixtures(code: SupportedCompetitionCode): Promise<ProviderFixture[]>;
  getFixture(providerId: string): Promise<ProviderFixture>;
}
