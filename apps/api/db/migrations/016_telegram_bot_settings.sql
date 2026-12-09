CREATE TABLE telegram_bot_settings (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  bot_username VARCHAR(32) NOT NULL,
  token_ciphertext BYTEA NOT NULL,
  token_iv BYTEA NOT NULL,
  token_auth_tag BYTEA NOT NULL,
  configured_by UUID NOT NULL REFERENCES staff_users(id),
  configured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE telegram_bot_settings IS
  'Singleton BotFather configuration. The bot token is encrypted at rest and never returned by an API.';
