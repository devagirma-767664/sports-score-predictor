import type {
  SponsorCampaignRecord,
  SponsorCampaignPreview,
  SponsorCampaignStatus,
  SponsorLevel,
  SponsorPlacementKey,
  SponsorLogoProcessingStatus,
  SponsorLogoRecord,
  SponsorProfile,
} from '@kickoff/shared';
import type { PoolClient, QueryResultRow } from 'pg';
import { getPool, inTransaction } from '../../db/pool.js';
import { getBookablePlacementsForLevel, getSponsorCampaignDefaults, sponsorLevelDefinitions } from './sponsorship-levels.js';
import type {
  AssignRegisteredSponsorInput,
  CreateSponsorCampaignDraftInput,
  CreateSponsorProfileInput,
  RegisterSponsorLogoInput,
  RegisterSponsorCreativeInput,
  RegisterSponsorPromotionCreativeInput,
  SponsorCampaignListQuery,
  SponsorListQuery,
} from './sponsor-admin.types.js';

export interface SponsorProfileRow extends QueryResultRow {
  id: string;
  name: string;
  display_name_am: string | null;
  legal_name: string | null;
  short_description: string;
  website_url: string | null;
  primary_color: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  promotion_level: SponsorLevel | null;
  promotion_click_action: SponsorCampaignRecord['clickAction'] | null;
  promotion_click_value: string | null;
  promotion_destination_url: string | null;
  promotion_creative_url: string | null;
  promotion_creative_width_px: number | null;
  promotion_creative_height_px: number | null;
  promotion_creative_mime_type: string | null;
  promotion_creative_source_size_bytes: number | null;
  logo_ready: boolean;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface SponsorLogoRow extends QueryResultRow {
  id: string;
  sponsor_id: string;
  original_url: string;
  processed_url: string | null;
  mime_type: string;
  source_size_bytes: number;
  width_px: number | null;
  height_px: number | null;
  processing_status: SponsorLogoProcessingStatus;
  error_message: string | null;
  created_at: Date;
}

export interface SponsorCampaignRow extends QueryResultRow {
  id: string;
  sponsor_id: string;
  sponsor_name: string;
  prediction_game_id: string;
  prediction_game_title: string;
  name: string;
  level: SponsorLevel;
  placement: SponsorPlacementKey;
  status: SponsorCampaignStatus;
  priority: number;
  rotation_weight: number;
  starts_at: Date;
  ends_at: Date;
  destination_url: string | null;
  agreed_price: string | number;
  currency: string;
  payment_status: SponsorCampaignRecord['paymentStatus'];
  click_action: SponsorCampaignRecord['clickAction'];
  click_value: string | null;
  creative_url: string | null;
  creative_width_px: number | null;
  creative_height_px: number | null;
  logo_ready: boolean;
  frequency_cap_per_day: number | null;
  created_at: Date;
  updated_at: Date;
}

export interface SponsorCampaignDraftContextRecord {
  sponsorName: string | null;
  sponsorIsActive: boolean | null;
  predictionGameTitle: string | null;
}

export interface SponsorCampaignPreviewSource {
  campaignId: string;
  sponsorId: string;
  sponsorName: string;
  sponsorDescription: string;
  primaryColor: string | null;
  level: SponsorLevel;
  placement: SponsorPlacementKey;
  status: SponsorCampaignStatus;
  logo: SponsorCampaignPreview['logo'];
  creative: SponsorCampaignPreview['creative'];
  paymentStatus: SponsorCampaignRecord['paymentStatus'];
  readyToActivate: boolean;
}

export interface SponsorListResult {
  sponsors: SponsorProfile[];
  total: number;
}

export interface SponsorCampaignListResult {
  campaigns: SponsorCampaignRecord[];
  total: number;
}

export type RegisterSponsorLogoResult =
  | { kind: 'created'; logo: SponsorLogoRecord }
  | { kind: 'sponsor_not_found' }
  | { kind: 'sponsor_inactive' };

export type CreateSponsorCampaignResult =
  | { kind: 'created'; campaign: SponsorCampaignRecord }
  | { kind: 'sponsor_not_found' }
  | { kind: 'sponsor_inactive' }
  | { kind: 'game_not_found' }
  | { kind: 'title_conflict' }
  | { kind: 'position_conflict' }
  | { kind: 'package_full' };

export type RegisterSponsorCreativeResult =
  | { kind: 'registered'; campaign: SponsorCampaignRecord }
  | { kind: 'not_found' }
  | { kind: 'invalid_status'; status: SponsorCampaignStatus };

export type RegisterSponsorPromotionCreativeResult =
  | { kind: 'registered'; sponsor: SponsorProfile }
  | { kind: 'not_found' }
  | { kind: 'sponsor_inactive' }
  | { kind: 'promotion_profile_missing' };

export type AssignRegisteredSponsorResult =
  | { kind: 'created'; campaign: SponsorCampaignRecord }
  | { kind: 'sponsor_not_found' }
  | { kind: 'sponsor_inactive' }
  | { kind: 'game_not_found' }
  | { kind: 'game_not_draft' }
  | { kind: 'profile_not_ready' }
  | { kind: 'invalid_placement' }
  | { kind: 'title_conflict' }
  | { kind: 'position_conflict' };

export type ActivateSponsorCampaignResult =
  | { kind: 'activated'; campaign: SponsorCampaignRecord }
  | { kind: 'not_found' }
  | { kind: 'invalid_status'; status: SponsorCampaignStatus }
  | { kind: 'sponsor_inactive' }
  | { kind: 'logo_not_ready' }
  | { kind: 'creative_not_ready' }
  | { kind: 'payment_not_ready' }
  | { kind: 'expired' }
  | { kind: 'title_conflict' }
  | { kind: 'position_conflict' };
  

export interface SponsorAdminRepository {
  listSponsors(query: SponsorListQuery): Promise<SponsorListResult>;
  findSponsorProfile(sponsorId: string): Promise<SponsorProfile | null>;
  createSponsor(input: CreateSponsorProfileInput, actorId: string): Promise<SponsorProfile>;
  findLatestLogo(sponsorId: string): Promise<SponsorLogoRecord | null>;
  registerLogo(input: RegisterSponsorLogoInput, actorId: string): Promise<RegisterSponsorLogoResult>;
  registerPromotionCreative(
    input: RegisterSponsorPromotionCreativeInput,
    actorId: string,
  ): Promise<RegisterSponsorPromotionCreativeResult>;
  registerCreative(input: RegisterSponsorCreativeInput, actorId: string): Promise<RegisterSponsorCreativeResult>;
  findCampaignDraftContext(
    sponsorId: string,
    predictionGameId: string,
  ): Promise<SponsorCampaignDraftContextRecord>;
  listCampaigns(query: SponsorCampaignListQuery): Promise<SponsorCampaignListResult>;
  findCampaignPreview(campaignId: string): Promise<SponsorCampaignPreviewSource | null>;
  createCampaignDraft(
    input: CreateSponsorCampaignDraftInput,
    actorId: string,
  ): Promise<CreateSponsorCampaignResult>;
  assignRegisteredSponsor(
    input: AssignRegisteredSponsorInput,
    actorId: string,
    now: Date,
  ): Promise<AssignRegisteredSponsorResult>;
  activateCampaign(campaignId: string, actorId: string): Promise<ActivateSponsorCampaignResult>;
  markCampaignPaid(campaignId: string, actorId: string): Promise<SponsorCampaignRecord | null>;
}

export function mapSponsorProfileRow(row: SponsorProfileRow): SponsorProfile {
  return {
    id: row.id,
    name: row.name,
    displayNameAm: row.display_name_am,
    legalName: row.legal_name,
    shortDescription: row.short_description,
    websiteUrl: row.website_url,
    primaryColor: row.primary_color,
    contactName: row.contact_name,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    promotionLevel: row.promotion_level,
    promotionClickAction: row.promotion_click_action,
    promotionClickValue: row.promotion_click_value,
    promotionDestinationUrl: row.promotion_destination_url,
    promotionCreativeUrl: row.promotion_creative_url,
    promotionCreativeWidthPx: row.promotion_creative_width_px,
    promotionCreativeHeightPx: row.promotion_creative_height_px,
    readyForAssignment: Boolean(
      row.is_active
      && row.promotion_level
      && row.promotion_click_action
      && row.promotion_click_value
      && row.promotion_destination_url
      && row.promotion_creative_url
      && row.logo_ready
    ),
    isActive: row.is_active,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export function mapSponsorLogoRow(row: SponsorLogoRow): SponsorLogoRecord {
  return {
    id: row.id,
    sponsorId: row.sponsor_id,
    originalUrl: row.original_url,
    processedUrl: row.processed_url,
    mimeType: row.mime_type,
    sourceSizeBytes: row.source_size_bytes,
    widthPx: row.width_px,
    heightPx: row.height_px,
    processingStatus: row.processing_status,
    errorMessage: row.error_message,
    createdAt: row.created_at.toISOString(),
  };
}

export function mapSponsorCampaignRow(row: SponsorCampaignRow): SponsorCampaignRecord {
  const creativeReady = Boolean(row.creative_url);
  const paymentReady = row.payment_status === 'paid';
  return {
    id: row.id,
    sponsorId: row.sponsor_id,
    sponsorName: row.sponsor_name,
    predictionGameId: row.prediction_game_id,
    predictionGameTitle: row.prediction_game_title,
    name: row.name,
    level: row.level,
    placement: row.placement,
    status: row.status,
    priority: row.priority,
    rotationWeight: row.rotation_weight,
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at.toISOString(),
    destinationUrl: row.destination_url,
    agreedPrice: Number(row.agreed_price),
    currency: row.currency.trim(),
    paymentStatus: row.payment_status,
    clickAction: row.click_action,
    clickValue: row.click_value,
    creativeUrl: row.creative_url,
    creativeWidthPx: row.creative_width_px,
    creativeHeightPx: row.creative_height_px,
    logoReady: row.logo_ready,
    readyToActivate: row.logo_ready && creativeReady && paymentReady,
    frequencyCapPerDay: row.frequency_cap_per_day,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

const sponsorProfileSelect = `
  SELECT
    s.id, s.name, s.display_name_am, s.legal_name, s.short_description, s.website_url,
    s.primary_color, s.contact_name, s.contact_email, s.contact_phone,
    s.promotion_level, s.promotion_click_action, s.promotion_click_value,
    s.promotion_destination_url,
    creative.public_url AS promotion_creative_url,
    creative.width_px AS promotion_creative_width_px,
    creative.height_px AS promotion_creative_height_px,
    creative.mime_type AS promotion_creative_mime_type,
    creative.source_size_bytes AS promotion_creative_source_size_bytes,
    EXISTS (
      SELECT 1 FROM sponsor_logos ready_logo
      WHERE ready_logo.sponsor_id = s.id
        AND ready_logo.processing_status = 'ready'
        AND ready_logo.processed_url IS NOT NULL
    ) AS logo_ready,
    s.is_active, s.created_at, s.updated_at
  FROM sponsors s
  LEFT JOIN sponsor_promotion_creatives creative ON creative.sponsor_id = s.id
`;

async function readSponsor(client: PoolClient, sponsorId: string): Promise<SponsorProfile> {
  const result = await client.query<SponsorProfileRow>(
    `${sponsorProfileSelect} WHERE s.id = $1 LIMIT 1`,
    [sponsorId],
  );
  const row = result.rows[0];
  if (!row) throw new Error('The sponsor profile could not be read.');
  return mapSponsorProfileRow(row);
}

const campaignSelect = `
  SELECT
    sc.id,
    sc.sponsor_id,
    s.name AS sponsor_name,
    target.prediction_game_id,
    game.title AS prediction_game_title,
    sc.name,
    sc.level,
    sc.placement,
    sc.status,
    sc.priority,
    sc.rotation_weight,
    sc.starts_at,
    sc.ends_at,
    sc.destination_url,
    sc.agreed_price,
    sc.currency,
    sc.payment_status,
    sc.click_action,
    sc.click_value,
    creative.public_url AS creative_url,
    creative.width_px AS creative_width_px,
    creative.height_px AS creative_height_px,
    EXISTS (
      SELECT 1 FROM sponsor_logos ready_logo
      WHERE ready_logo.sponsor_id = sc.sponsor_id
        AND ready_logo.processing_status = 'ready'
        AND ready_logo.processed_url IS NOT NULL
    ) AS logo_ready,
    sc.frequency_cap_per_day,
    sc.created_at,
    sc.updated_at
  FROM sponsor_campaigns sc
  JOIN sponsors s ON s.id = sc.sponsor_id
  JOIN sponsor_campaign_targets target ON target.campaign_id = sc.id
  JOIN prediction_games game ON game.id = target.prediction_game_id
  LEFT JOIN sponsor_campaign_creatives creative ON creative.campaign_id = sc.id
`;

async function readCampaign(client: PoolClient, campaignId: string): Promise<SponsorCampaignRecord> {
  const result = await client.query<SponsorCampaignRow>(
    `${campaignSelect} WHERE sc.id = $1 LIMIT 1`,
    [campaignId],
  );
  const row = result.rows[0];
  if (!row) throw new Error('The sponsor campaign could not be read.');
  return mapSponsorCampaignRow(row);
}

async function writeAudit(
  client: PoolClient,
  actorId: string,
  action: string,
  entityType: 'sponsor' | 'sponsor_logo' | 'sponsor_campaign',
  entityId: string,
  beforeState: unknown,
  afterState: unknown,
): Promise<void> {
  await client.query(
    `INSERT INTO audit_logs (
       actor_id, action, entity_type, entity_id, before_state, after_state
     ) VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)`,
    [
      actorId,
      action,
      entityType,
      entityId,
      beforeState === null ? null : JSON.stringify(beforeState),
      JSON.stringify(afterState),
    ],
  );
}

async function lockGameInventory(client: PoolClient, predictionGameId: string): Promise<void> {
  await client.query(
    `SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))`,
    [predictionGameId],
  );
}

async function hasPlacementConflict(
  client: PoolClient,
  input: Pick<CreateSponsorCampaignDraftInput, 'predictionGameId' | 'placement' | 'startsAt' | 'endsAt'>,
  excludeCampaignId: string | null = null,
): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM sponsor_campaigns existing
       JOIN sponsor_campaign_targets target ON target.campaign_id = existing.id
       WHERE target.prediction_game_id = $1
         AND existing.placement = $2
         AND existing.status <> 'ended'
         AND existing.starts_at < $4
         AND $3 < existing.ends_at
         AND ($5::uuid IS NULL OR existing.id <> $5)
     ) AS exists`,
    [input.predictionGameId, input.placement, input.startsAt, input.endsAt, excludeCampaignId],
  );
  return result.rows[0]?.exists ?? false;
}

export class PostgresSponsorAdminRepository implements SponsorAdminRepository {
  async listSponsors(query: SponsorListQuery): Promise<SponsorListResult> {
    const values: unknown[] = [];
    let where = '';
    if (query.search) {
      values.push(`%${query.search}%`);
      where = `WHERE s.name ILIKE $1 OR s.display_name_am ILIKE $1 OR s.legal_name ILIKE $1`;
    }

    const countResult = await getPool().query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM sponsors s ${where}`,
      values,
    );
    values.push(query.limit, query.offset);
    const result = await getPool().query<SponsorProfileRow>(
      `${sponsorProfileSelect}
       ${where}
       ORDER BY s.created_at DESC, s.id DESC
       LIMIT $${values.length - 1}
       OFFSET $${values.length}`,
      values,
    );

    return {
      sponsors: result.rows.map(mapSponsorProfileRow),
      total: Number(countResult.rows[0]?.count ?? 0),
    };
  }

  async findSponsorProfile(sponsorId: string): Promise<SponsorProfile | null> {
    const result = await getPool().query<SponsorProfileRow>(
      `${sponsorProfileSelect} WHERE s.id = $1 LIMIT 1`,
      [sponsorId],
    );
    return result.rows[0] ? mapSponsorProfileRow(result.rows[0]) : null;
  }

  async createSponsor(input: CreateSponsorProfileInput, actorId: string): Promise<SponsorProfile> {
    return inTransaction(async (client) => {
      const result = await client.query<{ id: string }>(
        `INSERT INTO sponsors (
           name, display_name_am, legal_name, short_description, website_url,
           primary_color, contact_name, contact_email, contact_phone,
           promotion_level, promotion_click_action, promotion_click_value, promotion_destination_url
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING id`,
        [
          input.name,
          input.displayNameAm,
          input.legalName,
          input.shortDescription,
          input.websiteUrl,
          input.primaryColor,
          input.contactName,
          input.contactEmail,
          input.contactPhone,
          input.promotionLevel,
          input.promotionClickAction,
          input.promotionClickValue,
          input.promotionDestinationUrl,
        ],
      );
      const sponsorId = result.rows[0]?.id;
      if (!sponsorId) throw new Error('The sponsor profile could not be created.');
      const sponsor = await readSponsor(client, sponsorId);
      await writeAudit(client, actorId, 'sponsor.created', 'sponsor', sponsor.id, null, sponsor);
      return sponsor;
    });
  }

  async findLatestLogo(sponsorId: string): Promise<SponsorLogoRecord | null> {
    const result = await getPool().query<SponsorLogoRow>(
      `SELECT id, sponsor_id, original_url, processed_url, mime_type,
              source_size_bytes, width_px, height_px, processing_status,
              error_message, created_at
       FROM sponsor_logos
       WHERE sponsor_id = $1
       ORDER BY
         CASE processing_status
           WHEN 'ready' THEN 0
           WHEN 'processing' THEN 1
           WHEN 'pending' THEN 2
           ELSE 3
         END,
         created_at DESC,
         id DESC
       LIMIT 1`,
      [sponsorId],
    );
    return result.rows[0] ? mapSponsorLogoRow(result.rows[0]) : null;
  }

  async registerLogo(input: RegisterSponsorLogoInput, actorId: string): Promise<RegisterSponsorLogoResult> {
    return inTransaction(async (client) => {
      const sponsorResult = await client.query<{ is_active: boolean }>(
        `SELECT is_active FROM sponsors WHERE id = $1 FOR KEY SHARE`,
        [input.sponsorId],
      );
      const sponsor = sponsorResult.rows[0];
      if (!sponsor) return { kind: 'sponsor_not_found' };
      if (!sponsor.is_active) return { kind: 'sponsor_inactive' };

      const result = await client.query<SponsorLogoRow>(
        `INSERT INTO sponsor_logos (
           sponsor_id, original_url, mime_type, source_size_bytes
         ) VALUES ($1, $2, $3, $4)
         RETURNING id, sponsor_id, original_url, processed_url, mime_type,
                   source_size_bytes, width_px, height_px, processing_status,
                   error_message, created_at`,
        [input.sponsorId, input.originalUrl, input.mimeType, input.sizeBytes],
      );
      const row = result.rows[0];
      if (!row) throw new Error('The sponsor logo could not be registered.');
      const logo = mapSponsorLogoRow(row);
      await writeAudit(client, actorId, 'sponsor_logo.registered', 'sponsor_logo', logo.id, null, logo);
      return { kind: 'created', logo };
    });
  }

  async registerPromotionCreative(
    input: RegisterSponsorPromotionCreativeInput,
    actorId: string,
  ): Promise<RegisterSponsorPromotionCreativeResult> {
    return inTransaction(async (client) => {
      const sponsorResult = await client.query<{
        is_active: boolean;
        promotion_level: SponsorLevel | null;
      }>(
        `SELECT is_active, promotion_level FROM sponsors WHERE id = $1 FOR UPDATE`,
        [input.sponsorId],
      );
      const current = sponsorResult.rows[0];
      if (!current) return { kind: 'not_found' };
      if (!current.is_active) return { kind: 'sponsor_inactive' };
      if (!current.promotion_level) return { kind: 'promotion_profile_missing' };

      const before = await readSponsor(client, input.sponsorId);
      await client.query(
        `INSERT INTO sponsor_promotion_creatives (
           sponsor_id, public_url, mime_type, source_size_bytes, width_px, height_px
         ) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (sponsor_id) DO UPDATE SET
           public_url = EXCLUDED.public_url,
           mime_type = EXCLUDED.mime_type,
           source_size_bytes = EXCLUDED.source_size_bytes,
           width_px = EXCLUDED.width_px,
           height_px = EXCLUDED.height_px`,
        [input.sponsorId, input.publicUrl, input.mimeType, input.sizeBytes, input.widthPx, input.heightPx],
      );
      const sponsor = await readSponsor(client, input.sponsorId);
      await writeAudit(
        client,
        actorId,
        'sponsor.promotion_creative_registered',
        'sponsor',
        sponsor.id,
        before,
        sponsor,
      );
      return { kind: 'registered', sponsor };
    });
  }

  async findCampaignDraftContext(
    sponsorId: string,
    predictionGameId: string,
  ): Promise<SponsorCampaignDraftContextRecord> {
    const result = await getPool().query<{
      sponsor_name: string | null;
      sponsor_is_active: boolean | null;
      prediction_game_title: string | null;
    }>(
      `SELECT
         (SELECT name FROM sponsors WHERE id = $1) AS sponsor_name,
         (SELECT is_active FROM sponsors WHERE id = $1) AS sponsor_is_active,
         (SELECT title FROM prediction_games WHERE id = $2) AS prediction_game_title`,
      [sponsorId, predictionGameId],
    );
    const row = result.rows[0];
    return {
      sponsorName: row?.sponsor_name ?? null,
      sponsorIsActive: row?.sponsor_is_active ?? null,
      predictionGameTitle: row?.prediction_game_title ?? null,
    };
  }

  async listCampaigns(query: SponsorCampaignListQuery): Promise<SponsorCampaignListResult> {
    const filters: string[] = [];
    const values: unknown[] = [];
    if (query.sponsorId) {
      values.push(query.sponsorId);
      filters.push(`sc.sponsor_id = $${values.length}`);
    }
    if (query.predictionGameId) {
      values.push(query.predictionGameId);
      filters.push(`target.prediction_game_id = $${values.length}`);
    }
    const where = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '';

    const countResult = await getPool().query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM sponsor_campaigns sc
       JOIN sponsor_campaign_targets target ON target.campaign_id = sc.id
       JOIN prediction_games game ON game.id = target.prediction_game_id
       ${where}`,
      values,
    );
    values.push(query.limit, query.offset);
    const result = await getPool().query<SponsorCampaignRow>(
      `${campaignSelect}
       ${where}
       ORDER BY sc.created_at DESC, sc.id DESC
       LIMIT $${values.length - 1}
       OFFSET $${values.length}`,
      values,
    );
    return {
      campaigns: result.rows.map(mapSponsorCampaignRow),
      total: Number(countResult.rows[0]?.count ?? 0),
    };
  }

  async findCampaignPreview(campaignId: string): Promise<SponsorCampaignPreviewSource | null> {
    const result = await getPool().query<{
      campaign_id: string;
      sponsor_id: string;
      sponsor_name: string;
      sponsor_description: string;
      primary_color: string | null;
      level: SponsorLevel;
      placement: SponsorPlacementKey;
      status: SponsorCampaignStatus;
      processing_status: SponsorLogoProcessingStatus | null;
      processed_url: string | null;
      width_px: number | null;
      height_px: number | null;
      creative_url: string | null;
      creative_width_px: number | null;
      creative_height_px: number | null;
      payment_status: SponsorCampaignRecord['paymentStatus'];
    }>(
      `SELECT
         campaign.id AS campaign_id,
         sponsor.id AS sponsor_id,
         sponsor.name AS sponsor_name,
         sponsor.short_description AS sponsor_description,
         sponsor.primary_color,
         campaign.level,
         campaign.placement,
         campaign.status,
         logo.processing_status,
         logo.processed_url,
         logo.width_px,
         logo.height_px
         ,creative.public_url AS creative_url
         ,creative.width_px AS creative_width_px
         ,creative.height_px AS creative_height_px
         ,campaign.payment_status
       FROM sponsor_campaigns campaign
       JOIN sponsors sponsor ON sponsor.id = campaign.sponsor_id
       LEFT JOIN sponsor_campaign_creatives creative ON creative.campaign_id = campaign.id
       LEFT JOIN LATERAL (
         SELECT processing_status, processed_url, width_px, height_px
         FROM sponsor_logos
         WHERE sponsor_id = sponsor.id
         ORDER BY
           CASE processing_status
             WHEN 'ready' THEN 0
             WHEN 'processing' THEN 1
             WHEN 'pending' THEN 2
             ELSE 3
           END,
           created_at DESC,
           id DESC
         LIMIT 1
       ) logo ON TRUE
       WHERE campaign.id = $1
       LIMIT 1`,
      [campaignId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      campaignId: row.campaign_id,
      sponsorId: row.sponsor_id,
      sponsorName: row.sponsor_name,
      sponsorDescription: row.sponsor_description,
      primaryColor: row.primary_color,
      level: row.level,
      placement: row.placement,
      status: row.status,
      logo: row.processing_status ? {
        processingStatus: row.processing_status,
        previewUrl: row.processed_url,
        widthPx: row.width_px,
        heightPx: row.height_px,
      } : null,
      creative: row.creative_url && row.creative_width_px && row.creative_height_px ? {
        previewUrl: row.creative_url,
        widthPx: row.creative_width_px,
        heightPx: row.creative_height_px,
      } : null,
      paymentStatus: row.payment_status,
      readyToActivate: row.processing_status === 'ready'
        && Boolean(row.processed_url)
        && Boolean(row.creative_url)
        && row.payment_status === 'paid',
    };
  }

  async createCampaignDraft(
    input: CreateSponsorCampaignDraftInput,
    actorId: string,
  ): Promise<CreateSponsorCampaignResult> {
    return inTransaction(async (client) => {
      const sponsorResult = await client.query<{ is_active: boolean }>(
        `SELECT is_active FROM sponsors WHERE id = $1 FOR KEY SHARE`,
        [input.sponsorId],
      );
      const sponsor = sponsorResult.rows[0];
      if (!sponsor) return { kind: 'sponsor_not_found' };
      if (!sponsor.is_active) return { kind: 'sponsor_inactive' };

      const gameResult = await client.query<{ id: string }>(
        `SELECT id FROM prediction_games WHERE id = $1 FOR KEY SHARE`,
        [input.predictionGameId],
      );
      if (!gameResult.rows[0]) return { kind: 'game_not_found' };

      await lockGameInventory(client, input.predictionGameId);
      if (await hasPlacementConflict(client, input)) {
        return input.level === 'title' ? { kind: 'title_conflict' } : { kind: 'position_conflict' };
      }

      const insertResult = await client.query<{ id: string }>(
        `INSERT INTO sponsor_campaigns (
           sponsor_id, name, level, placement, status, priority, rotation_weight,
           starts_at, ends_at, destination_url, frequency_cap_per_day,
           agreed_price, currency, payment_status, click_action, click_value
         ) VALUES ($1, $2, $3, $4, 'draft', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         RETURNING id`,
        [
          input.sponsorId,
          input.name,
          input.level,
          input.placement,
          input.priority,
          input.rotationWeight,
          input.startsAt,
          input.endsAt,
          input.destinationUrl,
          input.frequencyCapPerDay,
          input.agreedPrice,
          input.currency,
          input.paymentStatus,
          input.clickAction,
          input.clickValue,
        ],
      );
      const campaignId = insertResult.rows[0]?.id;
      if (!campaignId) throw new Error('The sponsor campaign could not be created.');
      await client.query(
        `INSERT INTO sponsor_campaign_targets (campaign_id, prediction_game_id)
         VALUES ($1, $2)`,
        [campaignId, input.predictionGameId],
      );
      const campaign = await readCampaign(client, campaignId);
      await writeAudit(
        client,
        actorId,
        'sponsor_campaign.created',
        'sponsor_campaign',
        campaign.id,
        null,
        campaign,
      );
      return { kind: 'created', campaign };
    });
  }

  async assignRegisteredSponsor(
    input: AssignRegisteredSponsorInput,
    actorId: string,
    now: Date,
  ): Promise<AssignRegisteredSponsorResult> {
    return inTransaction(async (client) => {
      const sponsorResult = await client.query<{
        sponsor_name: string | null;
        sponsor_is_active: boolean | null;
        promotion_level: SponsorLevel | null;
        promotion_click_action: SponsorCampaignRecord['clickAction'] | null;
        promotion_click_value: string | null;
        promotion_destination_url: string | null;
        creative_url: string | null;
        creative_mime_type: string | null;
        creative_source_size_bytes: number | null;
        creative_width_px: number | null;
        creative_height_px: number | null;
        logo_ready: boolean;
      }>(
        `SELECT
           sponsor.name AS sponsor_name,
           sponsor.is_active AS sponsor_is_active,
           sponsor.promotion_level,
           sponsor.promotion_click_action,
           sponsor.promotion_click_value,
           sponsor.promotion_destination_url,
           creative.public_url AS creative_url,
           creative.mime_type AS creative_mime_type,
           creative.source_size_bytes AS creative_source_size_bytes,
           creative.width_px AS creative_width_px,
           creative.height_px AS creative_height_px,
           EXISTS (
             SELECT 1 FROM sponsor_logos logo
             WHERE logo.sponsor_id = sponsor.id
               AND logo.processing_status = 'ready'
               AND logo.processed_url IS NOT NULL
           ) AS logo_ready
         FROM sponsors sponsor
         LEFT JOIN sponsor_promotion_creatives creative ON creative.sponsor_id = sponsor.id
         WHERE sponsor.id = $1
         LIMIT 1
         FOR KEY SHARE OF sponsor`,
        [input.sponsorId],
      );
      const source = sponsorResult.rows[0];
      if (!source?.sponsor_name) return { kind: 'sponsor_not_found' };
      if (!source.sponsor_is_active) return { kind: 'sponsor_inactive' };
      const gameResult = await client.query<{
        title: string;
        status: 'draft' | 'published' | 'locked' | 'completed' | 'cancelled';
        kickoff_at: Date;
      }>(
        `SELECT game.title, game.status, match.kickoff_at
         FROM prediction_games game
         JOIN matches match ON match.id = game.match_id
         WHERE game.id = $1
         FOR KEY SHARE OF game, match`,
        [input.predictionGameId],
      );
      const game = gameResult.rows[0];
      if (!game) return { kind: 'game_not_found' };
      if (game.status !== 'draft') return { kind: 'game_not_draft' };
      if (!source.promotion_level
        || !source.promotion_click_action
        || !source.promotion_click_value
        || !source.promotion_destination_url
        || !source.creative_url
        || !source.creative_mime_type
        || !source.creative_source_size_bytes
        || !source.creative_width_px
        || !source.creative_height_px
        || !source.logo_ready) {
        return { kind: 'profile_not_ready' };
      }
      if (!getBookablePlacementsForLevel(source.promotion_level).includes(input.placement)) {
        return { kind: 'invalid_placement' };
      }

      await lockGameInventory(client, input.predictionGameId);
      const startsAt = now;
      const endsAt = new Date(Math.max(
        game.kickoff_at.getTime() + (48 * 60 * 60 * 1_000),
        now.getTime() + (60 * 60 * 1_000),
      ));
      if (await hasPlacementConflict(client, {
        predictionGameId: input.predictionGameId,
        placement: input.placement,
        startsAt,
        endsAt,
      })) {
        return source.promotion_level === 'title'
          ? { kind: 'title_conflict' }
          : { kind: 'position_conflict' };
      }

      const defaults = getSponsorCampaignDefaults(source.promotion_level);
      const levelLabel = sponsorLevelDefinitions[source.promotion_level].label;
      const suffix = ` · ${levelLabel}`;
      const campaignName = `${source.sponsor_name} · ${game.title}`
        .slice(0, 160 - suffix.length)
        .trimEnd() + suffix;
      const insertResult = await client.query<{ id: string }>(
        `INSERT INTO sponsor_campaigns (
           sponsor_id, name, level, placement, status, priority, rotation_weight,
           starts_at, ends_at, destination_url, frequency_cap_per_day,
           agreed_price, currency, payment_status, click_action, click_value
         ) VALUES ($1, $2, $3, $4, 'draft', $5, $6, $7, $8, $9, $10, 0, 'ETB', 'paid', $11, $12)
         RETURNING id`,
        [
          input.sponsorId,
          campaignName,
          source.promotion_level,
          input.placement,
          defaults.priority,
          defaults.rotationWeight,
          startsAt,
          endsAt,
          source.promotion_destination_url,
          defaults.frequencyCapPerDay,
          source.promotion_click_action,
          source.promotion_click_value,
        ],
      );
      const campaignId = insertResult.rows[0]?.id;
      if (!campaignId) throw new Error('The sponsor assignment could not be created.');
      await client.query(
        `INSERT INTO sponsor_campaign_targets (campaign_id, prediction_game_id)
         VALUES ($1, $2)`,
        [campaignId, input.predictionGameId],
      );
      await client.query(
        `INSERT INTO sponsor_campaign_creatives (
           campaign_id, public_url, mime_type, source_size_bytes, width_px, height_px
         ) VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          campaignId,
          source.creative_url,
          source.creative_mime_type,
          source.creative_source_size_bytes,
          source.creative_width_px,
          source.creative_height_px,
        ],
      );
      const campaign = await readCampaign(client, campaignId);
      await writeAudit(
        client,
        actorId,
        'sponsor_campaign.assigned_from_profile',
        'sponsor_campaign',
        campaign.id,
        null,
        campaign,
      );
      return { kind: 'created', campaign };
    });
  }

  async registerCreative(
    input: RegisterSponsorCreativeInput,
    actorId: string,
  ): Promise<RegisterSponsorCreativeResult> {
    return inTransaction(async (client) => {
      const currentResult = await client.query<{ status: SponsorCampaignStatus }>(
        `SELECT status FROM sponsor_campaigns WHERE id = $1 FOR UPDATE`,
        [input.campaignId],
      );
      const current = currentResult.rows[0];
      if (!current) return { kind: 'not_found' };
      if (current.status !== 'draft' && current.status !== 'paused') {
        return { kind: 'invalid_status', status: current.status };
      }

      await client.query(
        `INSERT INTO sponsor_campaign_creatives (
           campaign_id, public_url, mime_type, source_size_bytes, width_px, height_px
         ) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (campaign_id) DO UPDATE SET
           public_url = EXCLUDED.public_url,
           mime_type = EXCLUDED.mime_type,
           source_size_bytes = EXCLUDED.source_size_bytes,
           width_px = EXCLUDED.width_px,
           height_px = EXCLUDED.height_px`,
        [input.campaignId, input.publicUrl, input.mimeType, input.sizeBytes, input.widthPx, input.heightPx],
      );
      const campaign = await readCampaign(client, input.campaignId);
      await writeAudit(
        client,
        actorId,
        'sponsor_campaign.creative_registered',
        'sponsor_campaign',
        campaign.id,
        null,
        { publicUrl: input.publicUrl, widthPx: input.widthPx, heightPx: input.heightPx },
      );
      return { kind: 'registered', campaign };
    });
  }

  async activateCampaign(campaignId: string, actorId: string): Promise<ActivateSponsorCampaignResult> {
    return inTransaction(async (client) => {
      const currentResult = await client.query<SponsorCampaignRow & {
        sponsor_is_active: boolean;
        is_expired: boolean;
      }>(
        `${campaignSelect.replace('sc.updated_at', 'sc.updated_at, s.is_active AS sponsor_is_active, sc.ends_at <= clock_timestamp() AS is_expired')}
         WHERE sc.id = $1
         FOR UPDATE OF sc`,
        [campaignId],
      );
      const row = currentResult.rows[0];
      if (!row) return { kind: 'not_found' };
      const before = mapSponsorCampaignRow(row);
      if (row.status === 'active') return { kind: 'activated', campaign: before };
      if (row.status !== 'draft' && row.status !== 'paused') {
        return { kind: 'invalid_status', status: row.status };
      }
      if (!row.sponsor_is_active) return { kind: 'sponsor_inactive' };
      if (row.is_expired) return { kind: 'expired' };

      const logoResult = await client.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM sponsor_logos
           WHERE sponsor_id = $1
             AND processing_status = 'ready'
             AND processed_url IS NOT NULL
         ) AS exists`,
        [row.sponsor_id],
      );
      if (!logoResult.rows[0]?.exists) return { kind: 'logo_not_ready' };

      if (row.payment_status !== 'paid') return { kind: 'payment_not_ready' };
      if (!row.creative_url) return { kind: 'creative_not_ready' };

      await lockGameInventory(client, row.prediction_game_id);
      if (await hasPlacementConflict(client, {
        predictionGameId: row.prediction_game_id,
        placement: row.placement,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
      }, row.id)) {
        return row.level === 'title' ? { kind: 'title_conflict' } : { kind: 'position_conflict' };
      }

      await client.query(`UPDATE sponsor_campaigns SET status = 'active' WHERE id = $1`, [campaignId]);
      const campaign = await readCampaign(client, campaignId);
      await writeAudit(
        client,
        actorId,
        'sponsor_campaign.activated',
        'sponsor_campaign',
        campaign.id,
        before,
        campaign,
      );
      return { kind: 'activated', campaign };
    });
  }

  async markCampaignPaid(campaignId: string, actorId: string): Promise<SponsorCampaignRecord | null> {
    return inTransaction(async (client) => {
      const beforeResult = await client.query<SponsorCampaignRow>(
        `${campaignSelect} WHERE sc.id = $1 FOR UPDATE OF sc`,
        [campaignId],
      );
      const row = beforeResult.rows[0];
      if (!row || (row.status !== 'draft' && row.status !== 'paused')) return null;
      const before = mapSponsorCampaignRow(row);
      await client.query(`UPDATE sponsor_campaigns SET payment_status = 'paid' WHERE id = $1`, [campaignId]);
      const campaign = await readCampaign(client, campaignId);
      await writeAudit(client, actorId, 'sponsor_campaign.payment_marked_paid', 'sponsor_campaign', campaignId, before, campaign);
      return campaign;
    });
  }
}
