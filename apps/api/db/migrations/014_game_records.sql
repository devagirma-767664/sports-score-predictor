ALTER TABLE prediction_games
  ADD COLUMN archived_at TIMESTAMPTZ;

CREATE INDEX prediction_games_archived_at_idx
  ON prediction_games (archived_at DESC, id DESC)
  WHERE archived_at IS NOT NULL;

COMMENT ON COLUMN prediction_games.archived_at IS
  'Set only after a winner announcement banner is successfully delivered to an admin Telegram chat.';
