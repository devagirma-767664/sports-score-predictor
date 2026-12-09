import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { ApiError } from './api-error.js';

/** Baseline browser protections for JSON APIs and the public asset mount. */
export function setSecurityHeaders(_request: Request, response: Response, next: NextFunction): void {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  response.setHeader('Content-Security-Policy', "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  if (env.NODE_ENV === 'production') {
    response.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

/**
 * Staff sessions use HttpOnly cookies. SameSite=Strict is the primary CSRF
 * control; this origin gate adds defence in depth for same-site subdomains.
 * Non-browser automation has no Origin header and remains supported.
 */
export function requireTrustedBrowserOrigin(request: Request, _response: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    next();
    return;
  }
  const origin = request.get('origin');
  if (origin && origin !== env.CORS_ORIGIN) {
    next(new ApiError(403, 'UNTRUSTED_ORIGIN', 'This request origin is not allowed.'));
    return;
  }
  next();
}
