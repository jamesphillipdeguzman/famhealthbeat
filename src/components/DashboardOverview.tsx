import React from 'react';
import { CalendarClock, FileHeart, Users, Activity } from 'lucide-react';
import type { FamilyMember, HealthRecord } from '../types';

interface DashboardOverviewProps {
  members: FamilyMember[];
  records: HealthRecord[];
  onSelectRecord: (record: HealthRecord) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  members,
  records,
  onSelectRecord,
}) => {
  const today = new Date().toISOString().slice(0, 10);

  const upcomingFollowUps = records
    .filter((r) => r.follow_up_date && r.follow_up_date >= today)
    .sort((a, b) => (a.follow_up_date! < b.follow_up_date! ? -1 : 1))
    .slice(0, 4);

  const recentRecords = records.slice(0, 4);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Family Members</span>
            <Users className="w-4 h-4 text-sky-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1.5">
            {members.length}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Total Records</span>
            <FileHeart className="w-4 h-4 text-teal-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1.5">
            {records.length}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Upcoming Follow-ups</span>
            <CalendarClock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1.5">
            {upcomingFollowUps.length}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Active / Ongoing</span>
            <Activity className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1.5">
            {records.filter((r) => r.status !== 'Resolved').length}
          </p>
        </div>
      </div>

      {(upcomingFollowUps.length > 0 || recentRecords.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Upcoming Follow-ups
            </h3>
            {upcomingFollowUps.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No upcoming follow-up appointments scheduled.
              </p>
            ) : (
              <ul className="space-y-2">
                {upcomingFollowUps.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => onSelectRecord(r)}
                      className="w-full text-left flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                          {r.condition_or_title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {r.member_name} • {r.record_type}
                        </p>
                      </div>
                      <span className="shrink-0 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        {r.follow_up_date}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Recent Family Activity
            </h3>
            {recentRecords.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No recent activity yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {recentRecords.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => onSelectRecord(r)}
                      className="w-full text-left flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                          {r.condition_or_title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {r.member_name} • {r.consultation_date}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">
                        {r.status}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
