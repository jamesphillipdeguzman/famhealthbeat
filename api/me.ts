import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, sendJson } from '../lib/auth-middleware.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const ctx = await requireAuth(req, res, ['GET']);
  if (!ctx) return;

  return sendJson(res, 200, {
    user: {
      id: ctx.userId,
      email: ctx.userEmail,
      name: ctx.userName,
      twoFactorEnabled: ctx.twoFactorEnabled,
    },
    family: {
      id: ctx.familyId,
      name: ctx.familyName,
    },
  });
}
