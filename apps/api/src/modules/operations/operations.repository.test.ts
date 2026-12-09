import assert from 'node:assert/strict';
import test from 'node:test';
import { mapBannerOperation, mapNotificationOperation } from './operations.repository.js';

test('maps operational banner and notification status without payload or private phone data', () => {
  const banner = mapBannerOperation({
    id: 'banner-1', banner_type: 'winner_announcement', prediction_game_id: 'game-1',
    prize_winner_id: 'winner-1', status: 'failed', public_url: null,
    processing_attempts: 2, error_message: 'Safe error',
    created_at: new Date('2026-10-16T10:00:00.000Z'),
    updated_at: new Date('2026-10-16T11:00:00.000Z'),
  });
  const notification = mapNotificationOperation({
    id: 'notification-1', staff_display_name: 'Admin', notification_type: 'banner_ready',
    banner_id: 'banner-1', status: 'pending', attempts: 1,
    next_attempt_at: new Date('2026-10-16T11:00:00.000Z'), sent_at: null,
    error_message: null, created_at: new Date('2026-10-16T10:00:00.000Z'),
  });
  assert.equal(banner.processingAttempts, 2);
  assert.equal(notification.staffDisplayName, 'Admin');
  assert.equal('payload' in notification, false);
});
