ALTER TABLE competitions
  ADD COLUMN provider_code VARCHAR(32);

CREATE UNIQUE INDEX competitions_provider_code_idx
  ON competitions (provider_code)
  WHERE provider_code IS NOT NULL;

ALTER TABLE matches
  ADD COLUMN provider_status VARCHAR(40),
  ADD COLUMN provider_last_synced_at TIMESTAMPTZ;

ALTER TABLE prediction_games
  ADD COLUMN automation_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN automation_status VARCHAR(40) NOT NULL DEFAULT 'manual',
  ADD COLUMN automation_last_checked_at TIMESTAMPTZ,
  ADD COLUMN automation_next_check_at TIMESTAMPTZ,
  ADD COLUMN automation_error TEXT,
  ADD CONSTRAINT prediction_games_automation_status_valid CHECK (
    automation_status IN (
      'manual',
      'scheduled',
      'live',
      'awaiting_result',
      'winner_queued',
      'completed_no_winner',
      'failed'
    )
  );

CREATE INDEX prediction_games_automation_due_idx
  ON prediction_games (automation_next_check_at, id)
  WHERE automation_enabled = TRUE
    AND status IN ('published', 'locked');

CREATE TABLE fixture_provider_sync_state (
  provider VARCHAR(40) PRIMARY KEY,
  last_started_at TIMESTAMPTZ,
  last_succeeded_at TIMESTAMPTZ,
  last_failed_at TIMESTAMPTZ,
  last_error TEXT,
  fixtures_seen INTEGER NOT NULL DEFAULT 0 CHECK (fixtures_seen >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER fixture_provider_sync_state_set_updated_at
BEFORE UPDATE ON fixture_provider_sync_state
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON COLUMN prediction_games.automation_enabled IS
  'When true, the match automation worker locks predictions, verifies provider results and queues winner assets.';
COMMENT ON COLUMN prediction_games.automation_status IS
  'Operational state for the provider-driven post-publication workflow.';
