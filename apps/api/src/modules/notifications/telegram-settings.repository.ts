import type { QueryResultRow } from 'pg';
import { getPool, inTransaction } from '../../db/pool.js';

interface SettingsRow extends QueryResultRow {
  telegram_chat_id: string | null;
  telegram_username: string | null;
  telegram_enabled: boolean;
}

export interface TelegramSettings {
  chatId: string | null;
  username: string | null;
  enabled: boolean;
}

export interface TelegramSettingsRepository {
  get(staffId: string): Promise<TelegramSettings | null>;
  update(staffId: string, settings: TelegramSettings): Promise<TelegramSettings | 'chat_in_use' | null>;
  queueTest(staffId: string): Promise<'queued' | 'not_configured' | 'not_found'>;
}

function map(row: SettingsRow): TelegramSettings {
  return {
    chatId: row.telegram_chat_id,
    username: row.telegram_username,
    enabled: row.telegram_enabled,
  };
}

export class PostgresTelegramSettingsRepository implements TelegramSettingsRepository {
  async get(staffId: string): Promise<TelegramSettings | null> {
    const result = await getPool().query<SettingsRow>(
      'SELECT telegram_chat_id, telegram_username, telegram_enabled FROM staff_users WHERE id = $1 AND status = \'active\'',
      [staffId],
    );
    return result.rows[0] ? map(result.rows[0]) : null;
  }

  update(staffId: string, settings: TelegramSettings): Promise<TelegramSettings | 'chat_in_use' | null> {
    return inTransaction(async (client) => {
      if (settings.chatId) {
        const duplicate = await client.query<{ exists: boolean }>(
          `SELECT EXISTS (
             SELECT 1 FROM staff_users WHERE telegram_chat_id = $1 AND id <> $2
           ) AS exists`,
          [settings.chatId, staffId],
        );
        if (duplicate.rows[0]?.exists) return 'chat_in_use';
      }
      const result = await client.query<SettingsRow>(
        `UPDATE staff_users
         SET telegram_chat_id = $2, telegram_enabled = $3, telegram_username = $4
         WHERE id = $1 AND status = 'active'
         RETURNING telegram_chat_id, telegram_username, telegram_enabled`,
        [staffId, settings.chatId, settings.enabled, settings.username],
      );
      const row = result.rows[0];
      if (!row) return null;
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, after_state)
         VALUES ($1, 'telegram.settings_updated', 'staff_user', $1, $2::jsonb)`,
        [staffId, JSON.stringify({
          enabled: row.telegram_enabled,
          hasChatId: row.telegram_chat_id !== null,
          hasUsername: row.telegram_username !== null,
        })],
      );
      return map(row);
    });
  }

  queueTest(staffId: string): Promise<'queued' | 'not_configured' | 'not_found'> {
    return inTransaction(async (client) => {
      const settings = await client.query<SettingsRow>(
        `SELECT telegram_chat_id, telegram_enabled
         FROM staff_users WHERE id = $1 AND status = 'active' FOR UPDATE`,
        [staffId],
      );
      const row = settings.rows[0];
      if (!row) return 'not_found';
      if (!row.telegram_enabled || !row.telegram_chat_id) return 'not_configured';
      await client.query(
        `INSERT INTO admin_notifications (staff_user_id, notification_type, payload)
         VALUES ($1, 'game_published', '{"test":true}'::jsonb)`,
        [staffId],
      );
      return 'queued';
    });
  }
}
