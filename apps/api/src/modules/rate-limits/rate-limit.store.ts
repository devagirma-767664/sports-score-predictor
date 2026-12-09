import { createClient } from 'redis';
import type { RateLimitCounter, RateLimitStore } from './rate-limit.types.js';

interface MemoryEntry {
  count: number;
  resetAt: number;
}

export class MemoryRateLimitStore implements RateLimitStore {
  private readonly entries = new Map<string, MemoryEntry>();

  constructor(private readonly now: () => number = Date.now) {}

  async increment(key: string, windowSeconds: number): Promise<RateLimitCounter> {
    const now = this.now();
    const current = this.entries.get(key);
    const entry = !current || current.resetAt <= now
      ? { count: 1, resetAt: now + windowSeconds * 1_000 }
      : { count: current.count + 1, resetAt: current.resetAt };
    this.entries.set(key, entry);

    if (this.entries.size > 10_000) this.deleteExpired(now);

    return {
      count: entry.count,
      resetAfterMilliseconds: Math.max(1, entry.resetAt - now),
    };
  }

  private deleteExpired(now: number): void {
    for (const [key, entry] of this.entries) {
      if (entry.resetAt <= now) this.entries.delete(key);
    }
  }
}

export interface RedisRateLimitClient {
  readonly isOpen: boolean;
  connect(): Promise<unknown>;
  sendCommand(command: string[]): Promise<unknown>;
  on(event: 'error', listener: (error: Error) => void): unknown;
}

const incrementScript = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {current, ttl}
`;

export class RedisRateLimitStore implements RateLimitStore {
  private connectPromise: Promise<unknown> | null = null;
  private readonly client: RedisRateLimitClient;

  constructor(url: string, client?: RedisRateLimitClient) {
    this.client = client ?? createClient({
      url,
      disableOfflineQueue: true,
      socket: {
        connectTimeout: 2_000,
        reconnectStrategy: false,
      },
    });
    this.client.on('error', () => undefined);
  }

  async increment(key: string, windowSeconds: number): Promise<RateLimitCounter> {
    await this.ensureConnected();
    const windowMilliseconds = windowSeconds * 1_000;
    const reply = await this.client.sendCommand([
      'EVAL',
      incrementScript,
      '1',
      key,
      String(windowMilliseconds),
    ]);

    if (!Array.isArray(reply) || reply.length !== 2) {
      throw new Error('Redis returned an invalid rate-limit response.');
    }
    const count = Number(reply[0]);
    const resetAfterMilliseconds = Number(reply[1]);
    if (!Number.isSafeInteger(count) || count < 1 || !Number.isFinite(resetAfterMilliseconds)) {
      throw new Error('Redis returned an invalid rate-limit counter.');
    }

    return {
      count,
      resetAfterMilliseconds: Math.max(1, resetAfterMilliseconds),
    };
  }

  private async ensureConnected(): Promise<void> {
    if (this.client.isOpen) return;
    this.connectPromise ??= this.client.connect().finally(() => {
      this.connectPromise = null;
    });
    await this.connectPromise;
  }
}
