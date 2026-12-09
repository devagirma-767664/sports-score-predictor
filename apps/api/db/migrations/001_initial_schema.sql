CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE staff_role AS ENUM ('moderator', 'admin');
CREATE TYPE staff_status AS ENUM ('active', 'suspended');
CREATE TYPE match_status AS ENUM (
  'scheduled',
  'live',
  'finished_pending_verification',
  'final',
  'postponed',
  'cancelled'
);
CREATE TYPE prediction_game_status AS ENUM ('draft', 'published', 'locked', 'completed', 'cancelled');
CREATE TYPE sponsor_campaign_status AS ENUM ('draft', 'active', 'paused', 'ended');
CREATE TYPE sponsor_level AS ENUM ('title', 'gold', 'silver');
CREATE TYPE logo_processing_status AS ENUM ('pending', 'processing', 'ready', 'failed');
CREATE TYPE sponsor_placement AS ENUM (
  'home_hero',
  'partner_rail',
  'partner_strip',
  'match_native_card',
  'prize_sponsor',
  'footer_logo_strip',
  'game_promo_brand',
  'winner_announcement_brand'
);
CREATE TYPE sponsor_event_kind AS ENUM ('impression', 'click');
CREATE TYPE prize_status AS ENUM ('draft', 'active', 'closed', 'awarded', 'cancelled');
CREATE TYPE winner_status AS ENUM ('selected', 'announced', 'disqualified');
CREATE TYPE generated_banner_type AS ENUM ('game_promo', 'winner_announcement');
CREATE TYPE generation_status AS ENUM ('queued', 'generating', 'ready', 'failed');
CREATE TYPE admin_notification_type AS ENUM ('game_published', 'winner_selected', 'banner_ready', 'generation_failed');
CREATE TYPE delivery_status AS ENUM ('pending', 'sent', 'failed');

CREATE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TABLE staff_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(320) NOT NULL UNIQUE,
  display_name VARCHAR(80) NOT NULL,
  password_hash TEXT NOT NULL,
  role staff_role NOT NULL DEFAULT 'moderator',
  status staff_status NOT NULL DEFAULT 'active',
  telegram_chat_id VARCHAR(32) UNIQUE,
  telegram_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE participant_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_hash CHAR(64) NOT NULL UNIQUE,
  phone_ciphertext BYTEA NOT NULL,
  phone_iv BYTEA NOT NULL,
  phone_auth_tag BYTEA NOT NULL,
  phone_last4 CHAR(4) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE competitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id VARCHAR(100) UNIQUE,
  name VARCHAR(120) NOT NULL,
  name_am VARCHAR(120),
  country VARCHAR(100),
  logo_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id VARCHAR(100) UNIQUE,
  name VARCHAR(120) NOT NULL,
  name_am VARCHAR(120),
  short_name VARCHAR(32),
  crest_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id VARCHAR(100) UNIQUE,
  competition_id UUID NOT NULL REFERENCES competitions(id),
  home_team_id UUID NOT NULL REFERENCES teams(id),
  away_team_id UUID NOT NULL REFERENCES teams(id),
  kickoff_at TIMESTAMPTZ NOT NULL,
  status match_status NOT NULL DEFAULT 'scheduled',
  official_home_score SMALLINT,
  official_away_score SMALLINT,
  result_source VARCHAR(100),
  result_confirmed_at TIMESTAMPTZ,
  result_confirmed_by UUID REFERENCES staff_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT matches_distinct_teams CHECK (home_team_id <> away_team_id),
  CONSTRAINT matches_scores_nonnegative CHECK (
    (official_home_score IS NULL OR official_home_score >= 0)
    AND (official_away_score IS NULL OR official_away_score >= 0)
  ),
  CONSTRAINT matches_scores_complete CHECK (
    (official_home_score IS NULL AND official_away_score IS NULL)
    OR (official_home_score IS NOT NULL AND official_away_score IS NOT NULL)
  )
);

CREATE TABLE prediction_games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL UNIQUE REFERENCES matches(id),
  title VARCHAR(160) NOT NULL,
  title_am VARCHAR(160),
  status prediction_game_status NOT NULL DEFAULT 'draft',
  opens_at TIMESTAMPTZ NOT NULL,
  prediction_deadline_at TIMESTAMPTZ NOT NULL,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID NOT NULL REFERENCES staff_users(id),
  published_by UUID REFERENCES staff_users(id),
  published_at TIMESTAMPTZ,
  amharic_copy_reviewed_by UUID REFERENCES staff_users(id),
  amharic_copy_reviewed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT prediction_games_valid_window CHECK (prediction_deadline_at > opens_at),
  CONSTRAINT prediction_games_publish_metadata CHECK (
    (status = 'draft' AND published_at IS NULL)
    OR status <> 'draft'
  ),
  CONSTRAINT prediction_games_amharic_review_complete CHECK (
    (amharic_copy_reviewed_by IS NULL AND amharic_copy_reviewed_at IS NULL)
    OR (amharic_copy_reviewed_by IS NOT NULL AND amharic_copy_reviewed_at IS NOT NULL)
  )
);

CREATE TABLE predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID NOT NULL REFERENCES participant_contacts(id),
  prediction_game_id UUID NOT NULL REFERENCES prediction_games(id),
  participant_name VARCHAR(80) NOT NULL,
  home_score SMALLINT NOT NULL CHECK (home_score BETWEEN 0 AND 99),
  away_score SMALLINT NOT NULL CHECK (away_score BETWEEN 0 AND 99),
  points SMALLINT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  scored_at TIMESTAMPTZ,
  UNIQUE (participant_id, prediction_game_id)
);

CREATE TABLE leaderboard_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_type VARCHAR(16) NOT NULL CHECK (period_type IN ('weekly', 'monthly', 'season')),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  is_finalized BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT leaderboard_periods_valid_range CHECK (ends_at > starts_at),
  UNIQUE (period_type, starts_at)
);

CREATE TABLE leaderboard_entries (
  period_id UUID NOT NULL REFERENCES leaderboard_periods(id),
  participant_id UUID NOT NULL REFERENCES participant_contacts(id),
  display_name VARCHAR(80) NOT NULL,
  points INTEGER NOT NULL DEFAULT 0,
  exact_predictions INTEGER NOT NULL DEFAULT 0,
  correct_outcomes INTEGER NOT NULL DEFAULT 0,
  last_prediction_at TIMESTAMPTZ,
  rank INTEGER,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (period_id, participant_id)
);

CREATE TABLE sponsors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  display_name_am VARCHAR(160),
  legal_name VARCHAR(200),
  short_description VARCHAR(240) NOT NULL,
  website_url TEXT,
  primary_color CHAR(7),
  contact_name VARCHAR(120),
  contact_email VARCHAR(320),
  contact_phone VARCHAR(20),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT sponsors_primary_color_valid CHECK (primary_color IS NULL OR primary_color ~ '^#[0-9A-Fa-f]{6}$')
);

CREATE TABLE sponsor_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sponsor_id UUID NOT NULL REFERENCES sponsors(id),
  name VARCHAR(160) NOT NULL,
  level sponsor_level NOT NULL,
  status sponsor_campaign_status NOT NULL DEFAULT 'draft',
  priority SMALLINT NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 100),
  rotation_weight SMALLINT NOT NULL DEFAULT 1 CHECK (rotation_weight BETWEEN 1 AND 100),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  destination_url TEXT,
  frequency_cap_per_day SMALLINT CHECK (frequency_cap_per_day > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT sponsor_campaigns_valid_range CHECK (ends_at > starts_at)
);

CREATE TABLE sponsor_campaign_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES sponsor_campaigns(id) ON DELETE CASCADE,
  prediction_game_id UUID REFERENCES prediction_games(id) ON DELETE CASCADE,
  competition_id UUID REFERENCES competitions(id) ON DELETE CASCADE,
  CONSTRAINT sponsor_campaign_targets_has_target CHECK (prediction_game_id IS NOT NULL OR competition_id IS NOT NULL)
);

CREATE TABLE sponsor_logos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sponsor_id UUID NOT NULL REFERENCES sponsors(id) ON DELETE CASCADE,
  original_url TEXT NOT NULL,
  processed_url TEXT,
  mime_type VARCHAR(80) NOT NULL,
  width_px INTEGER,
  height_px INTEGER,
  processing_status logo_processing_status NOT NULL DEFAULT 'pending',
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sponsor_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES sponsor_campaigns(id),
  logo_id UUID REFERENCES sponsor_logos(id),
  placement sponsor_placement NOT NULL,
  event_kind sponsor_event_kind NOT NULL,
  viewer_hash CHAR(64),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE prizes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sponsor_id UUID REFERENCES sponsors(id),
  prediction_game_id UUID REFERENCES prediction_games(id),
  leaderboard_period_id UUID REFERENCES leaderboard_periods(id),
  title VARCHAR(160) NOT NULL,
  title_am VARCHAR(160),
  description TEXT NOT NULL,
  eligibility_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
  status prize_status NOT NULL DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE prize_winners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prize_id UUID NOT NULL REFERENCES prizes(id),
  participant_id UUID NOT NULL REFERENCES participant_contacts(id),
  prediction_id UUID NOT NULL REFERENCES predictions(id),
  display_name VARCHAR(80) NOT NULL,
  status winner_status NOT NULL DEFAULT 'selected',
  selected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  selected_by UUID REFERENCES staff_users(id),
  announced_at TIMESTAMPTZ,
  eligibility_snapshot JSONB NOT NULL,
  UNIQUE (prize_id, prediction_id)
);

CREATE TABLE generated_banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  banner_type generated_banner_type NOT NULL,
  prediction_game_id UUID NOT NULL REFERENCES prediction_games(id),
  prize_winner_id UUID REFERENCES prize_winners(id),
  status generation_status NOT NULL DEFAULT 'queued',
  width_px INTEGER NOT NULL CHECK (width_px > 0),
  height_px INTEGER NOT NULL CHECK (height_px > 0),
  storage_key TEXT,
  public_url TEXT,
  template_version VARCHAR(40) NOT NULL,
  copy_version VARCHAR(40) NOT NULL DEFAULT 'am-ET-v1',
  locale VARCHAR(10) NOT NULL DEFAULT 'am-ET' CHECK (locale = 'am-ET'),
  copy_approved_by UUID NOT NULL REFERENCES staff_users(id),
  copy_approved_at TIMESTAMPTZ NOT NULL,
  render_payload JSONB NOT NULL,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT generated_banners_winner_required CHECK (
    banner_type <> 'winner_announcement' OR prize_winner_id IS NOT NULL
  )
);

CREATE TABLE admin_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_user_id UUID NOT NULL REFERENCES staff_users(id),
  notification_type admin_notification_type NOT NULL,
  banner_id UUID REFERENCES generated_banners(id),
  status delivery_status NOT NULL DEFAULT 'pending',
  payload JSONB NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE idempotency_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID NOT NULL REFERENCES participant_contacts(id),
  request_key VARCHAR(128) NOT NULL,
  request_path VARCHAR(160) NOT NULL,
  response_status SMALLINT,
  response_body JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  UNIQUE (participant_id, request_key, request_path)
);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES staff_users(id),
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(100) NOT NULL,
  entity_id UUID,
  before_state JSONB,
  after_state JSONB,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  request_id UUID
);

CREATE INDEX matches_upcoming_idx ON matches (status, kickoff_at);
CREATE INDEX prediction_games_public_idx ON prediction_games (status, is_featured DESC, prediction_deadline_at);
CREATE INDEX prediction_games_deadline_idx ON prediction_games (prediction_deadline_at) WHERE status IN ('published', 'locked');
CREATE INDEX predictions_game_idx ON predictions (prediction_game_id);
CREATE INDEX predictions_participant_idx ON predictions (participant_id, submitted_at DESC);
CREATE INDEX leaderboard_entries_rank_idx ON leaderboard_entries (period_id, points DESC, exact_predictions DESC);
CREATE INDEX sponsor_campaigns_active_idx ON sponsor_campaigns (status, starts_at, ends_at);
CREATE UNIQUE INDEX sponsor_campaign_targets_game_unique_idx
  ON sponsor_campaign_targets (campaign_id, prediction_game_id) WHERE prediction_game_id IS NOT NULL;
CREATE UNIQUE INDEX sponsor_campaign_targets_competition_unique_idx
  ON sponsor_campaign_targets (campaign_id, competition_id) WHERE competition_id IS NOT NULL;
CREATE INDEX sponsor_logos_ready_idx ON sponsor_logos (sponsor_id, processing_status, created_at DESC);
CREATE INDEX sponsor_events_campaign_idx ON sponsor_events (campaign_id, event_kind, occurred_at DESC);
CREATE INDEX sponsor_events_viewer_idx ON sponsor_events (viewer_hash, occurred_at DESC) WHERE viewer_hash IS NOT NULL;
CREATE INDEX generated_banners_game_idx ON generated_banners (prediction_game_id, banner_type, created_at DESC);
CREATE INDEX admin_notifications_pending_idx ON admin_notifications (status, next_attempt_at) WHERE status IN ('pending', 'failed');
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity_type, entity_id, occurred_at DESC);

CREATE TRIGGER staff_users_set_updated_at BEFORE UPDATE ON staff_users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER participant_contacts_set_updated_at BEFORE UPDATE ON participant_contacts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER competitions_set_updated_at BEFORE UPDATE ON competitions FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER teams_set_updated_at BEFORE UPDATE ON teams FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER matches_set_updated_at BEFORE UPDATE ON matches FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER prediction_games_set_updated_at BEFORE UPDATE ON prediction_games FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER sponsors_set_updated_at BEFORE UPDATE ON sponsors FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER sponsor_campaigns_set_updated_at BEFORE UPDATE ON sponsor_campaigns FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER sponsor_logos_set_updated_at BEFORE UPDATE ON sponsor_logos FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER prizes_set_updated_at BEFORE UPDATE ON prizes FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER generated_banners_set_updated_at BEFORE UPDATE ON generated_banners FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER admin_notifications_set_updated_at BEFORE UPDATE ON admin_notifications FOR EACH ROW EXECUTE FUNCTION set_updated_at();

