import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePredictionPoints, getOutcome, isPredictionOpen } from './scoring.js';

test('awards exact-score points only when both scores match', () => {
  assert.equal(calculatePredictionPoints({ homeScore: 2, awayScore: 1 }, { homeScore: 2, awayScore: 1 }), 3);
  assert.equal(calculatePredictionPoints({ homeScore: 0, awayScore: 0 }, { homeScore: 0, awayScore: 0 }), 3);
});

test('awards outcome points for the correct winner or draw', () => {
  assert.equal(calculatePredictionPoints({ homeScore: 3, awayScore: 0 }, { homeScore: 1, awayScore: 0 }), 1);
  assert.equal(calculatePredictionPoints({ homeScore: 2, awayScore: 2 }, { homeScore: 1, awayScore: 1 }), 1);
  assert.equal(calculatePredictionPoints({ homeScore: 0, awayScore: 2 }, { homeScore: 0, awayScore: 1 }), 1);
});

test('awards zero points for a wrong outcome', () => {
  assert.equal(calculatePredictionPoints({ homeScore: 2, awayScore: 0 }, { homeScore: 0, awayScore: 1 }), 0);
  assert.equal(getOutcome({ homeScore: 1, awayScore: 1 }), 'draw');
});

test('closes predictions exactly at the server deadline', () => {
  const deadline = new Date('2026-10-15T12:00:00.000Z');
  assert.equal(isPredictionOpen(deadline, new Date('2026-10-15T11:59:59.999Z')), true);
  assert.equal(isPredictionOpen(deadline, deadline), false);
});

