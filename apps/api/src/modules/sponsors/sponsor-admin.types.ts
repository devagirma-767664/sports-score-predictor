import type { SponsorClickAction, SponsorLevel, SponsorPaymentStatus, SponsorPlacementKey } from '@kickoff/shared';

export interface CreateSponsorProfileInput {
  name: string;
  displayNameAm: string | null;
  legalName: string | null;
  shortDescription: string;
  websiteUrl: string | null;
  primaryColor: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  promotionLevel: SponsorLevel;
  promotionClickAction: SponsorClickAction;
  promotionClickValue: string;
  promotionDestinationUrl: string;
}

export interface SponsorListQuery {
  search: string | null;
  limit: number;
  offset: number;
}

export interface RegisterSponsorLogoInput {
  sponsorId: string;
  originalUrl: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  sizeBytes: number;
}

export interface RegisterSponsorCreativeInput {
  campaignId: string;
  publicUrl: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  sizeBytes: number;
  widthPx: number;
  heightPx: number;
}

export interface RegisterSponsorPromotionCreativeInput {
  sponsorId: string;
  publicUrl: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  sizeBytes: number;
  widthPx: number;
  heightPx: number;
}

export interface AssignRegisteredSponsorInput {
  sponsorId: string;
  predictionGameId: string;
  placement: SponsorPlacementKey;
}

export interface CreateSponsorCampaignDraftInput {
  sponsorId: string;
  predictionGameId: string;
  name: string;
  level: SponsorLevel;
  placement: SponsorPlacementKey;
  priority: number;
  rotationWeight: number;
  frequencyCapPerDay: number | null;
  startsAt: Date;
  endsAt: Date;
  destinationUrl: string | null;
  agreedPrice: number;
  currency: string;
  paymentStatus: SponsorPaymentStatus;
  clickAction: SponsorClickAction;
  clickValue: string | null;
}

export interface CreateSponsorCampaignInput {
  sponsorId: string;
  predictionGameId: string;
  level: SponsorLevel;
  placement: SponsorPlacementKey;
  startsAt: Date;
  endsAt: Date;
  destinationUrl?: string;
  agreedPrice?: number;
  currency?: string;
  paymentStatus?: SponsorPaymentStatus;
  clickAction?: SponsorClickAction;
  clickValue?: string;
}

export interface SponsorCampaignListQuery {
  sponsorId: string | null;
  predictionGameId: string | null;
  limit: number;
  offset: number;
}
