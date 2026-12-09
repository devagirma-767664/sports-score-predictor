import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getSponsorCampaignDefaults,
  hasTitleSponsorConflict,
  isPlacementAllowedForLevel,
  sponsorLevelDefinitions,
  sponsorPlacementDefinitions,
} from './sponsorship-levels.js';

test('title sponsor exclusively owns the hero while every level receives winner-banner recognition', () => {
  assert.equal(isPlacementAllowedForLevel('title', 'home_hero'), true);
  assert.equal(isPlacementAllowedForLevel('gold', 'home_hero'), false);
  assert.equal(isPlacementAllowedForLevel('title', 'winner_announcement_brand'), true);
  assert.equal(isPlacementAllowedForLevel('gold', 'winner_announcement_brand'), true);
  assert.equal(sponsorLevelDefinitions.silver.placements.includes('game_promo_brand'), false);
  assert.equal(sponsorPlacementDefinitions.home_hero.maxItems, 1);
});

test('paid levels receive only their package positions automatically', () => {
  assert.deepEqual(sponsorLevelDefinitions.gold.placements, [
    'match_native_card',
    'prize_sponsor',
    'winner_announcement_brand',
  ]);
  assert.deepEqual(sponsorLevelDefinitions.silver.placements, [
    'partner_rail',
    'how_it_works_rail',
    'winner_announcement_brand',
  ]);
  assert.equal(isPlacementAllowedForLevel('gold', 'prize_sponsor'), true);
  assert.equal(isPlacementAllowedForLevel('silver', 'match_native_card'), false);
});

test('the rail has fixed inventory while the shared trail has no capacity or sales filler', () => {
  assert.equal(sponsorPlacementDefinitions.partner_rail.maxItems, 1);
  assert.equal(sponsorPlacementDefinitions.how_it_works_rail.maxItems, 1);
  assert.equal(sponsorPlacementDefinitions.partner_strip.maxItems, null);
  assert.equal(sponsorPlacementDefinitions.partner_strip.emptyState, 'omit');
  assert.deepEqual(sponsorPlacementDefinitions.partner_strip.allowedLevels, ['title', 'gold', 'silver']);
  assert.equal(sponsorPlacementDefinitions.footer_logo_strip.maxItems, 6);
});

test('campaign defaults are derived from the selected level', () => {
  assert.deepEqual(getSponsorCampaignDefaults('title'), {
    priority: 100,
    rotationWeight: 1,
    frequencyCapPerDay: null,
  });
  assert.equal(getSponsorCampaignDefaults('gold').rotationWeight, 2);
});

test('a game cannot have overlapping title sponsor assignments', () => {
  const existing = [
    {
      id: 'campaign-1',
      level: 'title' as const,
      status: 'active' as const,
      targetGameIds: ['game-7'],
      startsAt: new Date('2026-10-15T08:00:00.000Z'),
      endsAt: new Date('2026-10-16T08:00:00.000Z'),
    },
  ];

  assert.equal(
    hasTitleSponsorConflict(
      {
        level: 'title',
        predictionGameId: 'game-7',
        startsAt: new Date('2026-10-15T12:00:00.000Z'),
        endsAt: new Date('2026-10-17T12:00:00.000Z'),
      },
      existing,
    ),
    true,
  );

  assert.equal(
    hasTitleSponsorConflict(
      {
        level: 'gold',
        predictionGameId: 'game-7',
        startsAt: new Date('2026-10-15T12:00:00.000Z'),
        endsAt: new Date('2026-10-17T12:00:00.000Z'),
      },
      existing,
    ),
    false,
  );
});

