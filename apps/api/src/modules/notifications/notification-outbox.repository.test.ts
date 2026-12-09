import assert from 'node:assert/strict';
import test from 'node:test';
import { mapNotificationJobRow } from './notification-outbox.repository.js';

test('maps outbox winner context without decrypting the phone number', () => {
  const job = mapNotificationJobRow({
    notification_id: 'notification-1', notification_type: 'winner_selected', attempts: 1,
    telegram_chat_id: '123', banner_type: null, public_url: null, notification_error: null,
    winner_name: 'Winner', phone_ciphertext: Buffer.from('cipher'), phone_iv: Buffer.alloc(12),
    phone_auth_tag: Buffer.alloc(16), game_title: 'ጨዋታ', official_home_score: 2,
    official_away_score: 1, predicted_home_score: 2, predicted_away_score: 1,
  });
  assert.equal(job.winner?.finalScore, '2 - 1');
  assert.equal(job.winner?.encryptedPhone.ciphertext.toString(), 'cipher');
});
