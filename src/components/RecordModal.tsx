import React, { useState } from 'react';
import {
  AlertCircle,
  Camera,
  ImagePlus,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  processMedicalImage,
  uploadPrivateMedicalImage,
  type ProcessedImage,
} from '../lib/image-processor';
import type {
  FamilyMember,
  HealthRecord,
  RecordAttachment,
  RecordStatus,
  RecordType,
} from '../types';

interface RecordModalProps {
  members: FamilyMember[];
  defaultMemberId: string | 'all';
  record: HealthRecord | null;
  onClose: () => void;
  onSaved: () => void;
  onViewAttachment: (attachments: RecordAttachment[], index: number) => void;
}

interface PendingUpload {
  id: string;
  processed: ProcessedImage;
  caption: string;
  progress: number;
  error?: string;
}

const RECORD_TYPES: RecordType[] = [
  'Illness',
  'Consultation',
  'Lab Result',
  'Vaccination',
  'Medication',
];

const STATUSES: RecordStatus[] = ['Active', 'Ongoing', 'Resolved'];

export const RecordModal: React.FC<RecordModalProps> = ({
  members,
  defaultMemberId,
  record,
  onClose,
  onSaved,
  onViewAttachment,
}) => {
  const [memberId, setMemberId] = useState(
    record?.member_id ??
      (defaultMemberId !== 'all' ? defaultMemberId : members[0]?.id ?? '')
  );
  const [title, setTitle] = useState(record?.condition_or_title ?? '');
  const [recordType, setRecordType] = useState<RecordType>(
    record?.record_type ?? 'Consultation'
  );
  const [consultationDate, setConsultationDate] = useState(
    record?.consultation_date ?? new Date().toISOString().slice(0, 10)
  );
  const [followUpDate, setFollowUpDate] = useState(record?.follow_up_date ?? '');
  const [doctorName, setDoctorName] = useState(record?.doctor_name ?? '');
  const [clinic, setClinic] = useState(record?.clinic_or_hospital ?? '');
  const [symptoms, setSymptoms] = useState(record?.symptoms ?? '');
  const [diagnosis, setDiagnosis] = useState(record?.diagnosis_and_notes ?? '');
  const [medications, setMedications] = useState(record?.medications ?? '');
  const [status, setStatus] = useState<RecordStatus>(record?.status ?? 'Active');

  const [existingAttachments, setExistingAttachments] = useState<RecordAttachment[]>(
    record?.attachments ?? []
  );
  const [pendingUploads, setPendingUploads] = useState<PendingUpload[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);

    for (const file of Array.from(files)) {
      try {
        const processed = await processMedicalImage(file);
        setPendingUploads((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            processed,
            caption: '',
            progress: 0,
          },
        ]);
      } catch (err) {
        setError((err as Error).message);
      }
    }
  };

  const removePending = (id: string) => {
    setPendingUploads((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.processed.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleDeleteExistingAttachment = async (attId: string) => {
    setError(null);
    try {
      await api.deleteAttachment(attId);
      setExistingAttachments((prev) => prev.filter((a) => a.id !== attId));
    } catch (err) {
      setError((err as Error).message || 'Failed to delete attachment.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const payload = {
        member_id: memberId,
        condition_or_title: title.trim(),
        record_type: recordType,
        consultation_date: consultationDate,
        follow_up_date: followUpDate || null,
        doctor_name: doctorName.trim() || null,
        clinic_or_hospital: clinic.trim() || null,
        symptoms: symptoms.trim() || null,
        diagnosis_and_notes: diagnosis.trim() || null,
        medications: medications.trim() || null,
        status,
      };

      const saved = record
        ? await api.updateRecord(record.id, payload)
        : await api.createRecord(payload);

      const targetRecordId = saved.record.id;

      for (const item of pendingUploads) {
        await uploadPrivateMedicalImage(
          targetRecordId,
          item.processed,
          item.caption.trim() || null,
          (pct) => {
            setPendingUploads((prev) =>
              prev.map((p) => (p.id === item.id ? { ...p, progress: pct } : p))
            );
          }
        );
        URL.revokeObjectURL(item.processed.previewUrl);
      }

      onSaved();
    } catch (err) {
      setError((err as Error).message || 'Failed to save medical record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {record ? 'View / Edit Medical Record' : 'Add Medical Record'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Family Member *
              </label>
              <select
                required
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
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
                Record Type *
              </label>
              <select
                required
                value={recordType}
                onChange={(e) => setRecordType(e.target.value as RecordType)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {RECORD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Condition or Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Annual Pediatric Checkup, Blood Panel, Acute Bronchitis"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Consultation Date *
              </label>
              <input
                type="date"
                required
                value={consultationDate}
                onChange={(e) => setConsultationDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Follow-up Date
              </label>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Doctor Name
              </label>
              <input
                type="text"
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                placeholder="Dr. Elena Santos"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Clinic / Hospital
              </label>
              <input
                type="text"
                value={clinic}
                onChange={(e) => setClinic(e.target.value)}
                placeholder="City Medical Center"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as RecordStatus)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Symptoms <span className="text-xs text-sky-600 dark:text-sky-400">(AES-256-GCM Encrypted)</span>
            </label>
            <textarea
              rows={2}
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder="Observed symptoms, vitals, or complaints"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Diagnosis &amp; Notes <span className="text-xs text-sky-600 dark:text-sky-400">(AES-256-GCM Encrypted)</span>
            </label>
            <textarea
              rows={3}
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="Doctor diagnosis, lab interpretation, and clinical notes"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Medications <span className="text-xs text-sky-600 dark:text-sky-400">(AES-256-GCM Encrypted)</span>
            </label>
            <textarea
              rows={2}
              value={medications}
              onChange={(e) => setMedications(e.target.value)}
              placeholder="Prescribed medications, dosage, and schedule"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Private Medical Attachments */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Private Prescriptions &amp; Lab Images
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Resized to 1600px max &amp; stored in private authenticated Cloudinary storage.
                </p>
              </div>
              <div className="flex gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  Camera
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => handleFilesSelected(e.target.files)}
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  Select Images
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => handleFilesSelected(e.target.files)}
                  />
                </label>
              </div>
            </div>

            {existingAttachments.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {existingAttachments.map((att, idx) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onViewAttachment(existingAttachments, idx)}
                      className="text-sky-600 dark:text-sky-400 font-medium hover:underline truncate cursor-pointer"
                    >
                      {att.caption || `Attachment #${idx + 1}`}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteExistingAttachment(att.id)}
                      className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                      aria-label="Delete attachment"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {pendingUploads.length > 0 && (
              <div className="space-y-2">
                {pendingUploads.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-2"
                  >
                    <img
                      src={item.processed.previewUrl}
                      alt="Pending medical attachment"
                      className="w-12 h-12 rounded-lg object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <input
                        type="text"
                        value={item.caption}
                        onChange={(e) =>
                          setPendingUploads((prev) =>
                            prev.map((p) =>
                              p.id === item.id ? { ...p, caption: e.target.value } : p
                            )
                          )
                        }
                        placeholder="Optional caption (e.g., CBC Lab Report)"
                        className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1"
                      />
                      {item.progress > 0 && (
                        <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full mt-1.5 overflow-hidden">
                          <div
                            className="bg-sky-600 h-full transition-all"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removePending(item.id)}
                      disabled={saving}
                      className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                      aria-label="Remove pending image"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {saving ? 'Encrypting & Saving…' : record ? 'Save Changes' : 'Save Record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
