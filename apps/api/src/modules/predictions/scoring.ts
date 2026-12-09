import { z } from 'zod';

export const scoreSchema = z.number().int().min(0).max(99);

export const scorePredictionInputSchema = z.object({
  homeScore: scoreSchema,
  awayScore: scoreSchema,
});

export type Score = z.infer<typeof scorePredictionInputSchema>;
export type MatchOutcome = 'home_win' | 'draw' | 'away_win';

export const defaultScoringRules = {
  exactScorePoints: 3,
  correctOutcomePoints: 1,
} as const;

export type ScoringRules = typeof defaultScoringRules;

export function getOutcome(score: Score): MatchOutcome {
  if (score.homeScore === score.awayScore) {
    return 'draw';
  }

  return score.homeScore > score.awayScore ? 'home_win' : 'away_win';
}

export function calculatePredictionPoints(
  prediction: Score,
  finalScore: Score,
  rules: ScoringRules = defaultScoringRules,
): number {
  if (prediction.homeScore === finalScore.homeScore && prediction.awayScore === finalScore.awayScore) {
    return rules.exactScorePoints;
  }

  return getOutcome(prediction) === getOutcome(finalScore) ? rules.correctOutcomePoints : 0;
}

export function isPredictionOpen(predictionDeadlineAt: Date, now: Date): boolean {
  return now.getTime() < predictionDeadlineAt.getTime();
}

