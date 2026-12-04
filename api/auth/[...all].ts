import type { VercelRequest, VercelResponse } from '@vercel/node';
import { auth } from '../../lib/auth.js';
import { isEmailAllowlisted, normalizeEmail } from '../../lib/allowlist.js';
import { logAuditEvent } from '../../lib/audit.js';
import {
  checkLoginRateLimit,
  getClientIp,
  recordFailedLoginAttempt,
  resetLoginRateLimit,
} from '../../lib/rate-limit.js';

function extractEmailFromBody(req: VercelRequest): string | null {
  if (req.body && typeof req.body === 'object' && 'email' in req.body) {
    const raw = (req.body as { email?: unknown }).email;
    if (typeof raw === 'string' && raw.trim()) {
      return normalizeEmail(raw);
    }
  }
  return null;
}

function toWebRequest(req: VercelRequest): Request {
  const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || 'famhealthbeat.vercel.app';
  const rawPath = (req.headers['x-invoke-path'] as string) || req.url || '/api/auth';
  const fullUrl = rawPath.startsWith('http') ? rawPath : `${proto}://${host}${rawPath}`;

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) {
      value.forEach((v) => headers.append(key, v));
    } else if (typeof value === 'string') {
      headers.set(key, value);
    }
  }

  const method = (req.method || 'GET').toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';
  const body =
    hasBody && req.body !== undefined
      ? typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body)
      : undefined;

  return new Request(fullUrl, { method, headers, body });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

  try {
    const webReq = toWebRequest(req);
    const url = webReq.url;
    const method = webReq.method;
    const ipAddress = getClientIp(req);

    if (method === 'POST' && url.includes('/api/auth/sign-in/email')) {
      const email = extractEmailFromBody(req) ?? 'unknown';
      const rate = await checkLoginRateLimit(ipAddress, email);

      if (!rate.allowed) {
        res.setHeader('Retry-After', String(rate.retryAfterSeconds));
        await logAuditEvent({ userEmail: email, action: 'LOGIN_FAILED', targetId: 'rate_limit', ipAddress });
        const msg = 'Too many failed login attempts. Please wait 15 minutes before trying again.';
        return res.status(429).json({ error: msg, message: msg });
      }

      if (!isEmailAllowlisted(email)) {
        try {
          await recordFailedLoginAttempt(ipAddress, email);
        } catch (rateErr) {
          console.error('[api/auth] Rate-limit write failed:', rateErr instanceof Error ? rateErr.message : rateErr);
        }
        await logAuditEvent({ userEmail: email, action: 'LOGIN_FAILED', targetId: 'not_allowlisted', ipAddress });
        const msg = 'This email address is not authorized for FamHealthBeat.';
        return res.status(403).json({ error: msg, message: msg });
      }
    }

    if (method === 'POST' && url.includes('/api/auth/sign-up/email')) {
      const email = extractEmailFromBody(req);
      if (!email || !isEmailAllowlisted(email)) {
        await logAuditEvent({ userEmail: email, action: 'LOGIN_FAILED', targetId: 'signup_rejected', ipAddress });
        const msg = 'Registration is restricted to authorized family members.';
        return res.status(403).json({ error: msg, message: msg });
      }
    }

    if (method === 'POST' && url.includes('/api/auth/sign-out')) {
      void logAuditEvent({ action: 'LOGOUT', ipAddress });
    }

    const webRes = await auth.handler(webReq);

    if (method === 'POST' && url.includes('/api/auth/sign-in/email')) {
      const email = extractEmailFromBody(req) ?? 'unknown';
      if (webRes.ok) {
        try {
          await resetLoginRateLimit(ipAddress, email);
        } catch (rateErr) {
          console.error('[api/auth] Rate-limit reset failed:', rateErr instanceof Error ? rateErr.message : rateErr);
        }
        await logAuditEvent({ userEmail: email, action: 'LOGIN', ipAddress });
      } else {
        try {
          await recordFailedLoginAttempt(ipAddress, email);
        } catch (rateErr) {
          console.error('[api/auth] Rate-limit write failed:', rateErr instanceof Error ? rateErr.message : rateErr);
        }
        await logAuditEvent({ userEmail: email, action: 'LOGIN_FAILED', targetId: `status_${webRes.status}`, ipAddress });
      }
    }

    res.status(webRes.status);
    const setCookies =
      typeof (webRes.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
        ? (webRes.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
        : [];

    webRes.headers.forEach((value, key) => {
      if (key.toLowerCase() !== 'set-cookie') {
        res.setHeader(key, value);
      }
    });
    if (setCookies.length > 0) {
      res.setHeader('Set-Cookie', setCookies);
    }

    const text = await webRes.text();
    return res.send(text);
  } catch (err) {
    console.error('[api/auth] Unhandled error:', {
      message: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
      raw: err instanceof Error ? undefined : err,
    });
    return res.status(500).json({ error: 'Authentication service error' });
  }
}