import type { AdminLeaderboardEntry, VerifiedGameResult } from '@kickoff/shared';
import type { PoolClient, QueryResultRow } from 'pg';
import { getPool, inTransaction } from '../../db/pool.js';
import type { ResultGameContext, VerifyResultInput } from './result.types.js';

interface ResultContextRow extends QueryResultRow {
  prediction_game_id: string;
  match_id: string;
  game_status: ResultGameContext['gameStatus'];
  match_status: ResultGameContext['matchStatus'];
  kickoff_at: Date;
  official_home_score: number | null;
  official_away_score: number | null;
}

interface ResultSummaryRow extends QueryResultRow {
  prediction_game_id: string;
  match_id: string;
  official_home_score: number;
  official_away_score: number;
  scored_predictions: string;
  exact_predictions: string;
  correct_outcome_predictions: string;
  result_revision: number;
  completed_at: Date;
}

interface LeaderboardRow extends QueryResultRow {
  rank: number;
  participant_id: string;
  display_name: string;
  points: number;
  exact_predictions: number;
  correct_outcomes: number;
  last_prediction_at: Date | null;
}

export type VerifyResultRepositoryOutcome =
  | { kind: 'verified' | 'unchanged'; result: VerifiedGameResult }
  | { kind: 'not_found' | 'invalid_state' | 'correction_required' | 'winner_exists' };

export interface ResultRepository {
  findContext(predictionGameId: string): Promise<ResultGameContext | null>;
  findVerifiedResult(predictionGameId: string): Promise<VerifiedGameResult | null>;
  verify(input: VerifyResultInput): Promise<VerifyResultRepositoryOutcome>;
  listLeaderboard(input: {
    periodType: 'weekly' | 'monthly';
    at: Date;
    limit: number;
    offset: number;
  }): Promise<{ entries: AdminLeaderboardEntry[]; total: number; startsAt: string; endsAt: string } | null>;
}

export function mapResultContext(row: ResultContextRow): ResultGameContext {
  return {
    predictionGameId: row.prediction_game_id,
    matchId: row.match_id,
    gameStatus: row.game_status,
    matchStatus: row.match_status,
    kickoffAt: row.kickoff_at,
    officialHomeScore: row.official_home_score,
    officialAwayScore: row.official_away_score,
  };
}

export function mapResultSummary(row: ResultSummaryRow): VerifiedGameResult {
  return {
    predictionGameId: row.prediction_game_id,
    matchId: row.match_id,
    homeScore: row.official_home_score,
    awayScore: row.official_away_score,
    scoredPredictions: Number(row.scored_predictions),
    exactPredictions: Number(row.exact_predictions),
    correctOutcomePredictions: Number(row.correct_outcome_predictions),
    resultRevision: row.result_revision,
    completedAt: row.completed_at.toISOString(),
  };
}

const contextSelect = `
  SELECT
    pg.id AS prediction_game_id,
    m.id AS match_id,
    pg.status AS game_status,
    m.status AS match_status,
    m.kickoff_at,
    m.official_home_score,
    m.official_away_score
  FROM prediction_games pg
  JOIN matches m ON m.id = pg.match_id
`;

async function readSummary(client: PoolClient, gameId: string): Promise<VerifiedGameResult> {
  const result = await client.query<ResultSummaryRow>(
    `SELECT
       pg.id AS prediction_game_id,
       m.id AS match_id,
       m.official_home_score,
       m.official_away_score,
       COUNT(p.id)::text AS scored_predictions,
       COUNT(p.id) FILTER (WHERE p.points = 3)::text AS exact_predictions,
       COUNT(p.id) FILTER (WHERE p.points = 1)::text AS correct_outcome_predictions,
       m.result_revision,
       pg.completed_at
     FROM prediction_games pg
     JOIN matches m ON m.id = pg.match_id
     LEFT JOIN predictions p ON p.prediction_game_id = pg.id AND p.scored_at IS NOT NULL
     WHERE pg.id = $1
     GROUP BY pg.id, m.id`,
    [gameId],
  );
  const row = result.rows[0];
  if (!row) throw new Error('The verified result could not be read.');
  return mapResultSummary(row);
}

async function rebuildLeaderboardPeriod(
  client: PoolClient,
  periodType: 'weekly' | 'monthly',
  startsAt: Date,
  endsAt: Date,
): Promise<void> {
  const periodResult = await client.query<{ id: string }>(
    `INSERT INTO leaderboard_periods (period_type, starts_at, ends_at)
     VALUES ($1, $2, $3)
     ON CONFLICT (period_type, starts_at)
     DO UPDATE SET ends_at = EXCLUDED.ends_at
     RETURNING id`,
    [periodType, startsAt, endsAt],
  );
  const periodId = periodResult.rows[0]?.id;
  if (!periodId) throw new Error('The leaderboard period could not be created.');

  await client.query('DELETE FROM leaderboard_entries WHERE period_id = $1', [periodId]);
  await client.query(
    `WITH aggregates AS (
       SELECT
         p.participant_id,
         (ARRAY_AGG(p.participant_name ORDER BY p.submitted_at DESC, p.id DESC))[1] AS display_name,
         SUM(p.points)::integer AS points,
         COUNT(*) FILTER (WHERE p.points = 3)::integer AS exact_predictions,
         COUNT(*) FILTER (WHERE p.points = 1)::integer AS correct_outcomes,
         MAX(p.submitted_at) AS last_prediction_at
       FROM predictions p
       JOIN prediction_games pg ON pg.id = p.prediction_game_id
       JOIN matches m ON m.id = pg.match_id
       WHERE pg.status = 'completed'
         AND m.status = 'final'
         AND p.scored_at IS NOT NULL
         AND m.kickoff_at >= $2
         AND m.kickoff_at < $3
       GROUP BY p.participant_id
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
    [periodId, startsAt, endsAt],
  );
}

export class PostgresResultRepository implements ResultRepository {
  async findContext(predictionGameId: string): Promise<ResultGameContext | null> {
    const result = await getPool().query<ResultContextRow>(
      `${contextSelect} WHERE pg.id = $1 LIMIT 1`,
      [predictionGameId],
    );
    return result.rows[0] ? mapResultContext(result.rows[0]) : null;
  }

  async findVerifiedResult(predictionGameId: string): Promise<VerifiedGameResult | null> {
    const result = await getPool().query<ResultSummaryRow>(
      `SELECT
         pg.id AS prediction_game_id,
         m.id AS match_id,
         m.official_home_score,
         m.official_away_score,
         COUNT(p.id)::text AS scored_predictions,
         COUNT(p.id) FILTER (WHERE p.points = 3)::text AS exact_predictions,
         COUNT(p.id) FILTER (WHERE p.points = 1)::text AS correct_outcome_predictions,
         m.result_revision,
         pg.completed_at
       FROM prediction_games pg
       JOIN matches m ON m.id = pg.match_id
       LEFT JOIN predictions p ON p.prediction_game_id = pg.id AND p.scored_at IS NOT NULL
       WHERE pg.id = $1
         AND pg.status = 'completed'
         AND m.status = 'final'
         AND m.official_home_score IS NOT NULL
         AND m.official_away_score IS NOT NULL
       GROUP BY pg.id, m.id`,
      [predictionGameId],
    );
    return result.rows[0] ? mapResultSummary(result.rows[0]) : null;
  }

  verify(input: VerifyResultInput): Promise<VerifyResultRepositoryOutcome> {
    return inTransaction(async (client) => {
      const locked = await client.query<ResultContextRow>(
        `${contextSelect} WHERE pg.id = $1 FOR UPDATE OF pg, m`,
        [input.predictionGameId],
      );
      const row = locked.rows[0];
      if (!row) return { kind: 'not_found' };
      const context = mapResultContext(row);
      const alreadyFinal = context.gameStatus === 'completed' && context.matchStatus === 'final';
      const sameScore = context.officialHomeScore === input.homeScore
        && context.officialAwayScore === input.awayScore;

      if (alreadyFinal && sameScore && input.correctionReason === null) {
        return { kind: 'unchanged', result: await readSummary(client, input.predictionGameId) };
      }
      if (alreadyFinal && input.correctionReason === null) return { kind: 'correction_required' };
      if (!alreadyFinal && !['published', 'locked'].includes(context.gameStatus)) {
        return { kind: 'invalid_state' };
      }
      if (
        !alreadyFinal
        && !['scheduled', 'live', 'finished_pending_verification'].includes(context.matchStatus)
      ) return { kind: 'invalid_state' };
      if (input.correctionReason !== null) {
        if (!alreadyFinal || sameScore) return { kind: 'invalid_state' };
        const winnerResult = await client.query<{ exists: boolean }>(
          `SELECT EXISTS (
             SELECT 1
             FROM prizes prize
             JOIN prize_winners winner ON winner.prize_id = prize.id
             WHERE prize.prediction_game_id = $1
               AND winner.status IN ('selected', 'announced')
           ) AS exists`,
          [input.predictionGameId],
        );
        if (winnerResult.rows[0]?.exists) return { kind: 'winner_exists' };
      }

      await client.query(
        `UPDATE matches
         SET status = 'final',
             official_home_score = $2,
             official_away_score = $3,
             result_source = $7,
             result_confirmed_at = $4,
             result_confirmed_by = $5,
             result_revision = result_revision + 1,
             result_correction_reason = $6
         WHERE id = $1`,
        [context.matchId, input.homeScore, input.awayScore, input.confirmedAt, input.actorId,
          input.correctionReason, input.resultSource],
      );
      await client.query(
        `UPDATE prediction_games
         SET status = 'completed', completed_at = $2
         WHERE id = $1`,
        [input.predictionGameId, input.confirmedAt],
      );
      await client.query(
        `UPDATE predictions
         SET points = CASE
               WHEN home_score = $2 AND away_score = $3 THEN 3
               WHEN SIGN(home_score - away_score) = SIGN($2::integer - $3::integer) THEN 1
               ELSE 0
             END,
             scored_at = $4
         WHERE prediction_game_id = $1`,
        [input.predictionGameId, input.homeScore, input.awayScore, input.confirmedAt],
      );

      for (const period of input.periods) {
        await rebuildLeaderboardPeriod(client, period.periodType, period.startsAt, period.endsAt);
      }

      const summary = await readSummary(client, input.predictionGameId);
      await client.query(
        `INSERT INTO audit_logs (
           actor_id, action, entity_type, entity_id, before_state, after_state
         ) VALUES ($1, $2, 'prediction_game', $3, $4::jsonb, $5::jsonb)`,
        [
          input.actorId,
          input.correctionReason === null ? 'result.verified' : 'result.corrected',
          input.predictionGameId,
          JSON.stringify({
            homeScore: context.officialHomeScore,
            awayScore: context.officialAwayScore,
            resultRevision: alreadyFinal ? summary.resultRevision - 1 : 0,
          }),
          JSON.stringify({ ...summary, correctionReason: input.correctionReason, resultSource: input.resultSource }),
        ],
      );
      return { kind: 'verified', result: summary };
    });
  }

  async listLeaderboard(input: {
    periodType: 'weekly' | 'monthly';
    at: Date;
    limit: number;
    offset: number;
  }): Promise<{ entries: AdminLeaderboardEntry[]; total: number; startsAt: string; endsAt: string } | null> {
    const periodResult = await getPool().query<{ id: string; starts_at: Date; ends_at: Date }>(
      `SELECT id, starts_at, ends_at
       FROM leaderboard_periods
       WHERE period_type = $1 AND starts_at <= $2 AND ends_at > $2
       LIMIT 1`,
      [input.periodType, input.at],
    );
    const period = periodResult.rows[0];
    if (!period) return null;
    const [entriesResult, countResult] = await Promise.all([
      getPool().query<LeaderboardRow>(
        `SELECT rank, participant_id, display_name, points, exact_predictions,
                correct_outcomes, last_prediction_at
         FROM leaderboard_entries
         WHERE period_id = $1
         ORDER BY rank ASC, participant_id ASC
         LIMIT $2 OFFSET $3`,
        [period.id, input.limit, input.offset],
      ),
      getPool().query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM leaderboard_entries WHERE period_id = $1',
        [period.id],
      ),
    ]);
    return {
      entries: entriesResult.rows.map((row) => ({
        rank: row.rank,
        participantId: row.participant_id,
        displayName: row.display_name,
        points: row.points,
        exactPredictions: row.exact_predictions,
        correctOutcomes: row.correct_outcomes,
        lastPredictionAt: row.last_prediction_at?.toISOString() ?? null,
      })),
      total: Number(countResult.rows[0]?.count ?? 0),
      startsAt: period.starts_at.toISOString(),
      endsAt: period.ends_at.toISOString(),
    };
  }
}
