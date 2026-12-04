import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, sendError, sendJson } from '../../lib/auth-middleware.js';
import { getPool } from '../../lib/db.js';
import { cloudinaryDeleteSchema } from '../../lib/validation.js';
import { deleteAuthenticatedAsset } from '../../lib/cloudinary.js';
import { logAuditEvent } from '../../lib/audit.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const ctx = await requireAuth(req, res, ['DELETE']);
  if (!ctx) return;

  const parsed = cloudinaryDeleteSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      parsed.error.issues[0]?.message ?? 'Invalid attachment delete request'
    );
  }

  const { attachment_id } = parsed.data;
  const pool = getPool();

  try {
    const { rows } = await pool.query<{
      id: string;
      cloudinary_public_id: string;
      resource_type: string;
    }>(
      `SELECT ra.id, ra.cloudinary_public_id, ra.resource_type
       FROM record_attachments ra
       JOIN health_records hr ON hr.id = ra.record_id
       WHERE ra.id = $1 AND ra.family_id = $2 AND hr.family_id = $2`,
      [attachment_id, ctx.familyId]
    );

    if (rows.length === 0) {
      return sendError(res, 404, 'Medical attachment not found');
    }

    const att = rows[0];
    const deletion = await deleteAuthenticatedAsset(
      att.cloudinary_public_id,
      att.resource_type
    );

    if (!deletion.deleted) {
      await pool.query(
        `UPDATE record_attachments SET deletion_status = 'pending_cleanup' WHERE id = $1 AND family_id = $2`,
        [att.id, ctx.familyId]
      );
      return sendError(
        res,
        502,
        'Storage provider did not confirm deletion; attachment marked for cleanup'
      );
    }

    await pool.query(
      `DELETE FROM record_attachments WHERE id = $1 AND family_id = $2`,
      [att.id, ctx.familyId]
    );

    await logAuditEvent({
      familyId: ctx.familyId,
      userEmail: ctx.userEmail,
      action: 'DELETE_ATTACHMENT',
      targetId: att.id,
      ipAddress: ctx.ipAddress,
    });

    return sendJson(res, 200, { deleted: true, id: att.id });
  } catch (err) {
    console.error('[api/cloudinary/delete] error:', (err as Error).message);
    return sendError(res, 500, 'Failed to delete medical attachment');
  }
}
