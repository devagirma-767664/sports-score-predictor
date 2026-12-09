import type { QueryResultRow } from 'pg';
import { inTransaction } from '../../db/pool.js';
import type {
  ProcessedSponsorLogoMaster,
  SponsorLogoProcessingJob,
} from './sponsor-logo-processing.types.js';

interface SponsorLogoJobRow extends QueryResultRow {
  id: string;
  sponsor_id: string;
  original_url: string;
  mime_type: SponsorLogoProcessingJob['declaredMimeType'];
  source_size_bytes: number;
  processing_attempts: number;
}

export interface SponsorLogoProcessingRepository {
  claimNext(): Promise<SponsorLogoProcessingJob | null>;
  markReady(logoId: string, master: ProcessedSponsorLogoMaster): Promise<boolean>;
  markFailed(logoId: string, errorMessage: string): Promise<boolean>;
}

export function mapSponsorLogoJobRow(row: SponsorLogoJobRow): SponsorLogoProcessingJob {
  return {
    logoId: row.id,
    sponsorId: row.sponsor_id,
    originalUrl: row.original_url,
    declaredMimeType: row.mime_type,
    expectedSizeBytes: row.source_size_bytes,
    processingAttempt: row.processing_attempts,
  };
}

export class PostgresSponsorLogoProcessingRepository implements SponsorLogoProcessingRepository {
  claimNext(): Promise<SponsorLogoProcessingJob | null> {
    return inTransaction(async (client) => {
      const claimResult = await client.query<SponsorLogoJobRow>(
        `WITH next_logo AS (
           SELECT id
           FROM sponsor_logos
           WHERE processing_status = 'pending'
              OR (
                processing_status = 'processing'
                AND processing_started_at < clock_timestamp() - INTERVAL '15 minutes'
              )
           ORDER BY
             CASE processing_status WHEN 'pending' THEN 0 ELSE 1 END,
             created_at ASC,
             id ASC
           FOR UPDATE SKIP LOCKED
           LIMIT 1
         )
         UPDATE sponsor_logos logo
         SET processing_status = 'processing',
             processing_started_at = clock_timestamp(),
             processing_attempts = processing_attempts + 1,
             error_message = NULL
         FROM next_logo
         WHERE logo.id = next_logo.id
         RETURNING
           logo.id,
           logo.sponsor_id,
           logo.original_url,
           logo.mime_type,
           logo.source_size_bytes,
           logo.processing_attempts`,
      );
      const row = claimResult.rows[0];
      if (!row) return null;
      const job = mapSponsorLogoJobRow(row);
      await client.query(
        `INSERT INTO audit_logs (action, entity_type, entity_id, after_state)
         VALUES ('sponsor_logo.processing_started', 'sponsor_logo', $1, $2::jsonb)`,
        [job.logoId, JSON.stringify({
          processingStatus: 'processing',
          processingAttempt: job.processingAttempt,
        })],
      );
      return job;
    });
  }

  markReady(logoId: string, master: ProcessedSponsorLogoMaster): Promise<boolean> {
    return inTransaction(async (client) => {
      const updateResult = await client.query<{ id: string }>(
        `UPDATE sponsor_logos
         SET processing_status = 'ready',
             processing_started_at = NULL,
             processed_storage_key = $2,
             processed_url = $3,
             width_px = $4,
             height_px = $5,
             error_message = NULL
         WHERE id = $1
           AND processing_status = 'processing'
         RETURNING id`,
        [logoId, master.storageKey, master.publicUrl, master.widthPx, master.heightPx],
      );
      if (!updateResult.rows[0]) return false;
      await client.query(
        `INSERT INTO audit_logs (action, entity_type, entity_id, after_state)
         VALUES ('sponsor_logo.ready', 'sponsor_logo', $1, $2::jsonb)`,
        [logoId, JSON.stringify({
          processingStatus: 'ready',
          processedStorageKey: master.storageKey,
          processedUrl: master.publicUrl,
          widthPx: master.widthPx,
          heightPx: master.heightPx,
        })],
      );
      return true;
    });
  }

  markFailed(logoId: string, errorMessage: string): Promise<boolean> {
    return inTransaction(async (client) => {
      const updateResult = await client.query<{ id: string }>(
        `UPDATE sponsor_logos
         SET processing_status = 'failed',
             processing_started_at = NULL,
             processed_storage_key = NULL,
             processed_url = NULL,
             width_px = NULL,
             height_px = NULL,
             error_message = $2
         WHERE id = $1
           AND processing_status = 'processing'
         RETURNING id`,
        [logoId, errorMessage],
      );
      if (!updateResult.rows[0]) return false;
      await client.query(
        `INSERT INTO audit_logs (action, entity_type, entity_id, after_state)
         VALUES ('sponsor_logo.failed', 'sponsor_logo', $1, $2::jsonb)`,
        [logoId, JSON.stringify({ processingStatus: 'failed', errorMessage })],
      );
      return true;
    });
  }
}
