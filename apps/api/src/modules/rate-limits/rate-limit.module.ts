import { env } from '../../config/env.js';
import { MemoryRateLimitStore, RedisRateLimitStore } from './rate-limit.store.js';
import { RateLimitService } from './rate-limit.service.js';

const developmentKeySecret = 'development-only-rate-limit-key-secret-change-me';

if (env.NODE_ENV === 'production' && !env.REDIS_URL) {
  throw new Error('REDIS_URL is required for production rate limiting.');
}
if (env.NODE_ENV === 'production' && !env.RATE_LIMIT_KEY_SECRET) {
  throw new Error('RATE_LIMIT_KEY_SECRET is required for production rate limiting.');
}

const store = env.REDIS_URL
  ? new RedisRateLimitStore(env.REDIS_URL)
  : new MemoryRateLimitStore();

export const requestRateLimiter = new RateLimitService(store, {
  keySecret: env.RATE_LIMIT_KEY_SECRET ?? developmentKeySecret,
  onStoreError: (error) => console.error('Rate-limit store unavailable.', error),
});
