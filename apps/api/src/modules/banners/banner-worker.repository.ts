import type { QueryResultRow } from 'pg';
import { inTransaction } from '../../db/pool.js';
import type { BannerRenderSpec } from './banner-spec.js';
import type { BannerRenderJob } from './banner-worker.types.js';

interface BannerJobRow extends QueryResultRow {
  id: string;
  prediction_game_id: string;
  prize_winner_id: string | null;
  processing_attempts: number;
  render_payload: BannerRenderSpec;
}

export interface BannerWorkerRepository {
  claimNext(): Promise<BannerRenderJob | null>;
  markReady(bannerId: string, storageKey: string, publicUrl: string): Promise<boolean>;
  markFailed(bannerId: string, errorMessage: string): Promise<boolean>;
}

export function mapBannerJobRow(row: BannerJobRow): BannerRenderJob {
  return {
    bannerId: row.id,
    predictionGameId: row.prediction_game_id,
    prizeWinnerId: row.prize_winner_id,
    processingAttempt: row.processing_attempts,
    spec: row.render_payload,
  };
}

export class PostgresBannerWorkerRepository implements BannerWorkerRepository {
  claimNext(): Promise<BannerRenderJob | null> {
    return inTransaction(async (client) => {
      const result = await client.query<BannerJobRow>(
        `WITH next_banner AS (
           SELECT id
           FROM generated_banners
           WHERE banner_type = 'winner_announcement'
             AND (
               status = 'queued'
               OR (
                status = 'generating'
                AND processing_started_at < clock_timestamp() - INTERVAL '15 minutes'
               )
              )
           ORDER BY
             CASE status WHEN 'queued' THEN 0 ELSE 1 END,
             created_at ASC,
             id ASC
           FOR UPDATE SKIP LOCKED
           LIMIT 1
         )
         UPDATE generated_banners banner
         SET status = 'generating',
             processing_started_at = clock_timestamp(),
             processing_attempts = processing_attempts + 1,
             error_message = NULL
         FROM next_banner
         WHERE banner.id = next_banner.id
         RETURNING banner.id, banner.prediction_game_id, banner.prize_winner_id,
                   banner.processing_attempts, banner.render_payload`,
      );
      const row = result.rows[0];
      if (!row) return null;
      const job = mapBannerJobRow(row);
      await client.query(
        `INSERT INTO audit_logs (action, entity_type, entity_id, after_state)
         VALUES ('banner.generation_started', 'generated_banner', $1, $2::jsonb)`,
        [job.bannerId, JSON.stringify({ processingAttempt: job.processingAttempt })],
      );
      return job;
    });
  }

  markReady(bannerId: string, storageKey: string, publicUrl: string): Promise<boolean> {
    return inTransaction(async (client) => {
      const result = await client.query<{ id: string }>(
        `UPDATE generated_banners
         SET status = 'ready', processing_started_at = NULL, storage_key = $2,
             public_url = $3, error_message = NULL
         WHERE id = $1 AND status = 'generating'
         RETURNING id`,
        [bannerId, storageKey, publicUrl],
      );
      const row = result.rows[0];
      if (!row) return false;
      await client.query(
        `INSERT INTO audit_logs (action, entity_type, entity_id, after_state)
         VALUES ('banner.ready', 'generated_banner', $1, $2::jsonb)`,
        [bannerId, JSON.stringify({ storageKey, publicUrl })],
      );
      return true;
    });
  }

  markFailed(bannerId: string, errorMessage: string): Promise<boolean> {
    return inTransaction(async (client) => {
      const result = await client.query<{ id: string; prize_winner_id: string | null }>(
        `UPDATE generated_banners
         SET status = 'failed', processing_started_at = NULL, error_message = $2
         WHERE id = $1 AND status = 'generating'
         RETURNING id, prize_winner_id`,
        [bannerId, errorMessage],
      );
      const row = result.rows[0];
      if (!row) return false;
      if (row.prize_winner_id !== null) {
        await client.query(
          `INSERT INTO admin_notifications (
             staff_user_id, notification_type, banner_id, payload
           )
           SELECT id, 'generation_failed', $1, $2::jsonb
           FROM staff_users
           WHERE status = 'active' AND telegram_enabled = TRUE AND telegram_chat_id IS NOT NULL`,
          [bannerId, JSON.stringify({ winnerId: row.prize_winner_id, errorMessage })],
        );
      }
      await client.query(
        `INSERT INTO audit_logs (action, entity_type, entity_id, after_state)
         VALUES ('banner.failed', 'generated_banner', $1, $2::jsonb)`,
        [bannerId, JSON.stringify({ errorMessage })],
      );
      return true;
    });
  }
}
