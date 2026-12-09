-- A sponsor's package, click-through details, and artwork are registered once.
-- Assigning that sponsor to a score challenge then creates an immutable campaign
-- snapshot, so changing a future advert cannot alter an already-completed game.
ALTER TABLE sponsors
  ADD COLUMN promotion_level sponsor_level,
  ADD COLUMN promotion_click_action VARCHAR(20),
  ADD COLUMN promotion_click_value TEXT,
  ADD COLUMN promotion_destination_url TEXT,
  ADD CONSTRAINT sponsors_promotion_click_action_check CHECK (
    promotion_click_action IS NULL
    OR promotion_click_action IN ('phone', 'telegram', 'whatsapp', 'website', 'location')
  ),
  ADD CONSTRAINT sponsors_promotion_profile_complete_check CHECK (
    promotion_level IS NULL
    OR (
      promotion_click_action IS NOT NULL
      AND promotion_click_value IS NOT NULL
      AND promotion_destination_url IS NOT NULL
    )
  );

CREATE TABLE sponsor_promotion_creatives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sponsor_id UUID NOT NULL UNIQUE REFERENCES sponsors(id) ON DELETE CASCADE,
  public_url TEXT NOT NULL,
  mime_type VARCHAR(80) NOT NULL,
  source_size_bytes INTEGER NOT NULL CHECK (source_size_bytes > 0),
  width_px INTEGER NOT NULL CHECK (width_px > 0),
  height_px INTEGER NOT NULL CHECK (height_px > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER sponsor_promotion_creatives_set_updated_at
BEFORE UPDATE ON sponsor_promotion_creatives
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Existing sponsor bookings become reusable profiles automatically. The newest
-- booking wins; its banner is copied as the reusable source for future games.
WITH ranked_campaigns AS (
  SELECT
    campaign.id,
    campaign.sponsor_id,
    campaign.level,
    campaign.click_action,
    campaign.click_value,
    campaign.destination_url,
    ROW_NUMBER() OVER (
      PARTITION BY campaign.sponsor_id
      ORDER BY campaign.updated_at DESC, campaign.created_at DESC, campaign.id DESC
    ) AS row_number
  FROM sponsor_campaigns campaign
)
UPDATE sponsors sponsor
SET
  promotion_level = ranked.level,
  promotion_click_action = ranked.click_action,
  promotion_click_value = ranked.click_value,
  promotion_destination_url = ranked.destination_url
FROM ranked_campaigns ranked
WHERE ranked.sponsor_id = sponsor.id
  AND ranked.row_number = 1
  AND sponsor.promotion_level IS NULL;

WITH ranked_creatives AS (
  SELECT
    campaign.sponsor_id,
    creative.public_url,
    creative.mime_type,
    creative.source_size_bytes,
    creative.width_px,
    creative.height_px,
    ROW_NUMBER() OVER (
      PARTITION BY campaign.sponsor_id
      ORDER BY creative.updated_at DESC, creative.created_at DESC, creative.id DESC
    ) AS row_number
  FROM sponsor_campaigns campaign
  JOIN sponsor_campaign_creatives creative ON creative.campaign_id = campaign.id
)
INSERT INTO sponsor_promotion_creatives (
  sponsor_id, public_url, mime_type, source_size_bytes, width_px, height_px
)
SELECT
  ranked.sponsor_id,
  ranked.public_url,
  ranked.mime_type,
  ranked.source_size_bytes,
  ranked.width_px,
  ranked.height_px
FROM ranked_creatives ranked
WHERE ranked.row_number = 1
ON CONFLICT (sponsor_id) DO NOTHING;

CREATE INDEX sponsor_promotion_creatives_sponsor_idx
  ON sponsor_promotion_creatives (sponsor_id);
