import { Pool, type PoolClient } from 'pg';
import { requireDatabaseUrl } from '../config/env.js';

let pool: Pool | undefined;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: requireDatabaseUrl(),
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });

    // PostgreSQL can restart independently of the API (for example during a
    // local restart or a managed-database failover). `pg` emits errors from
    // idle connections on the pool itself; without this listener Node treats
    // one broken idle connection as an unhandled error and terminates the API.
    // The pool discards that connection and opens a fresh one on the next
    // request, so logging it is enough to keep the API available.
    pool.on('error', (error) => {
      console.error('PostgreSQL pool connection was reset; it will reconnect on the next request.', {
        code: (error as Error & { code?: string }).code,
        message: error.message,
      });
    });
  }

  return pool;
}

export async function inTransaction<T>(operation: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

