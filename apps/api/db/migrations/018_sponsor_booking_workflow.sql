ALTER TABLE sponsor_campaigns
  ADD COLUMN agreed_price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (agreed_price >= 0),
  ADD COLUMN currency CHAR(3) NOT NULL DEFAULT 'ETB',
  ADD COLUMN payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid', 'partly_paid', 'paid')),
  ADD COLUMN click_action VARCHAR(20) NOT NULL DEFAULT 'website'
    CHECK (click_action IN ('phone', 'telegram', 'whatsapp', 'website', 'location')),
  ADD COLUMN click_value TEXT;

CREATE TABLE sponsor_campaign_creatives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL UNIQUE REFERENCES sponsor_campaigns(id) ON DELETE CASCADE,
  public_url TEXT NOT NULL,
  mime_type VARCHAR(80) NOT NULL,
  source_size_bytes INTEGER NOT NULL CHECK (source_size_bytes > 0),
  width_px INTEGER NOT NULL CHECK (width_px > 0),
  height_px INTEGER NOT NULL CHECK (height_px > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER sponsor_campaign_creatives_set_updated_at
BEFORE UPDATE ON sponsor_campaign_creatives
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX sponsor_campaign_creatives_campaign_idx
  ON sponsor_campaign_creatives (campaign_id);

