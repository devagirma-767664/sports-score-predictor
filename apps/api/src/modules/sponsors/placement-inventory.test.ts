import assert from 'node:assert/strict';
import test from 'node:test';
import type { SponsorCampaignCandidate, SponsorSlotRequest } from './campaign-selection.js';
import { resolveSponsorInventory } from './placement-inventory.js';

const now = new Date('2026-10-15T12:00:00.000Z');

function campaign(
  id: string,
  overrides: Partial<SponsorCampaignCandidate> = {},
): SponsorCampaignCandidate {
  return {
    id,
    sponsorId: `${id}-sponsor`,
    level: 'gold',
    placement: 'match_native_card',
    logoReady: true,
    status: 'active',
    startsAt: new Date('2026-10-01T00:00:00.000Z'),
    endsAt: new Date('2026-11-01T00:00:00.000Z'),
    priority: 60,
    rotationWeight: 2,
    frequencyCapPerDay: null,
    targetGameIds: [],
    targetCompetitionIds: [],
    ...overrides,
  };
}

function request(placement: SponsorSlotRequest['placement']): SponsorSlotRequest {
  return {
    placement,
    device: 'mobile',
    now,
    viewerKey: 'viewer-42',
    predictionGameId: 'game-7',
    competitionId: 'league-1',
    impressionsTodayByCampaign: new Map(),
  };
}

test('turns an empty public sponsor position into a contact promotion', () => {
  const inventory = resolveSponsorInventory([], request('match_native_card'));

  assert.equal(inventory.length, 1);
  assert.equal(inventory[0]?.kind, 'house_promotion');
  if (inventory[0]?.kind !== 'house_promotion') return;
  assert.equal(inventory[0].headlineKey, 'sponsor.advertiseHere');
  assert.equal(
    inventory[0].destinationUrl,
    '/contact?interest=sponsorship&placement=match_native_card&slot=1',
  );
  assert.equal('impressionId' in inventory[0], false);
});

test('fills an unused one-sponsor position with a contact promotion', () => {
  const inventory = resolveSponsorInventory(
    [campaign('silver-1', { level: 'silver', placement: 'partner_rail' })],
    request('partner_rail'),
  );

  assert.equal(inventory.length, 1);
  assert.equal(inventory[0]?.kind, 'campaign');
});

test('returns every active sponsor in the shared trail without contact promotions', () => {
  const inventory = resolveSponsorInventory(
    [
      campaign('silver', { level: 'silver' }),
      campaign('title', { level: 'title' }),
      campaign('gold'),
    ],
    request('partner_strip'),
  );

  assert.deepEqual(
    inventory.map((item) => item.kind === 'campaign' ? item.campaign.level : item.kind),
    ['title', 'gold', 'silver'],
  );
});

test('does not place a clickable contact promotion inside generated artwork', () => {
  const inventory = resolveSponsorInventory([], request('game_promo_brand'));

  assert.deepEqual(inventory, []);
});
