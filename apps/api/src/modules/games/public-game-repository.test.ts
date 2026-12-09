import assert from 'node:assert/strict';
import test from 'node:test';
import { mapPublicGameRow, type PublicGameRow } from './public-game-repository.js';

test('maps the database row to a bilingual public game contract', () => {
  const row: PublicGameRow = {
    game_id: '11111111-1111-4111-8111-111111111111',
    game_title: 'Matchday Challenge',
    game_title_am: 'የጨዋታ ቀን ውድድር',
    game_status: 'published',
    opens_at: new Date('2026-10-15T08:00:00.000Z'),
    prediction_deadline_at: new Date('2026-10-15T12:25:00.000Z'),
    is_featured: true,
    promotion_banner_url: 'https://cdn.example/game-banner.png',
    match_id: '22222222-2222-4222-8222-222222222222',
    match_status: 'scheduled',
    kickoff_at: new Date('2026-10-15T12:30:00.000Z'),
    competition_name: 'Premier League',
    competition_name_am: 'ፕሪሚየር ሊግ',
    home_team_id: '33333333-3333-4333-8333-333333333333',
    home_team_name: 'Arsenal',
    home_team_name_am: 'አርሰናል',
    home_team_crest_url: 'https://cdn.example/arsenal.png',
    away_team_id: '44444444-4444-4444-8444-444444444444',
    away_team_name: 'Chelsea',
    away_team_name_am: 'ቼልሲ',
    away_team_crest_url: null,
  };

  const game = mapPublicGameRow(row);

  assert.equal(game.titleAm, 'የጨዋታ ቀን ውድድር');
  assert.equal(game.match.homeTeam.nameAm, 'አርሰናል');
  assert.equal(game.match.awayTeam.name, 'Chelsea');
  assert.equal(game.opensAt, '2026-10-15T08:00:00.000Z');
  assert.equal(game.promotionBannerUrl, 'https://cdn.example/game-banner.png');
});
