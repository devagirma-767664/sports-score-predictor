import assert from 'node:assert/strict';
import test from 'node:test';
import { canAcceptPrediction, canTransitionGame, isGamePublic } from './game-lifecycle.js';

test('keeps draft games out of the public page', () => {
  assert.equal(isGamePublic('draft'), false);
  assert.equal(isGamePublic('published'), true);
});

test('allows only controlled admin lifecycle transitions', () => {
  assert.equal(canTransitionGame('draft', 'published'), true);
  assert.equal(canTransitionGame('published', 'completed'), false);
  assert.equal(canTransitionGame('locked', 'completed'), true);
  assert.equal(canTransitionGame('completed', 'published'), false);
});

test('accepts predictions only while a published game window is open', () => {
  const game = {
    status: 'published' as const,
    opensAt: new Date('2026-10-15T10:00:00.000Z'),
    predictionDeadlineAt: new Date('2026-10-15T12:00:00.000Z'),
  };

  assert.equal(canAcceptPrediction(game, new Date('2026-10-15T10:00:00.000Z')), true);
  assert.equal(canAcceptPrediction(game, new Date('2026-10-15T12:00:00.000Z')), false);
  assert.equal(canAcceptPrediction({ ...game, status: 'locked' }, new Date('2026-10-15T11:00:00.000Z')), false);
});

