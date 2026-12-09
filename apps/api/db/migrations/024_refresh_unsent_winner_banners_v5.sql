-- Winner banner v5 centers and enlarges participant names. Re-render only
-- announcements that have never been delivered to Telegram, so previously
-- published records remain immutable while the current unsent announcement
-- receives the corrected Facebook-ready artwork.
WITH requeued AS (
  UPDATE generated_banners banner
  SET
    status = 'queued',
    storage_key = NULL,
    public_url = NULL,
    processing_started_at = NULL,
    processing_attempts = 0,
    error_message = NULL,
    template_version = 'v5-am',
    render_payload = jsonb_set(
      banner.render_payload,
      '{templateVersion}',
      '"v5-am"'::jsonb,
      TRUE
    )
  WHERE banner.banner_type = 'winner_announcement'
    AND banner.status = 'ready'
    AND banner.template_version <> 'v5-am'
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
  'banner.requeued_for_winner_layout_v5',
  'generated_banner',
  requeued.id,
  '{"status":"queued","templateVersion":"v5-am"}'::jsonb
FROM requeued;
