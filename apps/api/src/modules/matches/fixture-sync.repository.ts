import type { FixtureProviderStatus } from '@kickoff/shared';
import type { PoolClient } from 'pg';
import { getPool, inTransaction } from '../../db/pool.js';
import type { ProviderFixture } from './fixture-provider.types.js';

export interface FixtureSyncRepository {
  beginSync(provider: string, at: Date): Promise<void>;
  saveFixtures(fixtures: ProviderFixture[], at: Date): Promise<number>;
  completeSync(provider: string, at: Date, fixturesSeen: number): Promise<void>;
  failSync(provider: string, at: Date, error: string): Promise<void>;
  getStatus(configured: boolean): Promise<FixtureProviderStatus>;
}

async function upsertCompetition(client: PoolClient, fixture: ProviderFixture): Promise<string> {
  const existing = await client.query<{ id: string }>(
    `UPDATE competitions SET
       provider_id = COALESCE(provider_id, $1), provider_code = $2,
       name = $3, country = $4, logo_url = $5
     WHERE provider_id = $1 OR LOWER(name) = LOWER($3)
     RETURNING id`,
    [fixture.competition.providerId, fixture.competition.code, fixture.competition.name,
      fixture.competition.country, fixture.competition.logoUrl],
  );
  if (existing.rows[0]) return existing.rows[0].id;
  const inserted = await client.query<{ id: string }>(
    `INSERT INTO competitions (provider_id, provider_code, name, country, logo_url)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [fixture.competition.providerId, fixture.competition.code, fixture.competition.name,
      fixture.competition.country, fixture.competition.logoUrl],
  );
  return inserted.rows[0]!.id;
}

async function upsertTeam(client: PoolClient, team: ProviderFixture['homeTeam']): Promise<string> {
  const existing = await client.query<{ id: string }>(
    `UPDATE teams SET
       provider_id = COALESCE(provider_id, $1), name = $2,
       short_name = $3, crest_url = $4
     WHERE provider_id = $1 OR LOWER(name) = LOWER($2)
     RETURNING id`,
    [team.providerId, team.name, team.shortName, team.crestUrl],
  );
  if (existing.rows[0]) return existing.rows[0].id;
  const inserted = await client.query<{ id: string }>(
    `INSERT INTO teams (provider_id, name, short_name, crest_url)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [team.providerId, team.name, team.shortName, team.crestUrl],
  );
  return inserted.rows[0]!.id;
}

export class PostgresFixtureSyncRepository implements FixtureSyncRepository {
  async beginSync(provider: string, at: Date): Promise<void> {
    await getPool().query(
      `INSERT INTO fixture_provider_sync_state (provider, last_started_at)
       VALUES ($1, $2)
       ON CONFLICT (provider) DO UPDATE SET last_started_at = EXCLUDED.last_started_at`,
      [provider, at],
    );
  }

  saveFixtures(fixtures: ProviderFixture[], at: Date): Promise<number> {
    return inTransaction(async (client) => {
      for (const fixture of fixtures) {
        const competitionId = await upsertCompetition(client, fixture);
        const homeTeamId = await upsertTeam(client, fixture.homeTeam);
        const awayTeamId = await upsertTeam(client, fixture.awayTeam);
        const updated = await client.query<{ id: string }>(
          `UPDATE matches SET
             provider_id = COALESCE(provider_id, $1),
             competition_id = $2, home_team_id = $3, away_team_id = $4,
             kickoff_at = $5,
             status = CASE WHEN status = 'final' THEN status ELSE $6 END,
             provider_status = $7, provider_last_synced_at = $8
           WHERE provider_id = $1
              OR (competition_id = $2 AND home_team_id = $3 AND away_team_id = $4 AND kickoff_at = $5)
           RETURNING id`,
          [fixture.providerId, competitionId, homeTeamId, awayTeamId, fixture.kickoffAt,
            fixture.status, fixture.providerStatus, at],
        );
        if (!updated.rows[0]) {
          await client.query(
            `INSERT INTO matches (
               provider_id, competition_id, home_team_id, away_team_id, kickoff_at,
               status, provider_status, provider_last_synced_at
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [fixture.providerId, competitionId, homeTeamId, awayTeamId, fixture.kickoffAt,
              fixture.status, fixture.providerStatus, at],
          );
        }
      }
      return fixtures.length;
    });
  }

  async completeSync(provider: string, at: Date, fixturesSeen: number): Promise<void> {
    await getPool().query(
      `UPDATE fixture_provider_sync_state
       SET last_succeeded_at = $2, last_error = NULL, fixtures_seen = $3
       WHERE provider = $1`,
      [provider, at, fixturesSeen],
    );
  }

  async failSync(provider: string, at: Date, error: string): Promise<void> {
    await getPool().query(
      `INSERT INTO fixture_provider_sync_state (provider, last_failed_at, last_error)
       VALUES ($1, $2, $3)
       ON CONFLICT (provider) DO UPDATE SET
         last_failed_at = EXCLUDED.last_failed_at,
         last_error = EXCLUDED.last_error`,
      [provider, at, error.slice(0, 2_000)],
    );
  }

  async getStatus(configured: boolean): Promise<FixtureProviderStatus> {
    const result = await getPool().query<{
      last_started_at: Date | null;
      last_succeeded_at: Date | null;
      last_failed_at: Date | null;
      last_error: string | null;
      fixtures_seen: number;
    }>(
      `SELECT last_started_at, last_succeeded_at, last_failed_at, last_error, fixtures_seen
       FROM fixture_provider_sync_state WHERE provider = 'football-data.org'`,
    );
    const row = result.rows[0];
    return {
      provider: 'football-data.org',
      configured,
      competitions: ['PL', 'CL', 'PD'],
      lastStartedAt: row?.last_started_at?.toISOString() ?? null,
      lastSucceededAt: row?.last_succeeded_at?.toISOString() ?? null,
      lastFailedAt: row?.last_failed_at?.toISOString() ?? null,
      lastError: row?.last_error ?? null,
      fixturesSeen: Number(row?.fixtures_seen ?? 0),
    };
  }
}
