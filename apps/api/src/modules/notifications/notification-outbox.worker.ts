import { decodePhoneEncryptionKey, decryptPhoneNumber } from '../participants/phone-identity.js';
import type { NotificationOutboxRepository } from './notification-outbox.repository.js';
import type { NotificationOutboxJob, NotificationWorkerResult } from './notification-outbox.types.js';
import {
  buildGameBannerTelegramCaption,
  buildNoWinnerBannerTelegramCaption,
  buildWinnerAdminMessage,
  buildWinnerBannerTelegramCaption,
  sendTelegramPhotoBytes,
  sendTelegramText,
} from './telegram-client.js';

const maximumTelegramBannerBytes = 10 * 1_024 * 1_024;

export interface TelegramBannerAssetReader {
  readAsset(assetUrl: string, maximumBytes: number): Promise<Buffer>;
}

export interface TelegramPhotoAsset {
  body: Buffer;
  contentType: 'image/png';
  filename: string;
}

export interface TelegramDeliveryPort {
  sendText(chatId: string, text: string): Promise<void>;
  sendPhoto(chatId: string, photo: TelegramPhotoAsset, caption: string): Promise<void>;
}

export class TelegramNotificationWorker {
  constructor(
    private readonly repository: NotificationOutboxRepository,
    private readonly delivery: TelegramDeliveryPort,
    private readonly phoneEncryptionKey: () => string,
    private readonly bannerAssets: TelegramBannerAssetReader,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async runOnce(): Promise<NotificationWorkerResult> {
    const job = await this.repository.claimNext();
    if (!job) return { kind: 'idle' };
    try {
      await this.deliver(job);
      if (!await this.repository.markSent(job.notificationId, this.now())) {
        throw new Error('The claimed notification changed before completion.');
      }
      return { kind: 'sent', notificationId: job.notificationId };
    } catch {
      const errorMessage = 'Telegram delivery failed. The outbox will retry automatically.';
      const delaySeconds = Math.min(3_600, 30 * (2 ** Math.max(0, job.attempt - 1)));
      const nextAttemptAt = new Date(this.now().getTime() + (delaySeconds * 1_000));
      if (!await this.repository.markFailed(job.notificationId, errorMessage, nextAttemptAt)) {
        throw new Error('The failed notification could not be returned to the outbox.');
      }
      return { kind: 'failed', notificationId: job.notificationId, errorMessage };
    }
  }

  private async deliver(job: NotificationOutboxJob): Promise<void> {
    if (job.type === 'winner_selected') {
      if (!job.winner) throw new Error('Winner notification context is missing.');
      const phoneNumber = decryptPhoneNumber(
        job.winner.encryptedPhone,
        decodePhoneEncryptionKey(this.phoneEncryptionKey()),
      );
      await this.delivery.sendText(job.chatId, buildWinnerAdminMessage({
        winnerName: job.winner.name,
        phoneNumber,
        gameTitle: job.winner.gameTitle,
        finalScore: job.winner.finalScore,
        predictedScore: job.winner.predictedScore,
      }));
      return;
    }
    if (job.type === 'banner_ready') {
      if (!job.bannerUrl || !job.bannerType) throw new Error('Ready banner context is missing.');
      const caption = job.bannerType === 'winner_announcement'
        ? job.winner
          ? buildWinnerBannerTelegramCaption(job.winner.name)
          : buildNoWinnerBannerTelegramCaption()
        : buildGameBannerTelegramCaption();
      const body = await this.bannerAssets.readAsset(job.bannerUrl, maximumTelegramBannerBytes);
      await this.delivery.sendPhoto(job.chatId, {
        body,
        contentType: 'image/png',
        filename: job.bannerType === 'winner_announcement'
          ? 'all-sport-winner-announcement.png'
          : 'all-sport-score-challenge.png',
      }, caption);
      return;
    }
    if (job.type === 'generation_failed') {
      await this.delivery.sendText(
        job.chatId,
        'የባነር ዝግጅት አልተሳካም።\nእባክዎ የሥርዓቱን ሁኔታ ይመልከቱና እንደገና ይሞክሩ።',
      );
      return;
    }
    await this.delivery.sendText(job.chatId, 'የጨዋታው ማስታወቂያ ለመዘጋጀት ተልኳል።');
  }
}

export function createTelegramDelivery(
  botToken: string | (() => Promise<string>),
): TelegramDeliveryPort {
  const getToken = typeof botToken === 'string' ? async () => botToken : botToken;
  return {
    sendText: async (chatId, text) => sendTelegramText(
      await getToken(),
      { chatId, text },
    ),
    sendPhoto: async (chatId, photo, caption) => sendTelegramPhotoBytes(
      await getToken(),
      { chatId, ...photo, caption },
    ),
  };
}
