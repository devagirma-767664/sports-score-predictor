import type { PublicPredictionGame, PublicPredictionGameStatus, MatchStatus } from '@kickoff/shared';
import type { QueryResultRow } from 'pg';
import { getPool } from '../../db/pool.js';

export interface PublicGameRow extends QueryResultRow {
  game_id: string;
  game_title: string;
  game_title_am: string | null;
  game_status: PublicPredictionGameStatus;
  opens_at: Date;
  prediction_deadline_at: Date;
  is_featured: boolean;
  promotion_banner_url: string | null;
  match_id: string;
  match_status: MatchStatus;
  kickoff_at: Date;
  competition_name: string;
  competition_name_am: string | null;
  home_team_id: string;
  home_team_name: string;
  home_team_name_am: string | null;
  home_team_crest_url: string | null;
  away_team_id: string;
  away_team_name: string;
  away_team_name_am: string | null;
  away_team_crest_url: string | null;
}

export interface PublicGameRepository {
  listPublicGames(limit: number): Promise<PublicPredictionGame[]>;
  findPublicGameById(gameId: string): Promise<PublicPredictionGame | null>;
}

export function mapPublicGameRow(row: PublicGameRow): PublicPredictionGame {
  return {
    id: row.game_id,
    title: row.game_title,
    titleAm: row.game_title_am,
    status: row.game_status,
    opensAt: row.opens_at.toISOString(),
    predictionDeadlineAt: row.prediction_deadline_at.toISOString(),
    isFeatured: row.is_featured,
    promotionBannerUrl: row.promotion_banner_url,
    match: {
      id: row.match_id,
      competitionName: row.competition_name,
      competitionNameAm: row.competition_name_am,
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

const publicGameSelect = `
  SELECT
    pg.id AS game_id,
    pg.title AS game_title,
    pg.title_am AS game_title_am,
    CASE
      WHEN pg.status = 'published' AND clock_timestamp() >= pg.prediction_deadline_at THEN 'locked'
      ELSE pg.status
    END AS game_status,
    pg.opens_at,
    pg.prediction_deadline_at,
    pg.is_featured,
    NULL::text AS promotion_banner_url,
    m.id AS match_id,
    m.status AS match_status,
    m.kickoff_at,
    c.name AS competition_name,
    c.name_am AS competition_name_am,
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
  JOIN competitions c ON c.id = m.competition_id
  JOIN teams home_team ON home_team.id = m.home_team_id
  JOIN teams away_team ON away_team.id = m.away_team_id
`;

export class PostgresPublicGameRepository implements PublicGameRepository {
  async listPublicGames(limit: number): Promise<PublicPredictionGame[]> {
    const result = await getPool().query<PublicGameRow>(
      `${publicGameSelect}
       WHERE pg.status IN ('published', 'locked')
       ORDER BY
         CASE WHEN pg.status = 'published' AND clock_timestamp() < pg.prediction_deadline_at THEN 0 ELSE 1 END,
         pg.is_featured DESC,
         m.kickoff_at ASC,
         pg.id ASC
       LIMIT $1`,
      [limit],
    );

    return result.rows.map(mapPublicGameRow);
  }

  async findPublicGameById(gameId: string): Promise<PublicPredictionGame | null> {
    const result = await getPool().query<PublicGameRow>(
      `${publicGameSelect}
       WHERE pg.id = $1
         AND pg.status IN ('published', 'locked', 'completed')
       LIMIT 1`,
      [gameId],
    );

    return result.rows[0] ? mapPublicGameRow(result.rows[0]) : null;
  }
}
