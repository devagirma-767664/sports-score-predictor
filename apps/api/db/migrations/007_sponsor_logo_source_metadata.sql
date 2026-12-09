ALTER TABLE sponsor_logos
  ADD COLUMN source_size_bytes INTEGER;

-- Older rows predate source-size capture. A one-byte sentinel keeps the migration
-- deployable without claiming that their original byte size is known.
UPDATE sponsor_logos
SET source_size_bytes = 1
WHERE source_size_bytes IS NULL;

ALTER TABLE sponsor_logos
  ALTER COLUMN source_size_bytes SET NOT NULL,
  ADD CONSTRAINT sponsor_logos_source_size_valid
    CHECK (source_size_bytes > 0 AND source_size_bytes <= 5242880);
