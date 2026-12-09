ALTER TABLE prediction_games
  DROP CONSTRAINT prediction_games_publish_metadata;

ALTER TABLE prediction_games
  ADD CONSTRAINT prediction_games_publish_metadata CHECK (
    (
      status = 'draft'
      AND published_by IS NULL
      AND published_at IS NULL
    )
    OR (
      status = 'cancelled'
      AND (
        (published_by IS NULL AND published_at IS NULL)
        OR (published_by IS NOT NULL AND published_at IS NOT NULL)
      )
    )
    OR (
      status IN ('published', 'locked', 'completed')
      AND published_by IS NOT NULL
      AND published_at IS NOT NULL
    )
  );

ALTER TABLE prediction_games
  ADD CONSTRAINT prediction_games_public_amharic_review_check CHECK (
    status NOT IN ('published', 'locked', 'completed')
    OR (
      title_am IS NOT NULL
      AND amharic_copy_reviewed_by IS NOT NULL
      AND amharic_copy_reviewed_at IS NOT NULL
    )
  );
