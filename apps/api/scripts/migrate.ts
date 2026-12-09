import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { getPool } from '../src/db/pool.js';

const migrationsDirectory = path.resolve(process.cwd(), 'db', 'migrations');
const migrationNamePattern = /^\d{3}_[a-z0-9_]+\.sql$/;

async function migrate(): Promise<void> {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const appliedResult = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
    const applied = new Set(appliedResult.rows.map((row) => row.name));
    const migrations = (await readdir(migrationsDirectory))
      .filter((name) => migrationNamePattern.test(name))
      .sort();

    for (const migrationName of migrations) {
      if (applied.has(migrationName)) {
        continue;
      }

      const sql = await readFile(path.join(migrationsDirectory, migrationName), 'utf8');

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [migrationName]);
        await client.query('COMMIT');
        console.info(`Applied migration ${migrationName}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch((error: unknown) => {
  console.error('Migration failed.', error);
  process.exitCode = 1;
});

