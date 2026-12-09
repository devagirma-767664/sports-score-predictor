export const sponsorPlacementKeys = [
  'home_hero',
  'partner_rail',
  'how_it_works_rail',
  'partner_strip',
  'match_native_card',
  'prize_sponsor',
  'footer_logo_strip',
  'game_promo_brand',
  'winner_announcement_brand',
] as const;

export type SponsorPlacementKey = (typeof sponsorPlacementKeys)[number];
export const publicSponsorPlacementKeys = [
  'home_hero',
  'partner_rail',
  'how_it_works_rail',
  'partner_strip',
  'match_native_card',
  'prize_sponsor',
  'footer_logo_strip',
] as const satisfies readonly SponsorPlacementKey[];
export type PublicSponsorPlacementKey = (typeof publicSponsorPlacementKeys)[number];
export const sponsorLevelKeys = ['title', 'gold', 'silver'] as const;
export type SponsorLevel = (typeof sponsorLevelKeys)[number];
export type SponsorCampaignStatus = 'draft' | 'active' | 'paused' | 'ended';
export type SponsorLogoProcessingStatus = 'pending' | 'processing' | 'ready' | 'failed';
export type SponsorEventKind = 'impression' | 'click';
export const appLocaleKeys = ['am', 'en'] as const;
export type AppLocale = (typeof appLocaleKeys)[number];
export const competitionRulesVersion = 'rules-draft-2026-10-17';
export const privacyNoticeVersion = 'privacy-draft-2026-10-17';
export const staffRoleKeys = ['moderator', 'admin'] as const;
export type StaffRole = (typeof staffRoleKeys)[number];
export type StaffStatus = 'active' | 'suspended';

export interface StaffAccount {
  id: string;
  email: string;
  displayName: string;
  role: StaffRole;
}

export type MatchStatus = 'scheduled' | 'live' | 'finished_pending_verification' | 'final' | 'postponed' | 'cancelled';
export type PredictionGameStatus = 'draft' | 'published' | 'locked' | 'completed' | 'cancelled';
export type GameAutomationStatus =
  | 'manual'
  | 'scheduled'
  | 'live'
  | 'awaiting_result'
  | 'winner_queued'
  | 'completed_no_winner'
  | 'failed';
export type PublicPredictionGameStatus = Extract<PredictionGameStatus, 'published' | 'locked' | 'completed'>;
export type GeneratedBannerType = 'game_promo' | 'winner_announcement';
export type GenerationStatus = 'queued' | 'generating' | 'ready' | 'failed';
export type PrizeStatus = 'draft' | 'active' | 'closed' | 'awarded' | 'cancelled';
export type WinnerStatus = 'selected' | 'announced' | 'disqualified';

export interface VerifiedGameResult {
  predictionGameId: string;
  matchId: string;
  homeScore: number;
  awayScore: number;
  scoredPredictions: number;
  exactPredictions: number;
  correctOutcomePredictions: number;
  resultRevision: number;
  completedAt: string;
}

export interface AdminLeaderboardEntry {
  rank: number;
  participantId: string;
  displayName: string;
  points: number;
  exactPredictions: number;
  correctOutcomes: number;
  lastPredictionAt: string | null;
}

export interface AdminPrize {
  id: string;
  predictionGameId: string;
  sponsorId: string | null;
  title: string;
  titleAm: string;
  description: string;
  status: PrizeStatus;
  eligibilityRules: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPrizeWinner {
  id: string;
  prizeId: string;
  participantId: string;
  predictionId: string;
  displayName: string;
  phoneNumber: string;
  predictedHomeScore: number;
  predictedAwayScore: number;
  predictionSubmittedAt: string;
  status: WinnerStatus;
  selectedAt: string;
  contactedAt: string | null;
  contactNotes: string | null;
  announcedAt: string | null;
  bannerId: string | null;
}

export interface AdminWinnerSelection {
  prizeId: string;
  winnerLimit: number;
  eligibleCount: number;
  winners: AdminPrizeWinner[];
  noWinnerBannerId: string | null;
}

export interface SponsorSlot {
  kind: 'sponsor';
  slotIndex: number;
  placement: SponsorPlacementKey;
  campaignId: string;
  level: SponsorLevel;
  sponsorName: string;
  sponsorDescription: string;
  logoUrl: string;
  creativeUrl: string | null;
  altText: string;
  destinationUrl: string | null;
  template: string;
  impressionId: string;
}

export type SponsorPaymentStatus = 'unpaid' | 'partly_paid' | 'paid';
export type SponsorClickAction = 'phone' | 'telegram' | 'whatsapp' | 'website' | 'location';

export interface SponsorHousePromotion {
  kind: 'house_promotion';
  slotIndex: number;
  placement: SponsorPlacementKey;
  headlineKey: 'sponsor.advertiseHere';
  descriptionKey: 'sponsor.reachFans';
  callToActionKey: 'sponsor.viewPackages';
  destinationUrl: string;
  template: string;
}

export type SponsorPlacementItem = SponsorSlot | SponsorHousePromotion;

export interface SponsorPlacementResponse {
  placement: SponsorPlacementKey;
  items: SponsorPlacementItem[];
}

export interface SponsorProfile {
  id: string;
  name: string;
  displayNameAm: string | null;
  legalName: string | null;
  shortDescription: string;
  websiteUrl: string | null;
  primaryColor: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  /** Reusable package selected when the sponsor is registered. */
  promotionLevel: SponsorLevel | null;
  promotionClickAction: SponsorClickAction | null;
  promotionClickValue: string | null;
  promotionDestinationUrl: string | null;
  promotionCreativeUrl: string | null;
  promotionCreativeWidthPx: number | null;
  promotionCreativeHeightPx: number | null;
  /** True only when the profile has all assets needed for game assignment. */
  readyForAssignment: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SponsorLogoRecord {
  id: string;
  sponsorId: string;
  originalUrl: string;
  processedUrl: string | null;
  mimeType: string;
  sourceSizeBytes: number;
  widthPx: number | null;
  heightPx: number | null;
  processingStatus: SponsorLogoProcessingStatus;
  errorMessage: string | null;
  createdAt: string;
}

export interface SponsorCampaignRecord {
  id: string;
  sponsorId: string;
  sponsorName: string;
  predictionGameId: string;
  predictionGameTitle: string;
  name: string;
  level: SponsorLevel;
  placement: SponsorPlacementKey;
  status: SponsorCampaignStatus;
  priority: number;
  rotationWeight: number;
  startsAt: string;
  endsAt: string;
  destinationUrl: string | null;
  agreedPrice: number;
  currency: string;
  paymentStatus: SponsorPaymentStatus;
  clickAction: SponsorClickAction;
  clickValue: string | null;
  creativeUrl: string | null;
  creativeWidthPx: number | null;
  creativeHeightPx: number | null;
  logoReady: boolean;
  readyToActivate: boolean;
  frequencyCapPerDay: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface SponsorCampaignPreviewPlacement {
  placement: SponsorPlacementKey;
  label: string;
  position: string;
  template: string;
  capacity: number | null;
  renderable: boolean;
}

export interface SponsorCampaignPreview {
  campaignId: string;
  sponsorId: string;
  sponsorName: string;
  sponsorDescription: string;
  primaryColor: string | null;
  level: SponsorLevel;
  status: SponsorCampaignStatus;
  logo: {
    processingStatus: SponsorLogoProcessingStatus;
    previewUrl: string | null;
    widthPx: number | null;
    heightPx: number | null;
  } | null;
  creative: {
    previewUrl: string;
    widthPx: number;
    heightPx: number;
  } | null;
  paymentStatus: SponsorPaymentStatus;
  readyToActivate: boolean;
  placements: SponsorCampaignPreviewPlacement[];
}

export interface SponsorReportTotals {
  impressions: number;
  clicks: number;
  uniqueViewers: number;
  clickThroughRatePercent: number;
}

export interface SponsorCampaignReportRow extends SponsorReportTotals {
  campaignId: string;
  campaignName: string;
  sponsorId: string;
  sponsorName: string;
  level: SponsorLevel;
}

export interface SponsorPlacementReportRow extends SponsorReportTotals {
  placement: SponsorPlacementKey;
}

export interface SponsorReport {
  from: string;
  to: string;
  totals: SponsorReportTotals;
  campaigns: SponsorCampaignReportRow[];
  placements: SponsorPlacementReportRow[];
}

export interface MatchSummary {
  id: string;
  providerId?: string | null;
  providerStatus?: string | null;
  providerLastSyncedAt?: string | null;
  competitionName: string;
  competitionNameAm: string | null;
  competitionCode?: string | null;
  homeTeam: { id: string; name: string; nameAm: string | null; crestUrl: string | null };
  awayTeam: { id: string; name: string; nameAm: string | null; crestUrl: string | null };
  kickoffAt: string;
  status: MatchStatus;
}

export interface AdminFixtureSummary {
  id: string;
  providerId?: string | null;
  providerStatus?: string | null;
  providerLastSyncedAt?: string | null;
  competition: {
    id: string;
    name: string;
    nameAm: string | null;
    country: string | null;
    code?: string | null;
  };
  homeTeam: {
    id: string;
    name: string;
    nameAm: string | null;
    crestUrl: string | null;
  };
  awayTeam: {
    id: string;
    name: string;
    nameAm: string | null;
    crestUrl: string | null;
  };
  kickoffAt: string;
  status: MatchStatus;
  officialHomeScore: number | null;
  officialAwayScore: number | null;
  createdAt: string;
}

export interface PublicPredictionGame {
  id: string;
  title: string;
  titleAm: string | null;
  status: PublicPredictionGameStatus;
  opensAt: string;
  predictionDeadlineAt: string;
  isFeatured: boolean;
  promotionBannerUrl: string | null;
  match: MatchSummary;
}

export interface AdminPredictionGame {
  id: string;
  title: string;
  titleAm: string | null;
  status: PredictionGameStatus;
  opensAt: string;
  predictionDeadlineAt: string;
  isFeatured: boolean;
  winnerLimit: number;
  publishedAt: string | null;
  amharicCopyReviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  automation?: {
    enabled: boolean;
    status: GameAutomationStatus;
    lastCheckedAt: string | null;
    nextCheckAt: string | null;
    error: string | null;
  };
  match: MatchSummary;
}

export interface AdminGameRecord {
  gameId: string;
  title: string;
  titleAm: string | null;
  competitionName: string;
  competitionNameAm: string | null;
  kickoffAt: string;
  archivedAt: string;
  homeTeam: {
    name: string;
    nameAm: string | null;
    crestUrl: string | null;
    score: number;
  };
  awayTeam: {
    name: string;
    nameAm: string | null;
    crestUrl: string | null;
    score: number;
  };
  participantCount: number;
  exactPredictionCount: number;
  winnerNames: string[];
  winnerBannerUrl: string | null;
}

export type GameArchiveReadinessStatus = 'not_ready' | 'pending' | 'ready' | 'archived';

export interface GameArchiveReadiness {
  gameId: string;
  status: GameArchiveReadinessStatus;
}

export interface FixtureProviderStatus {
  provider: 'football-data.org';
  configured: boolean;
  competitions: readonly ['PL', 'CL', 'PD'];
  lastStartedAt: string | null;
  lastSucceededAt: string | null;
  lastFailedAt: string | null;
  lastError: string | null;
  fixturesSeen: number;
}

export interface ScorePrediction {
  predictionGameId: string;
  homeScore: number;
  awayScore: number;
}

export interface SubmitGuestPredictionInput {
  participantName: string;
  phoneNumber: string;
  homeScore: number;
  awayScore: number;
  acceptedRulesVersion: string;
  acceptedPrivacyVersion: string;
}

export interface GuestPredictionReceipt {
  id: string;
  predictionGameId: string;
  participantName: string;
  homeScore: number;
  awayScore: number;
  submittedAt: string;
}

