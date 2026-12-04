import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, sendError, sendJson } from '../../lib/auth-middleware.js';
import { getPool } from '../../lib/db.js';
import { decryptField, encryptField } from '../../lib/crypto.js';
import { updateRecordSchema, uuidSchema } from '../../lib/validation.js';
import { logAuditEvent } from '../../lib/audit.js';
import { deleteAuthenticatedAsset } from '../../lib/cloudinary.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const ctx = await requireAuth(req, res, ['GET', 'PUT', 'DELETE']);
  if (!ctx) return;

  const rawId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  const idParsed = uuidSchema.safeParse(rawId);
  if (!idParsed.success) {
    return sendError(res, 400, 'Invalid record ID');
  }
  const recordId = idParsed.data;
  const pool = getPool();

  if (req.method === 'GET') {
    try {
      const { rows } = await pool.query(
        `SELECT hr.id, hr.member_id,
                fm.name AS member_name, fm.avatar_color AS member_avatar_color,
                hr.condition_or_title, hr.record_type,
                TO_CHAR(hr.consultation_date, 'YYYY-MM-DD') AS consultation_date,
                TO_CHAR(hr.follow_up_date, 'YYYY-MM-DD') AS follow_up_date,
                hr.doctor_name, hr.clinic_or_hospital,
                hr.symptoms_encrypted, hr.diagnosis_notes_encrypted, hr.medications_encrypted,
                hr.status, hr.created_at, hr.updated_at
         FROM health_records hr
         JOIN family_members fm ON fm.id = hr.member_id AND fm.family_id = hr.family_id
         WHERE hr.id = $1 AND hr.family_id = $2`,
        [recordId, ctx.familyId]
      );

      if (rows.length === 0) {
        return sendError(res, 404, 'Medical record not found');
      }

      const r = rows[0];
      const attRes = await pool.query(
        `SELECT id, record_id, resource_type, format, caption, uploaded_at
         FROM record_attachments
         WHERE family_id = $1 AND record_id = $2 AND deletion_status = 'active'
         ORDER BY uploaded_at ASC`,
        [ctx.familyId, recordId]
      );

      await logAuditEvent({
        familyId: ctx.familyId,
        userEmail: ctx.userEmail,
        action: 'VIEW_RECORD',
        targetId: recordId,
        ipAddress: ctx.ipAddress,
      });

      return sendJson(res, 200, {
        record: {
          id: r.id,
          member_id: r.member_id,
          member_name: r.member_name,
          member_avatar_color: r.member_avatar_color,
          condition_or_title: r.condition_or_title,
          record_type: r.record_type,
          consultation_date: r.consultation_date,
          follow_up_date: r.follow_up_date,
          doctor_name: r.doctor_name,
          clinic_or_hospital: r.clinic_or_hospital,
          symptoms: decryptField(r.symptoms_encrypted),
          diagnosis_and_notes: decryptField(r.diagnosis_notes_encrypted),
          medications: decryptField(r.medications_encrypted),
          status: r.status,
          attachments: attRes.rows,
          created_at: r.created_at,
          updated_at: r.updated_at,
        },
      });
    } catch (err) {
      console.error('[api/records/[id]] GET error:', (err as Error).message);
      return sendError(res, 500, 'Failed to load medical record');
    }
  }

  if (req.method === 'PUT') {
    const parsed = updateRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(
        res,
        400,
        parsed.error.issues[0]?.message ?? 'Invalid record update payload'
      );
    }

    const d = parsed.data;
    try {
      const existing = await pool.query(
        `SELECT id FROM health_records WHERE id = $1 AND family_id = $2`,
        [recordId, ctx.familyId]
      );
      if (existing.rows.length === 0) {
        return sendError(res, 404, 'Medical record not found');
      }

      if (d.member_id !== undefined) {
        const memberCheck = await pool.query(
          `SELECT id FROM family_members WHERE id = $1 AND family_id = $2`,
          [d.member_id, ctx.familyId]
        );
        if (memberCheck.rows.length === 0) {
          return sendError(res, 403, 'Target family member is not authorized');
        }
      }

      const fields: string[] = [];
      const values: unknown[] = [];
      let idx = 1;

      const pushField = (col: string, val: unknown) => {
        fields.push(`${col} = $${idx++}`);
        values.push(val);
      };

      if (d.member_id !== undefined) pushField('member_id', d.member_id);
      if (d.condition_or_title !== undefined)
        pushField('condition_or_title', d.condition_or_title);
      if (d.record_type !== undefined) pushField('record_type', d.record_type);
      if (d.consultation_date !== undefined)
        pushField('consultation_date', d.consultation_date);
      if (d.follow_up_date !== undefined)
        pushField('follow_up_date', d.follow_up_date);
      if (d.doctor_name !== undefined) pushField('doctor_name', d.doctor_name);
      if (d.clinic_or_hospital !== undefined)
        pushField('clinic_or_hospital', d.clinic_or_hospital);
      if (d.symptoms !== undefined)
        pushField('symptoms_encrypted', encryptField(d.symptoms));
      if (d.diagnosis_and_notes !== undefined)
        pushField('diagnosis_notes_encrypted', encryptField(d.diagnosis_and_notes));
      if (d.medications !== undefined)
        pushField('medications_encrypted', encryptField(d.medications));
      if (d.status !== undefined) pushField('status', d.status);

      fields.push('updated_at = NOW()');
      values.push(recordId, ctx.familyId);

      const { rows } = await pool.query(
        `UPDATE health_records
         SET ${fields.join(', ')}
         WHERE id = $${idx++} AND family_id = $${idx}
         RETURNING id, member_id, condition_or_title, record_type,
                   TO_CHAR(consultation_date, 'YYYY-MM-DD') AS consultation_date,
                   TO_CHAR(follow_up_date, 'YYYY-MM-DD') AS follow_up_date,
                   doctor_name, clinic_or_hospital,
                   symptoms_encrypted, diagnosis_notes_encrypted, medications_encrypted,
                   status, created_at, updated_at`,
        values
      );

      const updated = rows[0];
      const memberRes = await pool.query<{ name: string; avatar_color: string }>(
        `SELECT name, avatar_color FROM family_members WHERE id = $1`,
        [updated.member_id]
      );
      const attRes = await pool.query(
        `SELECT id, record_id, resource_type, format, caption, uploaded_at
         FROM record_attachments
         WHERE family_id = $1 AND record_id = $2 AND deletion_status = 'active'
         ORDER BY uploaded_at ASC`,
        [ctx.familyId, recordId]
      );

      await logAuditEvent({
        familyId: ctx.familyId,
        userEmail: ctx.userEmail,
        action: 'UPDATE_RECORD',
        targetId: recordId,
        ipAddress: ctx.ipAddress,
      });

      return sendJson(res, 200, {
        record: {
          id: updated.id,
          member_id: updated.member_id,
          member_name: memberRes.rows[0]?.name ?? 'Member',
          member_avatar_color: memberRes.rows[0]?.avatar_color ?? '#0284c7',
          condition_or_title: updated.condition_or_title,
          record_type: updated.record_type,
          consultation_date: updated.consultation_date,
          follow_up_date: updated.follow_up_date,
          doctor_name: updated.doctor_name,
          clinic_or_hospital: updated.clinic_or_hospital,
          symptoms: decryptField(updated.symptoms_encrypted),
          diagnosis_and_notes: decryptField(updated.diagnosis_notes_encrypted),
          medications: decryptField(updated.medications_encrypted),
          status: updated.status,
          attachments: attRes.rows,
          created_at: updated.created_at,
          updated_at: updated.updated_at,
        },
      });
    } catch (err) {
      console.error('[api/records/[id]] PUT error:', (err as Error).message);
      return sendError(res, 500, 'Failed to update medical record');
    }
  }

  // DELETE /api/records/[id]
  try {
    const attachments = await pool.query<{
      cloudinary_public_id: string;
      resource_type: string;
    }>(
      `SELECT cloudinary_public_id, resource_type
       FROM record_attachments
       WHERE record_id = $1 AND family_id = $2`,
      [recordId, ctx.familyId]
    );

    const { rows } = await pool.query(
      `DELETE FROM health_records
       WHERE id = $1 AND family_id = $2
       RETURNING id`,
      [recordId, ctx.familyId]
    );

    if (rows.length === 0) {
      return sendError(res, 404, 'Medical record not found');
    }

    for (const att of attachments.rows) {
      try {
        await deleteAuthenticatedAsset(att.cloudinary_public_id, att.resource_type);
      } catch (cloudErr) {
        console.error(
          '[api/records/[id]] Cloudinary cleanup failed:',
          (cloudErr as Error).message
        );
      }
    }

    await logAuditEvent({
      familyId: ctx.familyId,
      userEmail: ctx.userEmail,
      action: 'DELETE_RECORD',
      targetId: recordId,
      ipAddress: ctx.ipAddress,
    });

    return sendJson(res, 200, { deleted: true, id: recordId });
  } catch (err) {
    console.error('[api/records/[id]] DELETE error:', (err as Error).message);
    return sendError(res, 500, 'Failed to delete medical record');
  }
}
