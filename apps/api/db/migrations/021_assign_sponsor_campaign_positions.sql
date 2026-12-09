ALTER TABLE sponsor_campaigns
  ADD COLUMN placement sponsor_placement;

UPDATE sponsor_campaigns
SET placement = CASE level
  WHEN 'title' THEN 'home_hero'::sponsor_placement
  WHEN 'gold' THEN 'match_native_card'::sponsor_placement
  WHEN 'silver' THEN 'partner_rail'::sponsor_placement
END
WHERE placement IS NULL;

ALTER TABLE sponsor_campaigns
  ALTER COLUMN placement SET NOT NULL,
  ADD CONSTRAINT sponsor_campaigns_level_placement_check CHECK (
    (level = 'title' AND placement = 'home_hero')
    OR (level = 'gold' AND placement IN ('match_native_card', 'prize_sponsor'))
    OR (level = 'silver' AND placement IN ('partner_rail', 'how_it_works_rail'))
  );

CREATE INDEX sponsor_campaigns_placement_idx
  ON sponsor_campaigns (placement, status, starts_at, ends_at);
