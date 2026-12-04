import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  KeyRound,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { authClient } from '../lib/auth-client';
import type {
  AuthUser,
  FamilyMember,
  ImportRowInput,
  RecordStatus,
  RecordType,
} from '../types';

interface SettingsModalProps {
  user: AuthUser;
  members: FamilyMember[];
  onClose: () => void;
  onImported: () => void;
  onUserUpdated: () => void;
}

const VALID_TYPES = new Set<RecordType>([
  'Illness',
  'Consultation',
  'Lab Result',
  'Vaccination',
  'Medication',
]);

const VALID_STATUSES = new Set<RecordStatus>(['Active', 'Resolved', 'Ongoing']);

const TARGET_FIELDS = [
  'condition_or_title',
  'record_type',
  'consultation_date',
  'follow_up_date',
  'doctor_name',
  'clinic_or_hospital',
  'symptoms',
  'diagnosis_and_notes',
  'medications',
  'status',
] as const;

type TargetField = (typeof TARGET_FIELDS)[number];

function parseCsv(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return { headers: [], rows: [] };

  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitCsvLine(lines[0]);
  const rows = lines.slice(1).map((line) => {
    const vals = splitCsvLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    return obj;
  });

  return { headers, rows };
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  user,
  members,
  onClose,
  onImported,
  onUserUpdated,
}) => {
  const [tab, setTab] = useState<'import' | 'security'>('import');

  // Importer state
  const [memberId, setMemberId] = useState(members[0]?.id ?? '');
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<Record<TargetField, string>>({
    condition_or_title: '',
    record_type: '',
    consultation_date: '',
    follow_up_date: '',
    doctor_name: '',
    clinic_or_hospital: '',
    symptoms: '',
    diagnosis_and_notes: '',
    medications: '',
    status: '',
  });
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<{
    imported: number;
    skippedDuplicates: number;
    invalidCount: number;
  } | null>(null);

  // 2FA state
  const [twoFactorPassword, setTwoFactorPassword] = useState('');
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState('');
  const [secError, setSecError] = useState<string | null>(null);
  const [secMessage, setSecMessage] = useState<string | null>(null);
  const [secLoading, setSecLoading] = useState(false);

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    setImportResult(null);

    try {
      const text = await file.text();
      let headers: string[] = [];
      let rows: Record<string, string>[] = [];

      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(text);
        if (!Array.isArray(parsed) || parsed.length === 0) {
          throw new Error('JSON file must contain a non-empty array of records.');
        }
        headers = Object.keys(parsed[0]);
        rows = parsed.map((item) => {
          const r: Record<string, string> = {};
          for (const k of headers) {
            r[k] = item[k] != null ? String(item[k]) : '';
          }
          return r;
        });
      } else {
        const csv = parseCsv(text);
        if (csv.rows.length === 0) {
          throw new Error('CSV file must contain a header row and at least one data row.');
        }
        headers = csv.headers;
        rows = csv.rows;
      }

      setRawHeaders(headers);
      setRawRows(rows);

      // Auto-map matching column names
      const nextMap = { ...mapping };
      for (const field of TARGET_FIELDS) {
        const match = headers.find(
          (h) => h.toLowerCase().replace(/\s+/g, '_') === field
        );
        nextMap[field] = match ?? '';
      }
      setMapping(nextMap);
    } catch (err) {
      setImportError((err as Error).message || 'Failed to parse import file.');
    }
  };

  const evaluateRows = () => {
    const valid: ImportRowInput[] = [];
    const invalid: { rowNum: number; reason: string }[] = [];

    rawRows.forEach((raw, idx) => {
      const getVal = (f: TargetField) =>
        mapping[f] ? (raw[mapping[f]] ?? '').trim() : '';

      const title = getVal('condition_or_title');
      const rType = getVal('record_type') as RecordType;
      const cDate = getVal('consultation_date');
      const fDate = getVal('follow_up_date');
      const statusVal = (getVal('status') || 'Active') as RecordStatus;

      if (!title) {
        invalid.push({ rowNum: idx + 1, reason: 'Missing condition_or_title' });
        return;
      }
      if (!VALID_TYPES.has(rType)) {
        invalid.push({
          rowNum: idx + 1,
          reason: `Invalid record_type "${rType || 'empty'}"`,
        });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cDate) || Number.isNaN(Date.parse(cDate))) {
        invalid.push({
          rowNum: idx + 1,
          reason: `Invalid consultation_date "${cDate || 'empty'}" (expected YYYY-MM-DD)`,
        });
        return;
      }
      if (fDate && (!/^\d{4}-\d{2}-\d{2}$/.test(fDate) || Number.isNaN(Date.parse(fDate)))) {
        invalid.push({
          rowNum: idx + 1,
          reason: `Invalid follow_up_date "${fDate}"`,
        });
        return;
      }
      if (!VALID_STATUSES.has(statusVal)) {
        invalid.push({ rowNum: idx + 1, reason: `Invalid status "${statusVal}"` });
        return;
      }

      valid.push({
        condition_or_title: title,
        record_type: rType,
        consultation_date: cDate,
        follow_up_date: fDate || null,
        doctor_name: getVal('doctor_name') || null,
        clinic_or_hospital: getVal('clinic_or_hospital') || null,
        symptoms: getVal('symptoms') || null,
        diagnosis_and_notes: getVal('diagnosis_and_notes') || null,
        medications: getVal('medications') || null,
        status: statusVal,
      });
    });

    return { valid, invalid };
  };

  const { valid: validRows, invalid: invalidRows } =
    rawRows.length > 0 ? evaluateRows() : { valid: [], invalid: [] };

  const handleImportSubmit = async () => {
    if (!memberId || validRows.length === 0) return;
    setImportError(null);
    setImporting(true);

    try {
      const res = await api.importRecords(memberId, validRows);
      setImportResult({
        imported: res.imported,
        skippedDuplicates: res.skippedDuplicates,
        invalidCount: invalidRows.length,
      });
      onImported();
    } catch (err) {
      setImportError((err as Error).message || 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleEnableTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecError(null);
    setSecMessage(null);
    setSecLoading(true);

    try {
      const res = await authClient.twoFactor.enable({
        password: twoFactorPassword,
      });
      if (res.error) {
        setSecError(res.error.message || 'Unable to enable 2FA.');
      } else if (res.data && 'totpURI' in res.data && res.data.totpURI) {
        setTotpUri(res.data.totpURI);
      }
    } catch {
      setSecError('Failed to start 2FA setup.');
    } finally {
      setSecLoading(false);
    }
  };

  const handleVerifyTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecError(null);
    setSecLoading(true);

    try {
      const res = await authClient.twoFactor.verifyTotp({
        code: totpVerifyCode.trim(),
      });
      if (res.error) {
        setSecError(res.error.message || 'Invalid TOTP code.');
      } else {
        setTotpUri(null);
        setTwoFactorPassword('');
        setTotpVerifyCode('');
        setSecMessage('Two-factor authentication is now enabled.');
        onUserUpdated();
      }
    } catch {
      setSecError('Verification failed.');
    } finally {
      setSecLoading(false);
    }
  };

  const handleDisableTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecError(null);
    setSecLoading(true);

    try {
      const res = await authClient.twoFactor.disable({
        password: twoFactorPassword,
      });
      if (res.error) {
        setSecError(res.error.message || 'Unable to disable 2FA.');
      } else {
        setTwoFactorPassword('');
        setSecMessage('Two-factor authentication has been disabled.');
        onUserUpdated();
      }
    } catch {
      setSecError('Failed to disable 2FA.');
    } finally {
      setSecLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Settings &amp; Data Import
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex border-b border-slate-200 dark:border-slate-800 px-5 gap-4">
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`py-3 text-sm font-medium border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'import'
                ? 'border-sky-600 text-sky-600 dark:text-sky-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            CSV / JSON Importer
          </button>
          <button
            type="button"
            onClick={() => setTab('security')}
            className={`py-3 text-sm font-medium border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'security'
                ? 'border-sky-600 text-sky-600 dark:text-sky-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            2FA Security
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {tab === 'import' ? (
            <>
              {importError && (
                <div className="flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{importError}</span>
                </div>
              )}

              {importResult && (
                <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3 py-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Imported {importResult.imported} records (
                    {importResult.skippedDuplicates} duplicates skipped,{' '}
                    {importResult.invalidCount} invalid rows excluded).
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Destination Family Member
                  </label>
                  <select
                    value={memberId}
                    onChange={(e) => setMemberId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Select CSV or JSON File
                  </label>
                  <label className="flex items-center justify-center gap-2 w-full rounded-xl border border-dashed border-sky-400 dark:border-sky-600 px-3 py-2 text-sm text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    Choose .csv or .json
                    <input
                      type="file"
                      accept=".csv,.json,text/csv,application/json"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>

              {rawHeaders.length > 0 && (
                <>
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Column Mapping
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {TARGET_FIELDS.map((field) => (
                        <div key={field} className="flex items-center gap-2">
                          <span className="text-xs font-mono text-slate-600 dark:text-slate-400 w-40 shrink-0">
                            {field}
                          </span>
                          <select
                            value={mapping[field]}
                            onChange={(e) =>
                              setMapping((prev) => ({
                                ...prev,
                                [field]: e.target.value,
                              }))
                            }
                            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                          >
                            <option value="">-- Ignore --</option>
                            {rawHeaders.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Preview: {validRows.length} valid, {invalidRows.length} invalid
                      </span>
                    </div>

                    {invalidRows.length > 0 && (
                      <div className="text-xs text-rose-600 dark:text-rose-400 max-h-24 overflow-y-auto space-y-0.5">
                        {invalidRows.slice(0, 10).map((err) => (
                          <div key={err.rowNum}>
                            Row {err.rowNum}: {err.reason}
                          </div>
                        ))}
                      </div>
                    )}

                    {validRows.length > 0 && (
                      <div className="overflow-x-auto max-h-40">
                        <table className="w-full text-xs text-left">
                          <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                            <tr>
                              <th className="py-1 pr-3">Title</th>
                              <th className="py-1 pr-3">Type</th>
                              <th className="py-1 pr-3">Date</th>
                              <th className="py-1">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {validRows.slice(0, 5).map((r, i) => (
                              <tr key={i}>
                                <td className="py-1 pr-3 font-medium">
                                  {r.condition_or_title}
                                </td>
                                <td className="py-1 pr-3">{r.record_type}</td>
                                <td className="py-1 pr-3">{r.consultation_date}</td>
                                <td className="py-1">{r.status}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={importing || validRows.length === 0 || !memberId}
                      onClick={handleImportSubmit}
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
                    >
                      {importing
                        ? 'Encrypting & Importing…'
                        : `Import ${validRows.length} Valid Records`}
                    </button>
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Two-Factor Authentication (TOTP)
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Status:{' '}
                    <strong
                      className={
                        user.twoFactorEnabled
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }
                    >
                      {user.twoFactorEnabled ? 'Enabled' : 'Not enabled'}
                    </strong>
                  </p>
                </div>
                <KeyRound className="w-5 h-5 text-sky-500" />
              </div>

              {secError && (
                <div className="text-sm text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-2">
                  {secError}
                </div>
              )}
              {secMessage && (
                <div className="text-sm text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3 py-2">
                  {secMessage}
                </div>
              )}

              {!user.twoFactorEnabled && !totpUri && (
                <form onSubmit={handleEnableTwoFactor} className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Confirm Password to Enable 2FA
                    </label>
                    <input
                      type="password"
                      required
                      value={twoFactorPassword}
                      onChange={(e) => setTwoFactorPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={secLoading}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium cursor-pointer"
                  >
                    {secLoading ? 'Generating…' : 'Set Up Authenticator App'}
                  </button>
                </form>
              )}

              {totpUri && (
                <form onSubmit={handleVerifyTwoFactor} className="space-y-3">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3 text-xs break-all">
                    <p className="font-semibold mb-1">
                      Add this TOTP URI to your authenticator app:
                    </p>
                    <code>{totpUri}</code>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Enter 6-digit Code to Confirm
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={totpVerifyCode}
                      onChange={(e) =>
                        setTotpVerifyCode(e.target.value.replace(/\D/g, ''))
                      }
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tracking-widest"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={secLoading || totpVerifyCode.length !== 6}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium cursor-pointer"
                  >
                    Verify &amp; Activate 2FA
                  </button>
                </form>
              )}

              {user.twoFactorEnabled && (
                <form onSubmit={handleDisableTwoFactor} className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Confirm Password to Disable 2FA
                    </label>
                    <input
                      type="password"
                      required
                      value={twoFactorPassword}
                      onChange={(e) => setTwoFactorPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={secLoading}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium cursor-pointer"
                  >
                    Disable Two-Factor Auth
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
