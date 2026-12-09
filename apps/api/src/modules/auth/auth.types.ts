import type { StaffAccount, StaffStatus } from '@kickoff/shared';

export interface StaffUserRecord extends StaffAccount {
  passwordHash: string;
  status: StaffStatus;
}

export interface SessionTokens {
  accessToken: string;
  accessTokenHash: string;
  accessExpiresAt: Date;
  refreshToken: string;
  refreshTokenHash: string;
  refreshExpiresAt: Date;
}

export interface AuthenticatedSession {
  sessionId: string;
  staff: StaffAccount;
}

export interface AuthResult extends AuthenticatedSession {
  tokens: SessionTokens;
}

declare global {
  namespace Express {
    interface Request {
      staffAuth?: AuthenticatedSession;
    }
  }
}

export {};
