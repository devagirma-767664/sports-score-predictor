import type { Request, Response } from 'express';
import { env } from '../../config/env.js';
import type { SessionTokens } from './auth.types.js';

export const ACCESS_COOKIE_NAME = 'kickoff_staff_access';
export const REFRESH_COOKIE_NAME = 'kickoff_staff_refresh';

const baseCookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
};

export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.cookie;
  if (!header) return undefined;

  for (const cookie of header.split(';')) {
    const separator = cookie.indexOf('=');
    if (separator < 0) continue;

    const key = cookie.slice(0, separator).trim();
    if (key !== name) continue;

    try {
      return decodeURIComponent(cookie.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }

  return undefined;
}

export function setAuthCookies(response: Response, tokens: SessionTokens): void {
  response.cookie(ACCESS_COOKIE_NAME, tokens.accessToken, {
    ...baseCookieOptions,
    path: '/api/v1',
    expires: tokens.accessExpiresAt,
  });
  response.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
    ...baseCookieOptions,
    path: '/api/v1/auth',
    expires: tokens.refreshExpiresAt,
  });
}

export function clearAuthCookies(response: Response): void {
  response.clearCookie(ACCESS_COOKIE_NAME, { ...baseCookieOptions, path: '/api/v1' });
  response.clearCookie(REFRESH_COOKIE_NAME, { ...baseCookieOptions, path: '/api/v1/auth' });
}
