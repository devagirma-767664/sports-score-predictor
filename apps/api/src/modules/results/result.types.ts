import type { MatchStatus, PredictionGameStatus } from '@kickoff/shared';

export interface ResultGameContext {
  predictionGameId: string;
  matchId: string;
  gameStatus: PredictionGameStatus;
  matchStatus: MatchStatus;
  kickoffAt: Date;
  officialHomeScore: number | null;
  officialAwayScore: number | null;
}

export interface VerifyResultInput {
  predictionGameId: string;
  homeScore: number;
  awayScore: number;
  actorId: string;
  confirmedAt: Date;
  periods: LeaderboardPeriodWindow[];
  correctionReason: string | null;
  resultSource: string;
}

export interface LeaderboardPeriodWindow {
  periodType: 'weekly' | 'monthly';
  startsAt: Date;
  endsAt: Date;
}
