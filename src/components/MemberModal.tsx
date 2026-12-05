import React, { useState } from 'react';
import { X, AlertCircle, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { getAgeStageTheme } from '../lib/ageTheme';
import type { FamilyMember } from '../types';

interface MemberModalProps {
  member: FamilyMember | null;
  onClose: () => void;
  onSaved: (member: FamilyMember) => void;
}

const AVATAR_COLORS = [
  '#0284c7',
  '#0d9488',
  '#2563eb',
  '#7c3aed',
  '#db2777',
  '#d97706',
  '#059669',
];

const BLOOD_TYPES = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'];

export const MemberModal: React.FC<MemberModalProps> = ({
  member,
  onClose,
  onSaved,
}) => {
  const [name, setName] = useState(member?.name ?? '');
  const [relationship, setRelationship] = useState(member?.relationship ?? '');
  const [birthDate, setBirthDate] = useState(member?.birth_date ?? '');
  const [bloodType, setBloodType] = useState(member?.blood_type ?? '');
  const [allergies, setAllergies] = useState(member?.allergies ?? '');
  const [notes, setNotes] = useState(member?.notes ?? '');
  const [avatarColor, setAvatarColor] = useState(member?.avatar_color ?? '#0284c7');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const liveStageTheme = getAgeStageTheme(birthDate || null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const payload = {
        name: name.trim(),
        relationship: relationship.trim() || null,
        birth_date: birthDate || null,
        blood_type: bloodType || null,
        allergies: allergies.trim() || null,
        notes: notes.trim() || null,
        avatar_color: avatarColor,
      };

      const res = member
        ? await api.updateMember(member.id, payload)
        : await api.createMember(payload);

      onSaved(res.member);
    } catch (err) {
      setError((err as Error).message || 'Failed to save family member.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {member ? 'Edit Family Member' : 'Add Family Member'}
            </h3>
            {birthDate && (
              <span
                style={liveStageTheme.cssVars}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border stage-badge"
              >
                <Sparkles className="w-3 h-3" />
                {liveStageTheme.badgeText}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Maya Rivera"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Relationship
              </label>
              <input
                type="text"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder="e.g., Daughter, Mother, Self"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Birth Date
              </label>
              <input
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Blood Type
              </label>
              <select
                value={bloodType}
                onChange={(e) => setBloodType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {BLOOD_TYPES.map((bt) => (
                  <option key={bt || 'none'} value={bt}>
                    {bt || 'Not specified'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Known Allergies
            </label>
            <input
              type="text"
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder="e.g., Penicillin, Peanuts"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Profile Color
            </label>
            <div className="flex items-center gap-2.5">
              {AVATAR_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setAvatarColor(color)}
                  className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                    avatarColor === color
                      ? 'ring-2 ring-offset-2 ring-sky-500 scale-110'
                      : ''
                  }`}
                  style={{ backgroundColor: color }}
                  aria-label={`Select color ${color}`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              General Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional baseline health notes"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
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
              className="px-4 py-2 rounded-xl text-sm font-medium bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white cursor-pointer"
            >
              {saving ? 'Saving…' : member ? 'Save Changes' : 'Add Member'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
