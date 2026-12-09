import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../../middleware/api-error.js';
import type {
  PublicSponsorPlacementData,
  PublicSponsorPlacementRepository,
} from './public-sponsor-placement.repository.js';
import { PublicSponsorPlacementService } from './public-sponsor-placement.service.js';
import type { SponsorPlacementCandidate } from './public-sponsor-placement.types.js';
import type { SponsorEventTokenPayload } from './sponsor-event-token.js';

const gameId = '11111111-1111-4111-8111-111111111111';
const viewerHash = 'a'.repeat(64);
const candidate: SponsorPlacementCandidate = {
  id: '22222222-2222-4222-8222-222222222222',
  sponsorId: '33333333-3333-4333-8333-333333333333',
  sponsorName: 'Abyssinia Coffee',
  sponsorDescription: 'Coffee for every matchday.',
  logoId: '44444444-4444-4444-8444-444444444444',
  logoUrl: 'https://cdn.example.com/logo-master.webp',
  creativeUrl: 'https://cdn.example.com/campaign.webp',
  destinationUrl: 'https://example.com',
  level: 'gold',
  placement: 'match_native_card',
  logoReady: true,
  status: 'active',
  startsAt: new Date('2026-10-01T00:00:00.000Z'),
  endsAt: new Date('2026-11-01T00:00:00.000Z'),
  priority: 60,
  rotationWeight: 2,
  frequencyCapPerDay: 3,
  targetGameIds: [gameId],
  targetCompetitionIds: [],
};

function placementData(impressions = 0): PublicSponsorPlacementData {
  return {
    context: {
      predictionGameId: gameId,
      competitionId: '55555555-5555-4555-8555-555555555555',
      databaseNow: new Date('2026-10-16T12:00:00.000Z'),
    },
    candidates: [candidate],
    impressionsTodayByCampaign: new Map([[candidate.id, impressions]]),
  };
}

class FakePlacementRepository implements PublicSponsorPlacementRepository {
  data: PublicSponsorPlacementData | null = placementData();
  viewerHash: string | null = null;

  async findPlacementData(_gameId: string, receivedViewerHash: string) {
    this.viewerHash = receivedViewerHash;
    return this.data;
  }
}

function service(repository: PublicSponsorPlacementRepository, issued: SponsorEventTokenPayload[]) {
  return new PublicSponsorPlacementService(repository, {
    hashViewer: () => viewerHash,
    issueImpressionId: (payload) => {
      issued.push(payload);
      return `signed-${payload.campaignId}-${payload.slotIndex}`;
    },
  });
}

test('returns a system-composed sponsor slot with a context-bound impression token', async () => {
  const repository = new FakePlacementRepository();
  const issued: SponsorEventTokenPayload[] = [];
  const response = await service(repository, issued).getPlacement({
    gameId,
    placement: 'match_native_card',
    device: 'mobile',
    viewerToken: 'anonymous-viewer',
  });

  assert.equal(repository.viewerHash, viewerHash);
  assert.equal(response.items.length, 1);
  assert.equal(response.items[0]?.kind, 'sponsor');
  if (response.items[0]?.kind !== 'sponsor') return;
  assert.equal(response.items[0].template, 'native-sponsor-card');
  assert.equal(response.items[0].impressionId, `signed-${candidate.id}-0`);
  assert.equal(issued[0]?.predictionGameId, gameId);
  assert.equal(issued[0]?.viewerHash, viewerHash);
});

test('fills every unused rail position with analytics-free contact promotions', async () => {
  const repository = new FakePlacementRepository();
  repository.data = {
    ...placementData(),
    candidates: [{ ...candidate, level: 'silver', placement: 'partner_rail', priority: 30 }],
  };
  const issued: SponsorEventTokenPayload[] = [];
  const response = await service(repository, issued).getPlacement({
    gameId,
    placement: 'partner_rail',
    device: 'mobile',
    viewerToken: 'anonymous-viewer',
  });

  assert.deepEqual(response.items.map((item) => item.kind), ['sponsor']);
  assert.equal(issued.length, 1);
});

test('returns only house promotion inventory after the viewer reaches a frequency cap', async () => {
  const repository = new FakePlacementRepository();
  repository.data = placementData(3);
  const response = await service(repository, []).getPlacement({
    gameId,
    placement: 'match_native_card',
    device: 'desktop',
    viewerToken: 'anonymous-viewer',
  });

  assert.equal(response.items[0]?.kind, 'house_promotion');
});

test('does not expose placement inventory for a draft or missing game', async () => {
  const repository = new FakePlacementRepository();
  repository.data = null;

  await assert.rejects(
    () => service(repository, []).getPlacement({
      gameId,
      placement: 'home_hero',
      device: 'mobile',
      viewerToken: 'anonymous-viewer',
    }),
    (error: unknown) => error instanceof ApiError && error.code === 'GAME_NOT_FOUND',
  );
});
