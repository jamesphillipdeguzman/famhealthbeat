import { Pool } from 'pg';
import { neon } from '@neondatabase/serverless';

let cachedPool: Pool | null = null;

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL environment variable is not configured');
  }
  return url;
}

/**
 * Returns a shared pg.Pool instance for Better Auth and parameterized queries.
 * Uses native TCP/TLS via `pg`, avoiding WebSocket `ErrorEvent` crashes in Vercel Node.js functions.
 */
export function getPool(): Pool {
  if (!cachedPool) {
    const connectionString = getDatabaseUrl();
    const isLocal =
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1');

    cachedPool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    });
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
