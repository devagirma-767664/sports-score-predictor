import type { RateLimitPolicy } from './rate-limit.types.js';

export const rateLimitPolicies = {
  staffLoginAddress: {
    namespace: 'staff-login-address',
    limit: 30,
    windowSeconds: 15 * 60,
  },
  staffLoginCredential: {
    namespace: 'staff-login-credential',
    limit: 8,
    windowSeconds: 15 * 60,
  },
  predictionAddress: {
    namespace: 'prediction-address-game',
    limit: 120,
    windowSeconds: 60 * 60,
  },
  predictionPhone: {
    namespace: 'prediction-phone-game',
    limit: 8,
    windowSeconds: 60 * 60,
  },
  sponsorEventAddress: {
    namespace: 'sponsor-event-address',
    limit: 1_200,
    windowSeconds: 60,
  },
  sponsorEventViewer: {
    namespace: 'sponsor-event-viewer',
    limit: 240,
    windowSeconds: 60,
  },
} as const satisfies Record<string, RateLimitPolicy>;
