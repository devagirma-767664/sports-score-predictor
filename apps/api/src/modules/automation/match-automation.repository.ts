import type { GameAutomationStatus, MatchStatus, PredictionGameStatus } from '@kickoff/shared';
import { getPool, inTransaction } from '../../db/pool.js';
import type { ProviderFixture } from '../matches/fixture-provider.types.js';

export interface AutomationGameJob {
  gameId: string;
  providerId: string;
  kickoffAt: Date;
  gameStatus: PredictionGameStatus;
  actorId: string;
}

export interface MatchAutomationRepository {
  claimDue(now: Date, leaseUntil: Date): Promise<AutomationGameJob | null>;
  recordSnapshot(input: {
    job: AutomationGameJob;
    fixture: ProviderFixture;
    checkedAt: Date;
    nextCheckAt: Date;
    automationStatus: GameAutomationStatus;
    lockGame: boolean;
  }): Promise<void>;
  listActivePrizeIds(gameId: string): Promise<string[]>;
  complete(gameId: string, status: Extract<GameAutomationStatus, 'winner_queued' | 'completed_no_winner'>, at: Date): Promise<void>;
  fail(gameId: string, error: string, at: Date, retryAt: Date): Promise<void>;
  cancel(gameId: string, providerStatus: string, at: Date): Promise<void>;
}

export class PostgresMatchAutomationRepository implements MatchAutomationRepository {
  claimDue(now: Date, leaseUntil: Date): Promise<AutomationGameJob | null> {
    return inTransaction(async (client) => {
      const result = await client.query<{
        game_id: string;
        provider_id: string;
        kickoff_at: Date;
        game_status: PredictionGameStatus;
        actor_id: string;
      }>(
        `SELECT pg.id AS game_id, match.provider_id, match.kickoff_at,
                pg.status AS game_status, pg.published_by AS actor_id
         FROM prediction_games pg
         JOIN matches match ON match.id = pg.match_id
         WHERE pg.automation_enabled = TRUE
           AND pg.status IN ('published', 'locked')
           AND pg.automation_status NOT IN ('winner_queued', 'completed_no_winner')
           AND pg.automation_next_check_at <= $1
           AND match.provider_id IS NOT NULL
           AND pg.published_by IS NOT NULL
         ORDER BY pg.automation_next_check_at ASC, pg.id ASC
         FOR UPDATE OF pg SKIP LOCKED
         LIMIT 1`,
        [now],
      );
      const row = result.rows[0];
      if (!row) return null;
      await client.query(
        `UPDATE prediction_games
         SET automation_last_checked_at = $2,
             automation_next_check_at = $3,
             automation_error = NULL
         WHERE id = $1`,
        [row.game_id, now, leaseUntil],
      );
      return {
        gameId: row.game_id,
        providerId: row.provider_id,
        kickoffAt: row.kickoff_at,
        gameStatus: row.game_status,
        actorId: row.actor_id,
      };
    });
  }

  recordSnapshot(input: {
    job: AutomationGameJob;
    fixture: ProviderFixture;
    checkedAt: Date;
    nextCheckAt: Date;
    automationStatus: GameAutomationStatus;
    lockGame: boolean;
  }): Promise<void> {
    return inTransaction(async (client) => {
      await client.query(
        `UPDATE matches
         SET kickoff_at = $2,
             status = CASE WHEN status = 'final' THEN status ELSE $3 END,
             provider_status = $4,
             provider_last_synced_at = $5
         WHERE provider_id = $1`,
        [input.job.providerId, input.fixture.kickoffAt, input.fixture.status,
          input.fixture.providerStatus, input.checkedAt],
      );
      await client.query(
        `UPDATE prediction_games
         SET status = CASE WHEN $2 AND status = 'published' THEN 'locked' ELSE status END,
             prediction_deadline_at = CASE
               WHEN status = 'published' AND opens_at < $3 THEN $3
               ELSE prediction_deadline_at
             END,
             automation_status = $4,
             automation_last_checked_at = $5,
             automation_next_check_at = $6,
             automation_error = NULL
         WHERE id = $1`,
        [input.job.gameId, input.lockGame, input.fixture.kickoffAt,
          input.automationStatus, input.checkedAt, input.nextCheckAt],
      );
    });
  }

  async listActivePrizeIds(gameId: string): Promise<string[]> {
    const result = await getPool().query<{ id: string }>(
      `SELECT id FROM prizes
       WHERE prediction_game_id = $1 AND status = 'active'
       ORDER BY created_at ASC, id ASC`,
      [gameId],
    );
    return result.rows.map((row) => row.id);
  }

  async complete(
    gameId: string,
    status: Extract<GameAutomationStatus, 'winner_queued' | 'completed_no_winner'>,
    at: Date,
  ): Promise<void> {
    await getPool().query(
      `UPDATE prediction_games
       SET automation_status = $2,
           automation_last_checked_at = $3,
           automation_next_check_at = NULL,
           automation_error = NULL
       WHERE id = $1`,
      [gameId, status, at],
    );
  }

  async fail(gameId: string, error: string, at: Date, retryAt: Date): Promise<void> {
    await getPool().query(
      `UPDATE prediction_games
       SET automation_status = 'failed', automation_last_checked_at = $2,
           automation_next_check_at = $3, automation_error = $4
       WHERE id = $1`,
      [gameId, at, retryAt, error.slice(0, 2_000)],
    );
  }

  async cancel(gameId: string, providerStatus: string, at: Date): Promise<void> {
    await inTransaction(async (client) => {
      await client.query(
        `UPDATE prediction_games
         SET status = 'cancelled', automation_status = 'failed',
             automation_last_checked_at = $2, automation_next_check_at = NULL,
             automation_error = $3
         WHERE id = $1`,
        [gameId, at, `Provider marked the fixture ${providerStatus}.`],
      );
      await client.query(
        `UPDATE matches SET status = 'cancelled', provider_status = $2,
             provider_last_synced_at = $3
         WHERE id = (SELECT match_id FROM prediction_games WHERE id = $1)`,
        [gameId, providerStatus, at],
      );
    });
  }
}
