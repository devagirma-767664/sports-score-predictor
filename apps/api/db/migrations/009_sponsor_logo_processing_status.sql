ALTER TYPE logo_processing_status
  ADD VALUE IF NOT EXISTS 'processing' BEFORE 'ready';
