ALTER TABLE matches
  ADD COLUMN result_revision INTEGER NOT NULL DEFAULT 0 CHECK (result_revision >= 0),
  ADD COLUMN result_correction_reason TEXT;

ALTER TABLE prize_winners
  ADD COLUMN contacted_at TIMESTAMPTZ,
  ADD COLUMN contacted_by UUID REFERENCES staff_users(id),
  ADD COLUMN contact_notes VARCHAR(500),
  ADD COLUMN disqualification_reason VARCHAR(500);

CREATE UNIQUE INDEX prize_winners_one_current_winner_idx
  ON prize_winners (prize_id)
  WHERE status IN ('selected', 'announced');

ALTER TABLE generated_banners
  ADD COLUMN processing_started_at TIMESTAMPTZ,
  ADD COLUMN processing_attempts SMALLINT NOT NULL DEFAULT 0 CHECK (processing_attempts >= 0);

CREATE UNIQUE INDEX generated_banners_one_winner_announcement_idx
  ON generated_banners (prize_winner_id, banner_type)
  WHERE prize_winner_id IS NOT NULL AND banner_type = 'winner_announcement';

CREATE INDEX generated_banners_processing_idx
  ON generated_banners (status, created_at)
  WHERE status IN ('queued', 'generating');

ALTER TABLE admin_notifications
  ADD COLUMN processing_started_at TIMESTAMPTZ,
  ADD COLUMN telegram_message_id VARCHAR(100);

ALTER TABLE prizes
  ADD CONSTRAINT prizes_single_scope CHECK (
    (prediction_game_id IS NOT NULL AND leaderboard_period_id IS NULL)
    OR (prediction_game_id IS NULL AND leaderboard_period_id IS NOT NULL)
  );

CREATE INDEX prizes_game_idx ON prizes (prediction_game_id, status, created_at DESC)
  WHERE prediction_game_id IS NOT NULL;

COMMENT ON COLUMN matches.result_revision IS
  'Starts at one on first verification and increments for each audited correction.';
COMMENT ON COLUMN prize_winners.contacted_at IS
  'Records the admin call workflow; prize fulfillment remains outside the platform.';
