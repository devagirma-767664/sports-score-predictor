import type {
  PublicSponsorPlacementKey,
  SponsorCampaignStatus,
  SponsorLevel,
  SponsorPlacementKey,
} from '@kickoff/shared';
import type { SponsorCampaignCandidate } from './campaign-selection.js';

export interface SponsorPlacementCandidate extends SponsorCampaignCandidate {
  sponsorName: string;
  sponsorDescription: string;
  logoId: string;
  logoUrl: string;
  destinationUrl: string | null;
  creativeUrl: string | null;
}

export interface SponsorPlacementCandidateRow {
  id: string;
  sponsor_id: string;
  sponsor_name: string;
  sponsor_description: string;
  level: SponsorLevel;
  placement: SponsorPlacementKey;
  status: SponsorCampaignStatus;
  starts_at: Date;
  ends_at: Date;
  priority: number;
  rotation_weight: number;
  frequency_cap_per_day: number | null;
  destination_url: string | null;
  logo_id: string;
  logo_url: string;
  creative_url: string | null;
  target_game_ids: string[];
  target_competition_ids: string[];
  impressions_today: string;
}

export interface PublicSponsorGameContext {
  predictionGameId: string;
  competitionId: string;
  databaseNow: Date;
}

export interface PublicSponsorPlacementQuery {
  gameId: string;
  placement: PublicSponsorPlacementKey;
  device: 'mobile' | 'desktop';
  viewerToken: string;
}
