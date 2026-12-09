import type { EncryptedPhoneNumber } from '../participants/phone-identity.js';

export type AdminNotificationType =
  | 'game_published'
  | 'winner_selected'
  | 'banner_ready'
  | 'generation_failed';

export interface NotificationOutboxJob {
  notificationId: string;
  type: AdminNotificationType;
  attempt: number;
  chatId: string;
  bannerType: 'game_promo' | 'winner_announcement' | null;
  bannerUrl: string | null;
  errorMessage: string | null;
  winner: {
    name: string;
    encryptedPhone: EncryptedPhoneNumber;
    gameTitle: string;
    finalScore: string;
    predictedScore: string;
  } | null;
}

export type NotificationWorkerResult =
  | { kind: 'idle' }
  | { kind: 'sent'; notificationId: string }
  | { kind: 'failed'; notificationId: string; errorMessage: string };
