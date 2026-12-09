import assert from 'node:assert/strict';
import test from 'node:test';
import { mapAdminFixtureRow, type AdminFixtureRow } from './admin-fixture.repository.js';

test('maps a database fixture row to the bilingual admin contract', () => {
  const row: AdminFixtureRow = {
    match_id: '11111111-1111-4111-8111-111111111111',
    match_provider_id: null,
    provider_status: null,
    provider_last_synced_at: null,
    match_status: 'scheduled',
    kickoff_at: new Date('2026-10-20T16:00:00.000Z'),
    official_home_score: null,
    official_away_score: null,
    match_created_at: new Date('2026-10-15T10:00:00.000Z'),
    competition_id: '22222222-2222-4222-8222-222222222222',
    competition_name: 'Premier League',
    competition_name_am: 'ፕሪሚየር ሊግ',
    competition_country: 'England',
    competition_code: null,
    home_team_id: '33333333-3333-4333-8333-333333333333',
    home_team_name: 'Arsenal',
    home_team_name_am: 'አርሰናል',
    home_team_crest_url: null,
    away_team_id: '44444444-4444-4444-8444-444444444444',
    away_team_name: 'Chelsea',
    away_team_name_am: 'ቼልሲ',
    away_team_crest_url: 'https://cdn.example/chelsea.png',
  };

  const fixture = mapAdminFixtureRow(row);

  assert.equal(fixture.competition.nameAm, 'ፕሪሚየር ሊግ');
  assert.equal(fixture.homeTeam.name, 'Arsenal');
  assert.equal(fixture.awayTeam.crestUrl, 'https://cdn.example/chelsea.png');
  assert.equal(fixture.kickoffAt, '2026-10-20T16:00:00.000Z');
});
