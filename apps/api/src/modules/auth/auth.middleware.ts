import type { RequestHandler } from 'express';
import type { StaffRole } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import { ACCESS_COOKIE_NAME, readCookie } from './auth.cookies.js';
import type { StaffAuthServicePort } from './auth.service.js';

export function createRequireStaff(service: StaffAuthServicePort): RequestHandler {
  return async (request, _response, next) => {
    try {
      request.staffAuth = await service.authenticateAccessToken(readCookie(request, ACCESS_COOKIE_NAME));
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireStaffRole(...allowedRoles: StaffRole[]): RequestHandler {
  const allowed = new Set(allowedRoles);

  return (request, _response, next) => {
    if (!request.staffAuth) {
      next(new ApiError(401, 'AUTH_REQUIRED', 'A staff session is required.'));
      return;
    }
    if (!allowed.has(request.staffAuth.staff.role)) {
      next(new ApiError(403, 'INSUFFICIENT_ROLE', 'This staff account cannot perform that action.'));
      return;
    }
    next();
  };
}
