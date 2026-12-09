import { ApiError } from '../../middleware/api-error.js';
import type {
  TelegramBotSettings,
  TelegramBotSettingsRepository,
} from './telegram-bot-settings.repository.js';
import { decryptTelegramBotToken, encryptTelegramBotToken } from './telegram-token-crypto.js';
import type { TelegramSettings, TelegramSettingsRepository } from './telegram-settings.repository.js';

export interface TelegramConnectionSettings extends TelegramSettings {
  botConfigured: boolean;
  botUsername: string | null;
}

export interface TelegramBotApiPort {
  getProfile(botToken: string): Promise<{ username: string }>;
  findStartedChat(
    botToken: string,
    botUsername: string,
    adminUsername: string,
  ): Promise<{ chatId: string; username: string } | null>;
}

export interface TelegramSettingsServicePort {
  get(staffId: string): Promise<TelegramConnectionSettings>;
  update(staffId: string, settings: TelegramSettings): Promise<TelegramConnectionSettings>;
  configureBot(
    staffId: string,
    input: { botUsername: string; botToken: string },
  ): Promise<TelegramConnectionSettings>;
  connect(staffId: string, username: string): Promise<TelegramConnectionSettings>;
  disconnect(staffId: string): Promise<TelegramConnectionSettings>;
  queueTest(staffId: string): Promise<void>;
}

export class TelegramSettingsService implements TelegramSettingsServicePort {
  constructor(
    private readonly repository: TelegramSettingsRepository,
    private readonly botRepository: TelegramBotSettingsRepository,
    private readonly botApi: TelegramBotApiPort,
    private readonly encryptionRootKey: () => string,
  ) {}

  async get(staffId: string): Promise<TelegramConnectionSettings> {
    const [settings, botSettings] = await Promise.all([
      this.repository.get(staffId),
      this.botRepository.get(),
    ]);
    if (!settings) throw notFound();
    return this.withBotStatus(settings, botSettings);
  }

  async update(staffId: string, settings: TelegramSettings): Promise<TelegramConnectionSettings> {
    if (settings.enabled && !settings.chatId) {
      throw new ApiError(400, 'TELEGRAM_CHAT_REQUIRED', 'A Telegram chat ID is required when notifications are enabled.');
    }
    return this.save(staffId, settings);
  }

  async configureBot(
    staffId: string,
    input: { botUsername: string; botToken: string },
  ): Promise<TelegramConnectionSettings> {
    let profile: { username: string };
    try {
      profile = await this.botApi.getProfile(input.botToken);
    } catch {
      throw new ApiError(
        400,
        'TELEGRAM_BOT_TOKEN_INVALID',
        'Telegram rejected this BotFather token. Check the token and try again.',
      );
    }

    const enteredUsername = normalizeUsername(input.botUsername);
    if (normalizeUsername(profile.username) !== enteredUsername) {
      throw new ApiError(
        400,
        'TELEGRAM_BOT_USERNAME_MISMATCH',
        `This token belongs to @${profile.username}, not @${enteredUsername}.`,
      );
    }

    let encryptedToken;
    try {
      encryptedToken = encryptTelegramBotToken(input.botToken, this.encryptionRootKey());
    } catch {
      throw new ApiError(
        500,
        'TELEGRAM_TOKEN_ENCRYPTION_FAILED',
        'The Telegram token could not be encrypted by the server.',
      );
    }

    await this.botRepository.upsert({
      botUsername: profile.username,
      encryptedToken,
      configuredBy: staffId,
    });
    return this.get(staffId);
  }

  async connect(staffId: string, username: string): Promise<TelegramConnectionSettings> {
    const botSettings = await this.botRepository.get();
    if (!botSettings) {
      throw new ApiError(
        503,
        'TELEGRAM_BOT_NOT_CONFIGURED',
        'Enter and verify the BotFather username and token first.',
      );
    }

    let startedChat: Awaited<ReturnType<TelegramBotApiPort['findStartedChat']>>;
    try {
      const botToken = decryptTelegramBotToken(
        botSettings.encryptedToken,
        this.encryptionRootKey(),
      );
      startedChat = await this.botApi.findStartedChat(
        botToken,
        botSettings.botUsername,
        username,
      );
    } catch {
      throw new ApiError(
        502,
        'TELEGRAM_BOT_UNAVAILABLE',
        'The Telegram bot could not be verified. Recheck the saved BotFather settings and webhook configuration.',
      );
    }

    if (!startedChat) {
      throw new ApiError(
        409,
        'TELEGRAM_START_NOT_FOUND',
        `Open @${botSettings.botUsername}, send /start, then try connecting again.`,
      );
    }

    return this.save(staffId, {
      chatId: startedChat.chatId,
      username: startedChat.username,
      enabled: true,
    });
  }

  disconnect(staffId: string): Promise<TelegramConnectionSettings> {
    return this.save(staffId, { chatId: null, username: null, enabled: false });
  }

  private async save(
    staffId: string,
    settings: TelegramSettings,
  ): Promise<TelegramConnectionSettings> {
    const result = await this.repository.update(staffId, settings);
    if (!result) throw notFound();
    if (result === 'chat_in_use') {
      throw new ApiError(409, 'TELEGRAM_CHAT_IN_USE', 'This Telegram chat is already connected to another staff account.');
    }
    return this.withBotStatus(result, await this.botRepository.get());
  }

  async queueTest(staffId: string): Promise<void> {
    const outcome = await this.repository.queueTest(staffId);
    if (outcome === 'not_found') throw notFound();
    if (outcome === 'not_configured') {
      throw new ApiError(409, 'TELEGRAM_NOT_CONFIGURED', 'Connect your Telegram username first.');
    }
  }

  private withBotStatus(
    settings: TelegramSettings,
    botSettings: TelegramBotSettings | null,
  ): TelegramConnectionSettings {
    return {
      ...settings,
      botConfigured: botSettings !== null,
      botUsername: botSettings?.botUsername ?? null,
    };
  }
}

function normalizeUsername(username: string): string {
  return username.trim().replace(/^@/u, '').toLowerCase();
}

function notFound(): ApiError {
  return new ApiError(404, 'STAFF_NOT_FOUND', 'The active staff account was not found.');
}
