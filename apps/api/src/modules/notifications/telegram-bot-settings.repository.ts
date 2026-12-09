import type { QueryResultRow } from 'pg';
import { getPool, inTransaction } from '../../db/pool.js';

export interface EncryptedTelegramBotToken {
  ciphertext: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

export interface TelegramBotSettings {
  botUsername: string;
  encryptedToken: EncryptedTelegramBotToken;
  configuredAt: Date;
  updatedAt: Date;
}

interface TelegramBotSettingsRow extends QueryResultRow {
  bot_username: string;
  token_ciphertext: Buffer;
  token_iv: Buffer;
  token_auth_tag: Buffer;
  configured_at: Date;
  updated_at: Date;
}

export interface TelegramBotSettingsRepository {
  get(): Promise<TelegramBotSettings | null>;
  upsert(input: {
    botUsername: string;
    encryptedToken: EncryptedTelegramBotToken;
    configuredBy: string;
  }): Promise<TelegramBotSettings>;
}

function map(row: TelegramBotSettingsRow): TelegramBotSettings {
  return {
    botUsername: row.bot_username,
    encryptedToken: {
      ciphertext: row.token_ciphertext,
      iv: row.token_iv,
      authTag: row.token_auth_tag,
    },
    configuredAt: row.configured_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresTelegramBotSettingsRepository implements TelegramBotSettingsRepository {
  async get(): Promise<TelegramBotSettings | null> {
    const result = await getPool().query<TelegramBotSettingsRow>(
      `SELECT bot_username, token_ciphertext, token_iv, token_auth_tag, configured_at, updated_at
       FROM telegram_bot_settings WHERE singleton = TRUE`,
    );
    return result.rows[0] ? map(result.rows[0]) : null;
  }

  upsert(input: {
    botUsername: string;
    encryptedToken: EncryptedTelegramBotToken;
    configuredBy: string;
  }): Promise<TelegramBotSettings> {
    return inTransaction(async (client) => {
      const result = await client.query<TelegramBotSettingsRow>(
        `INSERT INTO telegram_bot_settings (
           singleton, bot_username, token_ciphertext, token_iv, token_auth_tag, configured_by
         )
         VALUES (TRUE, $1, $2, $3, $4, $5)
         ON CONFLICT (singleton) DO UPDATE SET
           bot_username = EXCLUDED.bot_username,
           token_ciphertext = EXCLUDED.token_ciphertext,
           token_iv = EXCLUDED.token_iv,
           token_auth_tag = EXCLUDED.token_auth_tag,
           configured_by = EXCLUDED.configured_by,
           updated_at = NOW()
         RETURNING bot_username, token_ciphertext, token_iv, token_auth_tag, configured_at, updated_at`,
        [
          input.botUsername,
          input.encryptedToken.ciphertext,
          input.encryptedToken.iv,
          input.encryptedToken.authTag,
          input.configuredBy,
        ],
      );
      const row = result.rows[0];
      if (!row) throw new Error('Telegram bot settings were not returned after saving.');
      await client.query(
        `UPDATE staff_users
         SET telegram_chat_id = NULL, telegram_username = NULL, telegram_enabled = FALSE
         WHERE telegram_chat_id IS NOT NULL OR telegram_enabled = TRUE`,
      );
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, after_state)
         VALUES ($1, 'telegram.bot_configured', 'telegram_bot', $2::jsonb)`,
        [input.configuredBy, JSON.stringify({ botUsername: row.bot_username, tokenStored: true })],
      );
      return map(row);
    });
  }
}
