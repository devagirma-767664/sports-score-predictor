export interface BannerOperationRecord {
  id: string;
  type: 'game_promo' | 'winner_announcement';
  predictionGameId: string;
  prizeWinnerId: string | null;
  status: 'queued' | 'generating' | 'ready' | 'failed';
  publicUrl: string | null;
  processingAttempts: number;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationOperationRecord {
  id: string;
  staffDisplayName: string;
  type: 'game_published' | 'winner_selected' | 'banner_ready' | 'generation_failed';
  bannerId: string | null;
  status: 'pending' | 'sent' | 'failed';
  attempts: number;
  nextAttemptAt: string;
  sentAt: string | null;
  errorMessage: string | null;
  createdAt: string;
}
