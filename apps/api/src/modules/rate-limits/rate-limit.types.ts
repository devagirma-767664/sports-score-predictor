export interface RateLimitPolicy {
  namespace: string;
  limit: number;
  windowSeconds: number;
}

export interface RateLimitCounter {
  count: number;
  resetAfterMilliseconds: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimitStore {
  increment(key: string, windowSeconds: number): Promise<RateLimitCounter>;
}

export interface RateLimitServicePort {
  consume(policy: RateLimitPolicy, subject: string): Promise<RateLimitDecision>;
}
