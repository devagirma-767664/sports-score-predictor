import type { SponsorLevel } from '@kickoff/shared';
import type { PoolClient, QueryResultRow } from 'pg';
import { getPool } from '../../db/pool.js';
import type { BannerSponsorBrand } from './banner-spec.js';

interface BannerSponsorRow extends QueryResultRow {
  sponsor_id: string;
  sponsor_name: string;
  level: SponsorLevel;
  logo_url: string;
}

/**
 * Freezes the sponsor line-up for generated artwork at the selected match's kickoff.
 * A campaign can target either the prediction game directly or its competition.
 */
export async function readGameBannerSponsors(
  gameId: string,
  client?: PoolClient,
): Promise<BannerSponsorBrand[]> {
  const queryable = client ?? getPool();
  const result = await queryable.query<BannerSponsorRow>(
    `SELECT sponsor_id, sponsor_name, level, logo_url
     FROM (
       SELECT DISTINCT ON (sponsor.id)
         sponsor.id AS sponsor_id,
         sponsor.name AS sponsor_name,
         campaign.level,
         campaign.priority,
         campaign.created_at,
         logo.processed_url AS logo_url
       FROM prediction_games game
       JOIN matches match ON match.id = game.match_id
       JOIN sponsor_campaign_targets target
         ON target.prediction_game_id = game.id
         OR target.competition_id = match.competition_id
       JOIN sponsor_campaigns campaign ON campaign.id = target.campaign_id
       JOIN sponsors sponsor ON sponsor.id = campaign.sponsor_id AND sponsor.is_active = TRUE
       JOIN LATERAL (
         SELECT processed_url
         FROM sponsor_logos
         WHERE sponsor_id = sponsor.id
           AND processing_status = 'ready'
           AND processed_url IS NOT NULL
         ORDER BY created_at DESC, id DESC
         LIMIT 1
       ) logo ON TRUE
       WHERE game.id = $1
         AND campaign.status = 'active'
         AND campaign.starts_at <= match.kickoff_at
         AND campaign.ends_at > match.kickoff_at
       ORDER BY
         sponsor.id,
         CASE campaign.level WHEN 'title' THEN 3 WHEN 'gold' THEN 2 ELSE 1 END DESC,
         campaign.priority DESC,
         campaign.created_at ASC
     ) selected
     ORDER BY
       CASE level WHEN 'title' THEN 3 WHEN 'gold' THEN 2 ELSE 1 END DESC,
       priority DESC,
       created_at ASC,
       sponsor_id ASC`,
    [gameId],
  );

  return result.rows.map((row) => ({
    sponsorId: row.sponsor_id,
    name: row.sponsor_name,
    level: row.level,
    logoUrl: row.logo_url,
  }));
}
