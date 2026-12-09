import type { AdminFixtureSummary, MatchStatus } from '@kickoff/shared';
import type { PoolClient, QueryResultRow } from 'pg';
import { getPool, inTransaction } from '../../db/pool.js';
import type {
  CreateManualFixtureInput,
  FixtureListQuery,
  ManualCompetitionInput,
  ManualTeamInput,
} from './fixture.types.js';

export interface AdminFixtureRow extends QueryResultRow {
  match_id: string;
  match_provider_id: string | null;
  provider_status: string | null;
  provider_last_synced_at: Date | null;
  match_status: MatchStatus;
  kickoff_at: Date;
  official_home_score: number | null;
  official_away_score: number | null;
  match_created_at: Date;
  competition_id: string;
  competition_name: string;
  competition_name_am: string | null;
  competition_country: string | null;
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

export interface FixtureListResult {
  fixtures: AdminFixtureSummary[];
  total: number;
}

export interface AdminFixtureRepository {
  listFixtures(query: FixtureListQuery): Promise<FixtureListResult>;
  createManualFixture(
    input: CreateManualFixtureInput,
    actorId: string,
  ): Promise<AdminFixtureSummary | null>;
}

export function mapAdminFixtureRow(row: AdminFixtureRow): AdminFixtureSummary {
  return {
    id: row.match_id,
    providerId: row.match_provider_id,
    providerStatus: row.provider_status,
    providerLastSyncedAt: row.provider_last_synced_at?.toISOString() ?? null,
    competition: {
      id: row.competition_id,
      name: row.competition_name,
      nameAm: row.competition_name_am,
      country: row.competition_country,
      code: row.competition_code,
    },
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
    officialHomeScore: row.official_home_score,
    officialAwayScore: row.official_away_score,
    createdAt: row.match_created_at.toISOString(),
  };
}

const fixtureSelect = `
  SELECT
    m.id AS match_id,
    m.provider_id AS match_provider_id,
    m.provider_status,
    m.provider_last_synced_at,
    m.status AS match_status,
    m.kickoff_at,
    m.official_home_score,
    m.official_away_score,
    m.created_at AS match_created_at,
    competition.id AS competition_id,
    competition.name AS competition_name,
    competition.name_am AS competition_name_am,
    competition.country AS competition_country,
    competition.provider_code AS competition_code,
    home_team.id AS home_team_id,
    home_team.name AS home_team_name,
    home_team.name_am AS home_team_name_am,
    home_team.crest_url AS home_team_crest_url,
    away_team.id AS away_team_id,
    away_team.name AS away_team_name,
    away_team.name_am AS away_team_name_am,
    away_team.crest_url AS away_team_crest_url
  FROM matches m
  JOIN competitions competition ON competition.id = m.competition_id
  JOIN teams home_team ON home_team.id = m.home_team_id
  JOIN teams away_team ON away_team.id = m.away_team_id
`;

function buildFilters(query: FixtureListQuery): { clause: string; values: unknown[] } {
  const filters: string[] = [];
  const values: unknown[] = [];

  if (query.search) {
    values.push(`%${query.search}%`);
    const parameter = `$${values.length}`;
    filters.push(`(
      competition.name ILIKE ${parameter}
      OR competition.name_am ILIKE ${parameter}
      OR home_team.name ILIKE ${parameter}
      OR home_team.name_am ILIKE ${parameter}
      OR away_team.name ILIKE ${parameter}
      OR away_team.name_am ILIKE ${parameter}
    )`);
  }

  if (query.status) {
    values.push(query.status);
    filters.push(`m.status = $${values.length}`);
  }

  return {
    clause: filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '',
    values,
  };
}

async function upsertCompetition(client: PoolClient, input: ManualCompetitionInput): Promise<string> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO competitions (name, name_am, country)
     VALUES ($1, $2, $3)
     ON CONFLICT ((LOWER(name))) DO UPDATE
       SET name_am = COALESCE(competitions.name_am, EXCLUDED.name_am),
           country = COALESCE(competitions.country, EXCLUDED.country)
     RETURNING id`,
    [input.name, input.nameAm, input.country],
  );
  const id = result.rows[0]?.id;
  if (!id) throw new Error('The fixture competition could not be saved.');
  return id;
}

async function upsertTeam(client: PoolClient, input: ManualTeamInput): Promise<string> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO teams (name, name_am, crest_url)
     VALUES ($1, $2, $3)
     ON CONFLICT ((LOWER(name))) DO UPDATE
       SET name_am = COALESCE(teams.name_am, EXCLUDED.name_am),
           crest_url = COALESCE(teams.crest_url, EXCLUDED.crest_url)
     RETURNING id`,
    [input.name, input.nameAm, input.crestUrl],
  );
  const id = result.rows[0]?.id;
  if (!id) throw new Error('The fixture team could not be saved.');
  return id;
}

export class PostgresAdminFixtureRepository implements AdminFixtureRepository {
  async listFixtures(query: FixtureListQuery): Promise<FixtureListResult> {
    const filters = buildFilters(query);
    const countQuery = `
      SELECT COUNT(*)::text AS count
      FROM matches m
      JOIN competitions competition ON competition.id = m.competition_id
      JOIN teams home_team ON home_team.id = m.home_team_id
      JOIN teams away_team ON away_team.id = m.away_team_id
      ${filters.clause}
    `;
    const exactCountResult = await getPool().query<{ count: string }>(countQuery, filters.values);

    const values = [...filters.values, query.limit, query.offset];
    const rowsResult = await getPool().query<AdminFixtureRow>(
      `${fixtureSelect}
       ${filters.clause}
       ORDER BY m.kickoff_at DESC, m.id DESC
       LIMIT $${values.length - 1}
       OFFSET $${values.length}`,
      values,
    );

    return {
      fixtures: rowsResult.rows.map(mapAdminFixtureRow),
      total: Number(exactCountResult.rows[0]?.count ?? 0),
    };
  }

  async createManualFixture(
    input: CreateManualFixtureInput,
    actorId: string,
  ): Promise<AdminFixtureSummary | null> {
    return inTransaction(async (client) => {
      const competitionId = await upsertCompetition(client, input.competition);
      const homeTeamId = await upsertTeam(client, input.homeTeam);
      const awayTeamId = await upsertTeam(client, input.awayTeam);

      const insertResult = await client.query<{ id: string }>(
        `INSERT INTO matches (competition_id, home_team_id, away_team_id, kickoff_at, status)
         VALUES ($1, $2, $3, $4, 'scheduled')
         ON CONFLICT (competition_id, home_team_id, away_team_id, kickoff_at) DO NOTHING
         RETURNING id`,
        [competitionId, homeTeamId, awayTeamId, input.kickoffAt],
      );
      const matchId = insertResult.rows[0]?.id;
      if (!matchId) return null;

      const fixtureResult = await client.query<AdminFixtureRow>(
        `${fixtureSelect} WHERE m.id = $1`,
        [matchId],
      );
      const row = fixtureResult.rows[0];
      if (!row) throw new Error('The created fixture could not be read.');
      const fixture = mapAdminFixtureRow(row);

      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, after_state)
         VALUES ($1, 'fixture.created', 'match', $2, $3::jsonb)`,
        [actorId, matchId, JSON.stringify(fixture)],
      );

      return fixture;
    });
  }
}
