import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { SharpBannerRenderer } from '../src/modules/banners/banner-renderer.js';
import { createWinnerAnnouncementBannerSpec, type BannerSponsorBrand } from '../src/modules/banners/banner-spec.js';

const sponsors: BannerSponsorBrand[] = [
  { sponsorId: 'title-preview', name: 'Luma Coffee', level: 'title', logoUrl: 'preview://luma' },
  { sponsorId: 'gold-preview', name: 'Nile Mobile', level: 'gold', logoUrl: 'preview://nile' },
  { sponsorId: 'silver-preview', name: 'Addis Market', level: 'silver', logoUrl: 'preview://addis' },
];

function logo(name: string, background: string, foreground: string): Promise<Buffer> {
  const escaped = name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="520" height="180">
    <rect width="520" height="180" rx="34" fill="${background}"/>
    <text x="260" y="108" text-anchor="middle" font-family="Arial, sans-serif" font-size="54" font-weight="700" fill="${foreground}">${escaped}</text>
  </svg>`)).png().toBuffer();
}

function crest(initials: string, primary: string, accent: string): Promise<Buffer> {
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
    <path d="M150 18 L263 62 V148 C263 220 216 260 150 282 C84 260 37 220 37 148 V62 Z" fill="${primary}" stroke="#FFFFFF" stroke-width="12"/>
    <path d="M55 76 H245 V121 H55 Z" fill="${accent}" opacity="0.95"/>
    <circle cx="150" cy="169" r="55" fill="#FFFFFF" opacity="0.14" stroke="#FFFFFF" stroke-width="5"/>
    <text x="150" y="191" text-anchor="middle" font-family="Arial, sans-serif" font-size="74" font-weight="900" fill="#FFFFFF">${initials}</text>
  </svg>`)).png().toBuffer();
}

const spec = createWinnerAnnouncementBannerSpec({
  copyApproval: { approvedByStaffId: 'preview-staff', approvedAt: new Date() },
  predictionGameId: 'preview-game',
  prizeWinnerId: 'preview-winner',
  winners: [
    { prizeWinnerId: 'preview-winner', winnerName: 'Betelhem Tesfaye', predictedScore: '3 - 1' },
    { prizeWinnerId: 'preview-winner-2', winnerName: 'Mekdes Tadesse', predictedScore: '3 - 1' },
    { prizeWinnerId: 'preview-winner-3', winnerName: 'Abel Girma', predictedScore: '3 - 1' },
  ],
  gameTitleAm: 'የእሁድ የውጤት ግምት',
  homeTeamNameAm: 'አርሰናል',
  awayTeamNameAm: 'ቼልሲ',
  homeTeamCrestUrl: 'preview://arsenal',
  awayTeamCrestUrl: 'preview://chelsea',
  finalScore: '3 - 1',
  prizeTitleAm: 'የአሸናፊ ሽልማት',
  sponsors,
});

const png = await new SharpBannerRenderer().render(spec, {
  sponsorLogos: [
    { sponsorId: 'title-preview', body: await logo('LUMA COFFEE', '#ffffff', '#0b4b97') },
    { sponsorId: 'gold-preview', body: await logo('NILE MOBILE', '#ffffff', '#075b9c') },
    { sponsorId: 'silver-preview', body: await logo('ADDIS MARKET', '#ffffff', '#334155') },
  ],
  teamCrests: {
    home: await crest('AFC', '#E30613', '#FFFFFF'),
    away: await crest('CFC', '#034694', '#6CABDD'),
  },
});

const outputDirectory = resolve(process.cwd(), 'docs');
await mkdir(outputDirectory, { recursive: true });
const outputPath = resolve(outputDirectory, 'winner-announcement-preview.png');
await writeFile(outputPath, png);
console.info(outputPath);
