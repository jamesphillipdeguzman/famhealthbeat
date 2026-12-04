import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, sendError, sendJson } from '../../lib/auth-middleware.js';
import { getPool } from '../../lib/db.js';
import { cloudinarySignSchema } from '../../lib/validation.js';
import { createSignedUploadParams } from '../../lib/cloudinary.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const ctx = await requireAuth(req, res, ['POST']);
  if (!ctx) return;

  const parsed = cloudinarySignSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      parsed.error.issues[0]?.message ?? 'Invalid upload signature request'
    );
  }

  const { record_id } = parsed.data;
  const pool = getPool();

  try {
    const recordCheck = await pool.query(
      `SELECT id FROM health_records WHERE id = $1 AND family_id = $2`,
      [record_id, ctx.familyId]
    );
    if (recordCheck.rows.length === 0) {
      return sendError(res, 403, 'Target medical record is not authorized');
    }

    const signed = createSignedUploadParams();
    return sendJson(res, 200, signed);
  } catch (err) {
    console.error('[api/cloudinary/sign] error:', (err as Error).message);
    return sendError(res, 500, 'Failed to generate upload authorization');
  }
}
