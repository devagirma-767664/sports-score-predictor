import type { StaffAccount, StaffRole, StaffStatus } from '@kickoff/shared';
import type { QueryResultRow } from 'pg';
import { getPool } from '../../db/pool.js';
import type { AuthenticatedSession, SessionTokens, StaffUserRecord } from './auth.types.js';

interface StaffUserRow extends QueryResultRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  role: StaffRole;
  status: StaffStatus;
}

interface AuthenticatedSessionRow extends QueryResultRow {
  session_id: string;
  staff_user_id: string;
  email: string;
  display_name: string;
  role: StaffRole;
}

export interface CreateSessionInput {
  staffUserId: string;
  tokens: SessionTokens;
  userAgent: string | null;
}

export interface RotateSessionInput {
  tokens: SessionTokens;
  userAgent: string | null;
}

export interface StaffAuthRepository {
  findStaffByEmail(email: string): Promise<StaffUserRecord | null>;
  createSession(input: CreateSessionInput): Promise<string>;
  findSessionByAccessTokenHash(tokenHash: string, now: Date): Promise<AuthenticatedSession | null>;
  rotateSession(
    currentRefreshTokenHash: string,
    replacement: RotateSessionInput,
    now: Date,
  ): Promise<AuthenticatedSession | null>;
  revokeSessionsByTokenHashes(
    accessTokenHash: string | null,
    refreshTokenHash: string | null,
    now: Date,
  ): Promise<void>;
}

function mapStaff(row: StaffUserRow): StaffUserRecord {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    passwordHash: row.password_hash,
    role: row.role,
    status: row.status,
  };
}

function mapAuthenticatedSession(row: AuthenticatedSessionRow): AuthenticatedSession {
  const staff: StaffAccount = {
    id: row.staff_user_id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
  };

  return { sessionId: row.session_id, staff };
}

export class PostgresStaffAuthRepository implements StaffAuthRepository {
  async findStaffByEmail(email: string): Promise<StaffUserRecord | null> {
    const result = await getPool().query<StaffUserRow>(
      `SELECT id, email, display_name, password_hash, role, status
       FROM staff_users
       WHERE LOWER(email) = $1
       LIMIT 1`,
      [email],
    );

    return result.rows[0] ? mapStaff(result.rows[0]) : null;
  }

  async createSession(input: CreateSessionInput): Promise<string> {
    const result = await getPool().query<{ id: string }>(
      `INSERT INTO staff_sessions (
         staff_user_id,
         access_token_hash,
         refresh_token_hash,
         access_expires_at,
         refresh_expires_at,
         user_agent
       ) VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        input.staffUserId,
        input.tokens.accessTokenHash,
        input.tokens.refreshTokenHash,
        input.tokens.accessExpiresAt,
        input.tokens.refreshExpiresAt,
        input.userAgent,
      ],
    );

    const sessionId = result.rows[0]?.id;
    if (!sessionId) throw new Error('The staff session could not be created.');
    return sessionId;
  }

  async findSessionByAccessTokenHash(tokenHash: string, now: Date): Promise<AuthenticatedSession | null> {
    const result = await getPool().query<AuthenticatedSessionRow>(
      `SELECT
         session.id AS session_id,
         staff.id AS staff_user_id,
         staff.email,
         staff.display_name,
         staff.role
       FROM staff_sessions session
       JOIN staff_users staff ON staff.id = session.staff_user_id
       WHERE session.access_token_hash = $1
         AND session.revoked_at IS NULL
         AND session.access_expires_at > $2
         AND session.refresh_expires_at > $2
         AND staff.status = 'active'
       LIMIT 1`,
      [tokenHash, now],
    );

    return result.rows[0] ? mapAuthenticatedSession(result.rows[0]) : null;
  }

  async rotateSession(
    currentRefreshTokenHash: string,
    replacement: RotateSessionInput,
    now: Date,
  ): Promise<AuthenticatedSession | null> {
    const result = await getPool().query<AuthenticatedSessionRow>(
      `WITH rotated AS (
         UPDATE staff_sessions session
         SET access_token_hash = $2,
             refresh_token_hash = $3,
             access_expires_at = $4,
             refresh_expires_at = $5,
             user_agent = $6,
             rotated_at = $7
         WHERE session.refresh_token_hash = $1
           AND session.revoked_at IS NULL
           AND session.refresh_expires_at > $7
           AND EXISTS (
             SELECT 1
             FROM staff_users active_staff
             WHERE active_staff.id = session.staff_user_id
               AND active_staff.status = 'active'
           )
         RETURNING session.id, session.staff_user_id
       )
       SELECT
         rotated.id AS session_id,
         staff.id AS staff_user_id,
         staff.email,
         staff.display_name,
         staff.role
       FROM rotated
       JOIN staff_users staff ON staff.id = rotated.staff_user_id`,
      [
        currentRefreshTokenHash,
        replacement.tokens.accessTokenHash,
        replacement.tokens.refreshTokenHash,
        replacement.tokens.accessExpiresAt,
        replacement.tokens.refreshExpiresAt,
        replacement.userAgent,
        now,
      ],
    );

    return result.rows[0] ? mapAuthenticatedSession(result.rows[0]) : null;
  }

  async revokeSessionsByTokenHashes(
    accessTokenHash: string | null,
    refreshTokenHash: string | null,
    now: Date,
  ): Promise<void> {
    if (!accessTokenHash && !refreshTokenHash) return;

    await getPool().query(
      `UPDATE staff_sessions
       SET revoked_at = COALESCE(revoked_at, $3)
       WHERE ($1::text IS NOT NULL AND access_token_hash = $1)
          OR ($2::text IS NOT NULL AND refresh_token_hash = $2)`,
      [accessTokenHash, refreshTokenHash, now],
    );
  }
}
