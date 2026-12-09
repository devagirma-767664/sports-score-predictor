import assert from 'node:assert/strict';
import test from 'node:test';
import { mapSponsorPlacementCandidateRow } from './public-sponsor-placement.repository.js';
import type { SponsorPlacementCandidateRow } from './public-sponsor-placement.types.js';

test('maps a ready placement candidate without exposing private sponsor contacts', () => {
  const row: SponsorPlacementCandidateRow = {
    id: '11111111-1111-4111-8111-111111111111',
    sponsor_id: '22222222-2222-4222-8222-222222222222',
    sponsor_name: 'Abyssinia Coffee',
    sponsor_description: 'Coffee for every matchday.',
    level: 'gold',
    placement: 'match_native_card',
    status: 'active',
    starts_at: new Date('2026-10-16T08:00:00.000Z'),
    ends_at: new Date('2026-10-20T08:00:00.000Z'),
    priority: 60,
    rotation_weight: 2,
    frequency_cap_per_day: null,
    destination_url: 'https://example.com',
    logo_id: '33333333-3333-4333-8333-333333333333',
    logo_url: 'https://cdn.example.com/logo-master.webp',
    creative_url: 'https://cdn.example.com/campaign.webp',
    target_game_ids: ['44444444-4444-4444-8444-444444444444'],
    target_competition_ids: [],
    impressions_today: '2',
  };

  const candidate = mapSponsorPlacementCandidateRow(row);
  assert.equal(candidate.logoReady, true);
  assert.equal(candidate.logoUrl, 'https://cdn.example.com/logo-master.webp');
  assert.deepEqual(candidate.targetGameIds, row.target_game_ids);
  assert.equal('contactEmail' in candidate, false);
});
