import type { StaffAccount } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import type { StaffAuthRepository } from './auth.repository.js';
import type { AuthenticatedSession, AuthResult } from './auth.types.js';
import { equalizeUnknownUserPasswordCheck, verifyPassword } from './password.js';
import { hashSessionToken, issueSessionTokens } from './session-tokens.js';

export interface LoginInput {
  email: string;
  password: string;
  userAgent: string | null;
}

export interface StaffAuthServicePort {
  login(input: LoginInput): Promise<AuthResult>;
  refresh(refreshToken: string | undefined, userAgent: string | null): Promise<AuthResult>;
  authenticateAccessToken(accessToken: string | undefined): Promise<AuthenticatedSession>;
  logout(accessToken: string | undefined, refreshToken: string | undefined): Promise<void>;
}

export interface StaffAuthServiceOptions {
  accessTtlSeconds: number;
  refreshTtlSeconds: number;
  now?: () => Date;
}

export class StaffAuthService implements StaffAuthServicePort {
  private readonly now: () => Date;

  constructor(
    private readonly repository: StaffAuthRepository,
    private readonly options: StaffAuthServiceOptions,
  ) {
    if (options.refreshTtlSeconds <= options.accessTtlSeconds) {
      throw new Error('The refresh-token lifetime must exceed the access-token lifetime.');
    }
    this.now = options.now ?? (() => new Date());
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const email = input.email.trim().toLowerCase();
    const user = await this.repository.findStaffByEmail(email);

    if (!user) {
      await equalizeUnknownUserPasswordCheck(input.password);
      throw invalidCredentials();
    }

    const passwordMatches = await verifyPassword(input.password, user.passwordHash);
    if (!passwordMatches || user.status !== 'active') throw invalidCredentials();

    const now = this.now();
    const tokens = issueSessionTokens(now, this.options.accessTtlSeconds, this.options.refreshTtlSeconds);
    const sessionId = await this.repository.createSession({
      staffUserId: user.id,
      tokens,
      userAgent: sanitizeUserAgent(input.userAgent),
    });

    return { sessionId, staff: toStaffAccount(user), tokens };
  }

  async refresh(refreshToken: string | undefined, userAgent: string | null): Promise<AuthResult> {
    if (!refreshToken) throw new ApiError(401, 'AUTH_REQUIRED', 'A staff session is required.');

    const now = this.now();
    const tokens = issueSessionTokens(now, this.options.accessTtlSeconds, this.options.refreshTtlSeconds);
    const session = await this.repository.rotateSession(
      hashSessionToken(refreshToken),
      { tokens, userAgent: sanitizeUserAgent(userAgent) },
      now,
    );

    if (!session) throw new ApiError(401, 'INVALID_SESSION', 'The staff session is invalid or expired.');
    return { ...session, tokens };
  }

  async authenticateAccessToken(accessToken: string | undefined): Promise<AuthenticatedSession> {
    if (!accessToken) throw new ApiError(401, 'AUTH_REQUIRED', 'A staff session is required.');

    const session = await this.repository.findSessionByAccessTokenHash(
      hashSessionToken(accessToken),
      this.now(),
    );
    if (!session) throw new ApiError(401, 'INVALID_SESSION', 'The staff session is invalid or expired.');
    return session;
  }

  async logout(accessToken: string | undefined, refreshToken: string | undefined): Promise<void> {
    await this.repository.revokeSessionsByTokenHashes(
      accessToken ? hashSessionToken(accessToken) : null,
      refreshToken ? hashSessionToken(refreshToken) : null,
      this.now(),
    );
  }
}

function invalidCredentials(): ApiError {
  return new ApiError(401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.');
}

function sanitizeUserAgent(userAgent: string | null): string | null {
  const normalized = userAgent?.trim();
  return normalized ? normalized.slice(0, 512) : null;
}

function toStaffAccount(user: {
  id: string;
  email: string;
  displayName: string;
  role: StaffAccount['role'];
}): StaffAccount {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
  };
}
