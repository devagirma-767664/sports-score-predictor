CREATE UNIQUE INDEX staff_users_email_lower_unique_idx
  ON staff_users (LOWER(email));

CREATE TABLE staff_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_user_id UUID NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
  access_token_hash CHAR(64) NOT NULL UNIQUE,
  refresh_token_hash CHAR(64) NOT NULL UNIQUE,
  access_expires_at TIMESTAMPTZ NOT NULL,
  refresh_expires_at TIMESTAMPTZ NOT NULL,
  user_agent VARCHAR(512),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rotated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  CONSTRAINT staff_sessions_expiry_order_check CHECK (refresh_expires_at > access_expires_at)
);

CREATE INDEX staff_sessions_staff_active_idx
  ON staff_sessions (staff_user_id, refresh_expires_at DESC)
  WHERE revoked_at IS NULL;

CREATE INDEX staff_sessions_cleanup_idx
  ON staff_sessions (refresh_expires_at);
