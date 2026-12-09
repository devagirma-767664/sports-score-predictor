import type {
  AdminPredictionGame,
  GameArchiveReadiness,
  GameAutomationStatus,
  MatchStatus,
  PredictionGameStatus,
} from '@kickoff/shared';
import type { PoolClient, QueryResultRow } from 'pg';
import { getPool, inTransaction } from '../../db/pool.js';
import type {
  AdminGameListQuery,
  CreateGameDraftInput,
  EditPublishedGameInput,
  PublishGameInput,
  TransitionGameInput,
  UpdateGameDraftInput,
} from './admin-game.types.js';

export interface FixtureCandidate {
  id: string;
  status: MatchStatus;
  kickoffAt: Date;
}

export interface AdminGameRow extends QueryResultRow {
  game_id: string;
  game_title: string;
  game_title_am: string | null;
  game_status: PredictionGameStatus;
  opens_at: Date;
  prediction_deadline_at: Date;
  is_featured: boolean;
  winner_limit: number;
  published_at: Date | null;
  amharic_copy_reviewed_at: Date | null;
  game_created_at: Date;
  game_updated_at: Date;
  automation_enabled: boolean;
  automation_status: GameAutomationStatus;
  automation_last_checked_at: Date | null;
  automation_next_check_at: Date | null;
  automation_error: string | null;
  match_id: string;
  match_provider_id: string | null;
  provider_status: string | null;
  provider_last_synced_at: Date | null;
  match_status: MatchStatus;
  kickoff_at: Date;
  competition_name: string;
  competition_name_am: string | null;
  competition_code: string | null;
  home_team_id: string;
  home_team_name: string;
  home_team_name_am: string | null;
  home_team_crest_url: string | null;
  away_team_id: string;
  away_team_name: string;
  away_team_name_am: string | null;
  away_team_crest_url: string | null;
}

export interface AdminGameListResult {
  games: AdminPredictionGame[];
  total: number;
}

export interface AdminGameRepository {
  listGames(query: AdminGameListQuery): Promise<AdminGameListResult>;
  findGameById(gameId: string): Promise<AdminPredictionGame | null>;
  findFixtureCandidate(matchId: string): Promise<FixtureCandidate | null>;
  createDraft(input: CreateGameDraftInput, actorId: string): Promise<AdminPredictionGame | null>;
  updateDraft(
    gameId: string,
    input: UpdateGameDraftInput,
    actorId: string,
  ): Promise<AdminPredictionGame | null>;
  publishGame(input: PublishGameInput): Promise<AdminPredictionGame | null>;
  editPublishedGame(input: EditPublishedGameInput): Promise<
    | { kind: 'updated'; game: AdminPredictionGame }
    | { kind: 'not_found' | 'invalid_state' | 'has_predictions' }
  >;
  transitionGame(input: TransitionGameInput): Promise<AdminPredictionGame | null>;
  getArchiveReadiness(gameId: string): Promise<GameArchiveReadiness | null>;
  archiveCompletedGame(
    gameId: string,
    actorId: string,
    archivedAt: Date,
  ): Promise<'archived' | 'not_found' | 'not_completed' | 'telegram_pending'>;
  deleteGame(gameId: string, actorId: string): Promise<'deleted' | 'not_found' | 'has_activity'>;
}

interface ArchiveReadinessRow extends QueryResultRow {
  game_id: string;
  game_status: PredictionGameStatus;
  archived_at: Date | null;
  share_started: boolean;
  delivery_confirmed: boolean;
}

interface DeleteGameActivityRow extends QueryResultRow {
  has_predictions: boolean;
  has_prize: boolean;
  has_sponsor_target: boolean;
  has_exact_prediction: boolean;
  has_winner: boolean;
  prediction_count: number;
}

interface LeaderboardPeriodRow extends QueryResultRow {
  id: string;
  starts_at: Date;
  ends_at: Date;
}

export function isCompletedGameWithoutWinner(input: {
  gameStatus: PredictionGameStatus;
  matchStatus: MatchStatus;
  hasExactPrediction: boolean;
  hasWinner: boolean;
}): boolean {
  return input.gameStatus === 'completed'
    && input.matchStatus === 'final'
    && !input.hasExactPrediction
    && !input.hasWinner;
}

export function isDiscardableUnpublishedDraft(input: {
  gameStatus: PredictionGameStatus;
  hasPredictions: boolean;
  hasPrize: boolean;
  hasWinner: boolean;
}): boolean {
  return input.gameStatus === 'draft'
    && !input.hasPredictions
    && !input.hasPrize
    && !input.hasWinner;
}

const archiveReadinessSelect = `
  SELECT
    game.id AS game_id,
    game.status AS game_status,
    game.archived_at,
    EXISTS (
      SELECT 1
      FROM generated_banners banner
      JOIN admin_notifications notification ON notification.banner_id = banner.id
      WHERE banner.prediction_game_id = game.id
        AND banner.banner_type = 'winner_announcement'
        AND notification.notification_type = 'banner_ready'
    ) AS share_started,
    EXISTS (
      SELECT 1
      FROM prizes prize
      JOIN generated_banners banner
        ON banner.prediction_game_id = prize.prediction_game_id
       AND banner.banner_type = 'winner_announcement'
       AND banner.status = 'ready'
      JOIN prize_winners announcement_winner
        ON announcement_winner.id = banner.prize_winner_id
      JOIN admin_notifications banner_notification
        ON banner_notification.banner_id = banner.id
       AND banner_notification.notification_type = 'banner_ready'
       AND banner_notification.payload->>'winnerId' = announcement_winner.id::text
       AND banner_notification.status = 'sent'
      WHERE prize.prediction_game_id = game.id
        AND NOT EXISTS (
          SELECT 1
          FROM prize_winners winner
          WHERE winner.prize_id = prize.id
            AND winner.status IN ('selected', 'announced')
            AND NOT EXISTS (
              SELECT 1
              FROM admin_notifications contact_notification
              WHERE contact_notification.staff_user_id = banner_notification.staff_user_id
                AND contact_notification.notification_type = 'winner_selected'
                AND contact_notification.payload->>'winnerId' = winner.id::text
                AND (
                  contact_notification.payload->>'announcementWinnerId' = announcement_winner.id::text
                  OR contact_notification.payload->>'announcementWinnerId' IS NULL
                )
                AND contact_notification.status = 'sent'
            )
        )
    ) OR EXISTS (
      SELECT 1
      FROM generated_banners banner
      JOIN admin_notifications notification
        ON notification.banner_id = banner.id
       AND notification.notification_type = 'banner_ready'
       AND notification.status = 'sent'
      WHERE banner.prediction_game_id = game.id
        AND banner.banner_type = 'winner_announcement'
        AND banner.prize_winner_id IS NULL
        AND banner.status = 'ready'
    ) AS delivery_confirmed
  FROM prediction_games game
`;

function mapArchiveReadiness(row: ArchiveReadinessRow): GameArchiveReadiness {
  const status = row.archived_at
    ? 'archived'
    : row.game_status !== 'completed'
      ? 'not_ready'
      : row.delivery_confirmed
        ? 'ready'
        : row.share_started
          ? 'pending'
          : 'not_ready';
  return { gameId: row.game_id, status };
}

async function rebuildLeaderboardPeriodsContaining(client: PoolClient, kickoffAt: Date): Promise<void> {
  const periods = await client.query<LeaderboardPeriodRow>(
    `SELECT id, starts_at, ends_at
     FROM leaderboard_periods
     WHERE starts_at <= $1 AND ends_at > $1
     FOR UPDATE`,
    [kickoffAt],
  );

  for (const period of periods.rows) {
    await client.query('DELETE FROM leaderboard_entries WHERE period_id = $1', [period.id]);
    await client.query(
      `WITH aggregates AS (
         SELECT
           prediction.participant_id,
           (ARRAY_AGG(prediction.participant_name ORDER BY prediction.submitted_at DESC, prediction.id DESC))[1]
             AS display_name,
           SUM(prediction.points)::integer AS points,
           COUNT(*) FILTER (WHERE prediction.points = 3)::integer AS exact_predictions,
           COUNT(*) FILTER (WHERE prediction.points = 1)::integer AS correct_outcomes,
           MAX(prediction.submitted_at) AS last_prediction_at
         FROM predictions prediction
         JOIN prediction_games game ON game.id = prediction.prediction_game_id
         JOIN matches match ON match.id = game.match_id
         WHERE game.status = 'completed'
           AND match.status = 'final'
           AND prediction.scored_at IS NOT NULL
           AND match.kickoff_at >= $2
           AND match.kickoff_at < $3
         GROUP BY prediction.participant_id
       ), ranked AS (
         SELECT *, DENSE_RANK() OVER (
           ORDER BY points DESC, exact_predictions DESC, last_prediction_at ASC, participant_id ASC
         )::integer AS rank
         FROM aggregates
       )
       INSERT INTO leaderboard_entries (
         period_id, participant_id, display_name, points, exact_predictions,
         correct_outcomes, last_prediction_at, rank
       )
       SELECT $1, participant_id, display_name, points, exact_predictions,
              correct_outcomes, last_prediction_at, rank
       FROM ranked`,
      [period.id, period.starts_at, period.ends_at],
    );
  }
}

export function mapAdminGameRow(row: AdminGameRow): AdminPredictionGame {
  return {
    id: row.game_id,
    title: row.game_title,
    titleAm: row.game_title_am,
    status: row.game_status,
    opensAt: row.opens_at.toISOString(),
    predictionDeadlineAt: row.prediction_deadline_at.toISOString(),
    isFeatured: row.is_featured,
    winnerLimit: row.winner_limit,
    publishedAt: row.published_at?.toISOString() ?? null,
    amharicCopyReviewedAt: row.amharic_copy_reviewed_at?.toISOString() ?? null,
    createdAt: row.game_created_at.toISOString(),
    updatedAt: row.game_updated_at.toISOString(),
    automation: {
      enabled: row.automation_enabled,
      status: row.automation_status,
      lastCheckedAt: row.automation_last_checked_at?.toISOString() ?? null,
      nextCheckAt: row.automation_next_check_at?.toISOString() ?? null,
      error: row.automation_error,
    },
    match: {
      id: row.match_id,
      providerId: row.match_provider_id,
      providerStatus: row.provider_status,
      providerLastSyncedAt: row.provider_last_synced_at?.toISOString() ?? null,
      competitionName: row.competition_name,
      competitionNameAm: row.competition_name_am,
      competitionCode: row.competition_code,
      homeTeam: {
        id: row.home_team_id,
        name: row.home_team_name,
        nameAm: row.home_team_name_am,
        crestUrl: row.home_team_crest_url,
      },
      awayTeam: {
        id: row.away_team_id,
        name: row.away_team_name,
        nameAm: row.away_team_name_am,
        crestUrl: row.away_team_crest_url,
      },
      kickoffAt: row.kickoff_at.toISOString(),
      status: row.match_status,
    },
  };
}

const adminGameSelect = `
  SELECT
    pg.id AS game_id,
    pg.title AS game_title,
    pg.title_am AS game_title_am,
    pg.status AS game_status,
    pg.opens_at,
    pg.prediction_deadline_at,
    pg.is_featured,
    pg.winner_limit,
    pg.published_at,
    pg.amharic_copy_reviewed_at,
    pg.created_at AS game_created_at,
    pg.updated_at AS game_updated_at,
    pg.automation_enabled,
    pg.automation_status,
    pg.automation_last_checked_at,
    pg.automation_next_check_at,
    pg.automation_error,
    m.id AS match_id,
    m.provider_id AS match_provider_id,
    m.provider_status,
    m.provider_last_synced_at,
    m.status AS match_status,
    m.kickoff_at,
    competition.name AS competition_name,
    competition.name_am AS competition_name_am,
    competition.provider_code AS competition_code,
    home_team.id AS home_team_id,
    home_team.name AS home_team_name,
    home_team.name_am AS home_team_name_am,
    home_team.crest_url AS home_team_crest_url,
    away_team.id AS away_team_id,
    away_team.name AS away_team_name,
    away_team.name_am AS away_team_name_am,
    away_team.crest_url AS away_team_crest_url
  FROM prediction_games pg
  JOIN matches m ON m.id = pg.match_id
  JOIN competitions competition ON competition.id = m.competition_id
  JOIN teams home_team ON home_team.id = m.home_team_id
  JOIN teams away_team ON away_team.id = m.away_team_id
`;

function buildFilters(query: AdminGameListQuery): { clause: string; values: unknown[] } {
  const filters: string[] = ['pg.archived_at IS NULL'];
  const values: unknown[] = [];

  if (query.search) {
    values.push(`%${query.search}%`);
    const parameter = `$${values.length}`;
    filters.push(`(
      pg.title ILIKE ${parameter}
      OR pg.title_am ILIKE ${parameter}
      OR competition.name ILIKE ${parameter}
      OR competition.name_am ILIKE ${parameter}
      OR home_team.name ILIKE ${parameter}
      OR home_team.name_am ILIKE ${parameter}
      OR away_team.name ILIKE ${parameter}
      OR away_team.name_am ILIKE ${parameter}
    )`);
  }
  if (query.status) {
    values.push(query.status);
    filters.push(`pg.status = $${values.length}`);
  }

  return {
    clause: filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '',
    values,
  };
}

async function readGame(client: PoolClient, gameId: string): Promise<AdminPredictionGame> {
  const result = await client.query<AdminGameRow>(`${adminGameSelect} WHERE pg.id = $1`, [gameId]);
  const row = result.rows[0];
  if (!row) throw new Error('The prediction game could not be read.');
  return mapAdminGameRow(row);
}

async function writeAudit(
  client: PoolClient,
  actorId: string,
  action: string,
  gameId: string,
  beforeState: AdminPredictionGame | null,
  afterState: AdminPredictionGame,
  context: Record<string, unknown> = {},
): Promise<void> {
  await client.query(
    `INSERT INTO audit_logs (
       actor_id, action, entity_type, entity_id, before_state, after_state
     ) VALUES ($1, $2, 'prediction_game', $3, $4::jsonb, $5::jsonb)`,
    [
      actorId,
      action,
      gameId,
      beforeState ? JSON.stringify(beforeState) : null,
      JSON.stringify({ ...afterState, ...context }),
    ],
  );
}

export class PostgresAdminGameRepository implements AdminGameRepository {
  async listGames(query: AdminGameListQuery): Promise<AdminGameListResult> {
    const filters = buildFilters(query);
    const countResult = await getPool().query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM prediction_games pg
       JOIN matches m ON m.id = pg.match_id
       JOIN competitions competition ON competition.id = m.competition_id
       JOIN teams home_team ON home_team.id = m.home_team_id
       JOIN teams away_team ON away_team.id = m.away_team_id
       ${filters.clause}`,
      filters.values,
    );
    const values = [...filters.values, query.limit, query.offset];
    const gamesResult = await getPool().query<AdminGameRow>(
      `${adminGameSelect}
       ${filters.clause}
       ORDER BY pg.created_at DESC, pg.id DESC
       LIMIT $${values.length - 1}
       OFFSET $${values.length}`,
      values,
    );

    return {
      games: gamesResult.rows.map(mapAdminGameRow),
      total: Number(countResult.rows[0]?.count ?? 0),
    };
  }

  async findGameById(gameId: string): Promise<AdminPredictionGame | null> {
    const result = await getPool().query<AdminGameRow>(
      `${adminGameSelect} WHERE pg.id = $1 LIMIT 1`,
      [gameId],
    );
    return result.rows[0] ? mapAdminGameRow(result.rows[0]) : null;
  }

  async getArchiveReadiness(gameId: string): Promise<GameArchiveReadiness | null> {
    const result = await getPool().query<ArchiveReadinessRow>(
      `${archiveReadinessSelect} WHERE game.id = $1 LIMIT 1`,
      [gameId],
    );
    return result.rows[0] ? mapArchiveReadiness(result.rows[0]) : null;
  }

  async findFixtureCandidate(matchId: string): Promise<FixtureCandidate | null> {
    const result = await getPool().query<{
      id: string;
      status: MatchStatus;
      kickoff_at: Date;
    }>(
      `SELECT id, status, kickoff_at
       FROM matches
       WHERE id = $1
       LIMIT 1`,
      [matchId],
    );
    const row = result.rows[0];
    return row ? { id: row.id, status: row.status, kickoffAt: row.kickoff_at } : null;
  }

  async createDraft(input: CreateGameDraftInput, actorId: string): Promise<AdminPredictionGame | null> {
    return inTransaction(async (client) => {
      const insertResult = await client.query<{ id: string }>(
        `INSERT INTO prediction_games (
           match_id, title, title_am, opens_at, prediction_deadline_at, is_featured, created_by
         )
         SELECT id, $2, $3, $4, $5, $6, $7
         FROM matches
         WHERE id = $1 AND status = 'scheduled'
         ON CONFLICT (match_id) DO NOTHING
         RETURNING id`,
        [
          input.matchId,
          input.title,
          input.titleAm,
          input.opensAt,
          input.predictionDeadlineAt,
          input.isFeatured,
          actorId,
        ],
      );
      const gameId = insertResult.rows[0]?.id;
      if (!gameId) return null;

      const game = await readGame(client, gameId);
      await writeAudit(client, actorId, 'game.created', gameId, null, game);
      return game;
    });
  }

  async updateDraft(
    gameId: string,
    input: UpdateGameDraftInput,
    actorId: string,
  ): Promise<AdminPredictionGame | null> {
    return inTransaction(async (client) => {
      const beforeResult = await client.query<AdminGameRow>(
        `${adminGameSelect} WHERE pg.id = $1 FOR UPDATE OF pg`,
        [gameId],
      );
      const beforeRow = beforeResult.rows[0];
      if (!beforeRow || beforeRow.game_status !== 'draft') return null;
      const before = mapAdminGameRow(beforeRow);

      await client.query(
        `UPDATE prediction_games
         SET title = $2,
             title_am = $3,
             opens_at = $4,
             prediction_deadline_at = $5,
             is_featured = $6
         WHERE id = $1`,
        [gameId, input.title, input.titleAm, input.opensAt, input.predictionDeadlineAt, input.isFeatured],
      );
      const after = await readGame(client, gameId);
      await writeAudit(client, actorId, 'game.updated', gameId, before, after);
      return after;
    });
  }

  async publishGame(input: PublishGameInput): Promise<AdminPredictionGame | null> {
    return inTransaction(async (client) => {
      const beforeResult = await client.query<AdminGameRow>(
        `${adminGameSelect} WHERE pg.id = $1 FOR UPDATE OF pg`,
        [input.gameId],
      );
      const beforeRow = beforeResult.rows[0];
      if (
        !beforeRow
        || beforeRow.game_status !== 'draft'
        || beforeRow.game_updated_at.getTime() !== input.expectedUpdatedAt.getTime()
      ) return null;
      const before = mapAdminGameRow(beforeRow);

      await client.query(
        `UPDATE prediction_games
         SET status = 'published',
             published_by = $2,
             published_at = $3,
             amharic_copy_reviewed_by = $2,
             amharic_copy_reviewed_at = $3,
             automation_enabled = $4,
             automation_status = CASE WHEN $4 THEN 'scheduled' ELSE 'manual' END,
             automation_next_check_at = CASE WHEN $4 THEN LEAST($3, prediction_deadline_at) ELSE NULL END,
             automation_error = NULL,
             winner_limit = $5
         WHERE id = $1`,
        [
          input.gameId,
          input.actorId,
          input.publishedAt,
          beforeRow.match_provider_id !== null,
          input.winnerLimit,
        ],
      );

      const after = await readGame(client, input.gameId);
      await writeAudit(client, input.actorId, 'game.published', input.gameId, before, after);
      return after;
    });
  }

  editPublishedGame(input: EditPublishedGameInput): Promise<
    | { kind: 'updated'; game: AdminPredictionGame }
    | { kind: 'not_found' | 'invalid_state' | 'has_predictions' }
  > {
    return inTransaction(async (client) => {
      const beforeResult = await client.query<AdminGameRow>(
        `${adminGameSelect} WHERE pg.id = $1 FOR UPDATE OF pg, m`,
        [input.gameId],
      );
      const beforeRow = beforeResult.rows[0];
      if (!beforeRow) return { kind: 'not_found' };
      if (
        beforeRow.game_status !== 'published'
        || beforeRow.match_provider_id !== null
        || beforeRow.game_updated_at.getTime() !== input.expectedUpdatedAt.getTime()
      ) return { kind: 'invalid_state' };

      const predictions = await client.query<{ exists: boolean }>(
        'SELECT EXISTS (SELECT 1 FROM predictions WHERE prediction_game_id = $1) AS exists',
        [input.gameId],
      );
      if (predictions.rows[0]?.exists) return { kind: 'has_predictions' };
      const before = mapAdminGameRow(beforeRow);

      const competition = await client.query<{ id: string }>(
        `INSERT INTO competitions (name, name_am, country)
         VALUES ($1, $2, 'International')
         ON CONFLICT ((LOWER(name))) DO UPDATE SET name_am = EXCLUDED.name_am
         RETURNING id`,
        [input.competitionName, input.competitionNameAm],
      );
      const saveTeam = (name: string, nameAm: string, crestUrl: string | null) => client.query<{ id: string }>(
        `INSERT INTO teams (name, name_am, crest_url)
         VALUES ($1, $2, $3)
         ON CONFLICT ((LOWER(name))) DO UPDATE
           SET name_am = EXCLUDED.name_am,
               crest_url = COALESCE(EXCLUDED.crest_url, teams.crest_url)
         RETURNING id`,
        [name, nameAm, crestUrl],
      );
      const [homeTeam, awayTeam] = await Promise.all([
        saveTeam(input.homeTeamName, input.homeTeamNameAm, input.homeTeamCrestUrl),
        saveTeam(input.awayTeamName, input.awayTeamNameAm, input.awayTeamCrestUrl),
      ]);
      const competitionId = competition.rows[0]!.id;
      const homeTeamId = homeTeam.rows[0]!.id;
      const awayTeamId = awayTeam.rows[0]!.id;
      if (homeTeamId === awayTeamId) return { kind: 'invalid_state' };

      await client.query(
        `UPDATE matches
         SET competition_id = $2, home_team_id = $3, away_team_id = $4, kickoff_at = $5
         WHERE id = $1`,
        [beforeRow.match_id, competitionId, homeTeamId, awayTeamId, input.kickoffAt],
      );
      await client.query(
        `UPDATE prediction_games
         SET title = $2, title_am = $3, prediction_deadline_at = $4,
             amharic_copy_reviewed_by = $5, amharic_copy_reviewed_at = clock_timestamp()
         WHERE id = $1`,
        [input.gameId, input.title, input.titleAm, input.kickoffAt, input.actorId],
      );
      const after = await readGame(client, input.gameId);
      await writeAudit(client, input.actorId, 'game.edited_after_publication', input.gameId, before, after);
      return { kind: 'updated', game: after };
    });
  }

  async transitionGame(input: TransitionGameInput): Promise<AdminPredictionGame | null> {
    return inTransaction(async (client) => {
      const beforeResult = await client.query<AdminGameRow>(
        `${adminGameSelect} WHERE pg.id = $1 FOR UPDATE OF pg`,
        [input.gameId],
      );
      const beforeRow = beforeResult.rows[0];
      if (!beforeRow || beforeRow.game_status !== input.expectedStatus) return null;
      const before = mapAdminGameRow(beforeRow);

      await client.query(
        `UPDATE prediction_games
         SET status = $2
         WHERE id = $1`,
        [input.gameId, input.nextStatus],
      );
      const after = await readGame(client, input.gameId);
      await writeAudit(
        client,
        input.actorId,
        `game.${input.nextStatus}`,
        input.gameId,
        before,
        after,
        input.reason ? { reason: input.reason } : {},
      );
      return after;
    });
  }

  archiveCompletedGame(
    gameId: string,
    actorId: string,
    archivedAt: Date,
  ): Promise<'archived' | 'not_found' | 'not_completed' | 'telegram_pending'> {
    return inTransaction(async (client) => {
      const readinessResult = await client.query<ArchiveReadinessRow>(
        `${archiveReadinessSelect} WHERE game.id = $1 FOR UPDATE OF game`,
        [gameId],
      );
      const row = readinessResult.rows[0];
      if (!row) return 'not_found';
      if (row.archived_at) return 'archived';
      if (row.game_status !== 'completed') return 'not_completed';
      if (!row.delivery_confirmed) return 'telegram_pending';

      const before = await readGame(client, gameId);
      await client.query(
        'UPDATE prediction_games SET archived_at = $2 WHERE id = $1',
        [gameId, archivedAt],
      );
      const after = await readGame(client, gameId);
      await writeAudit(client, actorId, 'game.archived', gameId, before, after, {
        archivedAt: archivedAt.toISOString(),
        reason: 'telegram_result_announcement_delivered',
      });
      return 'archived';
    });
  }

  deleteGame(gameId: string, actorId: string): Promise<'deleted' | 'not_found' | 'has_activity'> {
    return inTransaction(async (client) => {
      const beforeResult = await client.query<AdminGameRow>(
        `${adminGameSelect} WHERE pg.id = $1 FOR UPDATE OF pg`,
        [gameId],
      );
      const beforeRow = beforeResult.rows[0];
      if (!beforeRow) return 'not_found';
      const before = mapAdminGameRow(beforeRow);
      const activityResult = await client.query<DeleteGameActivityRow>(
        `SELECT
           EXISTS (SELECT 1 FROM predictions WHERE prediction_game_id = $1) AS has_predictions,
           EXISTS (SELECT 1 FROM prizes WHERE prediction_game_id = $1) AS has_prize,
           EXISTS (SELECT 1 FROM sponsor_campaign_targets WHERE prediction_game_id = $1) AS has_sponsor_target,
           EXISTS (
             SELECT 1 FROM predictions
             WHERE prediction_game_id = $1 AND points = 3
           ) AS has_exact_prediction,
           EXISTS (
             SELECT 1
             FROM prizes prize
             JOIN prize_winners winner ON winner.prize_id = prize.id
             WHERE prize.prediction_game_id = $1
           ) AS has_winner,
           (SELECT COUNT(*)::integer FROM predictions WHERE prediction_game_id = $1) AS prediction_count`,
        [gameId],
      );
      const activity = activityResult.rows[0];
      if (!activity) return 'not_found';
      const isCompletedWithoutWinner = isCompletedGameWithoutWinner({
        gameStatus: before.status,
        matchStatus: before.match.status,
        hasExactPrediction: activity.has_exact_prediction,
        hasWinner: activity.has_winner,
      });
      const isDiscardableDraft = isDiscardableUnpublishedDraft({
        gameStatus: before.status,
        hasPredictions: activity.has_predictions,
        hasPrize: activity.has_prize,
        hasWinner: activity.has_winner,
      });
      const hasProtectedActivity = activity.has_predictions
        || activity.has_prize
        || (activity.has_sponsor_target && !isDiscardableDraft)
        || before.status === 'completed'
        || (before.match.status === 'final' && !isDiscardableDraft);
      if (hasProtectedActivity && !isCompletedWithoutWinner && !isDiscardableDraft) return 'has_activity';

      await client.query(
        `DELETE FROM admin_notifications
         WHERE banner_id IN (SELECT id FROM generated_banners WHERE prediction_game_id = $1)`,
        [gameId],
      );
      await client.query('DELETE FROM generated_banners WHERE prediction_game_id = $1', [gameId]);
      if (isCompletedWithoutWinner) {
        await client.query('DELETE FROM prizes WHERE prediction_game_id = $1', [gameId]);
        await client.query(
          'DELETE FROM idempotency_keys WHERE request_path = $1',
          [`/api/v1/games/${gameId}/predictions`],
        );
        await client.query('DELETE FROM predictions WHERE prediction_game_id = $1', [gameId]);
      }
      let discardedSponsorCampaignCount = 0;
      if (isDiscardableDraft && activity.has_sponsor_target) {
        const discardedCampaigns = await client.query<{ id: string }>(
          `DELETE FROM sponsor_campaigns campaign
           USING sponsor_campaign_targets target
           WHERE campaign.id = target.campaign_id
             AND target.prediction_game_id = $1
             AND campaign.status = 'draft'
             AND NOT EXISTS (
               SELECT 1 FROM sponsor_events event WHERE event.campaign_id = campaign.id
             )
             AND NOT EXISTS (
               SELECT 1
               FROM sponsor_campaign_targets other_target
               WHERE other_target.campaign_id = campaign.id
                 AND other_target.id <> target.id
             )
           RETURNING campaign.id`,
          [gameId],
        );
        discardedSponsorCampaignCount = discardedCampaigns.rowCount ?? 0;
      }
      await client.query('DELETE FROM prediction_games WHERE id = $1', [gameId]);
      await client.query(
        `DELETE FROM matches
         WHERE id = $1 AND provider_id IS NULL
           AND NOT EXISTS (SELECT 1 FROM prediction_games WHERE match_id = $1)`,
        [before.match.id],
      );
      if (isCompletedWithoutWinner) {
        await rebuildLeaderboardPeriodsContaining(client, new Date(before.match.kickoffAt));
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, before_state, after_state)
         VALUES ($1, $2, 'prediction_game', $3, $4::jsonb, $5::jsonb)`,
        [
          actorId,
          isCompletedWithoutWinner ? 'game.completed_without_winner_deleted'
            : isDiscardableDraft ? 'game.unpublished_draft_deleted' : 'game.deleted',
          gameId,
          JSON.stringify(before),
          JSON.stringify(isCompletedWithoutWinner
            ? { reason: 'no_exact_prediction', predictionsRemoved: activity.prediction_count }
            : isDiscardableDraft
              ? { reason: 'unpublished_draft', discardedSponsorCampaigns: discardedSponsorCampaignCount }
              : { reason: 'no_activity' }),
        ],
      );
      return 'deleted';
    });
  }
}
