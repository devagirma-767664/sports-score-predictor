import assert from 'node:assert/strict';
import test from 'node:test';
import { mapPrizeRow, mapWinnerRow } from './prize.repository.js';

test('maps prize and private winner rows without exposing raw encrypted fields', () => {
  const prize = mapPrizeRow({
    id: 'prize-1', prediction_game_id: 'game-1', sponsor_id: null,
    title: 'Prize', title_am: 'ሽልማት', description: 'Description', status: 'active',
    eligibility_rules: { kind: 'exact_score' },
    created_at: new Date('2026-10-16T10:00:00.000Z'),
    updated_at: new Date('2026-10-16T11:00:00.000Z'),
  });
  const winner = mapWinnerRow({
    id: 'winner-1', prize_id: 'prize-1', participant_id: 'participant-1', prediction_id: 'prediction-1',
    display_name: 'Test Winner', phone_ciphertext: Buffer.from('cipher'), phone_iv: Buffer.alloc(12),
    phone_auth_tag: Buffer.alloc(16), predicted_home_score: 1, predicted_away_score: 0,
    prediction_submitted_at: new Date('2026-10-16T11:58:00.000Z'),
    status: 'selected', selected_at: new Date('2026-10-16T12:00:00.000Z'), contacted_at: null,
    contact_notes: null, announced_at: null, banner_id: 'banner-1',
  });
  assert.equal(prize.titleAm, 'ሽልማት');
  assert.equal(winner.encryptedPhone.ciphertext.toString(), 'cipher');
  assert.equal(winner.bannerId, 'banner-1');
});
