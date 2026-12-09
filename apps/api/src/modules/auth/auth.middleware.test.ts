import assert from 'node:assert/strict';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../../middleware/api-error.js';
import { requireStaffRole } from './auth.middleware.js';

function requestWithRole(role: 'moderator' | 'admin'): Request {
  return {
    staffAuth: {
      sessionId: 'session-1',
      staff: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'staff@example.com',
        displayName: 'Staff User',
        role,
      },
    },
  } as Request;
}

test('allows an administrator through admin-only middleware', () => {
  let receivedError: unknown;
  const next: NextFunction = (error?: unknown) => { receivedError = error; };

  requireStaffRole('admin')(requestWithRole('admin'), {} as Response, next);
  assert.equal(receivedError, undefined);
});

test('returns a stable forbidden error for an insufficient staff role', () => {
  let receivedError: unknown;
  const next: NextFunction = (error?: unknown) => { receivedError = error; };

  requireStaffRole('admin')(requestWithRole('moderator'), {} as Response, next);

  assert.ok(receivedError instanceof ApiError);
  assert.equal(receivedError.status, 403);
  assert.equal(receivedError.code, 'INSUFFICIENT_ROLE');
});
