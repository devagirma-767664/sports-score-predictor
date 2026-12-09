import type { MatchStatus } from '@kickoff/shared';

export interface ManualCompetitionInput {
  name: string;
  nameAm: string | null;
  country: string | null;
}

export interface ManualTeamInput {
  name: string;
  nameAm: string | null;
  crestUrl: string | null;
}

export interface CreateManualFixtureInput {
  competition: ManualCompetitionInput;
  homeTeam: ManualTeamInput;
  awayTeam: ManualTeamInput;
  kickoffAt: Date;
}

export interface FixtureListQuery {
  search: string | null;
  status: MatchStatus | null;
  limit: number;
  offset: number;
}
