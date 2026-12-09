import type { QueryResultRow } from 'pg';
import { getPool } from '../../db/pool.js';
import type {
  PublicSponsorGameContext,
  SponsorPlacementCandidate,
  SponsorPlacementCandidateRow,
} from './public-sponsor-placement.types.js';

interface PublicGameContextRow extends QueryResultRow {
  prediction_game_id: string;
  competition_id: string;
  database_now: Date;
}

export interface PublicSponsorPlacementData {
  context: PublicSponsorGameContext;
  candidates: SponsorPlacementCandidate[];
  impressionsTodayByCampaign: ReadonlyMap<string, number>;
}

export interface PublicSponsorPlacementRepository {
  findPlacementData(gameId: string, viewerHash: string): Promise<PublicSponsorPlacementData | null>;
}

export function mapSponsorPlacementCandidateRow(
  row: SponsorPlacementCandidateRow,
): SponsorPlacementCandidate {
  return {
    id: row.id,
    sponsorId: row.sponsor_id,
    sponsorName: row.sponsor_name,
    sponsorDescription: row.sponsor_description,
    level: row.level,
    placement: row.placement,
    logoReady: true,
    logoId: row.logo_id,
    logoUrl: row.logo_url,
    status: row.status,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    priority: row.priority,
    rotationWeight: row.rotation_weight,
    frequencyCapPerDay: row.frequency_cap_per_day,
    destinationUrl: row.destination_url,
    creativeUrl: row.creative_url,
    targetGameIds: row.target_game_ids,
    targetCompetitionIds: row.target_competition_ids,
  };
}

export class PostgresPublicSponsorPlacementRepository implements PublicSponsorPlacementRepository {
  async findPlacementData(gameId: string, viewerHash: string): Promise<PublicSponsorPlacementData | null> {
    const gameResult = await getPool().query<PublicGameContextRow>(
      `SELECT
         game.id AS prediction_game_id,
         match.competition_id,
         clock_timestamp() AS database_now
       FROM prediction_games game
       JOIN matches match ON match.id = game.match_id
       WHERE game.id = $1
         AND game.status IN ('published', 'locked', 'completed')
       LIMIT 1`,
      [gameId],
    );
    const game = gameResult.rows[0];
    if (!game) return null;

    const candidateResult = await getPool().query<SponsorPlacementCandidateRow & QueryResultRow>(
      `SELECT
         campaign.id,
         campaign.sponsor_id,
         sponsor.name AS sponsor_name,
         sponsor.short_description AS sponsor_description,
         campaign.level,
         campaign.placement,
         campaign.status,
         campaign.starts_at,
         campaign.ends_at,
         campaign.priority,
         campaign.rotation_weight,
         campaign.frequency_cap_per_day,
         campaign.destination_url,
         logo.id AS logo_id,
         logo.processed_url AS logo_url,
         creative.public_url AS creative_url,
         ARRAY_REMOVE(ARRAY_AGG(DISTINCT target.prediction_game_id), NULL) AS target_game_ids,
         ARRAY_REMOVE(ARRAY_AGG(DISTINCT target.competition_id), NULL) AS target_competition_ids,
         views.impressions_today
       FROM sponsor_campaigns campaign
       JOIN sponsors sponsor ON sponsor.id = campaign.sponsor_id
       JOIN sponsor_campaign_targets target ON target.campaign_id = campaign.id
       JOIN LATERAL (
         SELECT id, processed_url
         FROM sponsor_logos
         WHERE sponsor_id = sponsor.id
           AND processing_status = 'ready'
           AND processed_url IS NOT NULL
         ORDER BY created_at DESC, id DESC
         LIMIT 1
       ) logo ON TRUE
       LEFT JOIN sponsor_campaign_creatives creative ON creative.campaign_id = campaign.id
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::text AS impressions_today
         FROM sponsor_events event
         WHERE event.campaign_id = campaign.id
           AND event.viewer_hash = $3
           AND event.event_kind = 'impression'
           AND event.occurred_at >= date_trunc('day', clock_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
       ) views ON TRUE
       WHERE sponsor.is_active = TRUE
         AND campaign.status = 'active'
         AND campaign.starts_at <= clock_timestamp()
         AND clock_timestamp() < campaign.ends_at
         AND (target.prediction_game_id = $1 OR target.competition_id = $2)
       GROUP BY
         campaign.id,
         sponsor.id,
         logo.id,
         logo.processed_url,
         creative.public_url,
         views.impressions_today
       ORDER BY campaign.id ASC`,
      [game.prediction_game_id, game.competition_id, viewerHash],
    );

    const impressionsTodayByCampaign = new Map<string, number>();
    for (const row of candidateResult.rows) {
      impressionsTodayByCampaign.set(row.id, Number(row.impressions_today));
    }

    return {
      context: {
        predictionGameId: game.prediction_game_id,
        competitionId: game.competition_id,
        databaseNow: game.database_now,
      },
      candidates: candidateResult.rows.map(mapSponsorPlacementCandidateRow),
      impressionsTodayByCampaign,
    };
  }
}
