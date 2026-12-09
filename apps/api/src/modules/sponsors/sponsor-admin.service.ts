import type {
  SponsorCampaignRecord,
  SponsorCampaignPreview,
  SponsorLogoRecord,
  SponsorProfile,
} from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import { buildDestinationUrl, prepareSponsorCampaignDraft } from './admin-sponsor-input.js';
import { sponsorPlacementDefinitions } from './sponsorship-levels.js';
import type {
  SponsorAdminRepository,
  SponsorCampaignListResult,
  SponsorListResult,
} from './sponsor-admin.repository.js';
import type {
  CreateSponsorCampaignInput,
  CreateSponsorProfileInput,
  AssignRegisteredSponsorInput,
  RegisterSponsorLogoInput,
  RegisterSponsorCreativeInput,
  RegisterSponsorPromotionCreativeInput,
  SponsorCampaignListQuery,
  SponsorListQuery,
} from './sponsor-admin.types.js';

export interface SponsorAdminServicePort {
  listSponsors(query: SponsorListQuery): Promise<SponsorListResult>;
  getSponsorProfile(sponsorId: string): Promise<SponsorProfile>;
  createSponsor(input: CreateSponsorProfileInput, actorId: string): Promise<SponsorProfile>;
  getLatestLogo(sponsorId: string): Promise<SponsorLogoRecord | null>;
  registerLogo(input: RegisterSponsorLogoInput, actorId: string): Promise<SponsorLogoRecord>;
  registerPromotionCreative(input: RegisterSponsorPromotionCreativeInput, actorId: string): Promise<SponsorProfile>;
  registerCreative(input: RegisterSponsorCreativeInput, actorId: string): Promise<SponsorCampaignRecord>;
  listCampaigns(query: SponsorCampaignListQuery): Promise<SponsorCampaignListResult>;
  getCampaignPreview(campaignId: string): Promise<SponsorCampaignPreview>;
  createCampaign(input: CreateSponsorCampaignInput, actorId: string): Promise<SponsorCampaignRecord>;
  assignRegisteredSponsor(input: AssignRegisteredSponsorInput, actorId: string): Promise<SponsorCampaignRecord>;
  activateCampaign(campaignId: string, actorId: string): Promise<SponsorCampaignRecord>;
  markCampaignPaid(campaignId: string, actorId: string): Promise<SponsorCampaignRecord>;
}

export class SponsorAdminService implements SponsorAdminServicePort {
  constructor(
    private readonly repository: SponsorAdminRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  listSponsors(query: SponsorListQuery): Promise<SponsorListResult> {
    return this.repository.listSponsors({ ...query, search: query.search?.trim() || null });
  }

  async getSponsorProfile(sponsorId: string): Promise<SponsorProfile> {
    const sponsor = await this.repository.findSponsorProfile(sponsorId);
    if (!sponsor) throw sponsorNotFound();
    return sponsor;
  }

  createSponsor(input: CreateSponsorProfileInput, actorId: string): Promise<SponsorProfile> {
    const normalized = normalizeSponsor(input);
    if (!normalized.promotionDestinationUrl) {
      throw new ApiError(400, 'INVALID_SPONSOR_DESTINATION', 'Enter a valid sponsor contact or website address.');
    }
    return this.repository.createSponsor(normalized, actorId);
  }

  getLatestLogo(sponsorId: string): Promise<SponsorLogoRecord | null> {
    return this.repository.findLatestLogo(sponsorId);
  }

  async registerLogo(input: RegisterSponsorLogoInput, actorId: string): Promise<SponsorLogoRecord> {
    const result = await this.repository.registerLogo(input, actorId);
    if (result.kind === 'sponsor_not_found') throw sponsorNotFound();
    if (result.kind === 'sponsor_inactive') throw sponsorInactive();
    return result.logo;
  }

  async registerPromotionCreative(
    input: RegisterSponsorPromotionCreativeInput,
    actorId: string,
  ): Promise<SponsorProfile> {
    const result = await this.repository.registerPromotionCreative(input, actorId);
    if (result.kind === 'registered') return result.sponsor;
    if (result.kind === 'not_found') throw sponsorNotFound();
    if (result.kind === 'sponsor_inactive') throw sponsorInactive();
    throw new ApiError(409, 'SPONSOR_PROFILE_INCOMPLETE', 'Save the sponsor package and contact details before uploading artwork.');
  }

  listCampaigns(query: SponsorCampaignListQuery): Promise<SponsorCampaignListResult> {
    return this.repository.listCampaigns(query);
  }

  async getCampaignPreview(campaignId: string): Promise<SponsorCampaignPreview> {
    const source = await this.repository.findCampaignPreview(campaignId);
    if (!source) {
      throw new ApiError(404, 'SPONSOR_CAMPAIGN_NOT_FOUND', 'The sponsor campaign was not found.');
    }
    const renderable = source.logo?.processingStatus === 'ready'
      && Boolean(source.logo.previewUrl)
      && Boolean(source.creative?.previewUrl)
      && source.paymentStatus === 'paid';
    return {
      ...source,
      placements: [source.placement, 'winner_announcement_brand' as const].map((placement) => {
        const definition = sponsorPlacementDefinitions[placement];
        return {
          placement,
          label: definition.label,
          position: definition.position,
          template: definition.template,
          capacity: definition.maxItems,
          renderable,
        };
      }),
    };
  }

  async registerCreative(
    input: RegisterSponsorCreativeInput,
    actorId: string,
  ): Promise<SponsorCampaignRecord> {
    const result = await this.repository.registerCreative(input, actorId);
    if (result.kind === 'registered') return result.campaign;
    if (result.kind === 'not_found') {
      throw new ApiError(404, 'SPONSOR_CAMPAIGN_NOT_FOUND', 'The sponsor campaign was not found.');
    }
    throw new ApiError(
      409,
      'SPONSOR_CAMPAIGN_STATUS_INVALID',
      `Artwork cannot be replaced while the sponsor campaign is ${result.status}.`,
    );
  }

  async createCampaign(
    input: CreateSponsorCampaignInput,
    actorId: string,
  ): Promise<SponsorCampaignRecord> {
    const context = await this.repository.findCampaignDraftContext(input.sponsorId, input.predictionGameId);
    if (!context.sponsorName) throw sponsorNotFound();
    if (!context.sponsorIsActive) throw sponsorInactive();
    if (!context.predictionGameTitle) {
      throw new ApiError(404, 'PREDICTION_GAME_NOT_FOUND', 'The selected prediction game was not found.');
    }

    const draft = prepareSponsorCampaignDraft(input, {
      sponsorName: context.sponsorName,
      predictionGameTitle: context.predictionGameTitle,
    });
    const result = await this.repository.createCampaignDraft(draft, actorId);
    switch (result.kind) {
      case 'created': return result.campaign;
      case 'sponsor_not_found': throw sponsorNotFound();
      case 'sponsor_inactive': throw sponsorInactive();
      case 'game_not_found':
        throw new ApiError(404, 'PREDICTION_GAME_NOT_FOUND', 'The selected prediction game was not found.');
      case 'title_conflict': throw titleConflict();
      case 'position_conflict':
        throw new ApiError(409, 'SPONSOR_POSITION_TAKEN', 'This sponsor position is already reserved for the selected game.');
      case 'package_full':
        throw new ApiError(409, 'SPONSOR_PACKAGE_FULL', 'Every position in this package is already reserved for the selected game.');
    }
  }

  async assignRegisteredSponsor(
    input: AssignRegisteredSponsorInput,
    actorId: string,
  ): Promise<SponsorCampaignRecord> {
    const result = await this.repository.assignRegisteredSponsor(input, actorId, this.now());
    switch (result.kind) {
      case 'created': return result.campaign;
      case 'sponsor_not_found': throw sponsorNotFound();
      case 'sponsor_inactive': throw sponsorInactive();
      case 'game_not_found':
        throw new ApiError(404, 'PREDICTION_GAME_NOT_FOUND', 'The selected prediction game was not found.');
      case 'game_not_draft':
        throw new ApiError(409, 'SPONSOR_ASSIGNMENT_LOCKED', 'Sponsors can only be assigned before a game is published.');
      case 'profile_not_ready':
        throw new ApiError(409, 'SPONSOR_PROFILE_NOT_READY', 'This sponsor needs a processed logo and promotion banner before it can be assigned.');
      case 'invalid_placement':
        throw new ApiError(400, 'INVALID_SPONSOR_POSITION', 'Choose an available position included in this sponsor package.');
      case 'title_conflict': throw titleConflict();
      case 'position_conflict':
        throw new ApiError(409, 'SPONSOR_POSITION_TAKEN', 'This sponsor position is already reserved for the selected game.');
    }
  }

  async activateCampaign(campaignId: string, actorId: string): Promise<SponsorCampaignRecord> {
    const result = await this.repository.activateCampaign(campaignId, actorId);
    switch (result.kind) {
      case 'activated': return result.campaign;
      case 'not_found':
        throw new ApiError(404, 'SPONSOR_CAMPAIGN_NOT_FOUND', 'The sponsor campaign was not found.');
      case 'invalid_status':
        throw new ApiError(
          409,
          'SPONSOR_CAMPAIGN_STATUS_INVALID',
          `A ${result.status} sponsor campaign cannot be activated.`,
        );
      case 'sponsor_inactive': throw sponsorInactive();
      case 'logo_not_ready':
        throw new ApiError(
          409,
          'SPONSOR_LOGO_NOT_READY',
          'Wait for a processed sponsor logo before activating this campaign.',
        );
      case 'creative_not_ready':
        throw new ApiError(
          409,
          'SPONSOR_CREATIVE_NOT_READY',
          'Upload the designer-supplied banner before marking this booking ready.',
        );
      case 'payment_not_ready':
        throw new ApiError(
          409,
          'SPONSOR_PAYMENT_NOT_READY',
          'Mark the sponsor booking as paid before making it ready for publication.',
        );
      case 'expired':
        throw new ApiError(409, 'SPONSOR_CAMPAIGN_EXPIRED', 'An expired sponsor campaign cannot be activated.');
      case 'title_conflict': throw titleConflict();
      case 'position_conflict':
        throw new ApiError(409, 'SPONSOR_POSITION_TAKEN', 'This sponsor position is already reserved for the selected game.');
    }
  }

  async markCampaignPaid(campaignId: string, actorId: string): Promise<SponsorCampaignRecord> {
    const campaign = await this.repository.markCampaignPaid(campaignId, actorId);
    if (!campaign) {
      throw new ApiError(409, 'SPONSOR_CAMPAIGN_PAYMENT_LOCKED', 'Only a draft sponsor booking can be marked as paid.');
    }
    return campaign;
  }
}

function normalizeSponsor(input: CreateSponsorProfileInput): CreateSponsorProfileInput {
  const promotionClickValue = input.promotionClickValue.trim();
  return {
    name: input.name.trim(),
    displayNameAm: normalizeOptional(input.displayNameAm),
    legalName: normalizeOptional(input.legalName),
    shortDescription: input.shortDescription.trim(),
    websiteUrl: normalizeOptional(input.websiteUrl),
    primaryColor: normalizeOptional(input.primaryColor),
    contactName: normalizeOptional(input.contactName),
    contactEmail: normalizeOptional(input.contactEmail)?.toLowerCase() ?? null,
    contactPhone: normalizeOptional(input.contactPhone),
    promotionLevel: input.promotionLevel,
    promotionClickAction: input.promotionClickAction,
    promotionClickValue,
    promotionDestinationUrl: buildDestinationUrl(input.promotionClickAction, promotionClickValue) || '',
  };
}

function normalizeOptional(value: string | null): string | null {
  return value?.trim() || null;
}

function sponsorNotFound(): ApiError {
  return new ApiError(404, 'SPONSOR_NOT_FOUND', 'The sponsor profile was not found.');
}

function sponsorInactive(): ApiError {
  return new ApiError(409, 'SPONSOR_INACTIVE', 'Activate the sponsor profile before using it.');
}

function titleConflict(): ApiError {
  return new ApiError(
    409,
    'TITLE_SPONSOR_CONFLICT',
    'This prediction game already has a Title Sponsor during that time window.',
  );
}
