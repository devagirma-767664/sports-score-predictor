CREATE UNIQUE INDEX competitions_name_lower_unique_idx
  ON competitions (LOWER(name));

CREATE UNIQUE INDEX teams_name_lower_unique_idx
  ON teams (LOWER(name));

CREATE UNIQUE INDEX matches_fixture_identity_unique_idx
  ON matches (competition_id, home_team_id, away_team_id, kickoff_at);
