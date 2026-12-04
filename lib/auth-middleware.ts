import type { VercelRequest, VercelResponse } from '@vercel/node';
import { fromNodeHeaders } from 'better-auth/node';
import { auth } from './auth.js';
import { getPool } from './db.js';
import { isEmailAllowlisted, normalizeEmail } from './allowlist.js';
import { checkApiRateLimit, getClientIp } from './rate-limit.js';

export interface AuthenticatedContext {
  userId: string;
  userEmail: string;
  userName: string;
  familyId: string;
  familyName: string;
  ipAddress: string;
  twoFactorEnabled: boolean;
}

export function sendJson(
  res: VercelResponse,
  status: number,
  payload: unknown
): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.status(status).json(payload);
}

export function sendError(
  res: VercelResponse,
  status: number,
  message: string
): void {
  sendJson(res, status, { error: message });
}

/**
 * Resolves or provisions the family workspace for an allowlisted user.
 * In a single-family deployment, all allowlisted emails share the primary family workspace;
 * additional families can be created/assigned in `family_users` without breaking isolation.
 */
async function resolveAuthorizedFamily(
  userEmail: string
): Promise<{ familyId: string; familyName: string } | null> {
  const pool = getPool();
  const normalized = normalizeEmail(userEmail);

  const existing = await pool.query<{ family_id: string; name: string }>(
    `SELECT fu.family_id, f.name
     FROM family_users fu
     JOIN families f ON f.id = fu.family_id
     WHERE LOWER(fu.user_email) = $1
     ORDER BY fu.created_at ASC
     LIMIT 1`,
    [normalized]
  );

  if (existing.rows.length > 0) {
    return {
      familyId: existing.rows[0].family_id,
      familyName: existing.rows[0].name,
    };
  }

  // Bootstrap: if no family exists yet for this allowlisted email, attach to the first family or create one.
  const anyFamily = await pool.query<{ id: string; name: string }>(
    `SELECT id, name FROM families ORDER BY created_at ASC LIMIT 1`
  );

  let familyId: string;
  let familyName: string;

  if (anyFamily.rows.length > 0) {
    familyId = anyFamily.rows[0].id;
    familyName = anyFamily.rows[0].name;
  } else {
    const created = await pool.query<{ id: string; name: string }>(
      `INSERT INTO families (name) VALUES ('Family Health Workspace') RETURNING id, name`
    );
    familyId = created.rows[0].id;
    familyName = created.rows[0].name;
  }

  await pool.query(
    `INSERT INTO family_users (family_id, user_email, role)
     VALUES ($1, $2, 'member')
     ON CONFLICT (family_id, user_email) DO NOTHING`,
    [familyId, normalized]
  );

  return { familyId, familyName };
}

/**
 * Reusable zero-trust authentication & family-authorization middleware.
 * Validates HTTP method, Better Auth session, email allowlist, rate limit, and family workspace.
 */
export async function requireAuth(
  req: VercelRequest,
  res: VercelResponse,
  allowedMethods: string[]
): Promise<AuthenticatedContext | null> {
  const method = (req.method || 'GET').toUpperCase();
  if (!allowedMethods.includes(method)) {
    res.setHeader('Allow', allowedMethods.join(', '));
    sendError(res, 405, `Method ${method} not allowed`);
    return null;
  }

  const ipAddress = getClientIp(req);

  try {
    const sessionData = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!sessionData || !sessionData.session || !sessionData.user) {
      sendError(res, 401, 'Authentication required');
      return null;
    }

    const userEmail = normalizeEmail(sessionData.user.email);
    if (!isEmailAllowlisted(userEmail)) {
      sendError(res, 403, 'Account is not authorized for this family workspace');
      return null;
    }

    const rate = await checkApiRateLimit(`${ipAddress}:${userEmail}`);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      sendError(res, 429, 'Too many requests. Please try again shortly.');
      return null;
    }

    const family = await resolveAuthorizedFamily(userEmail);
    if (!family) {
      sendError(res, 403, 'No authorized family workspace found');
      return null;
    }

    return {
      userId: sessionData.user.id,
      userEmail,
      userName: sessionData.user.name,
      familyId: family.familyId,
      familyName: family.familyName,
      ipAddress,
      twoFactorEnabled: Boolean(
        (sessionData.user as { twoFactorEnabled?: boolean }).twoFactorEnabled
      ),
    };
  } catch (err) {
    console.error('[auth-middleware] Session verification error:', {
      message: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
    });
    sendError(res, 401, 'Invalid or expired session');
    return null;
  }
}
