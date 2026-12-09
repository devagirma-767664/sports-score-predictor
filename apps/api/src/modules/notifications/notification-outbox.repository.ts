import type { QueryResultRow } from 'pg';
import { inTransaction } from '../../db/pool.js';
import type { NotificationOutboxJob } from './notification-outbox.types.js';

interface NotificationJobRow extends QueryResultRow {
  notification_id: string;
  notification_type: NotificationOutboxJob['type'];
  attempts: number;
  telegram_chat_id: string;
  banner_type: NotificationOutboxJob['bannerType'];
  public_url: string | null;
  notification_error: string | null;
  winner_name: string | null;
  phone_ciphertext: Buffer | null;
  phone_iv: Buffer | null;
  phone_auth_tag: Buffer | null;
  game_title: string | null;
  official_home_score: number | null;
  official_away_score: number | null;
  predicted_home_score: number | null;
  predicted_away_score: number | null;
}

export interface NotificationOutboxRepository {
  claimNext(): Promise<NotificationOutboxJob | null>;
  markSent(notificationId: string, sentAt: Date): Promise<boolean>;
  markFailed(notificationId: string, errorMessage: string, nextAttemptAt: Date): Promise<boolean>;
}

export function mapNotificationJobRow(row: NotificationJobRow): NotificationOutboxJob {
  const hasWinner = row.winner_name !== null
    && row.phone_ciphertext !== null
    && row.phone_iv !== null
    && row.phone_auth_tag !== null
    && row.game_title !== null
    && row.official_home_score !== null
    && row.official_away_score !== null
    && row.predicted_home_score !== null
    && row.predicted_away_score !== null;
  return {
    notificationId: row.notification_id,
    type: row.notification_type,
    attempt: row.attempts,
    chatId: row.telegram_chat_id,
    bannerType: row.banner_type,
    bannerUrl: row.public_url,
    errorMessage: row.notification_error,
    winner: hasWinner ? {
      name: row.winner_name!,
      encryptedPhone: {
        ciphertext: row.phone_ciphertext!,
        iv: row.phone_iv!,
        authTag: row.phone_auth_tag!,
      },
      gameTitle: row.game_title!,
      finalScore: `${row.official_home_score} - ${row.official_away_score}`,
      predictedScore: `${row.predicted_home_score} - ${row.predicted_away_score}`,
    } : null,
  };
}

export class PostgresNotificationOutboxRepository implements NotificationOutboxRepository {
  claimNext(): Promise<NotificationOutboxJob | null> {
    return inTransaction(async (client) => {
      const claim = await client.query<{ id: string }>(
        `WITH next_notification AS (
           SELECT notification.id
           FROM admin_notifications notification
           JOIN staff_users staff ON staff.id = notification.staff_user_id
           WHERE notification.attempts < 5
             AND notification.next_attempt_at <= clock_timestamp()
             AND (
               (notification.status = 'pending' AND (
                 notification.processing_started_at IS NULL
                 OR notification.processing_started_at < clock_timestamp() - INTERVAL '5 minutes'
               ))
               OR notification.status = 'failed'
             )
             AND staff.status = 'active'
             AND staff.telegram_enabled = TRUE
             AND staff.telegram_chat_id IS NOT NULL
           ORDER BY notification.next_attempt_at ASC, notification.created_at ASC, notification.id ASC
           FOR UPDATE OF notification SKIP LOCKED
           LIMIT 1
         )
         UPDATE admin_notifications notification
         SET status = 'pending',
             processing_started_at = clock_timestamp(),
             attempts = attempts + 1,
             error_message = NULL
         FROM next_notification
         WHERE notification.id = next_notification.id
         RETURNING notification.id`,
      );
      const notificationId = claim.rows[0]?.id;
      if (!notificationId) return null;
      const result = await client.query<NotificationJobRow>(
        `SELECT
           notification.id AS notification_id,
           notification.notification_type,
           notification.attempts,
           staff.telegram_chat_id,
           banner.banner_type,
           banner.public_url,
           notification.payload->>'errorMessage' AS notification_error,
           winner.display_name AS winner_name,
           contact.phone_ciphertext,
           contact.phone_iv,
           contact.phone_auth_tag,
           COALESCE(game.title_am, game.title) AS game_title,
           match.official_home_score,
           match.official_away_score,
           prediction.home_score AS predicted_home_score,
           prediction.away_score AS predicted_away_score
         FROM admin_notifications notification
         JOIN staff_users staff ON staff.id = notification.staff_user_id
         LEFT JOIN generated_banners banner ON banner.id = notification.banner_id
         LEFT JOIN prize_winners winner ON winner.id = NULLIF(notification.payload->>'winnerId', '')::uuid
         LEFT JOIN participant_contacts contact ON contact.id = winner.participant_id
         LEFT JOIN predictions prediction ON prediction.id = winner.prediction_id
         LEFT JOIN prizes prize ON prize.id = winner.prize_id
         LEFT JOIN prediction_games game ON game.id = prize.prediction_game_id
         LEFT JOIN matches match ON match.id = game.match_id
         WHERE notification.id = $1`,
        [notificationId],
      );
      const row = result.rows[0];
      if (!row) throw new Error('The claimed notification could not be read.');
      return mapNotificationJobRow(row);
    });
  }

  async markSent(notificationId: string, sentAt: Date): Promise<boolean> {
    return inTransaction(async (client) => {
      const result = await client.query<{
        id: string;
      }>(
        `UPDATE admin_notifications
         SET status = 'sent', sent_at = $2, processing_started_at = NULL, error_message = NULL
         WHERE id = $1 AND status = 'pending' AND processing_started_at IS NOT NULL
         RETURNING id`,
        [notificationId, sentAt],
      );
      return Boolean(result.rows[0]);
    });
  }

  async markFailed(notificationId: string, errorMessage: string, nextAttemptAt: Date): Promise<boolean> {
    const result = await inTransaction((client) => client.query<{ id: string }>(
      `UPDATE admin_notifications
       SET status = 'failed', processing_started_at = NULL, error_message = $2,
           next_attempt_at = $3
       WHERE id = $1 AND status = 'pending' AND processing_started_at IS NOT NULL
       RETURNING id`,
      [notificationId, errorMessage, nextAttemptAt],
    ));
    return Boolean(result.rows[0]);
  }
}
