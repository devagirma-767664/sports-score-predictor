import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { createWinnerAnnouncementBannerSpec } from './banner-spec.js';
import {
  createSponsorLogoLayout,
  getBundledBannerFontFile,
  getBundledBannerLatinFontFile,
  getBundledPlatformLogoFile,
  SharpBannerRenderer,
} from './banner-renderer.js';

test('renders a real portrait PNG using the bundled Ethiopic font', async () => {
  const spec = createWinnerAnnouncementBannerSpec({
    copyApproval: { approvedByStaffId: 'staff-1', approvedAt: new Date('2026-10-16T10:00:00.000Z') },
    predictionGameId: 'game-1',
    prizeWinnerId: 'winner-1',
    winners: [{ prizeWinnerId: 'winner-1', winnerName: 'አበበ ከበደ', predictedScore: '2 - 1' }],
    gameTitleAm: 'የጨዋታ ቀን',
    homeTeamNameAm: 'ቡድን አንድ',
    awayTeamNameAm: 'ቡድን ሁለት',
    finalScore: '2 - 1',
    prizeTitleAm: 'የቡና ስጦታ',
    sponsors: [
      { sponsorId: 'title-1', name: 'Title Brand', level: 'title', logoUrl: 'asset://title' },
      { sponsorId: 'silver-1', name: 'Silver Brand', level: 'silver', logoUrl: 'asset://silver' },
    ],
  });
  const titleLogo = await sharp({ create: { width: 320, height: 120, channels: 4, background: '#0B3B8C' } }).png().toBuffer();
  const silverLogo = await sharp({ create: { width: 320, height: 120, channels: 4, background: '#94A3B8' } }).png().toBuffer();
  const png = await new SharpBannerRenderer().render(spec, {
    sponsorLogos: [
      { sponsorId: 'title-1', body: titleLogo },
      { sponsorId: 'silver-1', body: silverLogo },
    ],
  });
  const metadata = await sharp(png).metadata();
  assert.match(getBundledBannerFontFile(), /noto-sans-ethiopic-bold\.ttf$/u);
  assert.match(getBundledBannerLatinFontFile(), /noto-sans-bold\.ttf$/u);
  assert.match(getBundledPlatformLogoFile(), /all-sport-logo\.webp$/u);
  assert.equal(metadata.format, 'png');
  assert.equal(metadata.width, 1080);
  assert.equal(metadata.height, 1350);
  assert.equal(spec.payload.titleSponsor?.sponsorId, 'title-1');
  assert.equal(spec.payload.sponsors.length, 2);
  assert.deepEqual(createSponsorLogoLayout(spec).map((item) => item.sponsor.sponsorId), ['title-1', 'silver-1']);
});

test('renders a Facebook-ready no-winner result with the same portrait template', async () => {
  const spec = createWinnerAnnouncementBannerSpec({
    copyApproval: { approvedByStaffId: 'staff-1', approvedAt: new Date('2026-10-16T10:00:00.000Z') },
    predictionGameId: 'game-1',
    prizeWinnerId: null,
    winners: [],
    gameTitleAm: 'የጨዋታ ቀን',
    homeTeamNameAm: 'ቡድን አንድ',
    awayTeamNameAm: 'ቡድን ሁለት',
    finalScore: '0 - 0',
    prizeTitleAm: 'የቡና ስጦታ',
    sponsors: [],
  });
  const png = await new SharpBannerRenderer().render(spec);
  const metadata = await sharp(png).metadata();
  assert.equal(metadata.format, 'png');
  assert.equal(metadata.width, 1080);
  assert.equal(metadata.height, 1350);
});
