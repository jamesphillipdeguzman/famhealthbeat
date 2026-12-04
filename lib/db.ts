import { Pool, neon } from '@neondatabase/serverless';

let cachedPool: Pool | null = null;

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL environment variable is not configured');
  }
  return url;
}

/**
 * Returns a shared Neon Pool instance (pg-compatible) for Better Auth and transactions.
 */
export function getPool(): Pool {
  if (!cachedPool) {
    cachedPool = new Pool({ connectionString: getDatabaseUrl() });
  }
  return cachedPool;
}

/**
 * Returns a parameterized Neon HTTP SQL tagged-template executor.
 */
export function getSql() {
  return neon(getDatabaseUrl());
}

/**
 * Executes a callback inside an explicit PostgreSQL transaction.
 */
export async function withTransaction<T>(
  fn: (client: { query: Pool['query'] }) => Promise<T>
): Promise<T> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
