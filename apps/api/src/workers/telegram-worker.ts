import {
  requirePhoneEncryptionKey,
} from '../config/env.js';
import { PostgresNotificationOutboxRepository } from '../modules/notifications/notification-outbox.repository.js';
import {
  createTelegramDelivery,
  TelegramNotificationWorker,
} from '../modules/notifications/notification-outbox.worker.js';
import { createBannerStorage } from '../modules/assets/asset-storage.module.js';
import { PostgresTelegramBotSettingsRepository } from '../modules/notifications/telegram-bot-settings.repository.js';
import { createTelegramBotTokenProvider } from '../modules/notifications/telegram-token-provider.js';
import { runWorkerLoop } from './worker-loop.js';

const worker = new TelegramNotificationWorker(
  new PostgresNotificationOutboxRepository(),
  createTelegramDelivery(createTelegramBotTokenProvider(
    new PostgresTelegramBotSettingsRepository(),
    requirePhoneEncryptionKey,
  )),
  requirePhoneEncryptionKey,
  createBannerStorage(),
);

void runWorkerLoop('telegram-worker', worker);
