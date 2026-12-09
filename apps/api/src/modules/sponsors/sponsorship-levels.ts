import type { SponsorLevel, SponsorPlacementKey } from '@kickoff/shared';

export interface SponsorLevelDefinition {
  key: SponsorLevel;
  label: string;
  rank: number;
  description: string;
  defaultPriority: number;
  defaultRotationWeight: number;
  defaultFrequencyCapPerDay: number | null;
  placements: readonly SponsorPlacementKey[];
}

export interface SponsorPlacementDefinition {
  key: SponsorPlacementKey;
  label: string;
  position: string;
  template: string;
  allowedLevels: readonly SponsorLevel[];
  maxItems: number | null;
  emptyState: 'contact_promotion' | 'omit';
}

export const sponsorLevelDefinitions: Readonly<Record<SponsorLevel, SponsorLevelDefinition>> = {
  title: {
    key: 'title',
    label: 'Title Sponsor',
    rank: 3,
    description: 'Exclusive main partner for the prediction game, with first position in shared sponsor recognition.',
    defaultPriority: 100,
    defaultRotationWeight: 1,
    defaultFrequencyCapPerDay: null,
    placements: ['home_hero', 'winner_announcement_brand'],
  },
  gold: {
    key: 'gold',
    label: 'Gold Sponsor',
    rank: 2,
    description: 'One full-width horizontal sponsor board in the chosen Gold position.',
    defaultPriority: 60,
    defaultRotationWeight: 2,
    defaultFrequencyCapPerDay: null,
    placements: ['match_native_card', 'prize_sponsor', 'winner_announcement_brand'],
  },
  silver: {
    key: 'silver',
    label: 'Silver Partner',
    rank: 1,
    description: 'One slim vertical sponsor board in the chosen Silver position.',
    defaultPriority: 30,
    defaultRotationWeight: 1,
    defaultFrequencyCapPerDay: null,
    placements: ['partner_rail', 'how_it_works_rail', 'winner_announcement_brand'],
  },
};

export const sponsorPlacementDefinitions: Readonly<Record<SponsorPlacementKey, SponsorPlacementDefinition>> = {
  home_hero: {
    key: 'home_hero',
    label: 'Matchday Hero',
    position: 'Immediately below the public-page header.',
    template: 'hero-brand-panel',
    allowedLevels: ['title'],
    maxItems: 1,
    emptyState: 'contact_promotion',
  },
  partner_rail: {
    key: 'partner_rail',
    label: 'Silver 1 · Prediction Rail',
    position: 'First Silver position: slim vertical rail beside the score prediction form.',
    template: 'compact-vertical-logo',
    allowedLevels: ['silver'],
    maxItems: 1,
    emptyState: 'contact_promotion',
  },
  how_it_works_rail: {
    key: 'how_it_works_rail',
    label: 'Silver 2 · How It Works Rail',
    position: 'Second Silver position: slim vertical rail beside the How it works card.',
    template: 'compact-vertical-logo',
    allowedLevels: ['silver'],
    maxItems: 1,
    emptyState: 'contact_promotion',
  },
  partner_strip: {
    key: 'partner_strip',
    label: 'All Sponsor Trail',
    position: 'Moving trail below the match card, shared by every active sponsor.',
    template: 'compact-horizontal-logo',
    allowedLevels: ['title', 'gold', 'silver'],
    maxItems: null,
    emptyState: 'omit',
  },
  match_native_card: {
    key: 'match_native_card',
    label: 'Gold 1 · Top Board',
    position: 'First Gold position: full-width board above the How it works section.',
    template: 'native-sponsor-card',
    allowedLevels: ['gold'],
    maxItems: 1,
    emptyState: 'contact_promotion',
  },
  prize_sponsor: {
    key: 'prize_sponsor',
    label: 'Gold 2 · Lower Board',
    position: 'Second Gold position: full-width board below the How it works section.',
    template: 'inline-prize-brand',
    allowedLevels: ['gold'],
    maxItems: 1,
    emptyState: 'contact_promotion',
  },
  footer_logo_strip: {
    key: 'footer_logo_strip',
    label: 'Supporting Partners',
    position: 'At the bottom of the public game page.',
    template: 'small-logo-strip',
    allowedLevels: ['silver'],
    maxItems: 6,
    emptyState: 'contact_promotion',
  },
  game_promo_brand: {
    key: 'game_promo_brand',
    label: 'Legacy Game Promotion Co-brand',
    position: 'Historical reporting key; no new match-promotion artwork is generated.',
    template: 'generated-banner-logo-band',
    allowedLevels: ['title', 'gold', 'silver'],
    maxItems: null,
    emptyState: 'omit',
  },
  winner_announcement_brand: {
    key: 'winner_announcement_brand',
    label: 'Winner Announcement Co-brand',
    position: 'Bottom logo band on the generated Facebook winner banner.',
    template: 'generated-banner-logo-band',
    allowedLevels: ['title', 'gold', 'silver'],
    maxItems: null,
    emptyState: 'omit',
  },
};

export function isPlacementAllowedForLevel(level: SponsorLevel, placement: SponsorPlacementKey): boolean {
  return sponsorPlacementDefinitions[placement].allowedLevels.includes(level);
}

/** Positions an administrator can sell for one score-challenge game. */
export function getBookablePlacementsForLevel(level: SponsorLevel): readonly SponsorPlacementKey[] {
  switch (level) {
    case 'title': return ['home_hero'];
    case 'gold': return ['match_native_card', 'prize_sponsor'];
    case 'silver': return ['partner_rail', 'how_it_works_rail'];
  }
}

export function getSponsorLevelRank(level: SponsorLevel): number {
  return sponsorLevelDefinitions[level].rank;
}

export function getSponsorCampaignDefaults(level: SponsorLevel) {
  const definition = sponsorLevelDefinitions[level];

  return {
    priority: definition.defaultPriority,
    rotationWeight: definition.defaultRotationWeight,
    frequencyCapPerDay: definition.defaultFrequencyCapPerDay,
  } as const;
}

export interface ProposedSponsorAssignment {
  level: SponsorLevel;
  predictionGameId: string;
  startsAt: Date;
  endsAt: Date;
  excludeCampaignId?: string;
}

export interface ExistingSponsorAssignment {
  id: string;
  level: SponsorLevel;
  status: 'draft' | 'active' | 'paused' | 'ended';
  targetGameIds: readonly string[];
  startsAt: Date;
  endsAt: Date;
}

/**
 * Title inventory is exclusive for overlapping dates on a prediction game. Draft and
 * paused campaigns still reserve it because either can later be activated.
 */
export function hasTitleSponsorConflict(
  proposed: ProposedSponsorAssignment,
  existingAssignments: readonly ExistingSponsorAssignment[],
): boolean {
  if (proposed.level !== 'title') return false;

  return existingAssignments.some(
    (existing) =>
      existing.id !== proposed.excludeCampaignId &&
      existing.level === 'title' &&
      existing.status !== 'ended' &&
      existing.targetGameIds.includes(proposed.predictionGameId) &&
      proposed.startsAt < existing.endsAt &&
      existing.startsAt < proposed.endsAt,
  );
}

