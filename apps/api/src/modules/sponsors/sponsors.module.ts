import { staffAuthService } from '../auth/auth.module.js';
import { PostgresSponsorAdminRepository } from './sponsor-admin.repository.js';
import { createSponsorAdminRouter } from './sponsor-admin.routes.js';
import { SponsorAdminService } from './sponsor-admin.service.js';
import { PostgresPublicSponsorPlacementRepository } from './public-sponsor-placement.repository.js';
import { createPublicSponsorPlacementRouter } from './public-sponsor-placement.routes.js';
import { PublicSponsorPlacementService } from './public-sponsor-placement.service.js';
import { PostgresSponsorEventRepository } from './sponsor-event.repository.js';
import { createSponsorEventRouter } from './sponsor-event.routes.js';
import { SponsorEventService } from './sponsor-event.service.js';
import { PostgresSponsorReportRepository } from './sponsor-report.repository.js';
import { createSponsorReportRouter } from './sponsor-report.routes.js';
import { SponsorReportService } from './sponsor-report.service.js';
import { env } from '../../config/env.js';
import { createSponsorLogoSourceStorage } from '../assets/asset-storage.module.js';
import { requestRateLimiter } from '../rate-limits/rate-limit.module.js';

const sponsorAdminRepository = new PostgresSponsorAdminRepository();
const sponsorAdminService = new SponsorAdminService(sponsorAdminRepository);
const publicSponsorPlacementRepository = new PostgresPublicSponsorPlacementRepository();
const publicSponsorPlacementService = new PublicSponsorPlacementService(publicSponsorPlacementRepository);
const sponsorEventRepository = new PostgresSponsorEventRepository();
const sponsorEventService = new SponsorEventService(sponsorEventRepository);
const sponsorReportRepository = new PostgresSponsorReportRepository();
const sponsorReportService = new SponsorReportService(sponsorReportRepository);
const sponsorLogoSourceStorage = env.PUBLIC_ASSET_BASE_URL ? createSponsorLogoSourceStorage() : null;

export const sponsorAdminRouter = createSponsorAdminRouter(
  sponsorAdminService,
  staffAuthService,
  sponsorLogoSourceStorage,
);
export const publicSponsorPlacementsRouter = createPublicSponsorPlacementRouter(publicSponsorPlacementService);
export const sponsorEventsRouter = createSponsorEventRouter(sponsorEventService, requestRateLimiter);
export const sponsorReportsRouter = createSponsorReportRouter(sponsorReportService, staffAuthService);
