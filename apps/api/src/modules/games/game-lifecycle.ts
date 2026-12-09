import type { PredictionGameStatus } from '@kickoff/shared';

export interface PredictionGameWindow {
  status: PredictionGameStatus;
  opensAt: Date;
  predictionDeadlineAt: Date;
}

const allowedTransitions: Readonly<Record<PredictionGameStatus, readonly PredictionGameStatus[]>> = {
  draft: ['published', 'cancelled'],
  published: ['locked', 'cancelled'],
  locked: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function canTransitionGame(from: PredictionGameStatus, to: PredictionGameStatus): boolean {
  return allowedTransitions[from].includes(to);
}

export function isGamePublic(status: PredictionGameStatus): boolean {
  return status === 'published' || status === 'locked' || status === 'completed';
}

export function canAcceptPrediction(game: PredictionGameWindow, now: Date): boolean {
  return game.status === 'published' && now >= game.opensAt && now < game.predictionDeadlineAt;
}

