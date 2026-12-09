import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../../middleware/api-error.js';
import { RateLimitService } from './rate-limit.service.js';
import {
  MemoryRateLimitStore,
  RedisRateLimitStore,
  type RedisRateLimitClient,
} from './rate-limit.store.js';
import type { RateLimitStore } from './rate-limit.types.js';

const keySecret = 'test-rate-limit-key-secret-at-least-32-characters';
const policy = { namespace: 'test-policy', limit: 2, windowSeconds: 60 };

test('allows requests up to the fixed-window limit and resets after the window', async () => {
  let now = 1_000;
  const service = new RateLimitService(new MemoryRateLimitStore(() => now), { keySecret });

  assert.deepEqual(await service.consume(policy, 'subject-a'), {
    allowed: true,
    limit: 2,
    remaining: 1,
    retryAfterSeconds: 60,
  });
  assert.equal((await service.consume(policy, 'subject-a')).allowed, true);
  assert.deepEqual(await service.consume(policy, 'subject-a'), {
    allowed: false,
    limit: 2,
    remaining: 0,
    retryAfterSeconds: 60,
  });

  now += 60_000;
  assert.equal((await service.consume(policy, 'subject-a')).remaining, 1);
});

test('stores only a keyed digest of the sensitive subject', async () => {
  let receivedKey = '';
  const store: RateLimitStore = {
    async increment(key) {
      receivedKey = key;
      return { count: 1, resetAfterMilliseconds: 30_000 };
    },
  };
  const service = new RateLimitService(store, { keySecret });

  await service.consume(policy, '+251911234567');

  assert.match(receivedKey, /^kickoff:rate-limit:v1:test-policy:[a-f0-9]{64}$/);
  assert.doesNotMatch(receivedKey, /251911234567/);
});

test('fails closed with a stable service error when the store is unavailable', async () => {
  const store: RateLimitStore = {
    async increment() {
      throw new Error('Redis offline');
    },
  };
  const service = new RateLimitService(store, { keySecret, onStoreError: () => undefined });

  await assert.rejects(
    () => service.consume(policy, 'subject-a'),
    (error: unknown) => error instanceof ApiError
      && error.status === 503
      && error.code === 'RATE_LIMIT_UNAVAILABLE',
  );
});

test('uses one atomic Redis script and reuses the open connection', async () => {
  class FakeRedisClient implements RedisRateLimitClient {
    isOpen = false;
    connectCalls = 0;
    commands: string[][] = [];

    async connect(): Promise<void> {
      this.connectCalls += 1;
      this.isOpen = true;
    }

    async sendCommand(command: string[]): Promise<unknown> {
      this.commands.push(command);
      return [3, 12_345];
    }

    on(): this {
      return this;
    }
  }

  const client = new FakeRedisClient();
  const store = new RedisRateLimitStore('redis://unused', client);
  const first = await store.increment('private-key', 60);
  await store.increment('private-key', 60);

  assert.deepEqual(first, { count: 3, resetAfterMilliseconds: 12_345 });
  assert.equal(client.connectCalls, 1);
  assert.equal(client.commands[0]?.[0], 'EVAL');
  assert.equal(client.commands[0]?.[3], 'private-key');
  assert.equal(client.commands[0]?.[4], '60000');
});
