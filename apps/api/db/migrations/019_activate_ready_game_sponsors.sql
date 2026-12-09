CREATE OR REPLACE FUNCTION activate_ready_sponsors_on_game_publish()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'published' AND OLD.status IS DISTINCT FROM 'published' THEN
    UPDATE sponsor_campaigns campaign
    SET status = 'active'
    FROM sponsor_campaign_targets target
    WHERE target.campaign_id = campaign.id
      AND target.prediction_game_id = NEW.id
      AND campaign.status IN ('draft', 'paused')
      AND campaign.payment_status = 'paid'
      AND campaign.ends_at > clock_timestamp()
      AND EXISTS (
        SELECT 1
        FROM sponsors sponsor
        WHERE sponsor.id = campaign.sponsor_id AND sponsor.is_active = TRUE
      )
      AND EXISTS (
        SELECT 1
        FROM sponsor_logos logo
        WHERE logo.sponsor_id = campaign.sponsor_id
          AND logo.processing_status = 'ready'
          AND logo.processed_url IS NOT NULL
      )
      AND EXISTS (
        SELECT 1
        FROM sponsor_campaign_creatives creative
        WHERE creative.campaign_id = campaign.id
      );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prediction_games_activate_ready_sponsors ON prediction_games;

CREATE TRIGGER prediction_games_activate_ready_sponsors
AFTER UPDATE OF status ON prediction_games
FOR EACH ROW EXECUTE FUNCTION activate_ready_sponsors_on_game_publish();
