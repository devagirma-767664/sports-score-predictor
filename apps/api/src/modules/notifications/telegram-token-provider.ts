import type { TelegramBotSettingsRepository } from './telegram-bot-settings.repository.js';
import { decryptTelegramBotToken } from './telegram-token-crypto.js';

export function createTelegramBotTokenProvider(
  repository: TelegramBotSettingsRepository,
  encryptionRootKey: () => string,
): () => Promise<string> {
  return async () => {
    const settings = await repository.get();
    if (!settings) throw new Error('The Telegram bot has not been configured.');
    return decryptTelegramBotToken(settings.encryptedToken, encryptionRootKey());
  };
}
