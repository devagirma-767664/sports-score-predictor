import type { BannerOperationRecord, NotificationOperationRecord, TelegramSettingsRecord } from './admin.api';

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

export const previewTelegramSettings: TelegramSettingsRecord = {
  chatId: '-1002048604144',
  username: 'allsport_admin',
  enabled: true,
  botConfigured: true,
  botUsername: 'AllSportScoreBot',
};

export const previewBannerOperations: BannerOperationRecord[] = [
  {
    id: '61000000-0000-4000-8000-000000000001', type: 'winner_announcement',
    predictionGameId: '30000000-0000-4000-8000-000000000003', prizeWinnerId: '52000000-0000-4000-8000-000000000001',
    status: 'ready', publicUrl: '/assets/preview-winner-banner.png', processingAttempts: 1,
    errorMessage: null, createdAt: ago(95), updatedAt: ago(88),
  },
];

export const previewNotificationOperations: NotificationOperationRecord[] = [
  {
    id: '62000000-0000-4000-8000-000000000001', staffDisplayName: 'All Sport Admin',
    type: 'banner_ready', bannerId: previewBannerOperations[0]!.id, status: 'sent', attempts: 1,
    nextAttemptAt: ago(86), sentAt: ago(86), errorMessage: null, createdAt: ago(88),
  },
  {
    id: '62000000-0000-4000-8000-000000000002', staffDisplayName: 'All Sport Admin',
    type: 'winner_selected', bannerId: previewBannerOperations[0]!.id, status: 'sent', attempts: 1,
    nextAttemptAt: ago(94), sentAt: ago(94), errorMessage: null, createdAt: ago(95),
  },
];
