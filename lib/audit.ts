import { getPool } from './db.js';

export type AuditAction =
  | 'LOGIN'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'VIEW_RECORD'
  | 'CREATE_RECORD'
  | 'UPDATE_RECORD'
  | 'DELETE_RECORD'
  | 'CREATE_MEMBER'
  | 'UPDATE_MEMBER'
  | 'DELETE_MEMBER'
  | 'UPLOAD_ATTACHMENT'
  | 'DELETE_ATTACHMENT'
  | 'GENERATE_SIGNED_IMAGE'
  | 'IMPORT_RECORDS';

export interface AuditEntry {
  familyId?: string | null;
  userEmail?: string | null;
  action: AuditAction;
  targetId?: string | null;
  ipAddress?: string | null;
}

/**
 * Records a security or application audit event in PostgreSQL.
 * Never logs passwords, tokens, encryption keys, or decrypted medical notes.
 */
export async function logAuditEvent(entry: AuditEntry): Promise<void> {
  try {
    const pool = getPool();
    await pool.query(
      `INSERT INTO audit_logs (family_id, user_email, action, target_id, ip_address)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        entry.familyId ?? null,
        entry.userEmail ? entry.userEmail.trim().toLowerCase() : null,
        entry.action,
        entry.targetId ?? null,
        entry.ipAddress ?? null,
      ]
    );
  } catch (err) {
    // Audit logging must not crash a completed operation, but should log a safe server warning
    console.error('[audit] Failed to persist audit log:', (err as Error).message);
  }
}
