import type { StaffRole, StaffStatus } from '@kickoff/shared';
import { z } from 'zod';
import { inTransaction } from '../../db/pool.js';
import { hashPassword } from './password.js';

export const bootstrapAdminInputSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(10).max(200),
  displayName: z.string().trim().min(2).max(80).default('All Sport Administrator'),
  role: z.enum(['moderator', 'admin']).default('admin'),
}).strict();

export interface BootstrapAdminInput {
  email: string;
  password: string;
  displayName: string;
  role: StaffRole;
}

export interface BootstrapAdminResult {
  id: string;
  role: StaffRole;
  status: StaffStatus;
  created: boolean;
}

export async function bootstrapAdmin(input: BootstrapAdminInput): Promise<BootstrapAdminResult> {
  const normalized = bootstrapAdminInputSchema.parse(input);
  const normalizedEmail = normalized.email.toLowerCase();
  const passwordHash = await hashPassword(normalized.password);

  return inTransaction(async (client) => {
    const existing = await client.query<{ id: string }>(
      'SELECT id FROM staff_users WHERE LOWER(email) = $1 LIMIT 1 FOR UPDATE',
      [normalizedEmail],
    );
    const created = !existing.rows[0];
    const result = await client.query<{
      id: string;
      role: StaffRole;
      status: StaffStatus;
    }>(
      `INSERT INTO staff_users (email, display_name, password_hash, role, status)
       VALUES ($1, $2, $3, $4, 'active')
       ON CONFLICT ((LOWER(email))) DO UPDATE
         SET email = EXCLUDED.email,
             display_name = EXCLUDED.display_name,
             password_hash = EXCLUDED.password_hash,
             role = EXCLUDED.role,
             status = 'active'
       RETURNING id, role, status`,
      [normalizedEmail, normalized.displayName, passwordHash, normalized.role],
    );
    const admin = result.rows[0];
    if (!admin) throw new Error('The administrator account could not be saved.');

    await client.query('DELETE FROM staff_sessions WHERE staff_user_id = $1', [admin.id]);
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, after_state)
       VALUES ($1, $2, 'staff_user', $1, $3::jsonb)`,
      [
        admin.id,
        created ? 'staff.bootstrap_created' : 'staff.bootstrap_updated',
        JSON.stringify({ role: admin.role, status: admin.status }),
      ],
    );

    return { ...admin, created };
  });
}
