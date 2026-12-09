import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { env } from '../../config/env.js';

export const SPONSOR_VIEWER_COOKIE_NAME = 'kickoff_sponsor_viewer';
const oneYearInMilliseconds = 365 * 24 * 60 * 60 * 1_000;

export function readOrIssueSponsorViewer(request: Request, response: Response): string {
  const existing = readSponsorViewer(request);
  if (existing) return existing;

  const viewerToken = randomBytes(32).toString('base64url');
  response.cookie(SPONSOR_VIEWER_COOKIE_NAME, viewerToken, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/v1/games',
    maxAge: oneYearInMilliseconds,
  });
  return viewerToken;
}

export function readSponsorViewer(request: Request): string | null {
  const value = readCookie(request, SPONSOR_VIEWER_COOKIE_NAME);
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.cookie;
  if (!header) return undefined;

  for (const cookie of header.split(';')) {
    const separator = cookie.indexOf('=');
    if (separator < 0 || cookie.slice(0, separator).trim() !== name) continue;
    try {
      return decodeURIComponent(cookie.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}
