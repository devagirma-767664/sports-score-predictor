import type { QueryResultRow } from 'pg';
import { getPool, inTransaction } from '../../db/pool.js';
import type { BannerOperationRecord, NotificationOperationRecord } from './operations.types.js';

interface BannerRow extends QueryResultRow {
  id: string;
  banner_type: BannerOperationRecord['type'];
  prediction_game_id: string;
  prize_winner_id: string | null;
  status: BannerOperationRecord['status'];
  public_url: string | null;
  processing_attempts: number;
  error_message: string | null;
  created_at: Date;
  updated_at: Date;
}
interface NotificationRow extends QueryResultRow {
  id: string;
  staff_display_name: string;
  notification_type: NotificationOperationRecord['type'];
  banner_id: string | null;
  status: NotificationOperationRecord['status'];
  attempts: number;
  next_attempt_at: Date;
  sent_at: Date | null;
  error_message: string | null;
  created_at: Date;
}

export interface OperationsRepository {
  listBanners(input: { status: BannerOperationRecord['status'] | null; limit: number; offset: number }): Promise<{ items: BannerOperationRecord[]; total: number }>;
  retryBanner(bannerId: string, actorId: string): Promise<'retried' | 'not_found' | 'invalid_state'>;
  listNotifications(input: { status: NotificationOperationRecord['status'] | null; limit: number; offset: number }): Promise<{ items: NotificationOperationRecord[]; total: number }>;
  retryNotification(notificationId: string, actorId: string): Promise<'retried' | 'not_found' | 'invalid_state'>;
}

export function mapBannerOperation(row: BannerRow): BannerOperationRecord {
  return {
    id: row.id,
    type: row.banner_type,
    predictionGameId: row.prediction_game_id,
    prizeWinnerId: row.prize_winner_id,
    status: row.status,
    publicUrl: row.public_url,
    processingAttempts: row.processing_attempts,
    errorMessage: row.error_message,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export function mapNotificationOperation(row: NotificationRow): NotificationOperationRecord {
  return {
    id: row.id,
    staffDisplayName: row.staff_display_name,
    type: row.notification_type,
    bannerId: row.banner_id,
    status: row.status,
    attempts: row.attempts,
    nextAttemptAt: row.next_attempt_at.toISOString(),
    sentAt: row.sent_at?.toISOString() ?? null,
    errorMessage: row.error_message,
    createdAt: row.created_at.toISOString(),
  };
}

export class PostgresOperationsRepository implements OperationsRepository {
  async listBanners(input: { status: BannerOperationRecord['status'] | null; limit: number; offset: number }) {
    const values: unknown[] = input.status ? [input.status] : [];
    const where = input.status ? 'WHERE status = $1' : '';
    const paged = [...values, input.limit, input.offset];
    const [rows, count] = await Promise.all([
      getPool().query<BannerRow>(
        `SELECT id, banner_type, prediction_game_id, prize_winner_id, status, public_url,
                processing_attempts, error_message, created_at, updated_at
         FROM generated_banners ${where}
         ORDER BY created_at DESC, id DESC
         LIMIT $${paged.length - 1} OFFSET $${paged.length}`,
        paged,
      ),
      getPool().query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM generated_banners ${where}`, values),
    ]);
    return { items: rows.rows.map(mapBannerOperation), total: Number(count.rows[0]?.count ?? 0) };
  }

  retryBanner(bannerId: string, actorId: string): Promise<'retried' | 'not_found' | 'invalid_state'> {
    return inTransaction(async (client) => {
      const result = await client.query<{ id: string }>(
        `UPDATE generated_banners
         SET status = 'queued', processing_started_at = NULL, error_message = NULL
         WHERE id = $1 AND status = 'failed'
         RETURNING id`,
        [bannerId],
      );
      if (!result.rows[0]) {
        const exists = await client.query<{ exists: boolean }>('SELECT EXISTS (SELECT 1 FROM generated_banners WHERE id = $1) AS exists', [bannerId]);
        return exists.rows[0]?.exists ? 'invalid_state' : 'not_found';
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, after_state)
         VALUES ($1, 'banner.retry_requested', 'generated_banner', $2, '{"status":"queued"}'::jsonb)`,
        [actorId, bannerId],
      );
      return 'retried';
    });
  }

  async listNotifications(input: { status: NotificationOperationRecord['status'] | null; limit: number; offset: number }) {
    const values: unknown[] = input.status ? [input.status] : [];
    const where = input.status ? 'WHERE notification.status = $1' : '';
    const paged = [...values, input.limit, input.offset];
    const [rows, count] = await Promise.all([
      getPool().query<NotificationRow>(
        `SELECT notification.id, staff.display_name AS staff_display_name,
                notification.notification_type, notification.banner_id, notification.status,
                notification.attempts, notification.next_attempt_at, notification.sent_at,
                notification.error_message, notification.created_at
         FROM admin_notifications notification
         JOIN staff_users staff ON staff.id = notification.staff_user_id
         ${where}
         ORDER BY notification.created_at DESC, notification.id DESC
         LIMIT $${paged.length - 1} OFFSET $${paged.length}`,
        paged,
      ),
      getPool().query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM admin_notifications notification ${where}`, values),
    ]);
    return { items: rows.rows.map(mapNotificationOperation), total: Number(count.rows[0]?.count ?? 0) };
  }

  retryNotification(notificationId: string, actorId: string): Promise<'retried' | 'not_found' | 'invalid_state'> {
    return inTransaction(async (client) => {
      const result = await client.query<{ id: string }>(
        `UPDATE admin_notifications
         SET status = 'pending', attempts = 0, processing_started_at = NULL,
             next_attempt_at = clock_timestamp(), error_message = NULL
         WHERE id = $1 AND status = 'failed'
         RETURNING id`,
        [notificationId],
      );
      if (!result.rows[0]) {
        const exists = await client.query<{ exists: boolean }>('SELECT EXISTS (SELECT 1 FROM admin_notifications WHERE id = $1) AS exists', [notificationId]);
        return exists.rows[0]?.exists ? 'invalid_state' : 'not_found';
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, after_state)
         VALUES ($1, 'notification.retry_requested', 'admin_notification', $2, '{"status":"pending"}'::jsonb)`,
        [actorId, notificationId],
      );
      return 'retried';
    });
  }
}
