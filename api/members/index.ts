import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, sendError, sendJson } from '../../lib/auth-middleware.js';
import { getPool } from '../../lib/db.js';
import { createMemberSchema } from '../../lib/validation.js';
import { logAuditEvent } from '../../lib/audit.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const ctx = await requireAuth(req, res, ['GET', 'POST']);
  if (!ctx) return;

  const pool = getPool();

  if (req.method === 'GET') {
    try {
      const { rows } = await pool.query(
        `SELECT id, family_id, name, relationship,
                TO_CHAR(birth_date, 'YYYY-MM-DD') AS birth_date,
                blood_type, allergies, notes, avatar_color,
                created_at, updated_at
         FROM family_members
         WHERE family_id = $1
         ORDER BY created_at ASC`,
        [ctx.familyId]
      );
      return sendJson(res, 200, { members: rows });
    } catch (err) {
      console.error('[api/members] GET error:', (err as Error).message);
      return sendError(res, 500, 'Failed to load family members');
    }
  }

  // POST /api/members
  const parsed = createMemberSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      parsed.error.issues[0]?.message ?? 'Invalid member payload'
    );
  }

  const data = parsed.data;
  try {
    const { rows } = await pool.query(
      `INSERT INTO family_members (
         family_id, name, relationship, birth_date, blood_type, allergies, notes, avatar_color
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, family_id, name, relationship,
                 TO_CHAR(birth_date, 'YYYY-MM-DD') AS birth_date,
                 blood_type, allergies, notes, avatar_color,
                 created_at, updated_at`,
      [
        ctx.familyId,
        data.name,
        data.relationship,
        data.birth_date,
        data.blood_type,
        data.allergies,
        data.notes,
        data.avatar_color,
      ]
    );

    const member = rows[0];
    await logAuditEvent({
      familyId: ctx.familyId,
      userEmail: ctx.userEmail,
      action: 'CREATE_MEMBER',
      targetId: member.id,
      ipAddress: ctx.ipAddress,
    });

    return sendJson(res, 201, { member });
  } catch (err) {
    console.error('[api/members] POST error:', (err as Error).message);
    return sendError(res, 500, 'Failed to create family member');
  }
}
