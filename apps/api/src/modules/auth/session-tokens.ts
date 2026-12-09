import { createHash, randomBytes } from 'node:crypto';
import type { SessionTokens } from './auth.types.js';

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function issueSessionTokens(
  now: Date,
  accessTtlSeconds: number,
  refreshTtlSeconds: number,
): SessionTokens {
  const accessToken = randomBytes(32).toString('base64url');
  const refreshToken = randomBytes(32).toString('base64url');

  return {
    accessToken,
    accessTokenHash: hashSessionToken(accessToken),
    accessExpiresAt: new Date(now.getTime() + accessTtlSeconds * 1_000),
    refreshToken,
    refreshTokenHash: hashSessionToken(refreshToken),
    refreshExpiresAt: new Date(now.getTime() + refreshTtlSeconds * 1_000),
  };
}
