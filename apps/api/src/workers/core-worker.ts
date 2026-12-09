import { env, requirePhoneEncryptionKey } from '../config/env.js';
import { createBannerStorage, createSponsorLogoStorage } from '../modules/assets/asset-storage.module.js';
import { SharpBannerRenderer } from '../modules/banners/banner-renderer.js';
import { PostgresBannerWorkerRepository } from '../modules/banners/banner-worker.repository.js';
import { BannerWorker } from '../modules/banners/banner.worker.js';
import {
  createTelegramDelivery,
  TelegramNotificationWorker,
} from '../modules/notifications/notification-outbox.worker.js';
import { PostgresNotificationOutboxRepository } from '../modules/notifications/notification-outbox.repository.js';
import { PostgresTelegramBotSettingsRepository } from '../modules/notifications/telegram-bot-settings.repository.js';
import { createTelegramBotTokenProvider } from '../modules/notifications/telegram-token-provider.js';
import { SharpSponsorLogoImageProcessor } from '../modules/sponsors/sponsor-logo-image-processor.js';
import { PostgresSponsorLogoProcessingRepository } from '../modules/sponsors/sponsor-logo-processing.repository.js';
import { SponsorLogoProcessingWorker } from '../modules/sponsors/sponsor-logo-processing.worker.js';
import type { OneShotWorker } from './worker-loop.js';

const workers: Array<{ name: string; worker: OneShotWorker<{ kind: string }> }> = [
  {
    name: 'banner',
    worker: new BannerWorker(
      new PostgresBannerWorkerRepository(),
      new SharpBannerRenderer(env.BANNER_FONT_FILE),
      createBannerStorage(),
    ),
  },
  {
    name: 'sponsor-logo',
    worker: new SponsorLogoProcessingWorker(
      new PostgresSponsorLogoProcessingRepository(),
      createSponsorLogoStorage(),
      new SharpSponsorLogoImageProcessor(),
    ),
  },
  {
    name: 'telegram',
    worker: new TelegramNotificationWorker(
      new PostgresNotificationOutboxRepository(),
      createTelegramDelivery(createTelegramBotTokenProvider(
        new PostgresTelegramBotSettingsRepository(),
        requirePhoneEncryptionKey,
      )),
      requirePhoneEncryptionKey,
      createBannerStorage(),
    ),
  },
];

let stopping = false;
const stop = () => { stopping = true; };
process.once('SIGINT', stop);
process.once('SIGTERM', stop);

async function run(): Promise<void> {
  console.info('core-worker started.');
  while (!stopping) {
    for (const { name, worker } of workers) {
      try {
        const result = await worker.runOnce();
        if (result.kind !== 'idle') console.info(`${name}: ${result.kind}`);
      } catch (error) {
        console.error(`${name} iteration failed.`, error);
      }
    }
    if (!stopping) await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  console.info('core-worker stopped.');
}

void run();
