import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Image as ImageIcon,
  LogOut,
  ScanFace,
  ShieldCheck,
  UserCheck,
  Wifi,
  AlertCircle,
  Trash2,
} from 'lucide-react';
import { apiRequest, SUPER_ADMIN_EMAIL } from '../lib/api';
import {
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
  CAMPUS_BACKDROPS,
  Course,
  getAttendanceRemark,
  SessionStatus,
  SessionType,
  SystemSettings,
  UserProfile,
} from '../types/attendance';
import { AdminConsoleView } from './AdminConsoleView';
import { AssetKitView } from './AssetKitView';
import { VerificationTerminalModal } from './VerificationTerminalModal';

interface SofascoreDashboardProps {
  profile: UserProfile;
  settings: SystemSettings;
  onSettingsUpdated: (next: SystemSettings) => void;
  onProfileUpdated: (updated: Partial<UserProfile>) => void;
  onSignOut: () => Promise<void>;
}

type NavSection = 'live' | 'attendance' | 'assets' | 'admin';

export const SofascoreDashboard: React.FC<SofascoreDashboardProps> = ({
  profile,
  settings,
  onSettingsUpdated,
  onProfileUpdated,
  onSignOut,
}) => {
  const isStudent = profile.role === 'student';
  const isSuperAdmin =
    profile.role === 'super_admin' ||
    profile.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
  const isAdmin =
    isSuperAdmin || (profile.role === 'admin' && profile.status === 'active');
  const isStaffOrAdmin =
    isAdmin || (profile.role === 'lecturer' && profile.status === 'active');

  const [navSection, setNavSection] = useState<NavSection>('live');
  const [backdropIndex, setBackdropIndex] = useState(0);
  const currentBackdrop = CAMPUS_BACKDROPS[backdropIndex];

  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [selectedSessionRecords, setSelectedSessionRecords] = useState<AttendanceRecord[]>([]);
  const [myRecords, setMyRecords] = useState<AttendanceRecord[]>([]);

  const [statusFilter, setStatusFilter] = useState<'all' | SessionStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | SessionType>('all');
  const [programmeFilter, setProgrammeFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalMode, setModalMode] = useState<'enroll' | 'checkin' | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [manualStudentName, setManualStudentName] = useState('');
  const [manualRegNo, setManualRegNo] = useState('');
  const [manualStatus, setManualStatus] = useState<AttendanceStatus>('present');
  const [manualReason, setManualReason] = useState('');

  const fetchCoreData = useCallback(async () => {
    try {
      const [cList, sList, mList] = await Promise.all([
        apiRequest<Course[]>('/api/courses'),
        apiRequest<AttendanceSession[]>('/api/sessions'),
        apiRequest<AttendanceRecord[]>('/api/my-records'),
      ]);
      setCourses(cList);
      setSessions(sList);
      setMyRecords(mList);
      if (sList.length > 0) {
        setSelectedSessionId((prev) =>
          prev && sList.some((s) => s.id === prev) ? prev : sList[0].id
        );
      } else {
        setSelectedSessionId(null);
      }
    } catch (err) {
      console.error('Failed to refresh live sessions:', err);
    }
  }, []);

  const fetchSessionRecords = useCallback(async (sessionId: string) => {
    try {
      const recs = await apiRequest<AttendanceRecord[]>(
        `/api/sessions/${sessionId}/records`
      );
      setSelectedSessionRecords(recs);
    } catch {
      setSelectedSessionRecords([]);
    }
  }, []);

  useEffect(() => {
    void fetchCoreData();
    const timer = setInterval(() => {
      void fetchCoreData();
    }, 5000);
    return () => clearInterval(timer);
  }, [fetchCoreData]);

  useEffect(() => {
    if (!selectedSessionId) return;
    void fetchSessionRecords(selectedSessionId);
    const timer = setInterval(() => {
      void fetchSessionRecords(selectedSessionId);
    }, 5000);
    return () => clearInterval(timer);
  }, [selectedSessionId, fetchSessionRecords]);

  const todayStr = new Date().toISOString().slice(0, 10);

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (typeFilter !== 'all' && s.sessionType !== typeFilter) return false;
      if (programmeFilter !== 'all' && s.programme !== programmeFilter) return false;
      if (dateFilter === 'today' && s.dateStr !== todayStr) return false;
      if (
        searchQuery.trim() &&
        !`${s.courseCode} ${s.courseTitle} ${s.room}`
          .toLowerCase()
          .includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [sessions, statusFilter, typeFilter, programmeFilter, dateFilter, searchQuery, todayStr]);

  const groupedByProgramme = useMemo(() => {
    const groups = new Map<string, AttendanceSession[]>();
    for (const s of filteredSessions) {
      const list = groups.get(s.programme) || [];
      list.push(s);
      groups.set(s.programme, list);
    }
    return Array.from(groups.entries());
  }, [filteredSessions]);

  const selectedSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) || null,
    [sessions, selectedSessionId]
  );

  const programmesList = useMemo(
    () => Array.from(new Set(sessions.map((s) => s.programme))),
    [sessions]
  );

  const myAttendanceRate = useMemo(() => {
    if (sessions.length === 0) return 100;
    const attended = myRecords.filter(
      (r) => r.status === 'present' || r.status === 'late' || r.status === 'excused'
    ).length;
    const denom = Math.max(sessions.length, myRecords.length, 1);
    return Math.min(100, Math.round((attended / denom) * 100));
  }, [sessions.length, myRecords]);

  const myRemark = getAttendanceRemark(myAttendanceRate);

  const handleOpenCheckIn = (session: AttendanceSession) => {
    setSelectedSessionId(session.id);
    if (!isStudent) {
      setToastMessage('Face registration and biometric check-in are for students only.');
      return;
    }
    if (!profile.hasBiometricTemplate) {
      setToastMessage('Enroll your facial template first before checking into a session.');
      setModalMode('enroll');
      return;
    }
    setModalMode('checkin');
  };

  const handleManualMark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !selectedSession ||
      !manualStudentName.trim() ||
      !manualRegNo.trim() ||
      manualReason.trim().length < 3
    ) {
      return;
    }

    await apiRequest(`/api/sessions/${selectedSession.id}/manual`, {
      method: 'POST',
      body: JSON.stringify({
        registrationNumber: manualRegNo.trim(),
        studentName: manualStudentName.trim(),
        status: manualStatus,
        manualReason: manualReason.trim(),
      }),
    });

    setManualStudentName('');
    setManualRegNo('');
    setManualReason('');
    setToastMessage('Manual attendance record saved and logged to audit trail.');
    await fetchSessionRecords(selectedSession.id);
  };

  const handleCorrectRecordStatus = async (
    rec: AttendanceRecord,
    nextStatus: AttendanceStatus
  ) => {
    if (!selectedSession) return;
    await apiRequest(`/api/sessions/${selectedSession.id}/records/${rec.studentUid}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    await fetchSessionRecords(selectedSession.id);
  };

  const handleDeleteAttendanceRecord = async (rec: AttendanceRecord) => {
    if (!selectedSession) return;
    await apiRequest(`/api/sessions/${selectedSession.id}/records/${rec.studentUid}`, {
      method: 'DELETE',
    });
    setToastMessage(`Removed attendance record for ${rec.studentName}.`);
    await fetchSessionRecords(selectedSession.id);
  };

  const handleExportSessionCsv = () => {
    if (!selectedSession) return;
    const header =
      'registrationNumber,studentName,status,method,faceMatchScore,wifiSsid,manualReason\n';
    const rows = selectedSessionRecords
      .map(
        (r) =>
          `"${r.registrationNumber}","${r.studentName}","${r.status}","${r.method}",${r.faceMatchScore},"${r.wifiSsid || ''}","${r.manualReason || ''}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedSession.courseCode.replace(/\s+/g, '_')}_attendance.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const myRecordForSelected = selectedSession
    ? myRecords.find((r) => r.sessionId === selectedSession.id)
    : undefined;

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#0A0F1A] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#0A0F1A] text-white border-b border-slate-800">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setNavSection('live')}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2.5 cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-[#0056D2] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-white" aria-hidden="true" />
            </span>
            <span>UDSM Presence</span>
          </button>

          <nav
            aria-label="Primary sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300"
          >
            {(
              [
                { id: 'live', label: 'Live Sessions' },
                ...(isStudent ? [{ id: 'attendance' as const, label: 'My Attendance' }] : []),
                { id: 'assets', label: 'Asset Kit' },
                ...(isStaffOrAdmin ? [{ id: 'admin' as const, label: 'Admin Console' }] : []),
              ] as const
            ).map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => setNavSection(link.id)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  navSection === link.id
                    ? 'border-[#EA580C] text-white font-semibold'
                    : 'border-transparent hover:text-white'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {isStudent && (
              <button
                type="button"
                onClick={() => setModalMode('enroll')}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-display font-semibold whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer"
              >
                <ScanFace className="w-4 h-4" aria-hidden="true" />
                <span>{profile.hasBiometricTemplate ? 'Face Enrolled' : 'Enroll Face'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              className="min-h-[40px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        <div className="md:hidden flex items-center gap-2 px-4 py-2 border-t border-slate-800 overflow-x-auto text-xs">
          {(
            [
              { id: 'live', label: 'Live Sessions' },
              ...(isStudent ? [{ id: 'attendance' as const, label: 'My Attendance' }] : []),
              { id: 'assets', label: 'Asset Kit' },
              ...(isStaffOrAdmin ? [{ id: 'admin' as const, label: 'Admin Console' }] : []),
            ] as const
          ).map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => setNavSection(link.id)}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap cursor-pointer ${
                navSection === link.id
                  ? 'bg-[#0056D2] text-white font-semibold'
                  : 'text-slate-300'
              }`}
            >
              {link.label}
            </button>
          ))}
        </div>
      </header>

      <section className="relative bg-[#0A0F1A] text-white overflow-hidden border-b border-slate-800">
        <img
          src={currentBackdrop.src}
          alt={currentBackdrop.title}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-45"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#0A0F1A]/95 via-[#0A0F1A]/80 to-[#0056D2]/60"
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs text-slate-300 flex flex-wrap items-center gap-2">
              <span className="font-semibold text-white">{profile.displayName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-[#EA580C] font-semibold uppercase">
                {profile.role.replace('_', ' ')}
              </span>
              {profile.registrationNumber && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{profile.registrationNumber}</span>
                  {isStudent && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          profile.registrarVerified
                            ? 'text-[#60A5FA] font-semibold'
                            : 'text-orange-300 font-semibold'
                        }
                      >
                        {profile.registrarVerified ? 'Registrar Verified' : 'Pending Registrar Match'}
                      </span>
                    </>
                  )}
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{profile.email}</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
              {currentBackdrop.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-300 flex items-center gap-1.5 mr-1">
              <ImageIcon className="w-3.5 h-3.5 text-[#EA580C]" aria-hidden="true" />
              <span>Campus View:</span>
            </span>
            {CAMPUS_BACKDROPS.map((bg, idx) => (
              <button
                key={bg.id}
                type="button"
                onClick={() => setBackdropIndex(idx)}
                className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  idx === backdropIndex
                    ? 'bg-[#0056D2] text-white'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        </div>
      </section>

      {profile.status === 'pending_approval' && (
        <div className="bg-orange-50 border-b border-[#EA580C]/30 px-4 sm:px-6 py-3">
          <div className="max-w-[1440px] mx-auto flex items-center gap-2.5 text-sm text-[#9A3412]">
            <AlertCircle className="w-4 h-4 text-[#EA580C] shrink-0" aria-hidden="true" />
            <span>
              Your <strong className="uppercase">{profile.requestedRole || profile.role}</strong> account is awaiting approval from Super Admin ({SUPER_ADMIN_EMAIL}). Meanwhile, you can view live campus sessions.
            </span>
          </div>
        </div>
      )}

      {toastMessage && (
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div
            role="status"
            className="p-3.5 rounded-xl bg-[#0056D2] text-white text-sm font-medium flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{toastMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {navSection === 'admin' ? (
          <AdminConsoleView
            profile={profile}
            courses={courses}
            sessions={sessions}
            settings={settings}
            onSettingsUpdated={onSettingsUpdated}
            onRefreshData={fetchCoreData}
          />
        ) : navSection === 'assets' ? (
          <AssetKitView />
        ) : navSection === 'attendance' && isStudent ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0A0F1A]">
                Term Attendance Standing
              </h2>
              <div className="flex items-baseline justify-between">
                <span className="font-mono-tabular text-4xl font-bold text-[#0056D2]">
                  {myAttendanceRate}%
                </span>
                <span
                  className={`text-sm font-bold ${
                    myRemark.tone === 'orange'
                      ? 'text-[#EA580C]'
                      : myRemark.tone === 'blue'
                        ? 'text-[#0056D2]'
                        : 'text-[#0A0F1A]'
                  }`}
                >
                  {myRemark.label}
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    myRemark.tone === 'orange' ? 'bg-[#EA580C]' : 'bg-[#0056D2]'
                  }`}
                  style={{ width: `${myAttendanceRate}%` }}
                />
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {myRemark.meaning} Exam eligibility minimum: {settings.examEligibilityThreshold}%.
              </p>

              <div className="pt-4 border-t border-slate-200 space-y-2 text-xs text-slate-600">
                <div className="font-semibold text-[#0A0F1A]">Remark Band Reference</div>
                <div className="flex justify-between"><span>90–100%</span><span className="font-semibold text-[#0056D2]">Excellent</span></div>
                <div className="flex justify-between"><span>80–89%</span><span className="font-semibold text-[#0056D2]">Very good</span></div>
                <div className="flex justify-between"><span>70–79%</span><span className="font-semibold text-[#0A0F1A]">Satisfactory</span></div>
                <div className="flex justify-between"><span>60–69%</span><span className="font-semibold text-[#EA580C]">Low</span></div>
                <div className="flex justify-between"><span>Below 60%</span><span className="font-semibold text-[#EA580C]">At risk</span></div>
              </div>
            </div>

            <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0A0F1A]">
                Verified Check-In History ({myRecords.length})
              </h2>
              {myRecords.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <p className="text-sm text-slate-600">
                    No attendance check-ins recorded yet for your account.
                  </p>
                  <button
                    type="button"
                    onClick={() => setNavSection('live')}
                    className="min-h-[42px] px-4 py-2 rounded-lg bg-[#0056D2] text-white text-sm font-semibold cursor-pointer"
                  >
                    Browse Open Sessions
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {myRecords.map((rec) => (
                    <div
                      key={rec.sessionId}
                      className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                    >
                      <div>
                        <div className="font-semibold text-[#0A0F1A] font-mono-tabular">
                          {rec.courseCode}
                        </div>
                        <div className="text-xs text-slate-500">
                          Method: {rec.method === 'face_wifi' ? 'Face + Wi-Fi' : 'Manual Override'} · Match{' '}
                          <span className="font-mono-tabular">{rec.faceMatchScore}%</span> ·{' '}
                          {rec.wifiSsid || 'Campus'}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-bold uppercase ${
                          rec.status === 'present'
                            ? 'text-[#0056D2]'
                            : rec.status === 'late'
                              ? 'text-[#EA580C]'
                              : 'text-slate-600'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <aside className="lg:col-span-3 space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
                <div>
                  <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                    Session Status
                  </h2>
                  <div className="space-y-1">
                    {(
                      [
                        { id: 'all', label: 'All Sessions', count: sessions.length },
                        {
                          id: 'open',
                          label: 'Open Live',
                          count: sessions.filter((s) => s.status === 'open').length,
                        },
                        {
                          id: 'scheduled',
                          label: 'Scheduled',
                          count: sessions.filter((s) => s.status === 'scheduled').length,
                        },
                        {
                          id: 'closed',
                          label: 'Closed',
                          count: sessions.filter((s) => s.status === 'closed').length,
                        },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setStatusFilter(item.id)}
                        className={`w-full min-h-[38px] px-3 py-1.5 rounded-lg text-sm flex items-center justify-between transition-colors cursor-pointer ${
                          statusFilter === item.id
                            ? 'bg-[#0056D2] text-white font-semibold'
                            : 'text-[#0A0F1A] hover:bg-slate-100'
                        }`}
                      >
                        <span>{item.label}</span>
                        <span className="font-mono-tabular text-xs opacity-85">{item.count}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                    Session Format
                  </h2>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['all', 'lecture', 'tutorial', 'practical'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTypeFilter(t)}
                        className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                          typeFilter === t
                            ? 'bg-[#0A0F1A] text-white'
                            : 'bg-[#F6F8FB] text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                {programmesList.length > 0 && (
                  <div className="pt-3 border-t border-slate-100">
                    <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Department / Programme
                    </h2>
                    <select
                      aria-label="Filter by academic programme"
                      value={programmeFilter}
                      onChange={(e) => setProgrammeFilter(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-[#0A0F1A] bg-white"
                    >
                      <option value="all">All CoICT Programmes</option>
                      {programmesList.map((prog) => (
                        <option key={prog} value={prog}>
                          {prog}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0056D2]">
                  <Wifi className="w-4 h-4" aria-hidden="true" />
                  <span>Authorized Campus Wi-Fi</span>
                </div>
                <div className="text-xs text-slate-600 space-y-1 font-mono-tabular">
                  {settings.allowedSsids.map((ssid) => (
                    <div key={ssid} className="truncate">
                      · {ssid}
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-100 text-xs text-slate-500">
                  Geofence radius:{' '}
                  <span className="font-mono-tabular font-semibold text-[#0A0F1A]">
                    {settings.maxRadiusMeters}m
                  </span>
                </div>
              </div>
            </aside>

            <section className="lg:col-span-5 space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setDateFilter('all')}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      dateFilter === 'all'
                        ? 'bg-[#0A0F1A] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>All Dates</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDateFilter('today')}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      dateFilter === 'today'
                        ? 'bg-[#EA580C] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Today ({todayStr})
                  </button>
                </div>

                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter course or room..."
                  aria-label="Filter sessions by course or room"
                  className="flex-1 min-w-[160px] min-h-[36px] px-3 py-1 rounded-lg border border-slate-200 text-xs text-[#0A0F1A]"
                />
              </div>

              {groupedByProgramme.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
                  <h3 className="font-display text-base font-bold text-[#0A0F1A]">
                    No Sessions Match Current Filters
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Clear your active filters to view all campus attendance sessions.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {groupedByProgramme.map(([programmeName, progSessions]) => (
                    <div
                      key={programmeName}
                      className="bg-white rounded-xl border border-slate-200 overflow-hidden"
                    >
                      <div className="px-4 py-2.5 bg-[#0A0F1A] text-white flex items-center justify-between text-xs font-semibold">
                        <span className="truncate">{programmeName}</span>
                        <span className="font-mono-tabular text-slate-300 shrink-0 ml-2">
                          {progSessions.length}{' '}
                          {progSessions.length === 1 ? 'session' : 'sessions'}
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100">
                        {progSessions.map((s) => {
                          const isSelected = s.id === selectedSessionId;
                          const studentChecked = myRecords.find((r) => r.sessionId === s.id);

                          return (
                            <div
                              key={s.id}
                              onClick={() => setSelectedSessionId(s.id)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedSessionId(s.id);
                                }
                              }}
                              className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                                isSelected ? 'bg-[#EFF6FF]' : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="w-24 shrink-0 space-y-0.5">
                                <div className="font-mono-tabular text-xs font-semibold text-[#0A0F1A]">
                                  {s.startTime}–{s.endTime}
                                </div>
                                <div
                                  className={`text-[11px] font-bold uppercase ${
                                    s.status === 'open'
                                      ? 'text-[#EA580C]'
                                      : s.status === 'scheduled'
                                        ? 'text-[#0056D2]'
                                        : 'text-slate-500'
                                  }`}
                                >
                                  {s.status === 'open' ? 'LIVE OPEN' : s.status}
                                </div>
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-bold text-[#0A0F1A] truncate">
                                  {s.courseCode} · {s.courseTitle}
                                </div>
                                <div className="text-xs text-slate-500 truncate">
                                  {s.room} · <span className="capitalize">{s.sessionType}</span> ·{' '}
                                  <span className="font-mono-tabular">{s.wifiSsid}</span>
                                </div>
                              </div>

                              <div className="shrink-0 flex items-center gap-2">
                                {isStudent ? (
                                  studentChecked ? (
                                    <span className="text-xs font-bold uppercase text-[#0056D2]">
                                      {studentChecked.status}
                                    </span>
                                  ) : s.status === 'open' ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleOpenCheckIn(s);
                                      }}
                                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold cursor-pointer"
                                    >
                                      Check In
                                    </button>
                                  ) : (
                                    <ChevronRight className="w-4 h-4 text-slate-400" />
                                  )
                                ) : (
                                  <ChevronRight className="w-4 h-4 text-slate-400" />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <aside className="lg:col-span-4">
              {selectedSession ? (
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <div className="bg-[#0A0F1A] text-white p-5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono-tabular text-[#EA580C] font-bold uppercase">
                        {selectedSession.status === 'open'
                          ? 'LIVE SESSION · ACCEPTING CHECK-INS'
                          : selectedSession.status.toUpperCase()}
                      </span>
                      <span className="font-mono-tabular text-slate-300">
                        {selectedSession.dateStr}
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-bold text-white leading-snug">
                      {selectedSession.courseCode} · {selectedSession.courseTitle}
                    </h2>
                    <div className="text-xs text-slate-300 flex flex-wrap items-center gap-2">
                      <span>{selectedSession.room}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{selectedSession.sessionType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {selectedSession.startTime}–{selectedSession.endTime}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 space-y-5">
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-lg bg-[#F6F8FB] border border-slate-200">
                        <div className="text-slate-500 flex items-center gap-1">
                          <Wifi className="w-3.5 h-3.5 text-[#0056D2]" />
                          <span>Required Wi-Fi</span>
                        </div>
                        <div className="font-mono-tabular font-bold text-[#0A0F1A] mt-1 truncate">
                          {selectedSession.wifiSsid}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-[#F6F8FB] border border-slate-200">
                        <div className="text-slate-500 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#EA580C]" />
                          <span>Late Threshold</span>
                        </div>
                        <div className="font-mono-tabular font-bold text-[#0A0F1A] mt-1">
                          +{selectedSession.lateThresholdMinutes} min
                        </div>
                      </div>
                    </div>

                    {isStudent ? (
                      myRecordForSelected ? (
                        <div className="p-4 rounded-xl bg-blue-50 border border-[#0056D2]/30 space-y-1">
                          <div className="text-xs font-bold text-[#0056D2] uppercase">
                            Check-In Recorded · {myRecordForSelected.status}
                          </div>
                          <p className="text-xs text-slate-700">
                            Verified via{' '}
                            {myRecordForSelected.method === 'face_wifi'
                              ? 'Facial Liveness + Wi-Fi'
                              : 'Manual Override'}{' '}
                            (Score{' '}
                            <span className="font-mono-tabular">
                              {myRecordForSelected.faceMatchScore}%
                            </span>
                            ).
                          </p>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={selectedSession.status !== 'open'}
                          onClick={() => handleOpenCheckIn(selectedSession)}
                          className="w-full min-h-[46px] px-4 py-2.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-slate-200 disabled:text-slate-500 text-white font-display font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <ScanFace className="w-4 h-4" />
                          <span>
                            {selectedSession.status === 'open'
                              ? profile.hasBiometricTemplate
                                ? 'Verify Face & Wi-Fi Check-In'
                                : 'Enroll Student Face to Check In'
                              : 'Session Not Currently Open'}
                          </span>
                        </button>
                      )
                    ) : (
                      <div className="p-3.5 rounded-xl bg-[#F6F8FB] border border-slate-200 text-xs text-slate-600 leading-relaxed">
                        Face registration and automated check-in are restricted to students to verify their identity during attendance.
                      </div>
                    )}

                    {isStaffOrAdmin && (
                      <div className="pt-4 border-t border-slate-200 space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-sm font-bold text-[#0A0F1A]">
                            Live Roster ({selectedSessionRecords.length})
                          </h3>
                          <button
                            type="button"
                            onClick={handleExportSessionCsv}
                            className="text-xs font-semibold text-[#0056D2] hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Export CSV</span>
                          </button>
                        </div>

                        {selectedSessionRecords.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            No student check-ins recorded for this session yet.
                          </p>
                        ) : (
                          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                            {selectedSessionRecords.map((rec) => (
                              <div
                                key={rec.studentUid}
                                className="px-3 py-2 text-xs flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-[#0A0F1A] truncate">
                                    {rec.studentName}
                                  </div>
                                  <div className="font-mono-tabular text-slate-500">
                                    {rec.registrationNumber} ·{' '}
                                    {rec.isManual ? 'Manual' : `${rec.faceMatchScore}%`}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <select
                                    aria-label={`Attendance status for ${rec.studentName}`}
                                    value={rec.status}
                                    onChange={(e) =>
                                      handleCorrectRecordStatus(
                                        rec,
                                        e.target.value as AttendanceStatus
                                      )
                                    }
                                    className="px-2 py-1 rounded border border-slate-300 bg-white font-semibold text-xs"
                                  >
                                    <option value="present">Present</option>
                                    <option value="late">Late</option>
                                    <option value="excused">Excused</option>
                                    <option value="absent">Absent</option>
                                  </select>
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      aria-label={`Remove record for ${rec.studentName}`}
                                      onClick={() => handleDeleteAttendanceRecord(rec)}
                                      className="p-1.5 rounded border border-[#EA580C]/40 text-[#EA580C] hover:bg-orange-50 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <form onSubmit={handleManualMark} className="space-y-2 pt-2">
                          <div className="text-xs font-semibold text-[#0A0F1A] flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-[#0056D2]" />
                            <span>Manual Attendance Fallback (Logged)</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              value={manualRegNo}
                              onChange={(e) => setManualRegNo(e.target.value)}
                              placeholder="Reg. Number"
                              required
                              className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 text-xs font-mono-tabular"
                            />
                            <input
                              value={manualStudentName}
                              onChange={(e) => setManualStudentName(e.target.value)}
                              placeholder="Student Name"
                              required
                              className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 text-xs"
                            />
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <select
                              value={manualStatus}
                              onChange={(e) =>
                                setManualStatus(e.target.value as AttendanceStatus)
                              }
                              className="min-h-[36px] px-2 rounded-lg border border-slate-300 text-xs bg-white"
                            >
                              <option value="present">Present</option>
                              <option value="late">Late</option>
                              <option value="excused">Excused</option>
                            </select>
                            <input
                              value={manualReason}
                              onChange={(e) => setManualReason(e.target.value)}
                              placeholder="Audit reason (required)"
                              required
                              className="col-span-2 min-h-[36px] px-2.5 rounded-lg border border-slate-300 text-xs"
                            />
                          </div>
                          <button
                            type="submit"
                            className="w-full min-h-[38px] rounded-lg bg-[#0A0F1A] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            Save Manual Attendance Record
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-500">
                  Select any session from the feed to inspect live attendance and check-in controls.
                </div>
              )}
            </aside>
          </div>
        )}
      </main>

      {modalMode && isStudent && (
        <VerificationTerminalModal
          mode={modalMode}
          profile={profile}
          session={selectedSession}
          settings={settings}
          onClose={() => setModalMode(null)}
          onProfileUpdated={onProfileUpdated}
          onSuccess={(msg) => {
            setModalMode(null);
            setToastMessage(msg);
            void fetchCoreData();
            if (selectedSession) {
              void fetchSessionRecords(selectedSession.id);
            }
          }}
        />
      )}
    </div>
  );
};
