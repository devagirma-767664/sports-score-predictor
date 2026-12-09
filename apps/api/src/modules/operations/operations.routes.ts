import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/api-error.js';
import { createRequireStaff, requireStaffRole } from '../auth/auth.middleware.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import type { OperationsServicePort } from './operations.service.js';

const idSchema = z.string().uuid();
const pageFields = {
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
};
const bannerQuery = z.object({ status: z.enum(['queued', 'generating', 'ready', 'failed']).optional(), ...pageFields }).strict();
const notificationQuery = z.object({ status: z.enum(['pending', 'sent', 'failed']).optional(), ...pageFields }).strict();

export function createAdminOperationsRouter(service: OperationsServicePort, auth: StaffAuthServicePort): Router {
  const router = Router();
  router.use(createRequireStaff(auth), requireStaffRole('admin'));
  router.use((_request, response, next) => { response.set('Cache-Control', 'no-store'); next(); });
  router.get('/banners', async (request, response) => {
    const parsed = bannerQuery.safeParse(request.query);
    if (!parsed.success) throw invalid('INVALID_BANNER_QUERY');
    const result = await service.listBanners({ ...parsed.data, status: parsed.data.status ?? null });
    response.status(200).json({ data: { banners: result.items, pagination: { ...parsed.data, total: result.total } } });
  });
  router.post('/banners/:id/retry', async (request, response) => {
    await service.retryBanner(parseId(request.params.id), request.staffAuth!.staff.id);
    response.status(202).json({ data: { queued: true } });
  });
  router.get('/notifications', async (request, response) => {
    const parsed = notificationQuery.safeParse(request.query);
    if (!parsed.success) throw invalid('INVALID_NOTIFICATION_QUERY');
    const result = await service.listNotifications({ ...parsed.data, status: parsed.data.status ?? null });
    response.status(200).json({ data: { notifications: result.items, pagination: { ...parsed.data, total: result.total } } });
  });
  router.post('/notifications/:id/retry', async (request, response) => {
    await service.retryNotification(parseId(request.params.id), request.staffAuth!.staff.id);
    response.status(202).json({ data: { queued: true } });
  });
  return router;
}

function parseId(value: unknown): string {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw invalid('INVALID_OPERATION_ID');
  return parsed.data;
}
function invalid(code: string): ApiError {
  return new ApiError(400, code, 'The operations request is invalid.');
}
