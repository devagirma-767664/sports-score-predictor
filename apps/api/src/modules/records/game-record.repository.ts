import type { AdminGameRecord } from '@kickoff/shared';
import type { QueryResultRow } from 'pg';
import { getPool } from '../../db/pool.js';

interface GameRecordRow extends QueryResultRow {
  game_id: string;
  game_title: string;
  game_title_am: string | null;
  competition_name: string;
  competition_name_am: string | null;
  kickoff_at: Date;
  archived_at: Date;
  home_team_name: string;
  home_team_name_am: string | null;
  home_team_crest_url: string | null;
  official_home_score: number;
  away_team_name: string;
  away_team_name_am: string | null;
  away_team_crest_url: string | null;
  official_away_score: number;
  participant_count: string;
  exact_prediction_count: string;
  winner_names: string[] | null;
  winner_banner_url: string | null;
}

export interface GameRecordListResult {
  records: AdminGameRecord[];
  total: number;
}

export interface GameRecordRepository {
  list(limit: number, offset: number): Promise<GameRecordListResult>;
}

export function mapGameRecordRow(row: GameRecordRow): AdminGameRecord {
  return {
    gameId: row.game_id,
    title: row.game_title,
    titleAm: row.game_title_am,
    competitionName: row.competition_name,
    competitionNameAm: row.competition_name_am,
    kickoffAt: row.kickoff_at.toISOString(),
    archivedAt: row.archived_at.toISOString(),
    homeTeam: {
      name: row.home_team_name,
      nameAm: row.home_team_name_am,
      crestUrl: row.home_team_crest_url,
      score: row.official_home_score,
    },
    awayTeam: {
      name: row.away_team_name,
      nameAm: row.away_team_name_am,
      crestUrl: row.away_team_crest_url,
      score: row.official_away_score,
    },
    participantCount: Number(row.participant_count),
    exactPredictionCount: Number(row.exact_prediction_count),
    winnerNames: row.winner_names ?? [],
    winnerBannerUrl: row.winner_banner_url,
  };
}

export class PostgresGameRecordRepository implements GameRecordRepository {
  async list(limit: number, offset: number): Promise<GameRecordListResult> {
    const [countResult, rows] = await Promise.all([
      getPool().query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM prediction_games WHERE archived_at IS NOT NULL',
      ),
      getPool().query<GameRecordRow>(
        `SELECT
           game.id AS game_id,
           game.title AS game_title,
           game.title_am AS game_title_am,
           competition.name AS competition_name,
           competition.name_am AS competition_name_am,
           match.kickoff_at,
           game.archived_at,
           home_team.name AS home_team_name,
           home_team.name_am AS home_team_name_am,
           home_team.crest_url AS home_team_crest_url,
           match.official_home_score,
           away_team.name AS away_team_name,
           away_team.name_am AS away_team_name_am,
           away_team.crest_url AS away_team_crest_url,
           match.official_away_score,
           (SELECT COUNT(*)::text FROM predictions WHERE prediction_game_id = game.id) AS participant_count,
           (
             SELECT COUNT(*)::text
             FROM predictions prediction
             WHERE prediction.prediction_game_id = game.id
               AND prediction.home_score = match.official_home_score
               AND prediction.away_score = match.official_away_score
           ) AS exact_prediction_count,
           (
             SELECT ARRAY_AGG(winner.display_name ORDER BY winner_prediction.submitted_at, winner_prediction.id)
             FROM prizes prize
             JOIN prize_winners winner ON winner.prize_id = prize.id
             JOIN predictions winner_prediction ON winner_prediction.id = winner.prediction_id
             WHERE prize.prediction_game_id = game.id
               AND winner.status IN ('selected', 'announced')
           ) AS winner_names,
           (
             SELECT banner.public_url
             FROM generated_banners banner
             WHERE banner.prediction_game_id = game.id
               AND banner.banner_type = 'winner_announcement'
               AND banner.status = 'ready'
             ORDER BY banner.created_at DESC, banner.id DESC
             LIMIT 1
           ) AS winner_banner_url
         FROM prediction_games game
         JOIN matches match ON match.id = game.match_id
         JOIN competitions competition ON competition.id = match.competition_id
         JOIN teams home_team ON home_team.id = match.home_team_id
         JOIN teams away_team ON away_team.id = match.away_team_id
         WHERE game.archived_at IS NOT NULL
           AND match.official_home_score IS NOT NULL
           AND match.official_away_score IS NOT NULL
         ORDER BY game.archived_at DESC, game.id DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset],
      ),
    ]);
    return {
      records: rows.rows.map(mapGameRecordRow),
      total: Number(countResult.rows[0]?.count ?? 0),
    };
  }
}
