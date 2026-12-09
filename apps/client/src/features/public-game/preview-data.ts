import type {
  PublicPredictionGame,
  PublicSponsorPlacementKey,
  SponsorLevel,
  SponsorPlacementResponse,
  SponsorSlot,
} from '@kickoff/shared';

const futureKickoff = new Date(Date.now() + (28 * 60 * 60 * 1_000)).toISOString();
const futureDeadline = new Date(Date.now() + (27 * 60 * 60 * 1_000)).toISOString();

export const previewGame: PublicPredictionGame = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Matchday Score Challenge',
  titleAm: 'የጨዋታ ቀን ውጤት ግምት',
  status: 'published',
  opensAt: new Date(Date.now() - 3_600_000).toISOString(),
  predictionDeadlineAt: futureDeadline,
  isFeatured: true,
  promotionBannerUrl: null,
  match: {
    id: '22222222-2222-4222-8222-222222222222',
    competitionName: 'Premier League',
    competitionNameAm: 'ፕሪሚየር ሊግ',
    homeTeam: {
      id: '33333333-3333-4333-8333-333333333333',
      name: 'Arsenal',
      nameAm: 'አርሰናል',
      crestUrl: null,
    },
    awayTeam: {
      id: '44444444-4444-4444-8444-444444444444',
      name: 'Liverpool',
      nameAm: 'ሊቨርፑል',
      crestUrl: null,
    },
    kickoffAt: futureKickoff,
    status: 'scheduled',
  },
};

const logoDataUri = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 96"><rect width="260" height="96" rx="18" fill="#143d2d"/><path d="M35 68 58 27l23 41h-13l-4-8H51l-4 8H35Zm21-19h4l-2-5-2 5Z" fill="#f5c451"/><text x="94" y="57" font-family="Arial" font-size="24" font-weight="700" fill="white">LUMA COFFEE</text></svg>',
)}`;

function sponsor(
  placement: PublicSponsorPlacementKey,
  slotIndex = 0,
  level: SponsorLevel = 'title',
): SponsorSlot {
  return {
    kind: 'sponsor',
    slotIndex,
    placement,
    campaignId: '55555555-5555-4555-8555-555555555555',
    level,
    sponsorName: 'Luma Coffee',
    sponsorDescription: 'Fueling every matchday moment.',
    logoUrl: logoDataUri,
    creativeUrl: placement === 'partner_strip' || placement === 'footer_logo_strip' ? null : logoDataUri,
    altText: 'Luma Coffee',
    destinationUrl: null,
    template: placement,
    impressionId: `preview-${placement}-${slotIndex}`,
  };
}

function available(placement: PublicSponsorPlacementKey, slotIndex = 0) {
  return {
    kind: 'house_promotion' as const,
    slotIndex,
    placement,
    headlineKey: 'sponsor.advertiseHere' as const,
    descriptionKey: 'sponsor.reachFans' as const,
    callToActionKey: 'sponsor.viewPackages' as const,
    destinationUrl: `/contact?interest=sponsorship&placement=${placement}&slot=${slotIndex + 1}`,
    template: placement,
  };
}

export function previewPlacement(placement: PublicSponsorPlacementKey): SponsorPlacementResponse {
  if (placement === 'home_hero') {
    return { placement, items: [sponsor(placement)] };
  }
  if (placement === 'prize_sponsor') {
    return { placement, items: [sponsor(placement, 0, 'gold')] };
  }
  if (placement === 'partner_strip') {
    return { placement, items: [sponsor(placement)] };
  }
  if (placement === 'footer_logo_strip') {
    return { placement, items: [sponsor(placement), available(placement, 1), available(placement, 2)] };
  }
  if (placement === 'partner_rail' || placement === 'how_it_works_rail') {
    return { placement, items: [available(placement)] };
  }
  return { placement, items: [available(placement)] };
}
