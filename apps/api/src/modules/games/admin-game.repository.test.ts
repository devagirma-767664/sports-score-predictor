import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isDiscardableUnpublishedDraft,
  isCompletedGameWithoutWinner,
  mapAdminGameRow,
  type AdminGameRow,
} from './admin-game.repository.js';

test('maps an admin game row with lifecycle and bilingual match fields', () => {
  const row: AdminGameRow = {
    game_id: '11111111-1111-4111-8111-111111111111',
    game_title: 'Matchday Challenge',
    game_title_am: 'የጨዋታ ቀን ውድድር',
    game_status: 'draft',
    opens_at: new Date('2026-10-16T08:00:00.000Z'),
    prediction_deadline_at: new Date('2026-10-20T15:55:00.000Z'),
    is_featured: true,
    winner_limit: 1,
    published_at: null,
    amharic_copy_reviewed_at: null,
    game_created_at: new Date('2026-10-15T10:00:00.000Z'),
    game_updated_at: new Date('2026-10-15T10:00:00.000Z'),
    automation_enabled: false,
    automation_status: 'manual',
    automation_last_checked_at: null,
    automation_next_check_at: null,
    automation_error: null,
    match_id: '22222222-2222-4222-8222-222222222222',
    match_provider_id: null,
    provider_status: null,
    provider_last_synced_at: null,
    match_status: 'scheduled',
    kickoff_at: new Date('2026-10-20T16:00:00.000Z'),
    competition_name: 'Premier League',
    competition_name_am: 'ፕሪሚየር ሊግ',
    competition_code: null,
    home_team_id: '33333333-3333-4333-8333-333333333333',
    home_team_name: 'Arsenal',
    home_team_name_am: 'አርሰናል',
    home_team_crest_url: null,
    away_team_id: '44444444-4444-4444-8444-444444444444',
    away_team_name: 'Chelsea',
    away_team_name_am: 'ቼልሲ',
    away_team_crest_url: null,
  };

  const game = mapAdminGameRow(row);

  assert.equal(game.status, 'draft');
  assert.equal(game.match.competitionNameAm, 'ፕሪሚየር ሊግ');
  assert.equal(game.updatedAt, '2026-10-15T10:00:00.000Z');
});

test('allows completed-game deletion only when no exact participant or winner exists', () => {
  assert.equal(isCompletedGameWithoutWinner({
    gameStatus: 'completed', matchStatus: 'final', hasExactPrediction: false, hasWinner: false,
  }), true);
  assert.equal(isCompletedGameWithoutWinner({
    gameStatus: 'completed', matchStatus: 'final', hasExactPrediction: true, hasWinner: false,
  }), false);
  assert.equal(isCompletedGameWithoutWinner({
    gameStatus: 'completed', matchStatus: 'final', hasExactPrediction: false, hasWinner: true,
  }), false);
  assert.equal(isCompletedGameWithoutWinner({
    gameStatus: 'locked', matchStatus: 'finished_pending_verification', hasExactPrediction: false, hasWinner: false,
  }), false);
});

test('allows an unpublished draft to be discarded even when it has assigned sponsor bookings', () => {
  assert.equal(isDiscardableUnpublishedDraft({
    gameStatus: 'draft', hasPredictions: false, hasPrize: false, hasWinner: false,
  }), true);
  assert.equal(isDiscardableUnpublishedDraft({
    gameStatus: 'draft', hasPredictions: true, hasPrize: false, hasWinner: false,
  }), false);
  assert.equal(isDiscardableUnpublishedDraft({
    gameStatus: 'published', hasPredictions: false, hasPrize: false, hasWinner: false,
  }), false);
});
