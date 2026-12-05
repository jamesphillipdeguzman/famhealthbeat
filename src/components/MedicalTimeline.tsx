import React from 'react';
import {
  Building2,
  Calendar,
  CalendarClock,
  Edit2,
  Eye,
  FileText,
  Image as ImageIcon,
  Plus,
  Search,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import { getAgeStageTheme } from '../lib/ageTheme';
import type { FamilyMember, HealthRecord, RecordStatus, RecordType } from '../types';

interface MedicalTimelineProps {
  members: FamilyMember[];
  records: HealthRecord[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  typeFilter: RecordType | 'all';
  onTypeFilterChange: (t: RecordType | 'all') => void;
  statusFilter: RecordStatus | 'all';
  onStatusFilterChange: (s: RecordStatus | 'all') => void;
  onAddRecord: () => void;
  onViewEditRecord: (record: HealthRecord) => void;
  onDeleteRecord: (record: HealthRecord) => void;
  onOpenAttachments: (record: HealthRecord) => void;
  hasMembers: boolean;
}

const RECORD_TYPES: RecordType[] = [
  'Illness',
  'Consultation',
  'Lab Result',
  'Vaccination',
  'Medication',
];

const STATUSES: RecordStatus[] = ['Active', 'Ongoing', 'Resolved'];

function statusBadgeClass(status: RecordStatus): string {
  switch (status) {
    case 'Active':
      return 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800';
    case 'Ongoing':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    case 'Resolved':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
  }
}

export const MedicalTimeline: React.FC<MedicalTimelineProps> = ({
  members,
  records,
  loading,
  error,
  searchQuery,
  onSearchChange,
  typeFilter,
  onTypeFilterChange,
  statusFilter,
  onStatusFilterChange,
  onAddRecord,
  onViewEditRecord,
  onDeleteRecord,
  onOpenAttachments,
  hasMembers,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const memberBirthDateById = new Map(
    members.map((m) => [m.id, m.birth_date])
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          Medical Timeline
        </h2>
        <button
          type="button"
          onClick={onAddRecord}
          disabled={!hasMembers}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-sm font-medium shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Medical Record
        </button>
      </div>

      {/* Search & Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 sm:p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search conditions, doctors, symptoms, medications…"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-10 pr-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        <div className="flex gap-2">
          <select
            value={typeFilter}
            onChange={(e) =>
              onTypeFilterChange(e.target.value as RecordType | 'all')
            }
            aria-label="Filter by record type"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Types</option>
            {RECORD_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              onStatusFilterChange(e.target.value as RecordStatus | 'all')
            }
            aria-label="Filter by status"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 p-4 text-sm text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-32 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : records.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center">
          <FileText className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200">
            {hasMembers
              ? 'No medical records match your filters'
              : 'Add a family member first'}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {hasMembers
              ? 'Create a new consultation, lab result, or prescription record to start the timeline.'
              : 'Use "+ Add Member" above to create your first family health profile.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {records.map((record, idx) => {
            const hasUpcomingFollowUp =
              record.follow_up_date && record.follow_up_date >= today;
            const stageTheme = getAgeStageTheme(
              memberBirthDateById.get(record.member_id)
            );

            return (
              <article
                key={record.id}
                style={{
                  ...stageTheme.cssVars,
                  animationDelay: `${Math.min(idx, 10) * 45}ms`,
                }}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs stage-card timeline-card-enter"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${stageTheme.animClass}`}
                          style={{
                            backgroundColor:
                              record.member_avatar_color || 'var(--stage-accent)',
                          }}
                        />
                        {record.member_name}
                      </span>

                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold border stage-badge">
                        {stageTheme.badgeText}
                      </span>

                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                        {record.record_type}
                      </span>

                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${statusBadgeClass(
                          record.status
                        )}`}
                      >
                        {record.status}
                      </span>

                      {hasUpcomingFollowUp && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          <CalendarClock className="w-3 h-3" />
                          Follow-up: {record.follow_up_date}
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {record.condition_or_title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {record.consultation_date}
                      </span>
                      {record.doctor_name && (
                        <span className="inline-flex items-center gap-1">
                          <Stethoscope className="w-3.5 h-3.5" />
                          {record.doctor_name}
                        </span>
                      )}
                      {record.clinic_or_hospital && (
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5" />
                          {record.clinic_or_hospital}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {record.attachments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onOpenAttachments(record)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/60 cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        {record.attachments.length}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onViewEditRecord(record)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <Edit2 className="w-3 h-3" />
                      View / Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteRecord(record)}
                      className="p-1.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      aria-label="Delete record"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
