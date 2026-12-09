import type { Request, Response } from 'express';
import { ApiError } from '../../middleware/api-error.js';
import type { RateLimitPolicy, RateLimitServicePort } from './rate-limit.types.js';

export interface EnforceRateLimitInput {
  limiter: RateLimitServicePort | null;
  policy: RateLimitPolicy;
  subject: string;
  response: Response;
  errorCode: string;
  errorMessage: string;
}

export async function enforceRateLimit(input: EnforceRateLimitInput): Promise<void> {
  if (!input.limiter) return;

  const decision = await input.limiter.consume(input.policy, input.subject);
  input.response.set('RateLimit-Limit', String(decision.limit));
  input.response.set('RateLimit-Remaining', String(decision.remaining));
  input.response.set('RateLimit-Reset', String(decision.retryAfterSeconds));

  if (!decision.allowed) {
    input.response.set('Retry-After', String(decision.retryAfterSeconds));
    throw new ApiError(429, input.errorCode, input.errorMessage);
  }
}

export function getClientAddress(request: Request): string {
  return request.ip || request.socket.remoteAddress || 'unknown-client';
}
