import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './lib/api';
import { getAgeStageTheme } from './lib/ageTheme';
import { authClient } from './lib/auth-client';
import { LoginScreen } from './components/LoginScreen';
import { LockScreen } from './components/LockScreen';
import { Header } from './components/Header';
import { MemberTabs } from './components/MemberTabs';
import { DashboardOverview } from './components/DashboardOverview';
import { MedicalTimeline } from './components/MedicalTimeline';
import { MemberModal } from './components/MemberModal';
import { RecordModal } from './components/RecordModal';
import { ImageLightbox } from './components/ImageLightbox';
import { SettingsModal } from './components/SettingsModal';
import { Footer } from './components/Footer';
import type {
  AuthUser,
  FamilyMember,
  FamilyWorkspace,
  HealthRecord,
  RecordAttachment,
  RecordStatus,
  RecordType,
} from './types';

const INACTIVITY_LOCK_MS = 15 * 60 * 1000; // 15 minutes

export function App() {
  const [authState, setAuthState] = useState<'loading' | 'unauthenticated' | 'authenticated'>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [family, setFamily] = useState<FamilyWorkspace | null>(null);
  const [lockedReason, setLockedReason] = useState<'inactivity' | 'manual' | null>(null);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [selectedMemberId, setSelectedMemberId] = useState<string | 'all'>('all');

  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [recordsError, setRecordsError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<RecordType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<RecordStatus | 'all'>('all');

  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<FamilyMember | null>(null);

  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<HealthRecord | null>(null);

  const [lightbox, setLightbox] = useState<{
    attachments: RecordAttachment[];
    index: number;
  } | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);

  const inactivityTimer = useRef<number | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const loadSession = useCallback(async () => {
    try {
      const me = await api.getMe();
      setUser(me.user);
      setFamily(me.family);
      setLockedReason(null);
      setAuthState('authenticated');
    } catch {
      setUser(null);
      setFamily(null);
      setLockedReason(null);
      setAuthState('unauthenticated');
    }
  }, []);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const loadMembers = useCallback(async () => {
    try {
      const res = await api.listMembers();
      setMembers(res.members);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuthState('unauthenticated');
      }
    }
  }, []);

  const loadRecords = useCallback(async () => {
    setRecordsLoading(true);
    setRecordsError(null);
    try {
      const res = await api.listRecords({
        member_id: selectedMemberId === 'all' ? undefined : selectedMemberId,
        record_type: typeFilter === 'all' ? undefined : typeFilter,
        status: statusFilter === 'all' ? undefined : statusFilter,
        q: searchQuery.trim() || undefined,
      });
      setRecords(res.records);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuthState('unauthenticated');
      } else {
        setRecordsError((err as Error).message || 'Failed to load medical records.');
      }
    } finally {
      setRecordsLoading(false);
    }
  }, [selectedMemberId, typeFilter, statusFilter, searchQuery]);

  useEffect(() => {
    if (authState === 'authenticated' && !lockedReason) {
      void loadMembers();
      void loadRecords();
    }
  }, [authState, lockedReason, loadMembers, loadRecords]);

  // 15-minute inactivity auto-lock
  useEffect(() => {
    if (authState !== 'authenticated' || lockedReason) return;

    const resetTimer = () => {
      if (inactivityTimer.current) {
        window.clearTimeout(inactivityTimer.current);
      }
      inactivityTimer.current = window.setTimeout(() => {
        setLockedReason('inactivity');
      }, INACTIVITY_LOCK_MS);
    };

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (inactivityTimer.current) window.clearTimeout(inactivityTimer.current);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [authState, lockedReason]);

  const handleLogout = async () => {
    if (inactivityTimer.current) {
      window.clearTimeout(inactivityTimer.current);
      inactivityTimer.current = null;
    }
    try {
      await authClient.signOut();
    } finally {
      setUser(null);
      setFamily(null);
      setMembers([]);
      setRecords([]);
      setLockedReason(null);
      setAuthState('unauthenticated');
    }
  };

  const handleDeleteMember = async (member: FamilyMember) => {
    if (
      !window.confirm(
        `Remove ${member.name} and all their medical records? This cannot be undone.`
      )
    ) {
      return;
    }
    try {
      await api.deleteMember(member.id);
      if (selectedMemberId === member.id) setSelectedMemberId('all');
      await loadMembers();
      await loadRecords();
    } catch (err) {
      alert((err as Error).message || 'Failed to delete member');
    }
  };

  const handleDeleteRecord = async (record: HealthRecord) => {
    if (
      !window.confirm(
        `Delete "${record.condition_or_title}" and any private attachments?`
      )
    ) {
      return;
    }
    try {
      await api.deleteRecord(record.id);
      await loadRecords();
    } catch (err) {
      alert((err as Error).message || 'Failed to delete record');
    }
  };

  if (authState === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-500 text-sm">
        Verifying secure session…
      </div>
    );
  }

  if (authState === 'unauthenticated' || !user || !family) {
    return <LoginScreen onSuccess={loadSession} />;
  }

  if (lockedReason) {
    return (
      <LockScreen
        userEmail={user.email}
        reason={lockedReason}
        onUnlock={() => setLockedReason(null)}
        onLogout={handleLogout}
      />
    );
  }

  const activeMember =
    selectedMemberId === 'all'
      ? null
      : members.find((m) => m.id === selectedMemberId) ?? null;
  const activeWorkspaceTheme = activeMember
    ? getAgeStageTheme(activeMember.birth_date)
    : null;

  return (
    <div
      style={activeWorkspaceTheme?.cssVars}
      className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
    >
      <Header
        user={user}
        family={family}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onOpenSettings={() => setSettingsOpen(true)}
        onLockApp={() => setLockedReason('manual')}
        onLogout={handleLogout}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <MemberTabs
          members={members}
          selectedMemberId={selectedMemberId}
          onSelectMember={setSelectedMemberId}
          onAddMember={() => {
            setEditingMember(null);
            setMemberModalOpen(true);
          }}
          onEditMember={(m) => {
            setEditingMember(m);
            setMemberModalOpen(true);
          }}
          onDeleteMember={handleDeleteMember}
        />

        {selectedMemberId === 'all' && (
          <DashboardOverview
            members={members}
            records={records}
            onSelectRecord={(r) => {
              setEditingRecord(r);
              setRecordModalOpen(true);
            }}
          />
        )}

        <MedicalTimeline
          members={members}
          records={records}
          loading={recordsLoading}
          error={recordsError}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          typeFilter={typeFilter}
          onTypeFilterChange={setTypeFilter}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          onAddRecord={() => {
            setEditingRecord(null);
            setRecordModalOpen(true);
          }}
          onViewEditRecord={(r) => {
            setEditingRecord(r);
            setRecordModalOpen(true);
          }}
          onDeleteRecord={handleDeleteRecord}
          onOpenAttachments={(r) =>
            setLightbox({ attachments: r.attachments, index: 0 })
          }
          hasMembers={members.length > 0}
        />
      </main>

      <Footer />

      {memberModalOpen && (
        <MemberModal
          member={editingMember}
          onClose={() => setMemberModalOpen(false)}
          onSaved={(savedMember) => {
            setMemberModalOpen(false);
            void loadMembers();
            if (!editingMember) setSelectedMemberId(savedMember.id);
          }}
        />
      )}

      {recordModalOpen && (
        <RecordModal
          members={members}
          defaultMemberId={selectedMemberId}
          record={editingRecord}
          onClose={() => setRecordModalOpen(false)}
          onSaved={() => {
            setRecordModalOpen(false);
            void loadRecords();
          }}
          onViewAttachment={(attachments, index) =>
            setLightbox({ attachments, index })
          }
        />
      )}

      {lightbox && (
        <ImageLightbox
          attachments={lightbox.attachments}
          initialIndex={lightbox.index}
          onClose={() => setLightbox(null)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          user={user}
          members={members}
          onClose={() => setSettingsOpen(false)}
          onImported={() => void loadRecords()}
          onUserUpdated={() => void loadSession()}
        />
      )}
    </div>
  );
}

export default App;
