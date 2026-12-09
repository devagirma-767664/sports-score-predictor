UPDATE admin_notifications notification
SET status = 'failed',
    processing_started_at = NULL,
    error_message = 'Automated match-promotion banners are disabled.'
WHERE notification.banner_id IN (
  SELECT banner.id
  FROM generated_banners banner
  WHERE banner.banner_type = 'game_promo'
)
  AND notification.status IN ('pending', 'failed');

UPDATE generated_banners
SET status = 'failed',
    processing_started_at = NULL,
    error_message = 'Automated match-promotion banners are disabled.'
WHERE banner_type = 'game_promo'
  AND status IN ('queued', 'generating');
