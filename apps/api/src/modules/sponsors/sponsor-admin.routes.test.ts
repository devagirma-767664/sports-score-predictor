import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import test from 'node:test';
import type {
  SponsorCampaignRecord,
  SponsorCampaignPreview,
  SponsorLogoRecord,
  SponsorProfile,
  StaffRole,
} from '@kickoff/shared';
import express from 'express';
import sharp from 'sharp';
import { ApiError } from '../../middleware/api-error.js';
import { errorHandler } from '../../middleware/error-handler.js';
import { ACCESS_COOKIE_NAME } from '../auth/auth.cookies.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import { createSponsorAdminRouter } from './sponsor-admin.routes.js';
import type { SponsorAdminServicePort } from './sponsor-admin.service.js';
import type { SponsorLogoSourceStoragePort } from './sponsor-logo-source-storage.js';
import type {
  CreateSponsorCampaignInput,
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
  primaryColor: '#8A4B24',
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
  id: '22222222-2222-4222-8222-222222222222',
  sponsorId: sponsor.id,
  sponsorName: sponsor.name,
  predictionGameId: '33333333-3333-4333-8333-333333333333',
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
  creativeUrl: null,
  creativeWidthPx: null,
  creativeHeightPx: null,
  logoReady: false,
  readyToActivate: false,
  frequencyCapPerDay: null,
  createdAt: '2026-10-16T08:00:00.000Z',
  updatedAt: '2026-10-16T08:00:00.000Z',
};

const logo: SponsorLogoRecord = {
  id: '44444444-4444-4444-8444-444444444444',
  sponsorId: sponsor.id,
  originalUrl: 's3://sponsor-uploads/coffee.png',
  processedUrl: null,
  mimeType: 'image/png',
  sourceSizeBytes: 2048,
  widthPx: null,
  heightPx: null,
  processingStatus: 'pending',
  errorMessage: null,
  createdAt: '2026-10-16T08:00:00.000Z',
};

const preview: SponsorCampaignPreview = {
  campaignId: campaign.id,
  sponsorId: sponsor.id,
  sponsorName: sponsor.name,
  sponsorDescription: sponsor.shortDescription,
  primaryColor: sponsor.primaryColor,
  level: campaign.level,
  status: campaign.status,
  logo: { processingStatus: 'pending', previewUrl: null, widthPx: null, heightPx: null },
  creative: null,
  paymentStatus: 'paid',
  readyToActivate: false,
  placements: [{
    placement: 'match_native_card',
    label: 'Featured Sponsor Board',
    position: 'Below the prediction form and prize summary.',
    template: 'native-sponsor-card',
    capacity: 1,
    renderable: false,
  }],
};

function authService(role: StaffRole): StaffAuthServicePort {
  return {
    async login() { throw new Error('Not used.'); },
    async refresh() { throw new Error('Not used.'); },
    async authenticateAccessToken(token) {
      if (token !== 'valid-token') throw new ApiError(401, 'AUTH_REQUIRED', 'A staff session is required.');
      return {
        sessionId: 'session-1',
        staff: {
          id: '55555555-5555-4555-8555-555555555555',
          email: 'staff@example.com',
          displayName: 'Staff User',
          role,
        },
      };
    },
    async logout() {},
  };
}

class FakeSponsorService implements SponsorAdminServicePort {
  receivedSponsor: CreateSponsorProfileInput | null = null;
  receivedLogo: RegisterSponsorLogoInput | null = null;
  receivedCampaign: CreateSponsorCampaignInput | null = null;
  receivedCreative: RegisterSponsorCreativeInput | null = null;
  receivedAssignment: AssignRegisteredSponsorInput | null = null;
  receivedActorId: string | null = null;

  async listSponsors(_query: SponsorListQuery) {
    return { sponsors: [sponsor], total: 1 };
  }
  async getSponsorProfile() { return sponsor; }
  async createSponsor(input: CreateSponsorProfileInput, actorId: string) {
    this.receivedSponsor = input;
    this.receivedActorId = actorId;
    return sponsor;
  }
  async getLatestLogo() { return logo; }
  async registerLogo(input: RegisterSponsorLogoInput, actorId: string) {
    this.receivedLogo = input;
    this.receivedActorId = actorId;
    return logo;
  }
  async registerPromotionCreative() { return sponsor; }
  async registerCreative(input: RegisterSponsorCreativeInput, actorId: string) {
    this.receivedCreative = input;
    this.receivedActorId = actorId;
    return campaign;
  }
  async listCampaigns(_query: SponsorCampaignListQuery) {
    return { campaigns: [campaign], total: 1 };
  }
  async getCampaignPreview() {
    return preview;
  }
  async createCampaign(input: CreateSponsorCampaignInput, actorId: string) {
    this.receivedCampaign = input;
    this.receivedActorId = actorId;
    return campaign;
  }
  async assignRegisteredSponsor(input: AssignRegisteredSponsorInput, actorId: string) {
    this.receivedAssignment = input;
    this.receivedActorId = actorId;
    return campaign;
  }
  async activateCampaign(_campaignId: string, actorId: string) {
    this.receivedActorId = actorId;
    return { ...campaign, status: 'active' as const };
  }
  async markCampaignPaid(_campaignId: string, actorId: string) {
    this.receivedActorId = actorId;
    return { ...campaign, paymentStatus: 'paid' as const };
  }
}

async function startTestServer(
  service: SponsorAdminServicePort,
  auth: StaffAuthServicePort,
  logoStorage: SponsorLogoSourceStoragePort | null = null,
): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/admin', createSponsorAdminRouter(service, auth, logoStorage));
  app.use(errorHandler);

  const server = await new Promise<Server>((resolve) => {
    const listeningServer = app.listen(0, '127.0.0.1', () => resolve(listeningServer));
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

async function stopTestServer(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

test('an authenticated moderator can view sponsor inventory with no-store caching', async () => {
  const service = new FakeSponsorService();
  const { server, baseUrl } = await startTestServer(service, authService('moderator'));
  try {
    const response = await fetch(`${baseUrl}/api/v1/admin/sponsors?search=coffee`, {
      headers: { cookie: `${ACCESS_COOKIE_NAME}=valid-token` },
    });
    const body = await response.json() as { data: { sponsors: SponsorProfile[] } };

    assert.equal(response.status, 200);
    assert.equal(body.data.sponsors[0]?.id, sponsor.id);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  } finally {
    await stopTestServer(server);
  }
});

test('a moderator cannot create a sponsor', async () => {
  const service = new FakeSponsorService();
  const { server, baseUrl } = await startTestServer(service, authService('moderator'));
  try {
    const response = await fetch(`${baseUrl}/api/v1/admin/sponsors`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${ACCESS_COOKIE_NAME}=valid-token`,
      },
      body: JSON.stringify({}),
    });
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 403);
    assert.equal(body.error.code, 'INSUFFICIENT_ROLE');
    assert.equal(service.receivedSponsor, null);
  } finally {
    await stopTestServer(server);
  }
});

test('logo registration accepts trusted object storage metadata and queues processing', async () => {
  const service = new FakeSponsorService();
  const { server, baseUrl } = await startTestServer(service, authService('admin'));
  try {
    const response = await fetch(`${baseUrl}/api/v1/admin/sponsors/${sponsor.id}/logos`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${ACCESS_COOKIE_NAME}=valid-token`,
      },
      body: JSON.stringify({
        originalUrl: 's3://sponsor-uploads/coffee.png',
        mimeType: 'image/png',
        sizeBytes: 2048,
      }),
    });

    assert.equal(response.status, 202);
    assert.equal(service.receivedLogo?.originalUrl, 's3://sponsor-uploads/coffee.png');
    assert.equal(service.receivedActorId, '55555555-5555-4555-8555-555555555555');
  } finally {
    await stopTestServer(server);
  }
});

test('an admin can upload logo bytes into configured storage and queue processing', async () => {
  const service = new FakeSponsorService();
  let storedSize = 0;
  const storage: SponsorLogoSourceStoragePort = {
    async storeSource(input) {
      storedSize = input.body.length;
      return { storageKey: `sponsor-uploads/${input.sponsorId}/logo.png`, publicUrl: 'http://assets.test/sponsor-uploads/logo.png' };
    },
    async removeSource() {},
    async storeCampaignCreative(input) {
      return { storageKey: `sponsor-creatives/${input.campaignId}/creative.webp`, publicUrl: 'http://assets.test/sponsor-creatives/creative.webp' };
    },
    async storePromotionCreative(input) {
      return { storageKey: `sponsor-profile-creatives/${input.sponsorId}/creative.webp`, publicUrl: 'http://assets.test/sponsor-profile-creatives/creative.webp' };
    },
  };
  const { server, baseUrl } = await startTestServer(service, authService('admin'), storage);
  try {
    const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const response = await fetch(`${baseUrl}/api/v1/admin/sponsors/${sponsor.id}/logo-upload`, {
      method: 'POST',
      headers: {
        'content-type': 'image/png',
        cookie: `${ACCESS_COOKIE_NAME}=valid-token`,
      },
      body: pngSignature,
    });

    assert.equal(response.status, 202);
    assert.equal(storedSize, pngSignature.length);
    assert.equal(service.receivedLogo?.originalUrl, 'http://assets.test/sponsor-uploads/logo.png');
    assert.equal(service.receivedLogo?.sizeBytes, pngSignature.length);
  } finally {
    await stopTestServer(server);
  }
});

test('an admin can upload Gold artwork after saving its booking', async () => {
  const service = new FakeSponsorService();
  let storedArtwork: Buffer | null = null;
  const storage: SponsorLogoSourceStoragePort = {
    async storeSource() {
      throw new Error('Not used.');
    },
    async removeSource() {},
    async storeCampaignCreative(input) {
      storedArtwork = input.body;
      return { storageKey: `sponsor-creatives/${input.campaignId}/creative.webp`, publicUrl: 'http://assets.test/sponsor-creatives/creative.webp' };
    },
    async storePromotionCreative(input) {
      return { storageKey: `sponsor-profile-creatives/${input.sponsorId}/creative.webp`, publicUrl: 'http://assets.test/sponsor-profile-creatives/creative.webp' };
    },
  };
  const { server, baseUrl } = await startTestServer(service, authService('admin'), storage);
  try {
    const artwork = await sharp({
      create: { width: 1200, height: 400, channels: 3, background: '#0b63ce' },
    }).png().toBuffer();
    const response = await fetch(`${baseUrl}/api/v1/admin/sponsor-campaigns/${campaign.id}/creative-upload`, {
      method: 'POST',
      headers: {
        'content-type': 'image/png',
        cookie: `${ACCESS_COOKIE_NAME}=valid-token`,
      },
      body: artwork,
    });

    assert.equal(response.status, 201);
    assert.ok(storedArtwork);
    assert.equal(service.receivedCreative?.campaignId, campaign.id);
    assert.equal(service.receivedCreative?.publicUrl, 'http://assets.test/sponsor-creatives/creative.webp');
    assert.equal(service.receivedCreative?.mimeType, 'image/webp');
    assert.equal(service.receivedCreative?.widthPx, 1200);
    assert.equal(service.receivedCreative?.heightPx, 400);
  } finally {
    await stopTestServer(server);
  }
});

test('campaign creation rejects malformed windows before calling the service', async () => {
  const service = new FakeSponsorService();
  const { server, baseUrl } = await startTestServer(service, authService('admin'));
  try {
    const response = await fetch(`${baseUrl}/api/v1/admin/sponsor-campaigns`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${ACCESS_COOKIE_NAME}=valid-token`,
      },
      body: JSON.stringify({
        sponsorId: sponsor.id,
        predictionGameId: campaign.predictionGameId,
        level: 'gold',
        placement: 'match_native_card',
        startsAt: '2026-10-20T08:00:00.000Z',
        endsAt: '2026-10-16T08:00:00.000Z',
      }),
    });
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'INVALID_SPONSOR_CAMPAIGN');
    assert.equal(service.receivedCampaign, null);
  } finally {
    await stopTestServer(server);
  }
});

test('an administrator assigns a saved sponsor using only the game and open position', async () => {
  const service = new FakeSponsorService();
  const { server, baseUrl } = await startTestServer(service, authService('admin'));
  try {
    const response = await fetch(`${baseUrl}/api/v1/admin/sponsor-assignments`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${ACCESS_COOKIE_NAME}=valid-token`,
      },
      body: JSON.stringify({
        sponsorId: sponsor.id,
        predictionGameId: campaign.predictionGameId,
        placement: 'match_native_card',
      }),
    });
    assert.equal(response.status, 201);
    assert.deepEqual(service.receivedAssignment, {
      sponsorId: sponsor.id,
      predictionGameId: campaign.predictionGameId,
      placement: 'match_native_card',
    });
  } finally {
    await stopTestServer(server);
  }
});

test('a moderator can inspect automatically assigned campaign preview templates', async () => {
  const service = new FakeSponsorService();
  const { server, baseUrl } = await startTestServer(service, authService('moderator'));
  try {
    const response = await fetch(
      `${baseUrl}/api/v1/admin/sponsor-campaigns/${campaign.id}/preview`,
      { headers: { cookie: `${ACCESS_COOKIE_NAME}=valid-token` } },
    );
    const body = await response.json() as { data: { preview: SponsorCampaignPreview } };

    assert.equal(response.status, 200);
    assert.equal(body.data.preview.placements[0]?.template, 'native-sponsor-card');
    assert.equal(body.data.preview.placements[0]?.renderable, false);
  } finally {
    await stopTestServer(server);
  }
});
