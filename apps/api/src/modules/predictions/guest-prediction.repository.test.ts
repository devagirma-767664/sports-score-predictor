import assert from 'node:assert/strict';
import test from 'node:test';
import { mapPredictionRow, type PredictionRow } from './guest-prediction.repository.js';

test('maps a prediction row to a receipt without exposing participant contact data', () => {
  const row: PredictionRow = {
    id: '11111111-1111-4111-8111-111111111111',
    prediction_game_id: '22222222-2222-4222-8222-222222222222',
    participant_name: 'Abebe',
    home_score: 2,
    away_score: 1,
    submitted_at: new Date('2026-10-16T10:00:00.000Z'),
  };

  const receipt = mapPredictionRow(row);

  assert.deepEqual(receipt, {
    id: row.id,
    predictionGameId: row.prediction_game_id,
    participantName: 'Abebe',
    homeScore: 2,
    awayScore: 1,
    submittedAt: '2026-10-16T10:00:00.000Z',
  });
  assert.equal('phoneNumber' in receipt, false);
  assert.equal('participantId' in receipt, false);
});
