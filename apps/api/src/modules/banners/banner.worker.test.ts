import assert from 'node:assert/strict';
import test from 'node:test';
import { createGamePromoBannerSpec, createWinnerAnnouncementBannerSpec } from './banner-spec.js';
import type { BannerWorkerRepository } from './banner-worker.repository.js';
import type { BannerRendererPort, BannerStoragePort } from './banner-worker.types.js';
import { BannerWorker, createBannerStorageKey } from './banner.worker.js';

const spec = createGamePromoBannerSpec({
  copyApproval: { approvedByStaffId: 'staff-1', approvedAt: new Date('2026-10-16T10:00:00.000Z') },
  predictionGameId: 'game-1',
  gameTitleAm: 'የጨዋታ ቀን',
  competitionNameAm: 'የእግር ኳስ ውድድር',
  homeTeamNameAm: 'ቡድን አንድ',
  awayTeamNameAm: 'ቡድን ሁለት',
  kickoffValueAm: 'ጥቅምት ፲ ቀን',
  predictionDeadlineValueAm: 'ጥቅምት ፲ ቀን',
  sponsors: [
    { sponsorId: 'title-1', name: 'Title Brand', level: 'title', logoUrl: 'https://assets.example.com/title.webp' },
    { sponsorId: 'gold-1', name: 'Gold Brand', level: 'gold', logoUrl: 'https://assets.example.com/gold.webp' },
  ],
});

class FakeRepository implements BannerWorkerRepository {
  job = {
    bannerId: 'banner-1', predictionGameId: 'game-1', prizeWinnerId: null,
    processingAttempt: 1, spec,
  };
  ready: { key: string; url: string } | null = null;
  failed: string | null = null;
  async claimNext() { return this.job; }
  async markReady(_id: string, key: string, url: string) { this.ready = { key, url }; return true; }
  async markFailed(_id: string, error: string) { this.failed = error; return true; }
}

test('renders, brands and stores a queued banner using an immutable key', async () => {
  const repository = new FakeRepository();
  let receivedLogos: readonly { sponsorId: string; body: Buffer }[] | undefined;
  const renderer: BannerRendererPort = {
    render: async (_spec, assets) => { receivedLogos = assets?.sponsorLogos; return Buffer.from('png'); },
  };
  const storage: BannerStoragePort = {
    readAsset: async (url) => Buffer.from(url.includes('title') ? 'title-logo' : 'gold-logo'),
    writeBanner: async ({ storageKey }) => ({ publicUrl: `https://assets.example.com/${storageKey}` }),
  };
  const result = await new BannerWorker(repository, renderer, storage).runOnce();
  assert.equal(result.kind, 'ready');
  assert.deepEqual(receivedLogos?.map((logo) => [logo.sponsorId, logo.body.toString()]), [
    ['title-1', 'title-logo'],
    ['gold-1', 'gold-logo'],
  ]);
  assert.equal(repository.ready?.key, 'games/game-1/banners/banner-1/game_promo-v1.png');
});

test('creates deterministic banner keys', () => {
  assert.equal(
    createBannerStorageKey('game', 'banner', 'winner_announcement'),
    'games/game/banners/banner/winner_announcement-v1.png',
  );
});

test('loads the saved match crests for a winner announcement without requiring a public fetch', async () => {
  const winnerSpec = createWinnerAnnouncementBannerSpec({
    copyApproval: { approvedByStaffId: 'staff-1', approvedAt: new Date('2026-10-16T10:00:00.000Z') },
    predictionGameId: 'game-crest',
    prizeWinnerId: 'winner-crest',
    winners: [{ prizeWinnerId: 'winner-crest', winnerName: 'Winner One', predictedScore: '1 - 0' }],
    gameTitleAm: 'የጨዋታ ቀን',
    homeTeamNameAm: 'ቡድን አንድ',
    awayTeamNameAm: 'ቡድን ሁለት',
    homeTeamCrestUrl: 'https://assets.example.com/team-uploads/home.png',
    awayTeamCrestUrl: 'https://assets.example.com/team-uploads/away.png',
    finalScore: '1 - 0',
    prizeTitleAm: 'የወሩ ሽልማት',
    sponsors: [],
  });
  const repository: BannerWorkerRepository = {
    claimNext: async () => ({
      bannerId: 'banner-crest', predictionGameId: 'game-crest', prizeWinnerId: 'winner-crest',
      processingAttempt: 1, spec: winnerSpec,
    }),
    markReady: async () => true,
    markFailed: async () => true,
  };
  let receivedCrests: { home: string | null; away: string | null } | undefined;
  const renderer: BannerRendererPort = {
    render: async (_spec, assets) => {
      receivedCrests = {
        home: assets?.teamCrests?.home?.toString() ?? null,
        away: assets?.teamCrests?.away?.toString() ?? null,
      };
      return Buffer.from('png');
    },
  };
  const storage: BannerStoragePort = {
    readAsset: async (url) => Buffer.from(url.includes('/home.') ? 'home-crest' : 'away-crest'),
    writeBanner: async ({ storageKey }) => ({ publicUrl: `https://assets.example.com/${storageKey}` }),
  };

  const result = await new BannerWorker(repository, renderer, storage).runOnce();

  assert.equal(result.kind, 'ready');
  assert.deepEqual(receivedCrests, { home: 'home-crest', away: 'away-crest' });
});
