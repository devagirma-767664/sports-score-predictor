import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { errorHandler } from './middleware/error-handler.js';
import { requireTrustedBrowserOrigin, setSecurityHeaders } from './middleware/security.js';
import { healthRouter } from './routes/health.routes.js';
import { s3AssetRouter } from './modules/assets/s3-asset.routes.js';
import { authRouter } from './modules/auth/auth.module.js';
import { adminGamesRouter, publicGamesRouter } from './modules/games/games.module.js';
import { adminFixturesRouter } from './modules/matches/matches.module.js';
import { guestPredictionsRouter } from './modules/predictions/predictions.module.js';
import { adminPrizesRouter, adminWinnersRouter } from './modules/prizes/prizes.module.js';
import { adminOperationsRouter } from './modules/operations/operations.module.js';
import { telegramSettingsRouter } from './modules/notifications/notifications.module.js';
import { adminLeaderboardsRouter, adminResultsRouter } from './modules/results/results.module.js';
import { adminGameRecordsRouter } from './modules/records/records.module.js';
import {
  publicSponsorPlacementsRouter,
  sponsorAdminRouter,
  sponsorEventsRouter,
  sponsorReportsRouter,
} from './modules/sponsors/sponsors.module.js';

export const app = express();

app.disable('x-powered-by');
if (env.TRUST_PROXY_HOPS > 0) app.set('trust proxy', env.TRUST_PROXY_HOPS);
app.use(setSecurityHeaders);
app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
app.use(express.json({ limit: '100kb' }));
if (env.ASSET_STORAGE_BACKEND === 'filesystem' && env.ASSET_STORAGE_DIRECTORY) {
  app.use('/assets', express.static(env.ASSET_STORAGE_DIRECTORY, {
    dotfiles: 'deny',
    index: false,
    immutable: true,
    maxAge: '1y',
  }));
} else if (env.ASSET_STORAGE_BACKEND === 's3') {
  app.use('/assets', s3AssetRouter);
}

app.use('/api/v1/health', healthRouter);
app.use('/api/v1/games/:gameId/predictions', guestPredictionsRouter);
app.use('/api/v1/games/:gameId/sponsor-slots', publicSponsorPlacementsRouter);
app.use('/api/v1/games', publicGamesRouter);
app.use('/api/v1/sponsor-events', sponsorEventsRouter);
app.use('/api/v1/auth', requireTrustedBrowserOrigin);
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/admin', requireTrustedBrowserOrigin);
app.use('/api/v1/admin/fixtures', adminFixturesRouter);
app.use('/api/v1/admin/games', adminGamesRouter);
app.use('/api/v1/admin/games', adminResultsRouter);
app.use('/api/v1/admin/leaderboards', adminLeaderboardsRouter);
app.use('/api/v1/admin/prizes', adminPrizesRouter);
app.use('/api/v1/admin/prize-winners', adminWinnersRouter);
app.use('/api/v1/admin/operations', adminOperationsRouter);
app.use('/api/v1/admin/records', adminGameRecordsRouter);
app.use('/api/v1/admin/telegram-settings', telegramSettingsRouter);
app.use('/api/v1/admin/sponsor-reports', sponsorReportsRouter);
app.use('/api/v1/admin', sponsorAdminRouter);

app.use((_request, response) => {
  response.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'The requested API resource does not exist.',
    },
  });
});

app.use(errorHandler);

