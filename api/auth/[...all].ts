import type { VercelRequest, VercelResponse } from '@vercel/node';
import { toNodeHandler } from 'better-auth/node';
import { auth } from '../../lib/auth.js';
import { isEmailAllowlisted, normalizeEmail } from '../../lib/allowlist.js';
import { logAuditEvent } from '../../lib/audit.js';
import {
  checkLoginRateLimit,
  getClientIp,
  recordFailedLoginAttempt,
  resetLoginRateLimit,
} from '../../lib/rate-limit.js';

const betterAuthHandler = toNodeHandler(auth);

function extractEmailFromBody(req: VercelRequest): string | null {
  if (req.body && typeof req.body === 'object' && 'email' in req.body) {
    const raw = (req.body as { email?: unknown }).email;
    if (typeof raw === 'string' && raw.trim()) {
      return normalizeEmail(raw);
    }
  }
  return null;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const url = req.url || '';
  const method = (req.method || 'GET').toUpperCase();
  const ipAddress = getClientIp(req);

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

  // Enforce rate limiting & allowlist on email sign-in
  if (method === 'POST' && url.includes('/api/auth/sign-in/email')) {
    const email = extractEmailFromBody(req) ?? 'unknown';
    const rate = await checkLoginRateLimit(ipAddress, email);

    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      await logAuditEvent({
        userEmail: email,
        action: 'LOGIN_FAILED',
        targetId: 'rate_limit',
        ipAddress,
      });
      return res.status(429).json({
        error: 'Too many failed login attempts. Please wait 15 minutes before trying again.',
      });
    }

    if (!isEmailAllowlisted(email)) {
      await recordFailedLoginAttempt(ipAddress, email);
      await logAuditEvent({
        userEmail: email,
        action: 'LOGIN_FAILED',
        targetId: 'not_allowlisted',
        ipAddress,
      });
      return res.status(403).json({
        error: 'This email address is not authorized for FamHealthBeat.',
      });
    }

    // Intercept response status to track login success vs failure
    const originalEnd = res.end.bind(res);
    res.end = ((...args: Parameters<VercelResponse['end']>) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        void resetLoginRateLimit(ipAddress, email);
        void logAuditEvent({
          userEmail: email,
          action: 'LOGIN',
          ipAddress,
        });
      } else if (res.statusCode >= 400) {
        void recordFailedLoginAttempt(ipAddress, email);
        void logAuditEvent({
          userEmail: email,
          action: 'LOGIN_FAILED',
          targetId: `status_${res.statusCode}`,
          ipAddress,
        });
      }
      return originalEnd(...args);
    }) as VercelResponse['end'];
  }

  // Enforce allowlist on sign-up attempts
  if (method === 'POST' && url.includes('/api/auth/sign-up/email')) {
    const email = extractEmailFromBody(req);
    if (!email || !isEmailAllowlisted(email)) {
      await logAuditEvent({
        userEmail: email,
        action: 'LOGIN_FAILED',
        targetId: 'signup_rejected',
        ipAddress,
      });
      return res.status(403).json({
        error: 'Registration is restricted to authorized family members.',
      });
    }
  }

  // Audit sign-out
  if (method === 'POST' && url.includes('/api/auth/sign-out')) {
    void logAuditEvent({
      action: 'LOGOUT',
      ipAddress,
    });
  }

  return betterAuthHandler(req, res);
}
