import assert from 'node:assert/strict';
import test from 'node:test';
import { mapResultContext, mapResultSummary } from './result.repository.js';

test('maps result context and aggregate summary rows', () => {
  const context = mapResultContext({
    prediction_game_id: 'game-1',
    match_id: 'match-1',
    game_status: 'locked',
    match_status: 'finished_pending_verification',
    kickoff_at: new Date('2026-10-16T15:00:00.000Z'),
    official_home_score: null,
    official_away_score: null,
  });
  const summary = mapResultSummary({
    prediction_game_id: 'game-1',
    match_id: 'match-1',
    official_home_score: 2,
    official_away_score: 1,
    scored_predictions: '12',
    exact_predictions: '3',
    correct_outcome_predictions: '6',
    result_revision: 1,
    completed_at: new Date('2026-10-16T17:00:00.000Z'),
  });
  assert.equal(context.gameStatus, 'locked');
  assert.equal(summary.scoredPredictions, 12);
  assert.equal(summary.completedAt, '2026-10-16T17:00:00.000Z');
});
