import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, sendError, sendJson } from '../../lib/auth-middleware.js';
import { getPool } from '../../lib/db.js';
import { cloudinaryUrlSchema } from '../../lib/validation.js';
import { createExpiringImageUrl } from '../../lib/cloudinary.js';
import { logAuditEvent } from '../../lib/audit.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const ctx = await requireAuth(req, res, ['POST']);
  if (!ctx) return;

  const parsed = cloudinaryUrlSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      parsed.error.issues[0]?.message ?? 'Invalid attachment request'
    );
  }

  const { attachment_id } = parsed.data;
  const pool = getPool();

  try {
    const { rows } = await pool.query<{
      id: string;
      cloudinary_public_id: string;
      format: string | null;
    }>(
      `SELECT ra.id, ra.cloudinary_public_id, ra.format
       FROM record_attachments ra
       JOIN health_records hr ON hr.id = ra.record_id
       WHERE ra.id = $1
         AND ra.family_id = $2
         AND hr.family_id = $2
         AND ra.deletion_status = 'active'`,
      [attachment_id, ctx.familyId]
    );

    if (rows.length === 0) {
      return sendError(res, 404, 'Medical attachment not found');
    }

    const att = rows[0];
    const signed = createExpiringImageUrl(
      att.cloudinary_public_id,
      att.format ?? 'jpg'
    );

    await logAuditEvent({
      familyId: ctx.familyId,
      userEmail: ctx.userEmail,
      action: 'GENERATE_SIGNED_IMAGE',
      targetId: att.id,
      ipAddress: ctx.ipAddress,
    });

    return sendJson(res, 200, {
      url: signed.url,
      expiresAt: signed.expiresAt,
    });
  } catch (err) {
    console.error('[api/cloudinary/url] error:', (err as Error).message);
    return sendError(res, 500, 'Failed to generate signed medical image URL');
  }
}
