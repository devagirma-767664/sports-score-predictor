import assert from 'node:assert/strict';
import test from 'node:test';
import type { SponsorCampaignRecord, SponsorLogoRecord, SponsorProfile } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import type {
  ActivateSponsorCampaignResult,
  CreateSponsorCampaignResult,
  RegisterSponsorLogoResult,
  RegisterSponsorCreativeResult,
  SponsorAdminRepository,
  SponsorCampaignDraftContextRecord,
  SponsorCampaignPreviewSource,
  SponsorCampaignListResult,
  SponsorListResult,
} from './sponsor-admin.repository.js';
import { SponsorAdminService } from './sponsor-admin.service.js';
import type {
  CreateSponsorCampaignDraftInput,
  CreateSponsorProfileInput,
  AssignRegisteredSponsorInput,
  RegisterSponsorLogoInput,
  RegisterSponsorCreativeInput,
  SponsorCampaignListQuery,
  SponsorListQuery,
} from './sponsor-admin.types.js';

const sponsor: SponsorProfile = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Abyssinia Coffee',
  displayNameAm: 'አቢሲኒያ ቡና',
  legalName: null,
  shortDescription: 'Coffee for every matchday.',
  websiteUrl: null,
  primaryColor: null,
  contactName: null,
  contactEmail: null,
  contactPhone: null,
  promotionLevel: 'gold',
  promotionClickAction: 'website',
  promotionClickValue: 'https://example.com',
  promotionDestinationUrl: 'https://example.com/',
  promotionCreativeUrl: 'https://cdn.example.com/profile.webp',
  promotionCreativeWidthPx: 1200,
  promotionCreativeHeightPx: 400,
  readyForAssignment: true,
  isActive: true,
  createdAt: '2026-10-16T08:00:00.000Z',
  updatedAt: '2026-10-16T08:00:00.000Z',
};

const campaign: SponsorCampaignRecord = {
  id: '33333333-3333-4333-8333-333333333333',
  sponsorId: sponsor.id,
  sponsorName: sponsor.name,
  predictionGameId: '44444444-4444-4444-8444-444444444444',
  predictionGameTitle: 'Derby score challenge',
  name: 'Abyssinia Coffee · Derby score challenge · Gold Sponsor',
  level: 'gold',
  placement: 'match_native_card',
  status: 'draft',
  priority: 60,
  rotationWeight: 2,
  startsAt: '2026-10-16T08:00:00.000Z',
  endsAt: '2026-10-20T08:00:00.000Z',
  destinationUrl: null,
  agreedPrice: 25_000,
  currency: 'ETB',
  paymentStatus: 'paid',
  clickAction: 'phone',
  clickValue: '+251930004144',
  creativeUrl: 'https://cdn.example.com/campaign.webp',
  creativeWidthPx: 1200,
  creativeHeightPx: 400,
  logoReady: true,
  readyToActivate: true,
  frequencyCapPerDay: null,
  createdAt: '2026-10-16T08:00:00.000Z',
  updatedAt: '2026-10-16T08:00:00.000Z',
};

class FakeSponsorRepository implements SponsorAdminRepository {
  context: SponsorCampaignDraftContextRecord = {
    sponsorName: sponsor.name,
    sponsorIsActive: true,
    predictionGameTitle: campaign.predictionGameTitle,
  };
  campaignCreationResult: CreateSponsorCampaignResult = { kind: 'created', campaign };
  activationResult: ActivateSponsorCampaignResult = { kind: 'activated', campaign };
  logoResult: RegisterSponsorLogoResult = { kind: 'sponsor_not_found' };
  receivedSponsor: CreateSponsorProfileInput | null = null;
  receivedCampaign: CreateSponsorCampaignDraftInput | null = null;
  receivedAssignment: AssignRegisteredSponsorInput | null = null;
  previewSource: SponsorCampaignPreviewSource | null = {
    campaignId: campaign.id,
    sponsorId: sponsor.id,
    sponsorName: sponsor.name,
    sponsorDescription: sponsor.shortDescription,
    primaryColor: sponsor.primaryColor,
    level: campaign.level,
    placement: campaign.placement,
    status: campaign.status,
    logo: {
      processingStatus: 'ready',
      previewUrl: 'https://cdn.example.com/logo-master.webp',
      widthPx: 1024,
      heightPx: 800,
    },
    creative: { previewUrl: 'https://cdn.example.com/campaign.webp', widthPx: 1200, heightPx: 400 },
    paymentStatus: 'paid',
    readyToActivate: true,
  };

  async listSponsors(_query: SponsorListQuery): Promise<SponsorListResult> {
    return { sponsors: [sponsor], total: 1 };
  }
  async findSponsorProfile(): Promise<SponsorProfile | null> { return sponsor; }
  async createSponsor(input: CreateSponsorProfileInput): Promise<SponsorProfile> {
    this.receivedSponsor = input;
    return sponsor;
  }
  async findLatestLogo(): Promise<SponsorLogoRecord | null> {
    return null;
  }
  async registerLogo(_input: RegisterSponsorLogoInput): Promise<RegisterSponsorLogoResult> {
    return this.logoResult;
  }
  async registerPromotionCreative() { return { kind: 'registered' as const, sponsor }; }
  async registerCreative(_input: RegisterSponsorCreativeInput): Promise<RegisterSponsorCreativeResult> {
    return { kind: 'registered', campaign };
  }
  async findCampaignDraftContext(): Promise<SponsorCampaignDraftContextRecord> {
    return this.context;
  }
  async listCampaigns(_query: SponsorCampaignListQuery): Promise<SponsorCampaignListResult> {
    return { campaigns: [campaign], total: 1 };
  }
  async findCampaignPreview(): Promise<SponsorCampaignPreviewSource | null> {
    return this.previewSource;
  }
  async createCampaignDraft(input: CreateSponsorCampaignDraftInput): Promise<CreateSponsorCampaignResult> {
    this.receivedCampaign = input;
    return this.campaignCreationResult;
  }
  async assignRegisteredSponsor(input: AssignRegisteredSponsorInput) {
    this.receivedAssignment = input;
    return { kind: 'created' as const, campaign };
  }
  async activateCampaign(): Promise<ActivateSponsorCampaignResult> {
    return this.activationResult;
  }
  async markCampaignPaid(): Promise<SponsorCampaignRecord | null> {
    return { ...campaign, paymentStatus: 'paid' };
  }
}

test('normalizes optional sponsor fields before persistence', async () => {
  const repository = new FakeSponsorRepository();
  await new SponsorAdminService(repository).createSponsor({
    name: ' Abyssinia Coffee ',
    displayNameAm: ' አቢሲኒያ ቡና ',
    legalName: ' ',
    shortDescription: ' Coffee for every matchday. ',
    websiteUrl: null,
    primaryColor: '#8A4B24',
    contactName: null,
    contactEmail: ' SALES@EXAMPLE.COM ',
    contactPhone: null,
    promotionLevel: 'gold',
    promotionClickAction: 'website',
    promotionClickValue: ' https://example.com ',
    promotionDestinationUrl: '',
  }, 'staff-1');

  assert.equal(repository.receivedSponsor?.name, 'Abyssinia Coffee');
  assert.equal(repository.receivedSponsor?.legalName, null);
  assert.equal(repository.receivedSponsor?.contactEmail, 'sales@example.com');
});

test('creates campaign persistence input entirely from the selected package preset', async () => {
  const repository = new FakeSponsorRepository();
  await new SponsorAdminService(repository).createCampaign({
    sponsorId: sponsor.id,
    predictionGameId: campaign.predictionGameId,
    level: 'gold',
    placement: 'match_native_card',
    startsAt: new Date(campaign.startsAt),
    endsAt: new Date(campaign.endsAt),
    destinationUrl: '',
  }, 'staff-1');

  assert.equal(repository.receivedCampaign?.name, campaign.name);
  assert.equal(repository.receivedCampaign?.priority, 60);
  assert.equal(repository.receivedCampaign?.rotationWeight, 2);
  assert.equal(repository.receivedCampaign?.destinationUrl, null);
});

test('assigns a ready registered sponsor with only a game and one allowed position', async () => {
  const repository = new FakeSponsorRepository();
  const assigned = await new SponsorAdminService(repository, () => new Date('2026-10-16T09:00:00.000Z'))
    .assignRegisteredSponsor({
      sponsorId: sponsor.id,
      predictionGameId: campaign.predictionGameId,
      placement: 'match_native_card',
    }, 'staff-1');

  assert.equal(assigned.id, campaign.id);
  assert.deepEqual(repository.receivedAssignment, {
    sponsorId: sponsor.id,
    predictionGameId: campaign.predictionGameId,
    placement: 'match_native_card',
  });
});

test('rejects campaign creation for an inactive sponsor before persistence', async () => {
  const repository = new FakeSponsorRepository();
  repository.context = { ...repository.context, sponsorIsActive: false };

  await assert.rejects(
    () => new SponsorAdminService(repository).createCampaign({
      sponsorId: sponsor.id,
      predictionGameId: campaign.predictionGameId,
      level: 'silver',
      placement: 'partner_rail',
      startsAt: new Date(campaign.startsAt),
      endsAt: new Date(campaign.endsAt),
    }, 'staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'SPONSOR_INACTIVE',
  );
  assert.equal(repository.receivedCampaign, null);
});

test('returns a stable conflict when campaign activation has no ready processed logo', async () => {
  const repository = new FakeSponsorRepository();
  repository.activationResult = { kind: 'logo_not_ready' };

  await assert.rejects(
    () => new SponsorAdminService(repository).activateCampaign(campaign.id, 'staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'SPONSOR_LOGO_NOT_READY',
  );
});

test('previews every preset placement and marks it renderable only with a ready logo', async () => {
  const repository = new FakeSponsorRepository();
  const sponsorService = new SponsorAdminService(repository);
  const preview = await sponsorService.getCampaignPreview(campaign.id);

  assert.deepEqual(preview.placements.map((item) => item.placement), [
    'match_native_card',
    'winner_announcement_brand',
  ]);
  assert.equal(preview.placements.every((item) => item.renderable), true);
  assert.equal(preview.placements[1]?.template, 'generated-banner-logo-band');

  repository.previewSource = {
    ...repository.previewSource!,
    logo: { processingStatus: 'pending', previewUrl: null, widthPx: null, heightPx: null },
  };
  const pendingPreview = await sponsorService.getCampaignPreview(campaign.id);
  assert.equal(pendingPreview.placements.every((item) => !item.renderable), true);
});
