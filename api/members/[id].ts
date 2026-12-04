import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, sendError, sendJson } from '../../lib/auth-middleware.js';
import { getPool } from '../../lib/db.js';
import { updateMemberSchema, uuidSchema } from '../../lib/validation.js';
import { logAuditEvent } from '../../lib/audit.js';
import { deleteAuthenticatedAsset } from '../../lib/cloudinary.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const ctx = await requireAuth(req, res, ['GET', 'PUT', 'DELETE']);
  if (!ctx) return;

  const rawId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  const idParsed = uuidSchema.safeParse(rawId);
  if (!idParsed.success) {
    return sendError(res, 400, 'Invalid member ID');
  }
  const memberId = idParsed.data;
  const pool = getPool();

  if (req.method === 'GET') {
    try {
      const { rows } = await pool.query(
        `SELECT id, family_id, name, relationship,
                TO_CHAR(birth_date, 'YYYY-MM-DD') AS birth_date,
                blood_type, allergies, notes, avatar_color,
                created_at, updated_at
         FROM family_members
         WHERE id = $1 AND family_id = $2`,
        [memberId, ctx.familyId]
      );
      if (rows.length === 0) {
        return sendError(res, 404, 'Family member not found');
      }
      return sendJson(res, 200, { member: rows[0] });
    } catch (err) {
      console.error('[api/members/[id]] GET error:', (err as Error).message);
      return sendError(res, 500, 'Failed to load family member');
    }
  }

  if (req.method === 'PUT') {
    const parsed = updateMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(
        res,
        400,
        parsed.error.issues[0]?.message ?? 'Invalid member update payload'
      );
    }

    const d = parsed.data;
    try {
      const existing = await pool.query(
        `SELECT id FROM family_members WHERE id = $1 AND family_id = $2`,
        [memberId, ctx.familyId]
      );
      if (existing.rows.length === 0) {
        return sendError(res, 404, 'Family member not found');
      }

      const fields: string[] = [];
      const values: unknown[] = [];
      let idx = 1;

      const pushField = (col: string, val: unknown) => {
        fields.push(`${col} = $${idx++}`);
        values.push(val);
      };

      if (d.name !== undefined) pushField('name', d.name);
      if (d.relationship !== undefined) pushField('relationship', d.relationship);
      if (d.birth_date !== undefined) pushField('birth_date', d.birth_date);
      if (d.blood_type !== undefined) pushField('blood_type', d.blood_type);
      if (d.allergies !== undefined) pushField('allergies', d.allergies);
      if (d.notes !== undefined) pushField('notes', d.notes);
      if (d.avatar_color !== undefined) pushField('avatar_color', d.avatar_color);

      fields.push(`updated_at = NOW()`);
      values.push(memberId, ctx.familyId);

      const { rows } = await pool.query(
        `UPDATE family_members
         SET ${fields.join(', ')}
         WHERE id = $${idx++} AND family_id = $${idx}
         RETURNING id, family_id, name, relationship,
                   TO_CHAR(birth_date, 'YYYY-MM-DD') AS birth_date,
                   blood_type, allergies, notes, avatar_color,
                   created_at, updated_at`,
        values
      );

      await logAuditEvent({
        familyId: ctx.familyId,
        userEmail: ctx.userEmail,
        action: 'UPDATE_MEMBER',
        targetId: memberId,
        ipAddress: ctx.ipAddress,
      });

      return sendJson(res, 200, { member: rows[0] });
    } catch (err) {
      console.error('[api/members/[id]] PUT error:', (err as Error).message);
      return sendError(res, 500, 'Failed to update family member');
    }
  }

  // DELETE /api/members/[id]
  try {
    const attachments = await pool.query<{
      cloudinary_public_id: string;
      resource_type: string;
    }>(
      `SELECT ra.cloudinary_public_id, ra.resource_type
       FROM record_attachments ra
       JOIN health_records hr ON hr.id = ra.record_id
       WHERE hr.member_id = $1 AND hr.family_id = $2`,
      [memberId, ctx.familyId]
    );

    const { rows } = await pool.query(
      `DELETE FROM family_members
       WHERE id = $1 AND family_id = $2
       RETURNING id`,
      [memberId, ctx.familyId]
    );

    if (rows.length === 0) {
      return sendError(res, 404, 'Family member not found');
    }

    // Best-effort cleanup of Cloudinary private assets for deleted member records
    for (const att of attachments.rows) {
      try {
        await deleteAuthenticatedAsset(att.cloudinary_public_id, att.resource_type);
      } catch (cloudErr) {
        console.error(
          '[api/members/[id]] Cloudinary cleanup failed:',
          (cloudErr as Error).message
        );
      }
    }

    await logAuditEvent({
      familyId: ctx.familyId,
      userEmail: ctx.userEmail,
      action: 'DELETE_MEMBER',
      targetId: memberId,
      ipAddress: ctx.ipAddress,
    });

    return sendJson(res, 200, { deleted: true, id: memberId });
  } catch (err) {
    console.error('[api/members/[id]] DELETE error:', (err as Error).message);
    return sendError(res, 500, 'Failed to delete family member');
  }
}
