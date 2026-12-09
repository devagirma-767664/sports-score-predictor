ALTER TABLE predictions
  ADD COLUMN rules_version VARCHAR(40),
  ADD COLUMN privacy_version VARCHAR(40),
  ADD COLUMN consented_at TIMESTAMPTZ;

UPDATE predictions
SET rules_version = 'legacy-v0',
    privacy_version = 'legacy-v0',
    consented_at = submitted_at
WHERE rules_version IS NULL
   OR privacy_version IS NULL
   OR consented_at IS NULL;

ALTER TABLE predictions
  ALTER COLUMN rules_version SET NOT NULL,
  ALTER COLUMN privacy_version SET NOT NULL,
  ALTER COLUMN consented_at SET NOT NULL;

COMMENT ON COLUMN predictions.rules_version IS
  'Immutable competition-rules version explicitly accepted with this entry.';
COMMENT ON COLUMN predictions.privacy_version IS
  'Immutable privacy-notice version explicitly accepted with this entry.';
COMMENT ON COLUMN predictions.consented_at IS
  'Server timestamp recording when the entry accepted both current documents.';
