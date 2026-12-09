import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  createGamePromoBannerSpec,
  createWinnerAnnouncementBannerSpec,
  type BannerSponsorBrand,
} from '../src/modules/banners/banner-spec.js';
import { SharpBannerRenderer } from '../src/modules/banners/banner-renderer.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const outputDirectory = join(root, 'docs', 'previews');

const sponsors: BannerSponsorBrand[] = [
  { sponsorId: 'title-preview', name: 'Nile Star', level: 'title', logoUrl: 'preview://nile-star' },
  { sponsorId: 'gold-preview', name: 'Buna House', level: 'gold', logoUrl: 'preview://buna-house' },
  { sponsorId: 'silver-preview', name: 'City Mobile', level: 'silver', logoUrl: 'preview://city-mobile' },
];

function sampleLogo(wordmark: string, color: string, accent: string): Promise<Buffer> {
  const safeWordmark = wordmark.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return sharp(Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="420" height="160">
      <rect width="420" height="160" rx="28" fill="${color}"/>
      <circle cx="68" cy="80" r="39" fill="${accent}"/>
      <circle cx="68" cy="80" r="17" fill="#FFFFFF" opacity="0.94"/>
      <text x="125" y="96" font-family="Arial, sans-serif" font-size="42" font-weight="700" fill="#FFFFFF">${safeWordmark}</text>
    </svg>
  `)).png().toBuffer();
}

const sponsorLogos = [
  { sponsorId: 'title-preview', body: await sampleLogo('NILE STAR', '#163B7A', '#FBBF24') },
  { sponsorId: 'gold-preview', body: await sampleLogo('BUNA HOUSE', '#65361E', '#D8A15D') },
  { sponsorId: 'silver-preview', body: await sampleLogo('CITY MOBILE', '#5B21B6', '#22D3EE') },
];

const approval = {
  approvedByStaffId: 'preview-staff',
  approvedAt: new Date('2026-10-17T10:00:00.000Z'),
};
const renderer = new SharpBannerRenderer();

const matchPromotion = await renderer.render(createGamePromoBannerSpec({
  copyApproval: approval,
  predictionGameId: 'preview-game',
  gameTitleAm: 'የዕለቱ ታላቅ የውጤት ግምት',
  competitionNameAm: 'ፕሪሚየር ሊግ',
  homeTeamNameAm: 'አርሰናል',
  awayTeamNameAm: 'ቼልሲ',
  kickoffValueAm: 'እሁድ፣ ምሽት አንድ ሰዓት',
  predictionDeadlineValueAm: 'እሁድ፣ ከጨዋታው በፊት',
  sponsors,
}), sponsorLogos);

const winnerAnnouncement = await renderer.render(createWinnerAnnouncementBannerSpec({
  copyApproval: approval,
  predictionGameId: 'preview-game',
  prizeWinnerId: 'preview-winner',
  winners: [{ prizeWinnerId: 'preview-winner', winnerName: 'Mekdes Tadesse', predictedScore: '2 - 1' }],
  gameTitleAm: 'የዕለቱ ታላቅ የውጤት ግምት',
  homeTeamNameAm: 'አርሰናል',
  awayTeamNameAm: 'ቼልሲ',
  finalScore: '2 - 1',
  prizeTitleAm: 'የአምስት ሺህ ብር ሽልማት',
  sponsors,
}), { sponsorLogos });

await mkdir(outputDirectory, { recursive: true });
await Promise.all([
  writeFile(join(outputDirectory, 'match-promotion-banner.png'), matchPromotion),
  writeFile(join(outputDirectory, 'winner-announcement-banner.png'), winnerAnnouncement),
]);

console.log(outputDirectory);
