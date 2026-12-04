import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, sendError, sendJson } from '../../lib/auth-middleware.js';
import { getPool } from '../../lib/db.js';
import { cloudinaryConfirmSchema } from '../../lib/validation.js';
import { logAuditEvent } from '../../lib/audit.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const ctx = await requireAuth(req, res, ['POST']);
  if (!ctx) return;

  const parsed = cloudinaryConfirmSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      parsed.error.issues[0]?.message ?? 'Invalid attachment confirmation'
    );
  }

  const { record_id, cloudinary_public_id, format, caption } = parsed.data;
  const pool = getPool();

  try {
    const recordCheck = await pool.query(
      `SELECT id FROM health_records WHERE id = $1 AND family_id = $2`,
      [record_id, ctx.familyId]
    );
    if (recordCheck.rows.length === 0) {
      return sendError(res, 403, 'Target medical record is not authorized');
    }

    const { rows } = await pool.query(
      `INSERT INTO record_attachments (
         family_id, record_id, cloudinary_public_id, resource_type, format, caption
       )
       VALUES ($1, $2, $3, 'image', $4, $5)
       RETURNING id, record_id, resource_type, format, caption, uploaded_at`,
      [ctx.familyId, record_id, cloudinary_public_id, format ?? 'jpg', caption]
    );

    const attachment = rows[0];
    await logAuditEvent({
      familyId: ctx.familyId,
      userEmail: ctx.userEmail,
      action: 'UPLOAD_ATTACHMENT',
      targetId: attachment.id,
      ipAddress: ctx.ipAddress,
    });

    return sendJson(res, 201, { attachment });
  } catch (err) {
    console.error('[api/cloudinary/confirm] error:', (err as Error).message);
    return sendError(res, 500, 'Failed to register medical attachment');
  }
}
