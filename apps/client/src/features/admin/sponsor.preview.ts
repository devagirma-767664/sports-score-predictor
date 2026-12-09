import type {
  SponsorCampaignPreview,
  SponsorCampaignPreviewPlacement,
  SponsorCampaignRecord,
  SponsorLevel,
  SponsorLogoRecord,
  SponsorPlacementKey,
  SponsorProfile,
} from '@kickoff/shared';
import { previewAdminGames } from './admin.preview';

const now = new Date().toISOString();
const future = new Date(Date.now() + 45 * 24 * 60 * 60 * 1_000).toISOString();

function logoSvg(background: string, accent: string, label: string): string {
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 160"><rect width="320" height="160" rx="28" fill="${background}"/><circle cx="72" cy="80" r="40" fill="${accent}"/><path d="M52 92 72 52l20 40H81l-4-9H66l-4 9H52Z" fill="${background}"/><text x="128" y="88" font-family="Arial" font-size="25" font-weight="700" fill="white">${label}</text></svg>`)}`;
}

export const previewSponsors: SponsorProfile[] = [
  {
    id: '41000000-0000-4000-8000-000000000001',
    name: 'Luma Coffee',
    displayNameAm: 'ሉማ ቡና',
    legalName: 'Luma Coffee PLC',
    shortDescription: 'Fresh Ethiopian coffee for every matchday moment.',
    websiteUrl: 'https://example.com/luma',
    primaryColor: '#143D2D',
    contactName: 'Meron Bekele',
    contactEmail: 'meron@example.com',
    contactPhone: '+251911000111',
    promotionLevel: 'title', promotionClickAction: 'website', promotionClickValue: 'https://example.com/luma',
    promotionDestinationUrl: 'https://example.com/luma', promotionCreativeUrl: logoSvg('#143D2D', '#F5C451', 'LUMA COFFEE'),
    promotionCreativeWidthPx: 1200, promotionCreativeHeightPx: 400, readyForAssignment: true,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: '41000000-0000-4000-8000-000000000002',
    name: 'Nile Mobile',
    displayNameAm: 'ናይል ሞባይል',
    legalName: null,
    shortDescription: 'Phones, accessories and reliable local support.',
    websiteUrl: 'https://example.com/nile',
    primaryColor: '#155BCB',
    contactName: 'Dawit Alemu',
    contactEmail: 'dawit@example.com',
    contactPhone: '+251922000222',
    promotionLevel: 'gold', promotionClickAction: 'website', promotionClickValue: 'https://example.com/nile',
    promotionDestinationUrl: 'https://example.com/nile', promotionCreativeUrl: logoSvg('#0B3E91', '#27E6FF', 'NILE MOBILE'),
    promotionCreativeWidthPx: 1200, promotionCreativeHeightPx: 400, readyForAssignment: true,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: '41000000-0000-4000-8000-000000000003',
    name: 'Addis Pharmacy',
    displayNameAm: 'አዲስ ፋርማሲ',
    legalName: null,
    shortDescription: 'Trusted neighbourhood health and wellness service.',
    websiteUrl: null,
    primaryColor: '#0E8C88',
    contactName: 'Sara Tadesse',
    contactEmail: null,
    contactPhone: '+251933000333',
    promotionLevel: 'silver', promotionClickAction: 'phone', promotionClickValue: '+251933000333',
    promotionDestinationUrl: 'tel:+251933000333', promotionCreativeUrl: logoSvg('#096B68', '#BFF8DF', 'ADDIS PHARMACY'),
    promotionCreativeWidthPx: 400, promotionCreativeHeightPx: 1200, readyForAssignment: true,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  },
];

const logoUrls = [
  logoSvg('#143D2D', '#F5C451', 'LUMA COFFEE'),
  logoSvg('#0B3E91', '#27E6FF', 'NILE MOBILE'),
  logoSvg('#096B68', '#BFF8DF', 'ADDIS PHARMACY'),
];

export const previewSponsorLogos = new Map<string, SponsorLogoRecord>(previewSponsors.map((sponsor, index) => [
  sponsor.id,
  {
    id: `42000000-0000-4000-8000-00000000000${index + 1}`,
    sponsorId: sponsor.id,
    originalUrl: logoUrls[index],
    processedUrl: logoUrls[index],
    mimeType: 'image/webp',
    sourceSizeBytes: 4096,
    widthPx: 1024,
    heightPx: 512,
    processingStatus: 'ready',
    errorMessage: null,
    createdAt: now,
  },
]));

function campaign(
  index: number,
  sponsor: SponsorProfile,
  level: SponsorLevel,
  status: SponsorCampaignRecord['status'],
  gameIndex: number,
): SponsorCampaignRecord {
  const game = previewAdminGames[gameIndex] || previewAdminGames[0];
  return {
    id: `43000000-0000-4000-8000-00000000000${index}`,
    sponsorId: sponsor.id,
    sponsorName: sponsor.name,
    predictionGameId: game.id,
    predictionGameTitle: game.title,
    name: `${sponsor.name} · ${game.title} · ${level}`,
    level,
    placement: level === 'title' ? 'home_hero' : level === 'gold' ? 'match_native_card' : 'partner_rail',
    status,
    priority: level === 'title' ? 100 : level === 'gold' ? 60 : 30,
    rotationWeight: level === 'gold' ? 2 : 1,
    startsAt: now,
    endsAt: future,
    destinationUrl: sponsor.websiteUrl,
    agreedPrice: level === 'title' ? 45_000 : level === 'gold' ? 25_000 : 12_000,
    currency: 'ETB',
    paymentStatus: status === 'draft' ? 'partly_paid' : 'paid',
    clickAction: sponsor.websiteUrl ? 'website' : 'phone',
    clickValue: sponsor.websiteUrl || sponsor.contactPhone,
    creativeUrl: status === 'draft' ? null : logoUrls[index - 1] ?? logoUrls[0],
    creativeWidthPx: status === 'draft' ? null : level === 'silver' ? 400 : 1200,
    creativeHeightPx: status === 'draft' ? null : level === 'silver' ? 1200 : 400,
    logoReady: true,
    readyToActivate: status !== 'draft',
    frequencyCapPerDay: null,
    createdAt: now,
    updatedAt: now,
  };
}

export const previewSponsorCampaigns: SponsorCampaignRecord[] = [
  campaign(1, previewSponsors[0], 'title', 'active', 2),
  campaign(2, previewSponsors[1], 'gold', 'draft', 2),
  campaign(3, previewSponsors[2], 'silver', 'active', 3),
];

const placements: Record<SponsorPlacementKey, SponsorCampaignPreviewPlacement> = {
  home_hero: { placement: 'home_hero', label: 'Matchday Hero', position: 'Main partner inside the score challenge card.', template: 'hero-brand-panel', capacity: 1, renderable: true },
  match_native_card: { placement: 'match_native_card', label: 'Gold 1 · Top Board', position: 'Full-width board above How it works.', template: 'native-sponsor-card', capacity: 1, renderable: true },
  prize_sponsor: { placement: 'prize_sponsor', label: 'Gold 2 · Lower Board', position: 'Full-width board below How it works.', template: 'inline-prize-brand', capacity: 1, renderable: true },
  partner_rail: { placement: 'partner_rail', label: 'Silver 1 · Prediction Rail', position: 'Vertical board beside score prediction.', template: 'compact-vertical-logo', capacity: 1, renderable: true },
  how_it_works_rail: { placement: 'how_it_works_rail', label: 'Silver 2 · How It Works Rail', position: 'Vertical board beside How it works.', template: 'compact-vertical-logo', capacity: 1, renderable: true },
  partner_strip: { placement: 'partner_strip', label: 'All Sponsor Trail', position: 'Shared sponsor recognition.', template: 'compact-horizontal-logo', capacity: null, renderable: true },
  footer_logo_strip: { placement: 'footer_logo_strip', label: 'Supporting Partners', position: 'Legacy position.', template: 'small-logo-strip', capacity: 6, renderable: true },
  game_promo_brand: { placement: 'game_promo_brand', label: 'Game Promotion Co-brand', position: 'Legacy position.', template: 'generated-banner-logo-band', capacity: null, renderable: true },
  winner_announcement_brand: { placement: 'winner_announcement_brand', label: 'Winner Announcement Banner', position: 'Logo band at the bottom of the generated winner image.', template: 'generated-banner-logo-band', capacity: null, renderable: true },
};

export function createPreviewCampaignPreview(campaignRecord: SponsorCampaignRecord): SponsorCampaignPreview {
  const sponsor = previewSponsors.find((item) => item.id === campaignRecord.sponsorId);
  const logo = previewSponsorLogos.get(campaignRecord.sponsorId) ?? null;
  return {
    campaignId: campaignRecord.id,
    sponsorId: campaignRecord.sponsorId,
    sponsorName: campaignRecord.sponsorName,
    sponsorDescription: sponsor?.shortDescription ?? '',
    primaryColor: sponsor?.primaryColor ?? null,
    level: campaignRecord.level,
    status: campaignRecord.status,
    logo: logo ? {
      processingStatus: logo.processingStatus,
      previewUrl: logo.processedUrl,
      widthPx: logo.widthPx,
      heightPx: logo.heightPx,
    } : null,
    creative: campaignRecord.creativeUrl && campaignRecord.creativeWidthPx && campaignRecord.creativeHeightPx ? {
      previewUrl: campaignRecord.creativeUrl,
      widthPx: campaignRecord.creativeWidthPx,
      heightPx: campaignRecord.creativeHeightPx,
    } : null,
    paymentStatus: campaignRecord.paymentStatus,
    readyToActivate: campaignRecord.readyToActivate,
    placements: [placements[campaignRecord.placement], placements.winner_announcement_brand].map((placement) => ({
      ...placement,
      renderable: campaignRecord.readyToActivate,
    })),
  };
}
