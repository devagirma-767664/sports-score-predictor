import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/api-error.js';
import { createRequireStaff, requireStaffRole } from '../auth/auth.middleware.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import type { TelegramSettingsServicePort } from './telegram-settings.service.js';

const usernameSchema = z.string()
  .trim()
  .transform((value) => value.replace(/^@/u, ''))
  .pipe(z.string().regex(/^[A-Za-z][A-Za-z0-9_]{4,31}$/u));

const settingsSchema = z.object({
  chatId: z.string().trim().regex(/^-?\d{5,32}$/u).nullable(),
  username: usernameSchema.nullable().optional(),
  enabled: z.boolean(),
}).strict();

const connectSchema = z.object({ username: usernameSchema }).strict();
const botConfigurationSchema = z.object({
  botUsername: usernameSchema.refine((value) => value.toLowerCase().endsWith('bot'), {
    message: 'A Telegram bot username must end in bot.',
  }),
  botToken: z.string().trim().regex(/^\d{5,20}:[A-Za-z0-9_-]{30,100}$/u),
}).strict();

export function createTelegramSettingsRouter(
  service: TelegramSettingsServicePort,
  auth: StaffAuthServicePort,
): Router {
  const router = Router();
  router.use(createRequireStaff(auth));
  router.use((_request, response, next) => { response.set('Cache-Control', 'no-store'); next(); });
  router.get('/', async (request, response) => {
    const settings = await service.get(request.staffAuth!.staff.id);
    response.status(200).json({ data: { settings } });
  });
  router.put('/', async (request, response) => {
    const parsed = settingsSchema.safeParse(request.body);
    if (!parsed.success) throw new ApiError(400, 'INVALID_TELEGRAM_SETTINGS', 'The Telegram settings are invalid.');
    const settings = await service.update(request.staffAuth!.staff.id, {
      ...parsed.data,
      username: parsed.data.username ?? null,
    });
    response.status(200).json({ data: { settings } });
  });
  router.post('/bot', requireStaffRole('admin'), async (request, response) => {
    const parsed = botConfigurationSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'INVALID_TELEGRAM_BOT_SETTINGS',
        'Enter the bot username and complete token exactly as provided by BotFather.',
      );
    }
    const settings = await service.configureBot(request.staffAuth!.staff.id, parsed.data);
    response.status(200).json({ data: { settings } });
  });
  router.post('/connect', async (request, response) => {
    const parsed = connectSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ApiError(400, 'INVALID_TELEGRAM_USERNAME', 'Enter a valid Telegram username.');
    }
    const settings = await service.connect(request.staffAuth!.staff.id, parsed.data.username);
    response.status(200).json({ data: { settings } });
  });
  router.delete('/', async (request, response) => {
    const settings = await service.disconnect(request.staffAuth!.staff.id);
    response.status(200).json({ data: { settings } });
  });
  router.post('/test', async (request, response) => {
    await service.queueTest(request.staffAuth!.staff.id);
    response.status(202).json({ data: { queued: true } });
  });
  return router;
}
