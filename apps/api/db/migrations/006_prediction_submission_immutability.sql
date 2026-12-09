CREATE FUNCTION protect_prediction_submission_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.participant_id IS DISTINCT FROM OLD.participant_id
     OR NEW.prediction_game_id IS DISTINCT FROM OLD.prediction_game_id
     OR NEW.participant_name IS DISTINCT FROM OLD.participant_name
     OR NEW.home_score IS DISTINCT FROM OLD.home_score
     OR NEW.away_score IS DISTINCT FROM OLD.away_score
     OR NEW.submitted_at IS DISTINCT FROM OLD.submitted_at THEN
    RAISE EXCEPTION 'Submitted prediction fields are immutable'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER predictions_protect_submission_fields
BEFORE UPDATE ON predictions
FOR EACH ROW
EXECUTE FUNCTION protect_prediction_submission_fields();
