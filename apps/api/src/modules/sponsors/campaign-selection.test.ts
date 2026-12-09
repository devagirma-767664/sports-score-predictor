import assert from 'node:assert/strict';
import test from 'node:test';
import type { SponsorCampaignCandidate, SponsorSlotRequest } from './campaign-selection.js';
import { selectSponsorCampaign, selectSponsorCampaigns } from './campaign-selection.js';

const now = new Date('2026-10-15T12:00:00.000Z');

function campaign(id: string, overrides: Partial<SponsorCampaignCandidate> = {}): SponsorCampaignCandidate {
  return {
    id,
    sponsorId: `${id}-sponsor`,
    level: 'gold',
    placement: 'match_native_card',
    logoReady: true,
    status: 'active',
    startsAt: new Date('2026-10-01T00:00:00.000Z'),
    endsAt: new Date('2026-11-01T00:00:00.000Z'),
    priority: 10,
    rotationWeight: 1,
    frequencyCapPerDay: null,
    targetGameIds: [],
    targetCompetitionIds: [],
    ...overrides,
  };
}

const request: SponsorSlotRequest = {
  placement: 'match_native_card',
  device: 'mobile',
  now,
  viewerKey: 'viewer-42',
  predictionGameId: 'game-7',
  competitionId: 'league-1',
  impressionsTodayByCampaign: new Map(),
};

test('selects a game-targeted campaign over a general campaign', () => {
  const selected = selectSponsorCampaign([
    campaign('general'),
    campaign('game', { targetGameIds: ['game-7'] }),
  ], request);

  assert.equal(selected?.id, 'game');
});

test('does not select a campaign beyond its frequency cap', () => {
  const cappedRequest: SponsorSlotRequest = {
    ...request,
    impressionsTodayByCampaign: new Map([['capped', 3]]),
  };

  const selected = selectSponsorCampaign([
    campaign('capped', { frequencyCapPerDay: 3 }),
    campaign('available'),
  ], cappedRequest);

  assert.equal(selected?.id, 'available');
});

test('returns no campaign when the level is not eligible for the placement', () => {
  const selected = selectSponsorCampaign(
    [campaign('silver', { level: 'silver' })],
    request,
  );

  assert.equal(selected, null);
});

test('keeps the two Gold boards independent for different sponsors', () => {
  const selectedTopBoard = selectSponsorCampaigns(
    [
      campaign('gold-top', { placement: 'match_native_card' }),
      campaign('gold-lower', { placement: 'prize_sponsor' }),
    ],
    request,
  );
  const selectedLowerBoard = selectSponsorCampaigns(
    [
      campaign('gold-top', { placement: 'match_native_card' }),
      campaign('gold-lower', { placement: 'prize_sponsor' }),
    ],
    { ...request, placement: 'prize_sponsor' },
  );

  assert.deepEqual(selectedTopBoard.map((item) => item.id), ['gold-top']);
  assert.deepEqual(selectedLowerBoard.map((item) => item.id), ['gold-lower']);
});

test('returns no campaign until the uploaded logo has been processed', () => {
  const selected = selectSponsorCampaign([campaign('pending-logo', { logoReady: false })], request);

  assert.equal(selected, null);
});

test('fills the vertical rail only with Silver sponsors', () => {
  const railRequest: SponsorSlotRequest = { ...request, placement: 'partner_rail' };
  const selected = selectSponsorCampaigns(
    [
      campaign('silver-1', { level: 'silver', placement: 'partner_rail' }),
      campaign('silver-2', { level: 'silver', placement: 'partner_rail' }),
      campaign('gold-1'),
    ],
    railRequest,
  );

  assert.equal(selected.length, 1);
  assert.deepEqual(selected.map((item) => item.level), ['silver']);
});

test('the shared trail returns every sponsor in Title, Gold, Silver order', () => {
  const trailRequest: SponsorSlotRequest = { ...request, placement: 'partner_strip' };
  const selected = selectSponsorCampaigns(
    [
      campaign('silver', { level: 'silver', targetGameIds: ['game-7'] }),
      campaign('gold'),
      campaign('title', { level: 'title' }),
    ],
    trailRequest,
  );

  assert.deepEqual(selected.map((item) => item.level), ['title', 'gold', 'silver']);
});

test('the shared trail keeps every active sponsor visible after its regular frequency cap', () => {
  const trailRequest: SponsorSlotRequest = {
    ...request,
    placement: 'partner_strip',
    impressionsTodayByCampaign: new Map([['capped-title', 3]]),
  };
  const selected = selectSponsorCampaigns(
    [campaign('capped-title', { level: 'title', frequencyCapPerDay: 3 })],
    trailRequest,
  );

  assert.deepEqual(selected.map((item) => item.id), ['capped-title']);
});

test('does not show the same sponsor twice in one placement', () => {
  const trailRequest: SponsorSlotRequest = { ...request, placement: 'partner_strip' };
  const selected = selectSponsorCampaigns(
    [
      campaign('campaign-a', { sponsorId: 'same-sponsor' }),
      campaign('campaign-b', { sponsorId: 'same-sponsor' }),
      campaign('campaign-c'),
    ],
    trailRequest,
  );

  assert.equal(selected.length, 2);
  assert.equal(new Set(selected.map((item) => item.sponsorId)).size, 2);
});

