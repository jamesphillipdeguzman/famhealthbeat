import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, sendError, sendJson } from '../lib/auth-middleware.js';
import { getPool, withTransaction } from '../lib/db.js';
import { encryptField } from '../lib/crypto.js';
import { importPayloadSchema } from '../lib/validation.js';
import { logAuditEvent } from '../lib/audit.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const ctx = await requireAuth(req, res, ['POST']);
  if (!ctx) return;

  const parsed = importPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      parsed.error.issues[0]?.message ?? 'Invalid import payload'
    );
  }

  const { member_id, records } = parsed.data;
  const pool = getPool();

  try {
    const memberCheck = await pool.query(
      `SELECT id FROM family_members WHERE id = $1 AND family_id = $2`,
      [member_id, ctx.familyId]
    );
    if (memberCheck.rows.length === 0) {
      return sendError(res, 403, 'Destination family member is not authorized');
    }

    const result = await withTransaction(async (client) => {
      let imported = 0;
      let skippedDuplicates = 0;

      for (const row of records) {
        // Prevent duplicate imports by checking same member + title + consultation_date
        const dup = await client.query(
          `SELECT id FROM health_records
           WHERE family_id = $1 AND member_id = $2
             AND LOWER(condition_or_title) = LOWER($3)
             AND consultation_date = $4
           LIMIT 1`,
          [ctx.familyId, member_id, row.condition_or_title, row.consultation_date]
        );

        if (dup.rows.length > 0) {
          skippedDuplicates++;
          continue;
        }

        await client.query(
          `INSERT INTO health_records (
             family_id, member_id, condition_or_title, record_type,
             consultation_date, follow_up_date, doctor_name, clinic_or_hospital,
             symptoms_encrypted, diagnosis_notes_encrypted, medications_encrypted, status
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            ctx.familyId,
            member_id,
            row.condition_or_title,
            row.record_type,
            row.consultation_date,
            row.follow_up_date,
            row.doctor_name,
            row.clinic_or_hospital,
            encryptField(row.symptoms),
            encryptField(row.diagnosis_and_notes),
            encryptField(row.medications),
            row.status,
          ]
        );
        imported++;
      }

      return { imported, skippedDuplicates };
    });

    await logAuditEvent({
      familyId: ctx.familyId,
      userEmail: ctx.userEmail,
      action: 'IMPORT_RECORDS',
      targetId: member_id,
      ipAddress: ctx.ipAddress,
    });

    return sendJson(res, 200, {
      imported: result.imported,
      skippedDuplicates: result.skippedDuplicates,
      totalSubmitted: records.length,
    });
  } catch (err) {
    console.error('[api/import] POST error:', (err as Error).message);
    return sendError(res, 500, 'Failed to import medical records');
  }
}
