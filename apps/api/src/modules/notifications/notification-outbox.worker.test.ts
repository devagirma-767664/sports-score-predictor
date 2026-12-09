import assert from 'node:assert/strict';
import test from 'node:test';
import { encryptPhoneNumber } from '../participants/phone-identity.js';
import type { NotificationOutboxRepository } from './notification-outbox.repository.js';
import type { NotificationOutboxJob } from './notification-outbox.types.js';
import { TelegramNotificationWorker, type TelegramDeliveryPort } from './notification-outbox.worker.js';

const key = Buffer.alloc(32, 4);
const winnerJob: NotificationOutboxJob = {
  notificationId: 'notification-1',
  type: 'winner_selected',
  attempt: 1,
  chatId: '12345',
  bannerType: 'winner_announcement',
  bannerUrl: null,
  errorMessage: null,
  winner: {
    name: 'Abebe Kebede',
    encryptedPhone: encryptPhoneNumber('+251911234567', key),
    gameTitle: 'የጨዋታ ቀን',
    finalScore: '2 - 1',
    predictedScore: '2 - 1',
  },
};
const winnerBannerJob: NotificationOutboxJob = {
  ...winnerJob,
  notificationId: 'notification-2',
  type: 'banner_ready',
  bannerUrl: 'https://assets.example.com/winner-banner.png',
};

class FakeRepository implements NotificationOutboxRepository {
  job: NotificationOutboxJob | null = winnerJob;
  sent = false;
  failure: { message: string; next: Date } | null = null;
  async claimNext() { return this.job; }
  async markSent() { this.sent = true; return true; }
  async markFailed(_id: string, message: string, next: Date) {
    this.failure = { message, next }; return true;
  }
}

const bannerAssets = {
  readAsset: async (assetUrl: string) => Buffer.from(`banner:${assetUrl}`),
};

test('decrypts winner phone only inside the Telegram worker and sends reviewed Amharic labels', async () => {
  const repository = new FakeRepository();
  let message = '';
  const delivery: TelegramDeliveryPort = {
    sendText: async (_chatId, text) => { message = text; },
    sendPhoto: async () => {},
  };
  const worker = new TelegramNotificationWorker(
    repository,
    delivery,
    () => key.toString('base64'),
    bannerAssets,
    () => new Date('2026-10-16T17:00:00.000Z'),
  );
  const result = await worker.runOnce();
  assert.equal(result.kind, 'sent');
  assert.match(message, /አሸናፊ ተመርጧል/u);
  assert.match(message, /\+251911234567/u);
  assert.equal(repository.sent, true);
});

test('delivers the public winner banner and private phone details as separate Telegram messages', async () => {
  const repository = new FakeRepository();
  const photos: Array<{ body: Buffer; caption: string; filename: string }> = [];
  const messages: string[] = [];
  const delivery: TelegramDeliveryPort = {
    sendText: async (_chatId, text) => { messages.push(text); },
    sendPhoto: async (_chatId, photo, caption) => { photos.push({ ...photo, caption }); },
  };
  const worker = new TelegramNotificationWorker(repository, delivery, () => key.toString('base64'), bannerAssets);

  repository.job = winnerBannerJob;
  assert.equal((await worker.runOnce()).kind, 'sent');
  repository.job = winnerJob;
  assert.equal((await worker.runOnce()).kind, 'sent');

  assert.equal(photos.length, 1);
  assert.equal(photos[0]?.body.toString(), `banner:${winnerBannerJob.bannerUrl}`);
  assert.equal(photos[0]?.filename, 'all-sport-winner-announcement.png');
  assert.doesNotMatch(photos[0]?.caption ?? '', /\+251911234567/u);
  assert.equal(messages.length, 1);
  assert.match(messages[0]!, /Abebe Kebede/u);
  assert.match(messages[0]!, /\+251911234567/u);
});

test('delivers a no-winner announcement as a photo without private contact data', async () => {
  const repository = new FakeRepository();
  repository.job = { ...winnerBannerJob, notificationId: 'notification-3', winner: null };
  let caption = '';
  const delivery: TelegramDeliveryPort = {
    sendText: async () => { throw new Error('No text message is expected.'); },
    sendPhoto: async (_chatId, _photo, value) => { caption = value; },
  };
  const worker = new TelegramNotificationWorker(repository, delivery, () => key.toString('base64'), bannerAssets);
  assert.equal((await worker.runOnce()).kind, 'sent');
  assert.match(caption, /ትክክለኛ ገማች አልተገኘም/u);
  assert.doesNotMatch(caption, /Abebe Kebede/u);
});

test('returns failed delivery to the outbox with exponential backoff', async () => {
  const repository = new FakeRepository();
  repository.job = { ...winnerJob, attempt: 3 };
  const delivery: TelegramDeliveryPort = {
    sendText: async () => { throw new Error('network'); },
    sendPhoto: async () => {},
  };
  const now = new Date('2026-10-16T17:00:00.000Z');
  const worker = new TelegramNotificationWorker(repository, delivery, () => key.toString('base64'), bannerAssets, () => now);
  const result = await worker.runOnce();
  assert.equal(result.kind, 'failed');
  assert.equal(repository.failure?.next.toISOString(), '2026-10-16T17:02:00.000Z');
});
