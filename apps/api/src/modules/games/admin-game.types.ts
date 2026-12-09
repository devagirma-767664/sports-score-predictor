import type { PredictionGameStatus } from '@kickoff/shared';

export interface CreateGameDraftInput {
  matchId: string;
  title: string;
  titleAm: string | null;
  opensAt: Date;
  predictionDeadlineAt: Date;
  isFeatured: boolean;
}

export interface UpdateGameDraftInput {
  title: string;
  titleAm: string | null;
  opensAt: Date;
  predictionDeadlineAt: Date;
  isFeatured: boolean;
}

export type PatchGameDraftInput = Partial<UpdateGameDraftInput>;

export interface AdminGameListQuery {
  search: string | null;
  status: PredictionGameStatus | null;
  limit: number;
  offset: number;
}

export interface PublishGameInput {
  gameId: string;
  actorId: string;
  publishedAt: Date;
  expectedUpdatedAt: Date;
  winnerLimit: number;
}

export interface EditPublishedGameFields {
  competitionName: string;
  competitionNameAm: string;
  homeTeamName: string;
  homeTeamNameAm: string;
  homeTeamCrestUrl: string | null;
  awayTeamName: string;
  awayTeamNameAm: string;
  awayTeamCrestUrl: string | null;
  kickoffAt: Date;
}

export interface EditPublishedGameInput extends EditPublishedGameFields {
  gameId: string;
  actorId: string;
  title: string;
  titleAm: string;
  expectedUpdatedAt: Date;
}

export interface TransitionGameInput {
  gameId: string;
  actorId: string;
  expectedStatus: PredictionGameStatus;
  nextStatus: PredictionGameStatus;
  reason: string | null;
}
