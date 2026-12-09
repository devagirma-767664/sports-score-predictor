import { requirePhoneEncryptionKey } from '../../config/env.js';
import { staffAuthService } from '../auth/auth.module.js';
import { PostgresTelegramBotSettingsRepository } from './telegram-bot-settings.repository.js';
import { findStartedPrivateChat, getTelegramBotProfile } from './telegram-client.js';
import { PostgresTelegramSettingsRepository } from './telegram-settings.repository.js';
import { createTelegramSettingsRouter } from './telegram-settings.routes.js';
import { TelegramSettingsService } from './telegram-settings.service.js';

const service = new TelegramSettingsService(
  new PostgresTelegramSettingsRepository(),
  new PostgresTelegramBotSettingsRepository(),
  {
    getProfile: (botToken) => getTelegramBotProfile(botToken),
    findStartedChat: (botToken, botUsername, adminUsername) => findStartedPrivateChat(
      botToken,
      botUsername,
      adminUsername,
    ),
  },
  requirePhoneEncryptionKey,
);
export const telegramSettingsRouter = createTelegramSettingsRouter(service, staffAuthService);
