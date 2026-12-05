import React from 'react';
import {
  Plus,
  Users,
  Droplet,
  AlertTriangle,
  Edit2,
  Trash2,
  Calendar,
  Sparkles,
} from 'lucide-react';
import { getAgeStageTheme } from '../lib/ageTheme';
import type { FamilyMember } from '../types';

interface MemberTabsProps {
  members: FamilyMember[];
  selectedMemberId: string | 'all';
  onSelectMember: (id: string | 'all') => void;
  onAddMember: () => void;
  onEditMember: (member: FamilyMember) => void;
  onDeleteMember: (member: FamilyMember) => void;
}

export const MemberTabs: React.FC<MemberTabsProps> = ({
  members,
  selectedMemberId,
  onSelectMember,
  onAddMember,
  onEditMember,
  onDeleteMember,
}) => {
  const activeMember =
    selectedMemberId === 'all'
      ? null
      : members.find((m) => m.id === selectedMemberId) ?? null;

  const activeTheme = activeMember
    ? getAgeStageTheme(activeMember.birth_date)
    : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
        <button
          type="button"
          onClick={() => onSelectMember('all')}
          className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-colors cursor-pointer ${
            selectedMemberId === 'all'
              ? 'bg-sky-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          All Members
        </button>

        {members.map((member) => {
          const isActive = selectedMemberId === member.id;
          const theme = getAgeStageTheme(member.birth_date);

          return (
            <button
              key={member.id}
              type="button"
              onClick={() => onSelectMember(member.id)}
              style={theme.cssVars}
              className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium cursor-pointer stage-pill ${
                isActive
                  ? 'stage-pill-active'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800'
              }`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  isActive ? 'ring-2 ring-white/80' : ''
                }`}
                style={{
                  backgroundColor: isActive
                    ? '#ffffff'
                    : member.avatar_color || 'var(--stage-accent)',
                }}
              />
              <span>{member.name}</span>
              {theme.ageText && (
                <span
                  className={`text-[11px] px-1.5 py-0.5 rounded-full ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {theme.ageText}
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={onAddMember}
          className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-medium border border-dashed border-sky-400 dark:border-sky-600 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Member
        </button>
      </div>

      {activeMember && activeTheme && (
        <div
          style={activeTheme.cssVars}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs stage-card"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold text-lg shrink-0 stage-avatar-ring ${activeTheme.animClass}`}
                style={{
                  background: `linear-gradient(135deg, ${
                    activeMember.avatar_color || 'var(--stage-accent)'
                  }, var(--stage-secondary))`,
                }}
              >
                {activeMember.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    className={`font-bold text-slate-900 dark:text-slate-100 ${
                      activeTheme.isSenior ? 'text-xl tracking-tight' : 'text-lg'
                    }`}
                  >
                    {activeMember.name}
                  </h2>

                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border stage-badge">
                    <Sparkles className="w-3 h-3" />
                    {activeTheme.badgeText}
                  </span>

                  {activeMember.relationship && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {activeMember.relationship}
                    </span>
                  )}
                </div>

                <div
                  className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2 text-slate-600 dark:text-slate-400 ${
                    activeTheme.isSenior ? 'text-sm' : 'text-xs'
                  }`}
                >
                  {activeTheme.ageText && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar
                        className="w-3.5 h-3.5"
                        style={{ color: 'var(--stage-accent)' }}
                      />
                      Age:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {activeTheme.ageText}
                      </strong>
                    </span>
                  )}
                  {activeMember.blood_type && (
                    <span className="inline-flex items-center gap-1">
                      <Droplet className="w-3.5 h-3.5 text-rose-500" />
                      Blood Type:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {activeMember.blood_type}
                      </strong>
                    </span>
                  )}
                  {activeMember.allergies && (
                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      Allergies: <strong>{activeMember.allergies}</strong>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onEditMember(activeMember)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => onDeleteMember(activeMember)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
