import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../../middleware/api-error.js';
import type {
  TelegramBotSettings,
  TelegramBotSettingsRepository,
} from './telegram-bot-settings.repository.js';
import { encryptTelegramBotToken } from './telegram-token-crypto.js';
import type { TelegramSettings, TelegramSettingsRepository } from './telegram-settings.repository.js';
import {
  TelegramSettingsService,
  type TelegramBotApiPort,
} from './telegram-settings.service.js';

const rootKey = Buffer.alloc(32, 8).toString('base64');

class FakeRepository implements TelegramSettingsRepository {
  settings: TelegramSettings | null = { chatId: null, username: null, enabled: false };
  updateResult: TelegramSettings | 'chat_in_use' | null = {
    chatId: '12345', username: 'girma_admin', enabled: true,
  };
  lastUpdate: TelegramSettings | null = null;
  testResult: 'queued' | 'not_configured' | 'not_found' = 'queued';
  async get() { return this.settings; }
  async update(_staffId: string, settings: TelegramSettings) {
    this.lastUpdate = settings;
    return this.updateResult;
  }
  async queueTest() { return this.testResult; }
}

class FakeBotRepository implements TelegramBotSettingsRepository {
  settings: TelegramBotSettings | null = {
    botUsername: 'AllSportScoreBot',
    encryptedToken: encryptTelegramBotToken('123456:abcdefghijklmnopqrstuvwxyz_ABCDEFGH', rootKey),
    configuredAt: new Date('2026-10-19T00:00:00.000Z'),
    updatedAt: new Date('2026-10-19T00:00:00.000Z'),
  };
  async get() { return this.settings; }
  async upsert(input: Parameters<TelegramBotSettingsRepository['upsert']>[0]) {
    this.settings = {
      botUsername: input.botUsername,
      encryptedToken: input.encryptedToken,
      configuredAt: new Date('2026-10-19T00:00:00.000Z'),
      updatedAt: new Date('2026-10-19T00:00:00.000Z'),
    };
    return this.settings;
  }
}

class FakeBotApi implements TelegramBotApiPort {
  profile = { username: 'AllSportScoreBot' };
  startedChat: { chatId: string; username: string } | null = {
    chatId: '98765', username: 'girma_admin',
  };
  async getProfile() { return this.profile; }
  async findStartedChat() { return this.startedChat; }
}

function createService(
  repository = new FakeRepository(),
  botRepository = new FakeBotRepository(),
  botApi = new FakeBotApi(),
) {
  return {
    repository,
    botRepository,
    botApi,
    service: new TelegramSettingsService(repository, botRepository, botApi, () => rootKey),
  };
}

test('requires a chat ID before Telegram notifications can be enabled', async () => {
  const { service } = createService();
  await assert.rejects(
    () => service.update('staff-1', { chatId: null, username: null, enabled: true }),
    (error: unknown) => error instanceof ApiError && error.code === 'TELEGRAM_CHAT_REQUIRED',
  );
});

test('verifies and encrypts a BotFather token entered through the admin UI', async () => {
  const { service, botRepository } = createService();
  const token = '123456:abcdefghijklmnopqrstuvwxyz_ABCDEFGH';

  const result = await service.configureBot('staff-1', {
    botUsername: '@AllSportScoreBot',
    botToken: token,
  });

  assert.equal(result.botConfigured, true);
  assert.equal(result.botUsername, 'AllSportScoreBot');
  assert.notEqual(botRepository.settings?.encryptedToken.ciphertext.toString('utf8'), token);
});

test('rejects a username that does not belong to the BotFather token', async () => {
  const { service } = createService();
  await assert.rejects(
    () => service.configureBot('staff-1', {
      botUsername: 'DifferentScoreBot',
      botToken: '123456:abcdefghijklmnopqrstuvwxyz_ABCDEFGH',
    }),
    (error: unknown) => error instanceof ApiError && error.code === 'TELEGRAM_BOT_USERNAME_MISMATCH',
  );
});

test('connects a staff account by a username that has sent /start', async () => {
  const { service, repository } = createService();
  const result = await service.connect('staff-1', '@girma_admin');

  assert.deepEqual(repository.lastUpdate, {
    chatId: '98765', username: 'girma_admin', enabled: true,
  });
  assert.equal(result.botConfigured, true);
  assert.equal(result.botUsername, 'AllSportScoreBot');
});

test('requires /start before a username can be connected', async () => {
  const botApi = new FakeBotApi();
  botApi.startedChat = null;
  const { service } = createService(new FakeRepository(), new FakeBotRepository(), botApi);

  await assert.rejects(
    () => service.connect('staff-1', 'girma_admin'),
    (error: unknown) => error instanceof ApiError && error.code === 'TELEGRAM_START_NOT_FOUND',
  );
});

test('queues a private test only after staff Telegram settings are configured', async () => {
  const repository = new FakeRepository();
  repository.testResult = 'not_configured';
  const { service } = createService(repository);
  await assert.rejects(
    () => service.queueTest('staff-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'TELEGRAM_NOT_CONFIGURED',
  );
});
