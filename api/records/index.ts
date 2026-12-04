import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, sendError, sendJson } from '../../lib/auth-middleware.js';
import { getPool } from '../../lib/db.js';
import { decryptField, encryptField } from '../../lib/crypto.js';
import { createRecordSchema, recordsQuerySchema } from '../../lib/validation.js';
import { logAuditEvent } from '../../lib/audit.js';

interface RecordRow {
  id: string;
  family_id: string;
  member_id: string;
  member_name: string;
  member_avatar_color: string;
  condition_or_title: string;
  record_type: string;
  consultation_date: string;
  follow_up_date: string | null;
  doctor_name: string | null;
  clinic_or_hospital: string | null;
  symptoms_encrypted: string | null;
  diagnosis_notes_encrypted: string | null;
  medications_encrypted: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

interface AttachmentRow {
  id: string;
  record_id: string;
  resource_type: string;
  format: string | null;
  caption: string | null;
  uploaded_at: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const ctx = await requireAuth(req, res, ['GET', 'POST']);
  if (!ctx) return;

  const pool = getPool();

  if (req.method === 'GET') {
    const parsedQuery = recordsQuerySchema.safeParse({
      member_id: Array.isArray(req.query.member_id)
        ? req.query.member_id[0]
        : req.query.member_id,
      record_type: Array.isArray(req.query.record_type)
        ? req.query.record_type[0]
        : req.query.record_type,
      status: Array.isArray(req.query.status)
        ? req.query.status[0]
        : req.query.status,
      q: Array.isArray(req.query.q) ? req.query.q[0] : req.query.q,
    });

    if (!parsedQuery.success) {
      return sendError(
        res,
        400,
        parsedQuery.error.issues[0]?.message ?? 'Invalid query parameters'
      );
    }

    const { member_id, record_type, status, q } = parsedQuery.data;

    try {
      const conditions: string[] = ['hr.family_id = $1'];
      const params: unknown[] = [ctx.familyId];
      let idx = 2;

      if (member_id) {
        conditions.push(`hr.member_id = $${idx++}`);
        params.push(member_id);
      }
      if (record_type) {
        conditions.push(`hr.record_type = $${idx++}`);
        params.push(record_type);
      }
      if (status) {
        conditions.push(`hr.status = $${idx++}`);
        params.push(status);
      }

      const { rows } = await pool.query<RecordRow>(
        `SELECT hr.id, hr.family_id, hr.member_id,
                fm.name AS member_name, fm.avatar_color AS member_avatar_color,
                hr.condition_or_title, hr.record_type,
                TO_CHAR(hr.consultation_date, 'YYYY-MM-DD') AS consultation_date,
                TO_CHAR(hr.follow_up_date, 'YYYY-MM-DD') AS follow_up_date,
                hr.doctor_name, hr.clinic_or_hospital,
                hr.symptoms_encrypted, hr.diagnosis_notes_encrypted, hr.medications_encrypted,
                hr.status, hr.created_at, hr.updated_at
         FROM health_records hr
         JOIN family_members fm ON fm.id = hr.member_id AND fm.family_id = hr.family_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY hr.consultation_date DESC, hr.created_at DESC`,
        params
      );

      const recordIds = rows.map((r) => r.id);
      const attachmentMap = new Map<string, AttachmentRow[]>();

      if (recordIds.length > 0) {
        const attRes = await pool.query<AttachmentRow>(
          `SELECT id, record_id, resource_type, format, caption, uploaded_at
           FROM record_attachments
           WHERE family_id = $1 AND record_id = ANY($2::uuid[]) AND deletion_status = 'active'
           ORDER BY uploaded_at ASC`,
          [ctx.familyId, recordIds]
        );
        for (const att of attRes.rows) {
          const list = attachmentMap.get(att.record_id) ?? [];
          list.push(att);
          attachmentMap.set(att.record_id, list);
        }
      }

      const searchLower = q?.toLowerCase();

      const decrypted = rows
        .map((r) => {
          const symptoms = decryptField(r.symptoms_encrypted);
          const diagnosis_and_notes = decryptField(r.diagnosis_notes_encrypted);
          const medications = decryptField(r.medications_encrypted);

          return {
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
            symptoms,
            diagnosis_and_notes,
            medications,
            status: r.status,
            attachments: attachmentMap.get(r.id) ?? [],
            created_at: r.created_at,
            updated_at: r.updated_at,
          };
        })
        .filter((r) => {
          if (!searchLower) return true;
          const haystack = [
            r.condition_or_title,
            r.record_type,
            r.member_name,
            r.doctor_name,
            r.clinic_or_hospital,
            r.symptoms,
            r.diagnosis_and_notes,
            r.medications,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return haystack.includes(searchLower);
        });

      return sendJson(res, 200, { records: decrypted });
    } catch (err) {
      console.error('[api/records] GET error:', (err as Error).message);
      return sendError(res, 500, 'Failed to load medical records');
    }
  }

  // POST /api/records
  const parsed = createRecordSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      parsed.error.issues[0]?.message ?? 'Invalid health record payload'
    );
  }

  const d = parsed.data;

  try {
    // Verify member belongs to this authorized family
    const memberCheck = await pool.query<{ name: string; avatar_color: string }>(
      `SELECT name, avatar_color FROM family_members WHERE id = $1 AND family_id = $2`,
      [d.member_id, ctx.familyId]
    );
    if (memberCheck.rows.length === 0) {
      return sendError(res, 403, 'Target family member is not authorized');
    }

    const symptomsEnc = encryptField(d.symptoms);
    const diagnosisEnc = encryptField(d.diagnosis_and_notes);
    const medicationsEnc = encryptField(d.medications);

    const { rows } = await pool.query<RecordRow>(
      `INSERT INTO health_records (
         family_id, member_id, condition_or_title, record_type,
         consultation_date, follow_up_date, doctor_name, clinic_or_hospital,
         symptoms_encrypted, diagnosis_notes_encrypted, medications_encrypted, status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING id, family_id, member_id, condition_or_title, record_type,
                 TO_CHAR(consultation_date, 'YYYY-MM-DD') AS consultation_date,
                 TO_CHAR(follow_up_date, 'YYYY-MM-DD') AS follow_up_date,
                 doctor_name, clinic_or_hospital, status, created_at, updated_at`,
      [
        ctx.familyId,
        d.member_id,
        d.condition_or_title,
        d.record_type,
        d.consultation_date,
        d.follow_up_date,
        d.doctor_name,
        d.clinic_or_hospital,
        symptomsEnc,
        diagnosisEnc,
        medicationsEnc,
        d.status,
      ]
    );

    const inserted = rows[0];

    await logAuditEvent({
      familyId: ctx.familyId,
      userEmail: ctx.userEmail,
      action: 'CREATE_RECORD',
      targetId: inserted.id,
      ipAddress: ctx.ipAddress,
    });

    return sendJson(res, 201, {
      record: {
        id: inserted.id,
        member_id: inserted.member_id,
        member_name: memberCheck.rows[0].name,
        member_avatar_color: memberCheck.rows[0].avatar_color,
        condition_or_title: inserted.condition_or_title,
        record_type: inserted.record_type,
        consultation_date: inserted.consultation_date,
        follow_up_date: inserted.follow_up_date,
        doctor_name: inserted.doctor_name,
        clinic_or_hospital: inserted.clinic_or_hospital,
        symptoms: d.symptoms,
        diagnosis_and_notes: d.diagnosis_and_notes,
        medications: d.medications,
        status: inserted.status,
        attachments: [],
        created_at: inserted.created_at,
        updated_at: inserted.updated_at,
      },
    });
  } catch (err) {
    console.error('[api/records] POST error:', (err as Error).message);
    return sendError(res, 500, 'Failed to create medical record');
  }
}
