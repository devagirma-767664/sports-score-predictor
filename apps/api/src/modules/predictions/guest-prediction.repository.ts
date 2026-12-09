import type { GuestPredictionReceipt, PredictionGameStatus } from '@kickoff/shared';
import type { PoolClient, QueryResultRow } from 'pg';
import { inTransaction } from '../../db/pool.js';
import type { SubmitPredictionCommand } from './guest-prediction.types.js';

export type PredictionSubmissionResult =
  | { kind: 'created'; prediction: GuestPredictionReceipt }
  | { kind: 'replayed'; prediction: GuestPredictionReceipt }
  | { kind: 'game_not_found' }
  | { kind: 'predictions_closed' }
  | { kind: 'already_predicted' }
  | { kind: 'idempotency_key_reused' }
  | { kind: 'idempotency_incomplete' };

export interface GuestPredictionRepository {
  submitPrediction(command: SubmitPredictionCommand): Promise<PredictionSubmissionResult>;
}

export interface PredictionRow extends QueryResultRow {
  id: string;
  prediction_game_id: string;
  participant_name: string;
  home_score: number;
  away_score: number;
  submitted_at: Date;
}

interface GameWindowRow extends QueryResultRow {
  status: PredictionGameStatus;
  opens_at: Date;
  prediction_deadline_at: Date;
  server_now: Date;
}

interface IdempotencyRow extends QueryResultRow {
  request_fingerprint: string;
  response_status: number | null;
  response_body: unknown;
}

export function mapPredictionRow(row: PredictionRow): GuestPredictionReceipt {
  return {
    id: row.id,
    predictionGameId: row.prediction_game_id,
    participantName: row.participant_name,
    homeScore: row.home_score,
    awayScore: row.away_score,
    submittedAt: row.submitted_at.toISOString(),
  };
}

function mapStoredPrediction(value: unknown): GuestPredictionReceipt {
  if (!value || typeof value !== 'object') throw new Error('The stored idempotency response is invalid.');
  const candidate = value as Partial<GuestPredictionReceipt>;
  if (
    typeof candidate.id !== 'string'
    || typeof candidate.predictionGameId !== 'string'
    || typeof candidate.participantName !== 'string'
    || typeof candidate.homeScore !== 'number'
    || typeof candidate.awayScore !== 'number'
    || typeof candidate.submittedAt !== 'string'
  ) {
    throw new Error('The stored idempotency response is invalid.');
  }
  return candidate as GuestPredictionReceipt;
}

async function claimIdempotencyKey(
  client: PoolClient,
  participantId: string,
  command: SubmitPredictionCommand,
): Promise<PredictionSubmissionResult | null> {
  await client.query(
    `DELETE FROM idempotency_keys
     WHERE participant_id = $1
       AND request_key = $2
       AND request_path = $3
       AND expires_at <= clock_timestamp()`,
    [participantId, command.idempotencyKey, command.requestPath],
  );

  const claim = await client.query<{ id: string }>(
    `INSERT INTO idempotency_keys (
       participant_id,
       request_key,
       request_path,
       request_fingerprint,
       expires_at
     ) VALUES ($1, $2, $3, $4, clock_timestamp() + INTERVAL '24 hours')
     ON CONFLICT (participant_id, request_key, request_path) DO NOTHING
     RETURNING id`,
    [participantId, command.idempotencyKey, command.requestPath, command.requestFingerprint],
  );
  if (claim.rows[0]) return null;

  const existingResult = await client.query<IdempotencyRow>(
    `SELECT request_fingerprint, response_status, response_body
     FROM idempotency_keys
     WHERE participant_id = $1
       AND request_key = $2
       AND request_path = $3
     LIMIT 1`,
    [participantId, command.idempotencyKey, command.requestPath],
  );
  const existing = existingResult.rows[0];
  if (!existing) return { kind: 'idempotency_incomplete' };
  if (existing.request_fingerprint !== command.requestFingerprint) {
    return { kind: 'idempotency_key_reused' };
  }
  if (existing.response_status === null) return { kind: 'idempotency_incomplete' };
  if (existing.response_status === 201) {
    return { kind: 'replayed', prediction: mapStoredPrediction(existing.response_body) };
  }
  if (existing.response_status === 409) return { kind: 'already_predicted' };
  return { kind: 'idempotency_incomplete' };
}

export class PostgresGuestPredictionRepository implements GuestPredictionRepository {
  async submitPrediction(command: SubmitPredictionCommand): Promise<PredictionSubmissionResult> {
    return inTransaction(async (client) => {
      const gameResult = await client.query<GameWindowRow>(
        `SELECT status, opens_at, prediction_deadline_at, clock_timestamp() AS server_now
         FROM prediction_games
         WHERE id = $1
         FOR UPDATE`,
        [command.gameId],
      );
      const game = gameResult.rows[0];
      if (!game) return { kind: 'game_not_found' };
      if (
        game.status !== 'published'
        || game.server_now.getTime() < game.opens_at.getTime()
        || game.server_now.getTime() >= game.prediction_deadline_at.getTime()
      ) {
        return { kind: 'predictions_closed' };
      }

      const participantInsert = await client.query<{ id: string }>(
        `INSERT INTO participant_contacts (
           phone_hash, phone_ciphertext, phone_iv, phone_auth_tag, phone_last4
         ) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (phone_hash) DO NOTHING
         RETURNING id`,
        [
          command.phone.hash,
          command.phone.encrypted.ciphertext,
          command.phone.encrypted.iv,
          command.phone.encrypted.authTag,
          command.phone.last4,
        ],
      );
      let participantId = participantInsert.rows[0]?.id;
      if (!participantId) {
        const participantResult = await client.query<{ id: string }>(
          `SELECT id FROM participant_contacts WHERE phone_hash = $1 LIMIT 1`,
          [command.phone.hash],
        );
        participantId = participantResult.rows[0]?.id;
      }
      if (!participantId) throw new Error('The participant identity could not be saved.');

      const replay = await claimIdempotencyKey(client, participantId, command);
      if (replay) return replay;

      const predictionResult = await client.query<PredictionRow>(
        `INSERT INTO predictions (
           participant_id,
           prediction_game_id,
           participant_name,
           home_score,
           away_score,
           rules_version,
           privacy_version,
           consented_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, clock_timestamp())
         ON CONFLICT (participant_id, prediction_game_id) DO NOTHING
         RETURNING id, prediction_game_id, participant_name, home_score, away_score, submitted_at`,
        [
          participantId,
          command.gameId,
          command.participantName,
          command.homeScore,
          command.awayScore,
          command.acceptedRulesVersion,
          command.acceptedPrivacyVersion,
        ],
      );
      const row = predictionResult.rows[0];
      if (!row) {
        await client.query(
          `UPDATE idempotency_keys
           SET response_status = 409,
               response_body = $4::jsonb
           WHERE participant_id = $1 AND request_key = $2 AND request_path = $3`,
          [
            participantId,
            command.idempotencyKey,
            command.requestPath,
            JSON.stringify({ code: 'ALREADY_PREDICTED' }),
          ],
        );
        return { kind: 'already_predicted' };
      }

      const prediction = mapPredictionRow(row);
      await client.query(
        `UPDATE idempotency_keys
         SET response_status = 201,
             response_body = $4::jsonb
         WHERE participant_id = $1 AND request_key = $2 AND request_path = $3`,
        [participantId, command.idempotencyKey, command.requestPath, JSON.stringify(prediction)],
      );
      return { kind: 'created', prediction };
    });
  }
}
