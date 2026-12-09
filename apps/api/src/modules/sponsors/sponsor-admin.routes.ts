import express, { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/api-error.js';
import { createRequireStaff, requireStaffRole } from '../auth/auth.middleware.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import {
  assignRegisteredSponsorInputSchema,
  createSponsorCampaignInputSchema,
  createSponsorInputSchema,
  sponsorLogoMetadataSchema,
  sponsorLogoUploadPolicy,
  sponsorCreativeUploadPolicy,
} from './admin-sponsor-input.js';
import type { SponsorAdminServicePort } from './sponsor-admin.service.js';
import { detectSponsorLogoMimeType } from './sponsor-logo-image-processor.js';
import type { SponsorLogoSourceStoragePort } from './sponsor-logo-source-storage.js';
import { processSponsorCreative, SponsorCreativeValidationError } from './sponsor-creative-image-processor.js';

const idSchema = z.string().uuid();

const listSponsorsSchema = z.object({
  search: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
}).strict();

const listCampaignsSchema = z.object({
  sponsorId: z.string().uuid().optional(),
  predictionGameId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
}).strict();

export function createSponsorAdminRouter(
  service: SponsorAdminServicePort,
  authService: StaffAuthServicePort,
  logoSourceStorage: SponsorLogoSourceStoragePort | null = null,
): Router {
  const router = Router();
  const requireStaff = createRequireStaff(authService);
  const requireAdmin = requireStaffRole('admin');

  router.use(requireStaff);
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/sponsors', async (request, response) => {
    const parsed = listSponsorsSchema.safeParse(request.query);
    if (!parsed.success) throw invalidInput('INVALID_SPONSOR_QUERY', 'The sponsor-list query is invalid.');

    const result = await service.listSponsors({
      search: parsed.data.search || null,
      limit: parsed.data.limit,
      offset: parsed.data.offset,
    });
    response.status(200).json({
      data: {
        sponsors: result.sponsors,
        pagination: {
          total: result.total,
          limit: parsed.data.limit,
          offset: parsed.data.offset,
        },
      },
    });
  });

  router.post('/sponsors', requireAdmin, async (request, response) => {
    const parsed = createSponsorInputSchema.safeParse(request.body);
    if (!parsed.success) throw invalidInput('INVALID_SPONSOR_INPUT', 'The sponsor details are invalid.');

    const sponsor = await service.createSponsor({
      name: parsed.data.name,
      displayNameAm: parsed.data.displayNameAm || null,
      legalName: parsed.data.legalName || null,
      shortDescription: parsed.data.shortDescription,
      websiteUrl: parsed.data.websiteUrl || null,
      primaryColor: parsed.data.primaryColor || null,
      contactName: parsed.data.contactName || null,
      contactEmail: parsed.data.contactEmail || null,
      contactPhone: parsed.data.contactPhone || null,
      promotionLevel: parsed.data.promotionLevel,
      promotionClickAction: parsed.data.promotionClickAction,
      promotionClickValue: parsed.data.promotionClickValue,
      promotionDestinationUrl: '',
    }, request.staffAuth!.staff.id);
    response.status(201).json({ data: { sponsor } });
  });

  router.post('/sponsors/:sponsorId/logos', requireAdmin, async (request, response) => {
    const sponsorId = parseId(request.params.sponsorId, 'INVALID_SPONSOR_ID', 'The sponsor ID is invalid.');
    const parsed = sponsorLogoMetadataSchema.safeParse(request.body);
    if (!parsed.success) {
      throw invalidInput('INVALID_SPONSOR_LOGO', 'The sponsor logo source is invalid.');
    }

    const logo = await service.registerLogo({ sponsorId, ...parsed.data }, request.staffAuth!.staff.id);
    response.status(202).json({ data: { logo } });
  });

  router.get('/sponsors/:sponsorId/logo', async (request, response) => {
    const sponsorId = parseId(request.params.sponsorId, 'INVALID_SPONSOR_ID', 'The sponsor ID is invalid.');
    const logo = await service.getLatestLogo(sponsorId);
    response.status(200).json({ data: { logo } });
  });

  router.post(
    '/sponsors/:sponsorId/logo-upload',
    requireAdmin,
    express.raw({
      type: [...sponsorLogoUploadPolicy.acceptedMimeTypes],
      limit: sponsorLogoUploadPolicy.maximumBytes,
    }),
    async (request, response) => {
      const sponsorId = parseId(request.params.sponsorId, 'INVALID_SPONSOR_ID', 'The sponsor ID is invalid.');
      if (!logoSourceStorage) {
        throw new ApiError(503, 'SPONSOR_LOGO_STORAGE_NOT_CONFIGURED', 'Logo storage is not configured.');
      }
      if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
        throw invalidInput('INVALID_SPONSOR_LOGO', 'Choose a PNG, JPEG or WebP logo up to 5 MiB.');
      }
      const declaredMimeType = request.get('content-type')?.split(';', 1)[0]?.trim();
      const mimeType = sponsorLogoUploadPolicy.acceptedMimeTypes.find((value) => value === declaredMimeType);
      if (!mimeType || detectSponsorLogoMimeType(request.body) !== mimeType) {
        throw invalidInput('INVALID_SPONSOR_LOGO', 'The uploaded logo does not match its declared image format.');
      }

      const stored = await logoSourceStorage.storeSource({ sponsorId, mimeType, body: request.body });
      try {
        const logo = await service.registerLogo({
          sponsorId,
          originalUrl: stored.publicUrl,
          mimeType,
          sizeBytes: request.body.length,
        }, request.staffAuth!.staff.id);
        response.status(202).json({ data: { logo } });
      } catch (error) {
        await logoSourceStorage.removeSource(stored.storageKey);
        throw error;
      }
    },
  );

  router.post(
    '/sponsors/:sponsorId/promotion-artwork-upload',
    requireAdmin,
    express.raw({
      type: [...sponsorCreativeUploadPolicy.acceptedMimeTypes],
      limit: sponsorCreativeUploadPolicy.maximumBytes,
    }),
    async (request, response) => {
      const sponsorId = parseId(request.params.sponsorId, 'INVALID_SPONSOR_ID', 'The sponsor ID is invalid.');
      if (!logoSourceStorage) {
        throw new ApiError(503, 'SPONSOR_CREATIVE_STORAGE_NOT_CONFIGURED', 'Sponsor artwork storage is not configured.');
      }
      if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
        throw invalidInput('INVALID_SPONSOR_CREATIVE', 'Choose a PNG, JPEG or WebP banner up to 8 MiB.');
      }
      const declaredMimeType = request.get('content-type')?.split(';', 1)[0]?.trim();
      const mimeType = sponsorCreativeUploadPolicy.acceptedMimeTypes.find((value) => value === declaredMimeType);
      if (!mimeType || detectSponsorLogoMimeType(request.body) !== mimeType) {
        throw invalidInput('INVALID_SPONSOR_CREATIVE', 'The uploaded banner does not match its declared image format.');
      }
      const sponsor = await service.getSponsorProfile(sponsorId);
      if (!sponsor.promotionLevel) {
        throw new ApiError(409, 'SPONSOR_PROFILE_INCOMPLETE', 'Save the sponsor package before uploading artwork.');
      }
      let processed;
      try {
        processed = await processSponsorCreative(request.body, sponsor.promotionLevel);
      } catch (error) {
        if (error instanceof SponsorCreativeValidationError) {
          throw invalidInput('INVALID_SPONSOR_CREATIVE_SIZE', error.message);
        }
        throw error;
      }
      const stored = await logoSourceStorage.storePromotionCreative({ sponsorId, body: processed.body });
      try {
        const updated = await service.registerPromotionCreative({
          sponsorId,
          publicUrl: stored.publicUrl,
          mimeType: processed.mimeType,
          sizeBytes: processed.body.length,
          widthPx: processed.widthPx,
          heightPx: processed.heightPx,
        }, request.staffAuth!.staff.id);
        response.status(201).json({ data: { sponsor: updated } });
      } catch (error) {
        await logoSourceStorage.removeSource(stored.storageKey);
        throw error;
      }
    },
  );

  router.get('/sponsor-campaigns', async (request, response) => {
    const parsed = listCampaignsSchema.safeParse(request.query);
    if (!parsed.success) {
      throw invalidInput('INVALID_SPONSOR_CAMPAIGN_QUERY', 'The campaign-list query is invalid.');
    }

    const result = await service.listCampaigns({
      sponsorId: parsed.data.sponsorId ?? null,
      predictionGameId: parsed.data.predictionGameId ?? null,
      limit: parsed.data.limit,
      offset: parsed.data.offset,
    });
    response.status(200).json({
      data: {
        campaigns: result.campaigns,
        pagination: {
          total: result.total,
          limit: parsed.data.limit,
          offset: parsed.data.offset,
        },
      },
    });
  });

  router.post('/sponsor-campaigns', requireAdmin, async (request, response) => {
    const parsed = createSponsorCampaignInputSchema.safeParse(request.body);
    if (!parsed.success) {
      throw invalidInput('INVALID_SPONSOR_CAMPAIGN', 'The sponsor campaign details are invalid.');
    }

    const campaign = await service.createCampaign(parsed.data, request.staffAuth!.staff.id);
    response.status(201).json({ data: { campaign } });
  });

  router.post('/sponsor-assignments', requireAdmin, async (request, response) => {
    const parsed = assignRegisteredSponsorInputSchema.safeParse(request.body);
    if (!parsed.success) {
      throw invalidInput('INVALID_SPONSOR_ASSIGNMENT', 'Choose a registered sponsor, game and available position.');
    }
    const campaign = await service.assignRegisteredSponsor(parsed.data, request.staffAuth!.staff.id);
    response.status(201).json({ data: { campaign } });
  });

  router.get('/sponsor-campaigns/:campaignId/preview', async (request, response) => {
    const campaignId = parseId(
      request.params.campaignId,
      'INVALID_SPONSOR_CAMPAIGN_ID',
      'The sponsor campaign ID is invalid.',
    );
    const preview = await service.getCampaignPreview(campaignId);
    response.status(200).json({ data: { preview } });
  });

  router.post(
    '/sponsor-campaigns/:campaignId/creative-upload',
    requireAdmin,
    express.raw({
      type: [...sponsorCreativeUploadPolicy.acceptedMimeTypes],
      limit: sponsorCreativeUploadPolicy.maximumBytes,
    }),
    async (request, response) => {
      const campaignId = parseId(
        request.params.campaignId,
        'INVALID_SPONSOR_CAMPAIGN_ID',
        'The sponsor campaign ID is invalid.',
      );
      if (!logoSourceStorage) {
        throw new ApiError(503, 'SPONSOR_CREATIVE_STORAGE_NOT_CONFIGURED', 'Sponsor artwork storage is not configured.');
      }
      if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
        throw invalidInput('INVALID_SPONSOR_CREATIVE', 'Choose a PNG, JPEG or WebP banner up to 8 MiB.');
      }
      const declaredMimeType = request.get('content-type')?.split(';', 1)[0]?.trim();
      const mimeType = sponsorCreativeUploadPolicy.acceptedMimeTypes.find((value) => value === declaredMimeType);
      if (!mimeType || detectSponsorLogoMimeType(request.body) !== mimeType) {
        throw invalidInput('INVALID_SPONSOR_CREATIVE', 'The uploaded banner does not match its declared image format.');
      }

      const preview = await service.getCampaignPreview(campaignId);
      let processed;
      try {
        processed = await processSponsorCreative(request.body, preview.level);
      } catch (error) {
        if (error instanceof SponsorCreativeValidationError) {
          throw invalidInput('INVALID_SPONSOR_CREATIVE_SIZE', error.message);
        }
        throw error;
      }
      const stored = await logoSourceStorage.storeCampaignCreative({ campaignId, body: processed.body });
      try {
        const campaign = await service.registerCreative({
          campaignId,
          publicUrl: stored.publicUrl,
          mimeType: processed.mimeType,
          sizeBytes: processed.body.length,
          widthPx: processed.widthPx,
          heightPx: processed.heightPx,
        }, request.staffAuth!.staff.id);
        response.status(201).json({ data: { campaign } });
      } catch (error) {
        await logoSourceStorage.removeSource(stored.storageKey);
        throw error;
      }
    },
  );

  router.post('/sponsor-campaigns/:campaignId/activate', requireAdmin, async (request, response) => {
    const campaignId = parseId(
      request.params.campaignId,
      'INVALID_SPONSOR_CAMPAIGN_ID',
      'The sponsor campaign ID is invalid.',
    );
    const campaign = await service.activateCampaign(campaignId, request.staffAuth!.staff.id);
    response.status(200).json({ data: { campaign } });
  });

  router.post('/sponsor-campaigns/:campaignId/mark-paid', requireAdmin, async (request, response) => {
    const campaignId = parseId(
      request.params.campaignId,
      'INVALID_SPONSOR_CAMPAIGN_ID',
      'The sponsor campaign ID is invalid.',
    );
    const campaign = await service.markCampaignPaid(campaignId, request.staffAuth!.staff.id);
    response.status(200).json({ data: { campaign } });
  });

  return router;
}

function parseId(value: unknown, code: string, message: string): string {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw invalidInput(code, message);
  return parsed.data;
}

function invalidInput(code: string, message: string): ApiError {
  return new ApiError(400, code, message);
}
