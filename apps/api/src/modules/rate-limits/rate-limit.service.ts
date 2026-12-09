import { createHmac } from 'node:crypto';
import { ApiError } from '../../middleware/api-error.js';
import type {
  RateLimitDecision,
  RateLimitPolicy,
  RateLimitServicePort,
  RateLimitStore,
} from './rate-limit.types.js';

export interface RateLimitServiceOptions {
  keySecret: string;
  keyPrefix?: string;
  onStoreError?: (error: unknown) => void;
}

export class RateLimitService implements RateLimitServicePort {
  private readonly keyPrefix: string;

  constructor(
    private readonly store: RateLimitStore,
    private readonly options: RateLimitServiceOptions,
  ) {
    if (options.keySecret.length < 32) {
      throw new Error('The rate-limit key secret must contain at least 32 characters.');
    }
    this.keyPrefix = options.keyPrefix ?? 'kickoff:rate-limit:v1';
  }

  async consume(policy: RateLimitPolicy, subject: string): Promise<RateLimitDecision> {
    if (!Number.isSafeInteger(policy.limit) || policy.limit < 1) {
      throw new Error('A rate-limit policy must have a positive integer limit.');
    }
    if (!Number.isSafeInteger(policy.windowSeconds) || policy.windowSeconds < 1) {
      throw new Error('A rate-limit policy must have a positive integer window.');
    }

    const digest = createHmac('sha256', this.options.keySecret)
      .update(subject.normalize('NFKC').trim().toLowerCase(), 'utf8')
      .digest('hex');
    const key = `${this.keyPrefix}:${policy.namespace}:${digest}`;

    try {
      const counter = await this.store.increment(key, policy.windowSeconds);
      return {
        allowed: counter.count <= policy.limit,
        limit: policy.limit,
        remaining: Math.max(0, policy.limit - counter.count),
        retryAfterSeconds: Math.max(1, Math.ceil(counter.resetAfterMilliseconds / 1_000)),
      };
    } catch (error) {
      this.options.onStoreError?.(error);
      throw new ApiError(
        503,
        'RATE_LIMIT_UNAVAILABLE',
        'Request protection is temporarily unavailable. Try again shortly.',
      );
    }
  }
}
