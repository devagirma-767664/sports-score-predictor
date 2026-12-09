-- A score challenge can reward the first few exact predictions, rather than
-- only one participant. Five keeps every selected name legible on the
-- Facebook-ready announcement artwork.
ALTER TABLE prediction_games
  ADD COLUMN winner_limit SMALLINT NOT NULL DEFAULT 1
  CHECK (winner_limit BETWEEN 1 AND 5);

-- The original workflow permitted only one current winner per prize. Retain
-- the one-prediction-per-prize protection from the table constraint, while
-- allowing several selected winners for a score challenge.
DROP INDEX IF EXISTS prize_winners_one_current_winner_idx;

CREATE INDEX prize_winners_current_selection_order_idx
  ON prize_winners (prize_id, selected_at, id)
  WHERE status IN ('selected', 'announced');
