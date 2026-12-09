import type { SponsorEventKind, SponsorPlacementKey } from '@kickoff/shared';
import { getPool } from '../../db/pool.js';

export interface RecordSponsorEventInput {
  campaignId: string;
  logoId: string;
  predictionGameId: string;
  placement: SponsorPlacementKey;
  slotIndex: number;
  viewerHash: string;
  eventKey: string;
  eventKind: SponsorEventKind;
}

export type RecordSponsorEventResult =
  | { kind: 'created' }
  | { kind: 'replayed' }
  | { kind: 'invalid_context' };

export interface SponsorEventRepository {
  recordEvent(input: RecordSponsorEventInput): Promise<RecordSponsorEventResult>;
}

export class PostgresSponsorEventRepository implements SponsorEventRepository {
  async recordEvent(input: RecordSponsorEventInput): Promise<RecordSponsorEventResult> {
    const contextResult = await getPool().query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1
         FROM sponsor_campaigns campaign
         JOIN sponsor_logos logo
           ON logo.id = $2
          AND logo.sponsor_id = campaign.sponsor_id
         WHERE campaign.id = $1
           AND ($3::sponsor_event_kind <> 'click' OR campaign.destination_url IS NOT NULL)
       ) AS exists`,
      [input.campaignId, input.logoId, input.eventKind],
    );
    if (!contextResult.rows[0]?.exists) return { kind: 'invalid_context' };

    const insertResult = await getPool().query<{ id: string }>(
      `INSERT INTO sponsor_events (
         campaign_id,
         logo_id,
         placement,
         event_kind,
         viewer_hash,
         event_key,
         metadata
       ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [
        input.campaignId,
        input.logoId,
        input.placement,
        input.eventKind,
        input.viewerHash,
        input.eventKey,
        JSON.stringify({
          predictionGameId: input.predictionGameId,
          slotIndex: input.slotIndex,
        }),
      ],
    );
    return insertResult.rows[0] ? { kind: 'created' } : { kind: 'replayed' };
  }
}
