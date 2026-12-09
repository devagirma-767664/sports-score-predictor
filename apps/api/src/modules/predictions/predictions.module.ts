import { createGuestPredictionRouter } from './guest-prediction.routes.js';
import { requestRateLimiter } from '../rate-limits/rate-limit.module.js';
import { PostgresGuestPredictionRepository } from './guest-prediction.repository.js';
import { GuestPredictionService } from './guest-prediction.service.js';

const repository = new PostgresGuestPredictionRepository();
const service = new GuestPredictionService(repository);

export const guestPredictionsRouter = createGuestPredictionRouter(service, requestRateLimiter);
