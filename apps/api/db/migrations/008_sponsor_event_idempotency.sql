ALTER TABLE sponsor_events
  ADD COLUMN event_key CHAR(64);

CREATE UNIQUE INDEX sponsor_events_event_key_kind_unique_idx
  ON sponsor_events (event_key, event_kind)
  WHERE event_key IS NOT NULL;
