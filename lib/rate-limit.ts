import type { IncomingMessage } from 'node:http';
import { getPool } from './db.js';

const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_LOGIN_ATTEMPTS = 5;

const API_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_API_REQUESTS = 120;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Extracts client IP safely.
 * Prefers Vercel's platform-set `x-vercel-forwarded-for` or `x-real-ip` over arbitrary `x-forwarded-for`.
 */
export function getClientIp(req: IncomingMessage): string {
  const vercelFwd = req.headers['x-vercel-forwarded-for'];
  if (typeof vercelFwd === 'string' && vercelFwd.trim()) {
    return vercelFwd.split(',')[0].trim();
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress ?? 'unknown';
}

/**
 * Checks whether a login key (`login:<ip>:<email>`) is currently rate-limited.
 */
export async function checkLoginRateLimit(
  ip: string,
  email: string
): Promise<RateLimitResult> {
  const key = `login:${ip}:${email.trim().toLowerCase()}`;
  const pool = getPool();
  const now = new Date();

  const { rows } = await pool.query<{
    count: number;
    window_start: Date;
    locked_until: Date | null;
  }>(
    `SELECT count, window_start, locked_until FROM rate_limits WHERE key = $1`,
    [key]
  );

  if (rows.length === 0) {
    return { allowed: true, remaining: MAX_LOGIN_ATTEMPTS, retryAfterSeconds: 0 };
  }

  const row = rows[0];
  if (row.locked_until && new Date(row.locked_until) > now) {
    const retryAfterSeconds = Math.ceil(
      (new Date(row.locked_until).getTime() - now.getTime()) / 1000
    );
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  const elapsed = now.getTime() - new Date(row.window_start).getTime();
  if (elapsed > LOGIN_WINDOW_MS) {
    await pool.query(`DELETE FROM rate_limits WHERE key = $1`, [key]);
    return { allowed: true, remaining: MAX_LOGIN_ATTEMPTS, retryAfterSeconds: 0 };
  }

  const remaining = Math.max(0, MAX_LOGIN_ATTEMPTS - row.count);
  return {
    allowed: row.count < MAX_LOGIN_ATTEMPTS,
    remaining,
    retryAfterSeconds:
      row.count >= MAX_LOGIN_ATTEMPTS
        ? Math.ceil((LOGIN_WINDOW_MS - elapsed) / 1000)
        : 0,
  };
}

/**
 * Increments failed login attempt count and locks for 15 minutes after 5 failures.
 */
export async function recordFailedLoginAttempt(
  ip: string,
  email: string
): Promise<RateLimitResult> {
  const key = `login:${ip}:${email.trim().toLowerCase()}`;
  const pool = getPool();
  const now = new Date();
  const lockUntil = new Date(now.getTime() + LOGIN_WINDOW_MS);

  const { rows } = await pool.query<{
    count: number;
    window_start: Date;
    locked_until: Date | null;
  }>(
    `INSERT INTO rate_limits (key, count, window_start, locked_until)
     VALUES ($1, 1, $2::timestamptz, NULL::timestamptz)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE
         WHEN rate_limits.window_start < ($2::timestamptz - interval '15 minutes') THEN 1
         ELSE rate_limits.count + 1
       END,
       window_start = CASE
         WHEN rate_limits.window_start < ($2::timestamptz - interval '15 minutes') THEN $2::timestamptz
         ELSE rate_limits.window_start
       END,
       locked_until = CASE
         WHEN (
           CASE
             WHEN rate_limits.window_start < ($2::timestamptz - interval '15 minutes') THEN 1
             ELSE rate_limits.count + 1
           END
         ) >= $3::integer THEN $4::timestamptz
         ELSE NULL::timestamptz
       END
     RETURNING count, window_start, locked_until`,
    [key, now, MAX_LOGIN_ATTEMPTS, lockUntil]
  );

  const row = rows[0];
  const remaining = Math.max(0, MAX_LOGIN_ATTEMPTS - row.count);
  const allowed = row.count < MAX_LOGIN_ATTEMPTS;
  return {
    allowed,
    remaining,
    retryAfterSeconds: allowed ? 0 : Math.ceil(LOGIN_WINDOW_MS / 1000),
  };
}

/**
 * Clears failed login rate-limit counter on successful authentication.
 */
export async function resetLoginRateLimit(
  ip: string,
  email: string
): Promise<void> {
  const key = `login:${ip}:${email.trim().toLowerCase()}`;
  const pool = getPool();
  await pool.query(`DELETE FROM rate_limits WHERE key = $1`, [key]);
}

/**
 * General sliding-window API rate limiter for sensitive endpoints.
 */
export async function checkApiRateLimit(
  identifier: string,
  maxRequests = MAX_API_REQUESTS
): Promise<RateLimitResult> {
  const key = `api:${identifier}`;
  const pool = getPool();
  const now = new Date();

  const { rows } = await pool.query<{ count: number; window_start: Date }>(
    `INSERT INTO rate_limits (key, count, window_start, locked_until)
     VALUES ($1, 1, $2::timestamptz, NULL::timestamptz)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE
         WHEN rate_limits.window_start < ($2::timestamptz - interval '1 minute') THEN 1
         ELSE rate_limits.count + 1
       END,
       window_start = CASE
         WHEN rate_limits.window_start < ($2::timestamptz - interval '1 minute') THEN $2::timestamptz
         ELSE rate_limits.window_start
       END
     RETURNING count, window_start`,
    [key, now]
  );

  const row = rows[0];
  const allowed = row.count <= maxRequests;
  const elapsed = now.getTime() - new Date(row.window_start).getTime();
  return {
    allowed,
    remaining: Math.max(0, maxRequests - row.count),
    retryAfterSeconds: allowed
      ? 0
      : Math.max(1, Math.ceil((API_WINDOW_MS - elapsed) / 1000)),
  };
}
