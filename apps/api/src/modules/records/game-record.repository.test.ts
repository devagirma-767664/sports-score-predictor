import assert from 'node:assert/strict';
import test from 'node:test';
import { mapGameRecordRow } from './game-record.repository.js';

test('maps a delivered winner announcement into a privacy-safe game record', () => {
  const record = mapGameRecordRow({
    game_id: 'game-1',
    game_title: 'Score Challenge',
    game_title_am: 'የውጤት ግምት',
    competition_name: 'Premier League',
    competition_name_am: 'ፕሪሚየር ሊግ',
    kickoff_at: new Date('2026-10-18T16:00:00.000Z'),
    archived_at: new Date('2026-10-18T18:30:00.000Z'),
    home_team_name: 'Arsenal',
    home_team_name_am: 'አርሰናል',
    home_team_crest_url: null,
    official_home_score: 2,
    away_team_name: 'Chelsea',
    away_team_name_am: 'ቼልሲ',
    away_team_crest_url: null,
    official_away_score: 1,
    participant_count: '2416',
    exact_prediction_count: '27',
    winner_names: ['Mekdes T.'],
    winner_banner_url: 'https://assets.example.com/winner.png',
  });

  assert.equal(record.gameId, 'game-1');
  assert.equal(record.participantCount, 2416);
  assert.equal(record.exactPredictionCount, 27);
  assert.deepEqual(record.winnerNames, ['Mekdes T.']);
  assert.equal('phoneNumber' in record, false);
});
