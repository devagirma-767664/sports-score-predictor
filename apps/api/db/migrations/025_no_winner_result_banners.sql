-- A completed score challenge with no exact prediction still receives the
-- same Facebook-ready result artwork and can follow the Telegram/Records flow.
ALTER TABLE generated_banners
  DROP CONSTRAINT IF EXISTS generated_banners_winner_required;

CREATE UNIQUE INDEX IF NOT EXISTS generated_banners_one_no_winner_announcement_idx
  ON generated_banners (prediction_game_id, banner_type)
  WHERE prize_winner_id IS NULL AND banner_type = 'winner_announcement';

-- Re-render only undelivered announcements with the latest stadium template.
-- Delivered record artwork remains immutable.
WITH requeued AS (
  UPDATE generated_banners banner
  SET
    status = 'queued',
    storage_key = NULL,
    public_url = NULL,
    processing_started_at = NULL,
    processing_attempts = 0,
    error_message = NULL,
    template_version = 'v6-am',
    render_payload = jsonb_set(
      jsonb_set(
        jsonb_set(
          banner.render_payload,
          '{templateVersion}',
          '"v6-am"'::jsonb,
          TRUE
        ),
        '{payload,homeTeamCrestUrl}',
        COALESCE(to_jsonb(home_team.crest_url), 'null'::jsonb),
        TRUE
      ),
      '{payload,awayTeamCrestUrl}',
      COALESCE(to_jsonb(away_team.crest_url), 'null'::jsonb),
      TRUE
    )
  FROM prediction_games game
  JOIN matches match ON match.id = game.match_id
  JOIN teams home_team ON home_team.id = match.home_team_id
  JOIN teams away_team ON away_team.id = match.away_team_id
  WHERE banner.banner_type = 'winner_announcement'
    AND banner.prediction_game_id = game.id
    AND banner.status = 'ready'
    AND banner.template_version <> 'v6-am'
    AND NOT EXISTS (
      SELECT 1
      FROM admin_notifications delivery
      WHERE delivery.banner_id = banner.id
        AND delivery.notification_type = 'banner_ready'
        AND delivery.status = 'sent'
    )
  RETURNING banner.id
)
INSERT INTO audit_logs (action, entity_type, entity_id, after_state)
SELECT
  'banner.requeued_for_stadium_layout_v6',
  'generated_banner',
  requeued.id,
  '{"status":"queued","templateVersion":"v6-am"}'::jsonb
FROM requeued;
