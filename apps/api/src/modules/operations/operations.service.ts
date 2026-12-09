import { ApiError } from '../../middleware/api-error.js';
import type { OperationsRepository } from './operations.repository.js';
import type { BannerOperationRecord, NotificationOperationRecord } from './operations.types.js';

export interface OperationsServicePort {
  listBanners(input: { status: BannerOperationRecord['status'] | null; limit: number; offset: number }): ReturnType<OperationsRepository['listBanners']>;
  retryBanner(id: string, actorId: string): Promise<void>;
  listNotifications(input: { status: NotificationOperationRecord['status'] | null; limit: number; offset: number }): ReturnType<OperationsRepository['listNotifications']>;
  retryNotification(id: string, actorId: string): Promise<void>;
}

export class OperationsService implements OperationsServicePort {
  constructor(private readonly repository: OperationsRepository) {}
  listBanners(input: { status: BannerOperationRecord['status'] | null; limit: number; offset: number }) {
    return this.repository.listBanners(input);
  }
  listNotifications(input: { status: NotificationOperationRecord['status'] | null; limit: number; offset: number }) {
    return this.repository.listNotifications(input);
  }
  async retryBanner(id: string, actorId: string): Promise<void> {
    const outcome = await this.repository.retryBanner(id, actorId);
    if (outcome === 'not_found') throw new ApiError(404, 'BANNER_NOT_FOUND', 'The banner was not found.');
    if (outcome === 'invalid_state') throw new ApiError(409, 'BANNER_NOT_FAILED', 'Only a failed banner can be retried.');
  }
  async retryNotification(id: string, actorId: string): Promise<void> {
    const outcome = await this.repository.retryNotification(id, actorId);
    if (outcome === 'not_found') throw new ApiError(404, 'NOTIFICATION_NOT_FOUND', 'The notification was not found.');
    if (outcome === 'invalid_state') throw new ApiError(409, 'NOTIFICATION_NOT_FAILED', 'Only a failed notification can be retried.');
  }
}
