import type { AdminPrize } from '@kickoff/shared';
import type { PoolClient, QueryResultRow } from 'pg';
import { getPool, inTransaction } from '../../db/pool.js';
import { readGameBannerSponsors } from '../banners/banner-sponsors.repository.js';
import { createWinnerAnnouncementBannerSpec } from '../banners/banner-spec.js';
import type {
  CreatePrizeInput,
  PrizeListQuery,
  PrizeListResult,
  SelectWinnerInput,
  WinnerSelectionRecord,
  WinnerPrivateRecord,
} from './prize.types.js';

interface PrizeRow extends QueryResultRow {
  id: string;
  prediction_game_id: string;
  sponsor_id: string | null;
  title: string;
  title_am: string;
  description: string;
  status: AdminPrize['status'];
  eligibility_rules: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

interface WinnerRow extends QueryResultRow {
  id: string;
  prize_id: string;
  participant_id: string;
  prediction_id: string;
  display_name: string;
  phone_ciphertext: Buffer;
  phone_iv: Buffer;
  phone_auth_tag: Buffer;
  predicted_home_score: number;
  predicted_away_score: number;
  prediction_submitted_at: Date;
  status: WinnerPrivateRecord['status'];
  selected_at: Date;
  contacted_at: Date | null;
  contact_notes: string | null;
  announced_at: Date | null;
  banner_id: string | null;
}

interface PrizeSelectionRow extends QueryResultRow {
  prize_id: string;
  prize_status: AdminPrize['status'];
  prize_title_am: string | null;
  prediction_game_id: string;
  game_status: string;
  game_title_am: string | null;
  home_team_name_am: string | null;
  away_team_name_am: string | null;
  home_team_crest_url: string | null;
  away_team_crest_url: string | null;
  official_home_score: number | null;
  official_away_score: number | null;
  winner_limit: number;
}

interface CandidateRow extends QueryResultRow {
  prediction_id: string;
  participant_id: string;
  participant_name: string;
  home_score: number;
  away_score: number;
  eligible_count: string;
  submitted_at: Date;
}

export type CreatePrizeOutcome =
  | { kind: 'created'; prize: AdminPrize }
  | { kind: 'game_not_found' | 'sponsor_not_found' };
export type ActivatePrizeOutcome =
  | { kind: 'activated'; prize: AdminPrize }
  | { kind: 'not_found' | 'invalid_state' };
export type SelectWinnerOutcome =
  | { kind: 'selected' | 'existing'; selection: WinnerSelectionRecord }
  | { kind: 'no_exact_prediction'; selection: WinnerSelectionRecord }
  | { kind: 'not_found' | 'prize_inactive' | 'game_incomplete' | 'missing_amharic' };
export type WinnerMutationOutcome =
  | { kind: 'updated'; winner: WinnerPrivateRecord }
  | { kind: 'not_found' | 'invalid_state' };
export type WinnerTelegramOutcome =
  | { kind: 'queued'; winner: WinnerPrivateRecord }
  | { kind: 'not_found' | 'banner_not_ready' | 'telegram_not_configured' };
export type NoWinnerTelegramOutcome =
  | { kind: 'queued'; bannerId: string }
  | { kind: 'not_found' | 'banner_not_ready' | 'telegram_not_configured' };

export interface PrizeRepository {
  listPrizes(query: PrizeListQuery): Promise<PrizeListResult>;
  createPrize(input: CreatePrizeInput, actorId: string): Promise<CreatePrizeOutcome>;
  activatePrize(prizeId: string, actorId: string): Promise<ActivatePrizeOutcome>;
  selectWinner(input: SelectWinnerInput): Promise<SelectWinnerOutcome>;
  findWinner(winnerId: string): Promise<WinnerPrivateRecord | null>;
  markContacted(winnerId: string, notes: string | null, actorId: string, at: Date): Promise<WinnerMutationOutcome>;
  disqualifyWinner(winnerId: string, reason: string, actorId: string): Promise<WinnerMutationOutcome>;
  announceWinner(winnerId: string, actorId: string, at: Date): Promise<WinnerMutationOutcome>;
  queueWinnerTelegram(winnerId: string, actorId: string): Promise<WinnerTelegramOutcome>;
  queueNoWinnerTelegram(prizeId: string, actorId: string): Promise<NoWinnerTelegramOutcome>;
}

export function mapPrizeRow(row: PrizeRow): AdminPrize {
  return {
    id: row.id,
    predictionGameId: row.prediction_game_id,
    sponsorId: row.sponsor_id,
    title: row.title,
    titleAm: row.title_am,
    description: row.description,
    status: row.status,
    eligibilityRules: row.eligibility_rules,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export function mapWinnerRow(row: WinnerRow): WinnerPrivateRecord {
  return {
    id: row.id,
    prizeId: row.prize_id,
    participantId: row.participant_id,
    predictionId: row.prediction_id,
    displayName: row.display_name,
    encryptedPhone: {
      ciphertext: row.phone_ciphertext,
      iv: row.phone_iv,
      authTag: row.phone_auth_tag,
    },
    predictedHomeScore: row.predicted_home_score,
    predictedAwayScore: row.predicted_away_score,
    predictionSubmittedAt: row.prediction_submitted_at,
    status: row.status,
    selectedAt: row.selected_at,
    contactedAt: row.contacted_at,
    contactNotes: row.contact_notes,
    announcedAt: row.announced_at,
    bannerId: row.banner_id,
  };
}

const prizeSelect = `
  SELECT id, prediction_game_id, sponsor_id, title, title_am, description,
         status, eligibility_rules, created_at, updated_at
  FROM prizes
`;
const winnerSelect = `
  SELECT
    winner.id,
    winner.prize_id,
    winner.participant_id,
    winner.prediction_id,
    winner.display_name,
    contact.phone_ciphertext,
    contact.phone_iv,
    contact.phone_auth_tag,
    prediction.home_score AS predicted_home_score,
    prediction.away_score AS predicted_away_score,
    prediction.submitted_at AS prediction_submitted_at,
    winner.status,
    winner.selected_at,
    winner.contacted_at,
    winner.contact_notes,
    winner.announced_at,
    banner.id AS banner_id
  FROM prize_winners winner
  JOIN participant_contacts contact ON contact.id = winner.participant_id
  JOIN predictions prediction ON prediction.id = winner.prediction_id
  LEFT JOIN generated_banners banner
    ON banner.prize_winner_id = winner.id AND banner.banner_type = 'winner_announcement'
`;

async function readWinner(client: PoolClient, winnerId: string): Promise<WinnerPrivateRecord> {
  const result = await client.query<WinnerRow>(`${winnerSelect} WHERE winner.id = $1 LIMIT 1`, [winnerId]);
  const row = result.rows[0];
  if (!row) throw new Error('The winner could not be read.');
  return mapWinnerRow(row);
}

async function readPrizeWinners(client: PoolClient, prizeId: string): Promise<WinnerPrivateRecord[]> {
  const result = await client.query<WinnerRow>(
    `${winnerSelect}
     WHERE winner.prize_id = $1 AND winner.status IN ('selected', 'announced')
     ORDER BY prediction.submitted_at ASC, prediction.id ASC`,
    [prizeId],
  );
  return result.rows.map(mapWinnerRow);
}

async function audit(
  client: PoolClient,
  actorId: string,
  action: string,
  entityType: string,
  entityId: string,
  afterState: object,
): Promise<void> {
  await client.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, after_state)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [actorId, action, entityType, entityId, JSON.stringify(afterState)],
  );
}

export class PostgresPrizeRepository implements PrizeRepository {
  async listPrizes(query: PrizeListQuery): Promise<PrizeListResult> {
    const values: unknown[] = [];
    const filters: string[] = [];
    if (query.predictionGameId) {
      values.push(query.predictionGameId);
      filters.push(`prediction_game_id = $${values.length}`);
    }
    if (query.status) {
      values.push(query.status);
      filters.push(`status = $${values.length}`);
    }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const countResult = await getPool().query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM prizes ${where}`,
      values,
    );
    const pagedValues = [...values, query.limit, query.offset];
    const rows = await getPool().query<PrizeRow>(
      `${prizeSelect} ${where}
       ORDER BY created_at DESC, id DESC
       LIMIT $${pagedValues.length - 1} OFFSET $${pagedValues.length}`,
      pagedValues,
    );
    return { prizes: rows.rows.map(mapPrizeRow), total: Number(countResult.rows[0]?.count ?? 0) };
  }

  createPrize(input: CreatePrizeInput, actorId: string): Promise<CreatePrizeOutcome> {
    return inTransaction(async (client) => {
      const game = await client.query<{ exists: boolean }>(
        'SELECT EXISTS (SELECT 1 FROM prediction_games WHERE id = $1) AS exists',
        [input.predictionGameId],
      );
      if (!game.rows[0]?.exists) return { kind: 'game_not_found' };
      if (input.sponsorId) {
        const sponsor = await client.query<{ exists: boolean }>(
          'SELECT EXISTS (SELECT 1 FROM sponsors WHERE id = $1 AND is_active = TRUE) AS exists',
          [input.sponsorId],
        );
        if (!sponsor.rows[0]?.exists) return { kind: 'sponsor_not_found' };
      }
      const result = await client.query<PrizeRow>(
        `INSERT INTO prizes (
           prediction_game_id, sponsor_id, title, title_am, description, eligibility_rules
         ) VALUES ($1, $2, $3, $4, $5, $6::jsonb)
         RETURNING id, prediction_game_id, sponsor_id, title, title_am, description,
                   status, eligibility_rules, created_at, updated_at`,
        [
          input.predictionGameId,
          input.sponsorId,
          input.title,
          input.titleAm,
          input.description,
          JSON.stringify({ kind: 'exact_score', selection: 'earliest_exact_submission_v1' }),
        ],
      );
      const prize = mapPrizeRow(result.rows[0]!);
      await audit(client, actorId, 'prize.created', 'prize', prize.id, prize);
      return { kind: 'created', prize };
    });
  }

  activatePrize(prizeId: string, actorId: string): Promise<ActivatePrizeOutcome> {
    return inTransaction(async (client) => {
      const result = await client.query<PrizeRow>(
        `UPDATE prizes
         SET status = 'active'
         WHERE id = $1 AND status = 'draft'
         RETURNING id, prediction_game_id, sponsor_id, title, title_am, description,
                   status, eligibility_rules, created_at, updated_at`,
        [prizeId],
      );
      const row = result.rows[0];
      if (!row) {
        const exists = await client.query<{ exists: boolean }>(
          'SELECT EXISTS (SELECT 1 FROM prizes WHERE id = $1) AS exists', [prizeId],
        );
        return { kind: exists.rows[0]?.exists ? 'invalid_state' : 'not_found' };
      }
      const prize = mapPrizeRow(row);
      await audit(client, actorId, 'prize.activated', 'prize', prize.id, prize);
      return { kind: 'activated', prize };
    });
  }

  selectWinner(input: SelectWinnerInput): Promise<SelectWinnerOutcome> {
    return inTransaction(async (client) => {
      const prizeResult = await client.query<PrizeSelectionRow>(
        `SELECT
           prize.id AS prize_id,
           prize.status AS prize_status,
           prize.title_am AS prize_title_am,
           pg.id AS prediction_game_id,
           pg.status AS game_status,
           pg.title_am AS game_title_am,
           home_team.name_am AS home_team_name_am,
           away_team.name_am AS away_team_name_am,
           home_team.crest_url AS home_team_crest_url,
           away_team.crest_url AS away_team_crest_url,
           match.official_home_score,
           match.official_away_score,
           pg.winner_limit
         FROM prizes prize
         JOIN prediction_games pg ON pg.id = prize.prediction_game_id
         JOIN matches match ON match.id = pg.match_id
         JOIN teams home_team ON home_team.id = match.home_team_id
         JOIN teams away_team ON away_team.id = match.away_team_id
         WHERE prize.id = $1
         FOR UPDATE OF prize`,
        [input.prizeId],
      );
      const prize = prizeResult.rows[0];
      if (!prize) return { kind: 'not_found' };

      if (prize.prize_status !== 'active') return { kind: 'prize_inactive' };
      if (
        prize.game_status !== 'completed'
        || prize.official_home_score === null
        || prize.official_away_score === null
      ) return { kind: 'game_incomplete' };
      if (
        !prize.prize_title_am
        || !prize.game_title_am
        || !prize.home_team_name_am
        || !prize.away_team_name_am
      ) return { kind: 'missing_amharic' };

      const existingWinners = await readPrizeWinners(client, input.prizeId);
      if (existingWinners.length > 0) {
        const eligible = await client.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count
           FROM predictions prediction
           WHERE prediction.prediction_game_id = $1
             AND prediction.points = 3
             AND NOT EXISTS (
               SELECT 1 FROM prize_winners previous
               WHERE previous.prize_id = $2
                 AND previous.prediction_id = prediction.id
                 AND previous.status = 'disqualified'
             )`,
          [prize.prediction_game_id, input.prizeId],
        );
        return {
          kind: 'existing',
          selection: {
            prizeId: input.prizeId,
            winnerLimit: prize.winner_limit,
            eligibleCount: Number(eligible.rows[0]?.count ?? 0),
            winners: existingWinners,
            noWinnerBannerId: null,
          },
        };
      }

      const candidateResult = await client.query<CandidateRow>(
        `SELECT
           prediction.id AS prediction_id,
           prediction.participant_id,
           prediction.participant_name,
           prediction.home_score,
           prediction.away_score,
           prediction.submitted_at,
           COUNT(*) OVER ()::text AS eligible_count
         FROM predictions prediction
         WHERE prediction.prediction_game_id = $1
           AND prediction.points = 3
           AND NOT EXISTS (
             SELECT 1
             FROM prize_winners previous
             WHERE previous.prize_id = $2
               AND previous.prediction_id = prediction.id
               AND previous.status = 'disqualified'
           )
         ORDER BY prediction.submitted_at ASC, prediction.id ASC
         LIMIT $3`,
        [prize.prediction_game_id, input.prizeId, prize.winner_limit],
      );
      const candidates = candidateResult.rows;
      if (candidates.length === 0) {
        const sponsors = await readGameBannerSponsors(prize.prediction_game_id, client);
        const bannerSpec = createWinnerAnnouncementBannerSpec({
          copyApproval: { approvedByStaffId: input.actorId, approvedAt: input.selectedAt },
          predictionGameId: prize.prediction_game_id,
          prizeWinnerId: null,
          winners: [],
          gameTitleAm: prize.game_title_am,
          homeTeamNameAm: prize.home_team_name_am,
          awayTeamNameAm: prize.away_team_name_am,
          homeTeamCrestUrl: prize.home_team_crest_url,
          awayTeamCrestUrl: prize.away_team_crest_url,
          finalScore: `${prize.official_home_score} - ${prize.official_away_score}`,
          prizeTitleAm: prize.prize_title_am,
          sponsors,
        });
        const insertedBanner = await client.query<{ id: string }>(
          `INSERT INTO generated_banners (
             banner_type, prediction_game_id, prize_winner_id, width_px, height_px,
             template_version, copy_version, locale, copy_approved_by,
             copy_approved_at, render_payload
           ) VALUES ('winner_announcement', $1, NULL, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
           ON CONFLICT DO NOTHING
           RETURNING id`,
          [
            prize.prediction_game_id,
            bannerSpec.width,
            bannerSpec.height,
            bannerSpec.templateVersion,
            bannerSpec.copyVersion,
            bannerSpec.locale,
            input.actorId,
            input.selectedAt,
            JSON.stringify(bannerSpec),
          ],
        );
        const existingBanner = insertedBanner.rows[0] ?? (await client.query<{ id: string }>(
          `SELECT id
           FROM generated_banners
           WHERE prediction_game_id = $1
             AND banner_type = 'winner_announcement'
             AND prize_winner_id IS NULL
           ORDER BY created_at DESC, id DESC
           LIMIT 1`,
          [prize.prediction_game_id],
        )).rows[0];
        if (!existingBanner) throw new Error('The no-winner announcement banner could not be queued.');
        if (insertedBanner.rows[0]) {
          await audit(client, input.actorId, 'winner.not_found_banner_queued', 'generated_banner', existingBanner.id, {
            prizeId: input.prizeId,
            predictionGameId: prize.prediction_game_id,
            bannerId: existingBanner.id,
          });
        }
        return {
          kind: 'no_exact_prediction',
          selection: {
            prizeId: input.prizeId,
            winnerLimit: prize.winner_limit,
            eligibleCount: 0,
            winners: [],
            noWinnerBannerId: existingBanner.id,
          },
        };
      }

      const winnerIds: string[] = [];
      for (const candidate of candidates) {
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO prize_winners (
             prize_id, participant_id, prediction_id, display_name, selected_at,
             selected_by, eligibility_snapshot
           ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
           RETURNING id`,
          [
            input.prizeId,
            candidate.participant_id,
            candidate.prediction_id,
            candidate.participant_name,
            input.selectedAt,
            input.actorId,
            JSON.stringify({
              rule: 'exact_score',
              pointsRequired: 3,
              eligibleCount: Number(candidate.eligible_count),
              selectionAlgorithm: 'earliest-exact-submission-v1',
              submittedAt: candidate.submitted_at.toISOString(),
            }),
          ],
        );
        winnerIds.push(inserted.rows[0]!.id);
      }
      const primaryWinnerId = winnerIds[0]!;
      const sponsors = await readGameBannerSponsors(prize.prediction_game_id, client);
      const bannerSpec = createWinnerAnnouncementBannerSpec({
        copyApproval: { approvedByStaffId: input.actorId, approvedAt: input.selectedAt },
        predictionGameId: prize.prediction_game_id,
        prizeWinnerId: primaryWinnerId,
        winners: candidates.map((candidate, index) => ({
          prizeWinnerId: winnerIds[index]!,
          winnerName: candidate.participant_name,
          predictedScore: `${candidate.home_score} - ${candidate.away_score}`,
        })),
        gameTitleAm: prize.game_title_am,
        homeTeamNameAm: prize.home_team_name_am,
        awayTeamNameAm: prize.away_team_name_am,
        homeTeamCrestUrl: prize.home_team_crest_url,
        awayTeamCrestUrl: prize.away_team_crest_url,
        finalScore: `${prize.official_home_score} - ${prize.official_away_score}`,
        prizeTitleAm: prize.prize_title_am,
        sponsors,
      });
      const bannerResult = await client.query<{ id: string }>(
        `INSERT INTO generated_banners (
           banner_type, prediction_game_id, prize_winner_id, width_px, height_px,
           template_version, copy_version, locale, copy_approved_by,
           copy_approved_at, render_payload
         ) VALUES ('winner_announcement', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
         RETURNING id`,
        [
          prize.prediction_game_id,
          primaryWinnerId,
          bannerSpec.width,
          bannerSpec.height,
          bannerSpec.templateVersion,
          bannerSpec.copyVersion,
          bannerSpec.locale,
          input.actorId,
          input.selectedAt,
          JSON.stringify(bannerSpec),
        ],
      );
      await audit(client, input.actorId, 'winners.selected', 'prize_winner', primaryWinnerId, {
        prizeId: input.prizeId,
        winnerIds,
        predictionIds: candidates.map((candidate) => candidate.prediction_id),
        participantIds: candidates.map((candidate) => candidate.participant_id),
        eligibleCount: Number(candidates[0]!.eligible_count),
        winnerLimit: prize.winner_limit,
        bannerId: bannerResult.rows[0]!.id,
      });
      return {
        kind: 'selected',
        selection: {
          prizeId: input.prizeId,
          winnerLimit: prize.winner_limit,
          eligibleCount: Number(candidates[0]!.eligible_count),
          winners: await readPrizeWinners(client, input.prizeId),
          noWinnerBannerId: null,
        },
      };
    });
  }

  async findWinner(winnerId: string): Promise<WinnerPrivateRecord | null> {
    const result = await getPool().query<WinnerRow>(`${winnerSelect} WHERE winner.id = $1 LIMIT 1`, [winnerId]);
    return result.rows[0] ? mapWinnerRow(result.rows[0]) : null;
  }

  queueWinnerTelegram(winnerId: string, actorId: string): Promise<WinnerTelegramOutcome> {
    return inTransaction(async (client) => {
      const bannerResult = await client.query<{ id: string; prize_id: string }>(
        `SELECT banner.id, winner.prize_id
         FROM generated_banners banner
         JOIN prize_winners winner ON winner.id = banner.prize_winner_id
         WHERE winner.id = $1
           AND winner.status IN ('selected', 'announced')
           AND banner.banner_type = 'winner_announcement'
           AND banner.status = 'ready'
         ORDER BY banner.created_at DESC, banner.id DESC
         LIMIT 1
         FOR UPDATE OF winner`,
        [winnerId],
      );
      const bannerId = bannerResult.rows[0]?.id;
      const prizeId = bannerResult.rows[0]?.prize_id;
      if (!bannerId || !prizeId) {
        const exists = await client.query<{ exists: boolean }>(
          'SELECT EXISTS (SELECT 1 FROM prize_winners WHERE id = $1) AS exists',
          [winnerId],
        );
        return { kind: exists.rows[0]?.exists ? 'banner_not_ready' : 'not_found' };
      }
      const recipients = await client.query<{ count: number }>(
        `SELECT COUNT(*)::integer AS count
         FROM staff_users
         WHERE id = $1
           AND status = 'active'
           AND telegram_enabled = TRUE
           AND telegram_chat_id IS NOT NULL`,
        [actorId],
      );
      const recipientCount = recipients.rows[0]?.count ?? 0;
      if (recipientCount === 0) return { kind: 'telegram_not_configured' };

      const payload = JSON.stringify({ winnerId, requestedBy: actorId });
      const bannerQueued = await client.query<{ id: string }>(
        `INSERT INTO admin_notifications (staff_user_id, notification_type, banner_id, payload)
         SELECT staff.id, 'banner_ready', $1, $3::jsonb
         FROM staff_users staff
         WHERE staff.id = $4
           AND staff.status = 'active'
           AND staff.telegram_enabled = TRUE
           AND staff.telegram_chat_id IS NOT NULL
           AND NOT EXISTS (
             SELECT 1
             FROM admin_notifications existing
             WHERE existing.staff_user_id = staff.id
               AND existing.notification_type = 'banner_ready'
               AND existing.banner_id = $1
               AND existing.payload->>'winnerId' = $2
               AND (
                 existing.status IN ('pending', 'sent')
                 OR (existing.status = 'failed' AND existing.attempts < 5)
               )
           )
         RETURNING id`,
        [bannerId, winnerId, payload, actorId],
      );
      const contactQueued = await client.query<{ id: string }>(
        `INSERT INTO admin_notifications (
           staff_user_id, notification_type, payload, next_attempt_at
         )
         SELECT staff.id,
                'winner_selected',
                jsonb_build_object(
                  'winnerId', selected_winner.id::text,
                  'announcementWinnerId', $1::text,
                  'requestedBy', $2::text
                ),
                clock_timestamp() + INTERVAL '1 second'
         FROM staff_users staff
         JOIN prize_winners selected_winner
           ON selected_winner.prize_id = $3
          AND selected_winner.status IN ('selected', 'announced')
         WHERE staff.id = $4
           AND staff.status = 'active'
           AND staff.telegram_enabled = TRUE
           AND staff.telegram_chat_id IS NOT NULL
           AND NOT EXISTS (
             SELECT 1
             FROM admin_notifications existing
             WHERE existing.staff_user_id = staff.id
               AND existing.notification_type = 'winner_selected'
               AND existing.payload->>'winnerId' = selected_winner.id::text
               AND existing.payload->>'announcementWinnerId' = $1::text
               AND (
                 existing.status IN ('pending', 'sent')
                 OR (existing.status = 'failed' AND existing.attempts < 5)
               )
           )
         RETURNING id`,
        [winnerId, actorId, prizeId, actorId],
      );
      await audit(client, actorId, 'winner.telegram_queued', 'prize_winner', winnerId, {
        bannerId,
        recipientCount,
        messagesQueued: (bannerQueued.rowCount ?? 0) + (contactQueued.rowCount ?? 0),
        delivery: ['winner_banner', 'private_contact_for_each_winner'],
      });
      return { kind: 'queued', winner: await readWinner(client, winnerId) };
    });
  }

  queueNoWinnerTelegram(prizeId: string, actorId: string): Promise<NoWinnerTelegramOutcome> {
    return inTransaction(async (client) => {
      const bannerResult = await client.query<{ id: string }>(
        `SELECT banner.id
         FROM prizes prize
         JOIN generated_banners banner
           ON banner.prediction_game_id = prize.prediction_game_id
          AND banner.banner_type = 'winner_announcement'
          AND banner.prize_winner_id IS NULL
         WHERE prize.id = $1
           AND banner.status = 'ready'
         ORDER BY banner.created_at DESC, banner.id DESC
         LIMIT 1
         FOR UPDATE OF banner`,
        [prizeId],
      );
      const bannerId = bannerResult.rows[0]?.id;
      if (!bannerId) {
        const exists = await client.query<{ exists: boolean }>(
          'SELECT EXISTS (SELECT 1 FROM prizes WHERE id = $1) AS exists',
          [prizeId],
        );
        return { kind: exists.rows[0]?.exists ? 'banner_not_ready' : 'not_found' };
      }
      const recipients = await client.query<{ count: number }>(
        `SELECT COUNT(*)::integer AS count
         FROM staff_users
         WHERE id = $1
           AND status = 'active'
           AND telegram_enabled = TRUE
           AND telegram_chat_id IS NOT NULL`,
        [actorId],
      );
      if ((recipients.rows[0]?.count ?? 0) === 0) return { kind: 'telegram_not_configured' };

      const payload = JSON.stringify({ noWinner: true, prizeId, requestedBy: actorId });
      await client.query(
        `INSERT INTO admin_notifications (staff_user_id, notification_type, banner_id, payload)
         SELECT staff.id, 'banner_ready', $1, $2::jsonb
         FROM staff_users staff
         WHERE staff.id = $3
           AND staff.status = 'active'
           AND staff.telegram_enabled = TRUE
           AND staff.telegram_chat_id IS NOT NULL
           AND NOT EXISTS (
             SELECT 1 FROM admin_notifications existing
             WHERE existing.staff_user_id = staff.id
               AND existing.notification_type = 'banner_ready'
               AND existing.banner_id = $1
               AND (
                 existing.status IN ('pending', 'sent')
                 OR (existing.status = 'failed' AND existing.attempts < 5)
               )
           )`,
        [bannerId, payload, actorId],
      );
      await audit(client, actorId, 'winner.not_found_telegram_queued', 'generated_banner', bannerId, {
        prizeId,
        bannerId,
        delivery: ['no_winner_banner'],
      });
      return { kind: 'queued', bannerId };
    });
  }

  markContacted(winnerId: string, notes: string | null, actorId: string, at: Date): Promise<WinnerMutationOutcome> {
    return this.mutateWinner(winnerId, actorId, 'winner.contacted', async (client) => {
      const result = await client.query<{ id: string }>(
        `UPDATE prize_winners
         SET contacted_at = $2, contacted_by = $3, contact_notes = $4
         WHERE id = $1 AND status = 'selected'
         RETURNING id`,
        [winnerId, at, actorId, notes],
      );
      return Boolean(result.rows[0]);
    });
  }

  disqualifyWinner(winnerId: string, reason: string, actorId: string): Promise<WinnerMutationOutcome> {
    return this.mutateWinner(winnerId, actorId, 'winner.disqualified', async (client) => {
      const result = await client.query<{ id: string }>(
        `UPDATE prize_winners
         SET status = 'disqualified', disqualification_reason = $2
         WHERE id = $1 AND status = 'selected'
         RETURNING id`,
        [winnerId, reason],
      );
      if (!result.rows[0]) return false;
      await client.query(
        `UPDATE generated_banners
         SET status = 'failed', error_message = 'Winner was disqualified before announcement.'
         WHERE prize_winner_id = $1 AND status IN ('queued', 'generating', 'ready')`,
        [winnerId],
      );
      await client.query(
        `UPDATE admin_notifications
         SET status = 'failed', error_message = 'Winner was disqualified before delivery.'
         WHERE payload->>'winnerId' = $1 AND status IN ('pending', 'failed')`,
        [winnerId],
      );
      return true;
    });
  }

  announceWinner(winnerId: string, actorId: string, at: Date): Promise<WinnerMutationOutcome> {
    return this.mutateWinner(winnerId, actorId, 'winner.announced', async (client) => {
      const result = await client.query<{ prize_id: string }>(
        `UPDATE prize_winners winner
         SET status = 'announced', announced_at = $2
         WHERE winner.id = $1
           AND winner.status = 'selected'
           AND winner.contacted_at IS NOT NULL
           AND EXISTS (
             SELECT 1 FROM generated_banners banner
             WHERE banner.prize_winner_id = winner.id AND banner.status = 'ready'
           )
         RETURNING prize_id`,
        [winnerId, at],
      );
      const prizeId = result.rows[0]?.prize_id;
      if (!prizeId) return false;
      await client.query("UPDATE prizes SET status = 'awarded' WHERE id = $1", [prizeId]);
      return true;
    });
  }

  private mutateWinner(
    winnerId: string,
    actorId: string,
    action: string,
    mutation: (client: PoolClient) => Promise<boolean>,
  ): Promise<WinnerMutationOutcome> {
    return inTransaction(async (client) => {
      const exists = await client.query<{ exists: boolean }>(
        'SELECT EXISTS (SELECT 1 FROM prize_winners WHERE id = $1) AS exists', [winnerId],
      );
      if (!exists.rows[0]?.exists) return { kind: 'not_found' };
      if (!await mutation(client)) return { kind: 'invalid_state' };
      const winner = await readWinner(client, winnerId);
      await audit(client, actorId, action, 'prize_winner', winnerId, {
        status: winner.status,
        contactedAt: winner.contactedAt?.toISOString() ?? null,
        announcedAt: winner.announcedAt?.toISOString() ?? null,
      });
      return { kind: 'updated', winner };
    });
  }
}
