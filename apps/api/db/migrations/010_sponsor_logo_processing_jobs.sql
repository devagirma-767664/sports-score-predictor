ALTER TABLE sponsor_logos
  ADD COLUMN processing_started_at TIMESTAMPTZ,
  ADD COLUMN processing_attempts SMALLINT NOT NULL DEFAULT 0 CHECK (processing_attempts >= 0),
  ADD COLUMN processed_storage_key TEXT;

CREATE INDEX sponsor_logos_pending_jobs_idx
  ON sponsor_logos (created_at, id)
  WHERE processing_status IN ('pending', 'processing');
