import assert from 'node:assert/strict';
import test from 'node:test';
import type { StaffAccount } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import type {
  CreateSessionInput,
  RotateSessionInput,
  StaffAuthRepository,
} from './auth.repository.js';
import { StaffAuthService } from './auth.service.js';
import type { AuthenticatedSession, StaffUserRecord } from './auth.types.js';
import { hashPassword } from './password.js';
import { hashSessionToken } from './session-tokens.js';

const now = new Date('2026-10-15T10:00:00.000Z');
const staff: StaffAccount = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'admin@example.com',
  displayName: 'Admin User',
  role: 'admin',
};

class FakeAuthRepository implements StaffAuthRepository {
  user: StaffUserRecord | null = null;
  createdSession: CreateSessionInput | null = null;
  accessSession: AuthenticatedSession | null = null;
  rotatedSession: AuthenticatedSession | null = null;
  receivedEmail: string | null = null;
  receivedAccessHash: string | null = null;
  receivedRefreshHash: string | null = null;

  async findStaffByEmail(email: string): Promise<StaffUserRecord | null> {
    this.receivedEmail = email;
    return this.user;
  }

  async createSession(input: CreateSessionInput): Promise<string> {
    this.createdSession = input;
    return '22222222-2222-4222-8222-222222222222';
  }

  async findSessionByAccessTokenHash(tokenHash: string): Promise<AuthenticatedSession | null> {
    this.receivedAccessHash = tokenHash;
    return this.accessSession;
  }

  async rotateSession(
    currentRefreshTokenHash: string,
    _replacement: RotateSessionInput,
  ): Promise<AuthenticatedSession | null> {
    this.receivedRefreshHash = currentRefreshTokenHash;
    return this.rotatedSession;
  }

  async revokeSessionsByTokenHashes(
    accessTokenHash: string | null,
    refreshTokenHash: string | null,
  ): Promise<void> {
    this.receivedAccessHash = accessTokenHash;
    this.receivedRefreshHash = refreshTokenHash;
  }
}

function createService(repository: StaffAuthRepository): StaffAuthService {
  return new StaffAuthService(repository, {
    accessTtlSeconds: 900,
    refreshTtlSeconds: 604_800,
    now: () => now,
  });
}

test('logs in an active staff user and stores only token hashes', async () => {
  const repository = new FakeAuthRepository();
  repository.user = {
    ...staff,
    status: 'active',
    passwordHash: await hashPassword('correct-password'),
  };

  const result = await createService(repository).login({
    email: '  ADMIN@EXAMPLE.COM ',
    password: 'correct-password',
    userAgent: ' test browser ',
  });

  assert.equal(repository.receivedEmail, 'admin@example.com');
  assert.equal(result.staff.email, 'admin@example.com');
  assert.equal(repository.createdSession?.userAgent, 'test browser');
  assert.equal(repository.createdSession?.tokens.accessTokenHash, hashSessionToken(result.tokens.accessToken));
  assert.notEqual(repository.createdSession?.tokens.accessTokenHash, result.tokens.accessToken);
});

test('uses one generic credential error for a wrong password or suspended staff user', async () => {
  const repository = new FakeAuthRepository();
  repository.user = {
    ...staff,
    status: 'suspended',
    passwordHash: await hashPassword('correct-password'),
  };

  await assert.rejects(
    () => createService(repository).login({
      email: staff.email,
      password: 'correct-password',
      userAgent: null,
    }),
    (error: unknown) => error instanceof ApiError && error.code === 'INVALID_CREDENTIALS',
  );
});

test('rotates a refresh token and rejects an expired or unknown session', async () => {
  const repository = new FakeAuthRepository();
  repository.rotatedSession = { sessionId: 'session-1', staff };
  const service = createService(repository);

  const result = await service.refresh('refresh-token', null);
  assert.equal(repository.receivedRefreshHash, hashSessionToken('refresh-token'));
  assert.equal(result.staff.role, 'admin');

  repository.rotatedSession = null;
  await assert.rejects(
    () => service.refresh('expired-token', null),
    (error: unknown) => error instanceof ApiError && error.code === 'INVALID_SESSION',
  );
});

test('authenticates and revokes sessions using hashed cookie values', async () => {
  const repository = new FakeAuthRepository();
  repository.accessSession = { sessionId: 'session-1', staff };
  const service = createService(repository);

  const authenticated = await service.authenticateAccessToken('access-token');
  assert.equal(authenticated.staff.id, staff.id);
  assert.equal(repository.receivedAccessHash, hashSessionToken('access-token'));

  await service.logout('access-token', 'refresh-token');
  assert.equal(repository.receivedAccessHash, hashSessionToken('access-token'));
  assert.equal(repository.receivedRefreshHash, hashSessionToken('refresh-token'));
});
