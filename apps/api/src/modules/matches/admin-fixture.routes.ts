import express, { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/api-error.js';
import { createRequireStaff, requireStaffRole } from '../auth/auth.middleware.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import type { AdminFixtureServicePort } from './admin-fixture.service.js';
import type { FixtureSyncServicePort } from './fixture-sync.service.js';
import { detectSponsorLogoMimeType } from '../sponsors/sponsor-logo-image-processor.js';
import type { TeamLogoMimeType, TeamLogoStoragePort } from './team-logo-storage.js';
import { teamLogoMimeTypes } from './team-logo-storage.js';

const matchStatuses = [
  'scheduled',
  'live',
  'finished_pending_verification',
  'final',
  'postponed',
  'cancelled',
] as const;

const listFixturesSchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(matchStatuses).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
}).strict();

const optionalText = (maximum: number) => z.string().trim().min(1).max(maximum).nullable().optional();
const amharicText = z.string()
  .trim()
  .min(1)
  .max(120)
  .refine(
    (value) => /[\u1200-\u137F]/u.test(value) && !/[A-Za-z]/u.test(value),
    'Amharic display text must contain Ethiopic characters and no Latin letters.',
  )
  .nullable()
  .optional();

const teamSchema = z.object({
  name: z.string().trim().min(1).max(120),
  nameAm: amharicText,
  crestUrl: z.string().trim().url().max(2_000).nullable().optional(),
}).strict();

const createFixtureSchema = z.object({
  competition: z.object({
    name: z.string().trim().min(1).max(120),
    nameAm: amharicText,
    country: optionalText(100),
  }).strict(),
  homeTeam: teamSchema,
  awayTeam: teamSchema,
  kickoffAt: z.string().datetime({ offset: true }).transform((value) => new Date(value)),
}).strict();

export function createAdminFixtureRouter(
  service: AdminFixtureServicePort,
  authService: StaffAuthServicePort,
  syncService?: FixtureSyncServicePort,
  teamLogoStorage: TeamLogoStoragePort | null = null,
): Router {
  const router = Router();
  const requireStaff = createRequireStaff(authService);

  router.use(requireStaff);
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/provider-status', async (_request, response) => {
    if (!syncService) {
      response.status(200).json({ data: { provider: {
        provider: 'football-data.org', configured: false, competitions: ['PL', 'CL', 'PD'],
        lastStartedAt: null, lastSucceededAt: null, lastFailedAt: null, lastError: null, fixturesSeen: 0,
      } } });
      return;
    }
    response.status(200).json({ data: { provider: await syncService.getStatus() } });
  });

  router.post('/sync', requireStaffRole('admin'), async (_request, response) => {
    if (!syncService) {
      throw new ApiError(503, 'FIXTURE_PROVIDER_UNAVAILABLE', 'The fixture provider is not configured.');
    }
    try {
      response.status(200).json({ data: await syncService.syncNow() });
    } catch (error) {
      throw new ApiError(
        503,
        'FIXTURE_SYNC_FAILED',
        error instanceof Error ? error.message : 'The fixture provider could not be synchronized.',
      );
    }
  });

  router.post(
    '/team-logo-upload',
    requireStaffRole('admin'),
    express.raw({ type: [...teamLogoMimeTypes], limit: '5mb' }),
    async (request, response) => {
      if (!teamLogoStorage) {
        throw new ApiError(503, 'TEAM_LOGO_STORAGE_NOT_CONFIGURED', 'Team logo storage is not configured.');
      }
      if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
        throw new ApiError(400, 'INVALID_TEAM_LOGO', 'Choose a PNG, JPEG or WebP team logo up to 5 MiB.');
      }
      const declared = request.get('content-type')?.split(';', 1)[0]?.trim();
      const mimeType = teamLogoMimeTypes.find((candidate) => candidate === declared) as TeamLogoMimeType | undefined;
      if (!mimeType || detectSponsorLogoMimeType(request.body) !== mimeType) {
        throw new ApiError(400, 'INVALID_TEAM_LOGO', 'The team logo does not match its declared image format.');
      }
      const stored = await teamLogoStorage.store({ mimeType, body: request.body });
      response.status(201).json({ data: { logoUrl: stored.publicUrl } });
    },
  );

  router.get('/', async (request, response) => {
    const parsed = listFixturesSchema.safeParse(request.query);
    if (!parsed.success) {
      throw new ApiError(400, 'INVALID_FIXTURE_QUERY', 'The fixture-list query is invalid.');
    }

    const result = await service.listFixtures({
      search: parsed.data.search || null,
      status: parsed.data.status ?? null,
      limit: parsed.data.limit,
      offset: parsed.data.offset,
    });
    response.status(200).json({
      data: {
        fixtures: result.fixtures,
        pagination: {
          total: result.total,
          limit: parsed.data.limit,
          offset: parsed.data.offset,
        },
      },
    });
  });

  router.post('/', requireStaffRole('admin'), async (request, response) => {
    const parsed = createFixtureSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ApiError(400, 'INVALID_FIXTURE_INPUT', 'The fixture details are invalid.');
    }

    const fixture = await service.createManualFixture(
      {
        competition: {
          name: parsed.data.competition.name,
          nameAm: parsed.data.competition.nameAm ?? null,
          country: parsed.data.competition.country ?? null,
        },
        homeTeam: {
          name: parsed.data.homeTeam.name,
          nameAm: parsed.data.homeTeam.nameAm ?? null,
          crestUrl: parsed.data.homeTeam.crestUrl ?? null,
        },
        awayTeam: {
          name: parsed.data.awayTeam.name,
          nameAm: parsed.data.awayTeam.nameAm ?? null,
          crestUrl: parsed.data.awayTeam.crestUrl ?? null,
        },
        kickoffAt: parsed.data.kickoffAt,
      },
      request.staffAuth!.staff.id,
    );

    response.status(201).json({ data: { fixture } });
  });

  return router;
}
