import type {
  SponsorCampaignReportRow,
  SponsorLevel,
  SponsorPlacementKey,
  SponsorPlacementReportRow,
  SponsorReport,
  SponsorReportTotals,
} from '@kickoff/shared';
import type { PoolClient, QueryResultRow } from 'pg';
import { inTransaction } from '../../db/pool.js';
import type { SponsorMetricCounts, SponsorReportQuery } from './sponsor-report.types.js';

interface MetricCountRow extends QueryResultRow {
  impressions: string;
  clicks: string;
  unique_viewers: string;
}

interface CampaignMetricRow extends MetricCountRow {
  campaign_id: string;
  campaign_name: string;
  sponsor_id: string;
  sponsor_name: string;
  level: SponsorLevel;
}

interface PlacementMetricRow extends MetricCountRow {
  placement: SponsorPlacementKey;
}

export interface SponsorReportRepository {
  getReport(query: SponsorReportQuery): Promise<SponsorReport>;
}

function buildReportFilters(query: SponsorReportQuery): { clause: string; values: unknown[] } {
  const filters = ['event.occurred_at >= $1', 'event.occurred_at < $2'];
  const values: unknown[] = [query.from, query.to];
  if (query.sponsorId) {
    values.push(query.sponsorId);
    filters.push(`campaign.sponsor_id = $${values.length}`);
  }
  if (query.campaignId) {
    values.push(query.campaignId);
    filters.push(`campaign.id = $${values.length}`);
  }
  if (query.predictionGameId) {
    values.push(query.predictionGameId);
    filters.push(`event.metadata ->> 'predictionGameId' = $${values.length}`);
  }
  return { clause: `WHERE ${filters.join(' AND ')}`, values };
}

const reportFrom = `
  FROM sponsor_events event
  JOIN sponsor_campaigns campaign ON campaign.id = event.campaign_id
  JOIN sponsors sponsor ON sponsor.id = campaign.sponsor_id
`;

function counts(row: MetricCountRow): SponsorMetricCounts {
  return {
    impressions: Number(row.impressions),
    clicks: Number(row.clicks),
    uniqueViewers: Number(row.unique_viewers),
  };
}

export function calculateSponsorReportTotals(value: SponsorMetricCounts): SponsorReportTotals {
  return {
    ...value,
    clickThroughRatePercent: value.impressions === 0
      ? 0
      : Number(((value.clicks / value.impressions) * 100).toFixed(2)),
  };
}

async function readReport(client: PoolClient, query: SponsorReportQuery): Promise<SponsorReport> {
  const filters = buildReportFilters(query);
  const totalResult = await client.query<MetricCountRow>(
    `SELECT
       COUNT(*) FILTER (WHERE event.event_kind = 'impression')::text AS impressions,
       COUNT(*) FILTER (WHERE event.event_kind = 'click')::text AS clicks,
       COUNT(DISTINCT event.viewer_hash)
         FILTER (WHERE event.event_kind = 'impression' AND event.viewer_hash IS NOT NULL)::text
         AS unique_viewers
     ${reportFrom}
     ${filters.clause}`,
    filters.values,
  );
  const campaignResult = await client.query<CampaignMetricRow>(
    `SELECT
       campaign.id AS campaign_id,
       campaign.name AS campaign_name,
       sponsor.id AS sponsor_id,
       sponsor.name AS sponsor_name,
       campaign.level,
       COUNT(*) FILTER (WHERE event.event_kind = 'impression')::text AS impressions,
       COUNT(*) FILTER (WHERE event.event_kind = 'click')::text AS clicks,
       COUNT(DISTINCT event.viewer_hash)
         FILTER (WHERE event.event_kind = 'impression' AND event.viewer_hash IS NOT NULL)::text
         AS unique_viewers
     ${reportFrom}
     ${filters.clause}
     GROUP BY campaign.id, sponsor.id
     ORDER BY
       COUNT(*) FILTER (WHERE event.event_kind = 'impression') DESC,
       COUNT(*) FILTER (WHERE event.event_kind = 'click') DESC,
       campaign.id ASC`,
    filters.values,
  );
  const placementResult = await client.query<PlacementMetricRow>(
    `SELECT
       event.placement,
       COUNT(*) FILTER (WHERE event.event_kind = 'impression')::text AS impressions,
       COUNT(*) FILTER (WHERE event.event_kind = 'click')::text AS clicks,
       COUNT(DISTINCT event.viewer_hash)
         FILTER (WHERE event.event_kind = 'impression' AND event.viewer_hash IS NOT NULL)::text
         AS unique_viewers
     ${reportFrom}
     ${filters.clause}
     GROUP BY event.placement
     ORDER BY
       COUNT(*) FILTER (WHERE event.event_kind = 'impression') DESC,
       COUNT(*) FILTER (WHERE event.event_kind = 'click') DESC,
       event.placement ASC`,
    filters.values,
  );

  const zeroCounts: MetricCountRow = { impressions: '0', clicks: '0', unique_viewers: '0' };
  return {
    from: query.from.toISOString(),
    to: query.to.toISOString(),
    totals: calculateSponsorReportTotals(counts(totalResult.rows[0] ?? zeroCounts)),
    campaigns: campaignResult.rows.map((row): SponsorCampaignReportRow => ({
      campaignId: row.campaign_id,
      campaignName: row.campaign_name,
      sponsorId: row.sponsor_id,
      sponsorName: row.sponsor_name,
      level: row.level,
      ...calculateSponsorReportTotals(counts(row)),
    })),
    placements: placementResult.rows.map((row): SponsorPlacementReportRow => ({
      placement: row.placement,
      ...calculateSponsorReportTotals(counts(row)),
    })),
  };
}

export class PostgresSponsorReportRepository implements SponsorReportRepository {
  getReport(query: SponsorReportQuery): Promise<SponsorReport> {
    return inTransaction(async (client) => {
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
      return readReport(client, query);
    });
  }
}
