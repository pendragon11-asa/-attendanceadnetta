import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  GraduationCap,
  LogOut,
  MapPin,
  Play,
  Plus,
  ScanFace,
  Shield,
  ShieldCheck,
  Square,
  Trash2,
  UserCheck,
  Wifi,
} from 'lucide-react';
import { apiRequest, SUPER_ADMIN_EMAIL } from '../lib/api';
import {
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
  CAMPUS_BACKDROPS,
  Course,
  getAttendanceRemark,
  SessionEscalation,
  SessionStatus,
  SessionType,
  SystemSettings,
  UserProfile,
  WifiNetwork,
} from '../types/attendance';
import { AdminConsoleView } from './AdminConsoleView';
import { AssetKitView } from './AssetKitView';
import { ReportsEligibilityView } from './ReportsEligibilityView';
import { VerificationTerminalModal } from './VerificationTerminalModal';

interface SofascoreDashboardProps {
  profile: UserProfile;
  settings: SystemSettings;
  onSettingsUpdated: (next: SystemSettings) => void;
  onProfileUpdated: (updated: Partial<UserProfile>) => void;
  onSessionExpired?: (message?: string) => void;
  onSignOut: () => Promise<void>;
}

type NavSection = 'live' | 'attendance' | 'reports' | 'assets' | 'admin';
type RoleVisualKey = 'student' | 'staff' | 'admin';

export const SofascoreDashboard: React.FC<SofascoreDashboardProps> = ({
  profile,
  settings,
  onSettingsUpdated,
  onProfileUpdated,
  onSessionExpired,
  onSignOut,
}) => {
  const isStudent = profile.role === 'student';
  const isActiveStudent = isStudent && profile.status === 'active';
  const isSuperAdmin =
    profile.role === 'super_admin' ||
    profile.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
  const isAdmin =
    isSuperAdmin || (profile.role === 'admin' && profile.status === 'active');
  const isStaffOrAdmin =
    isAdmin || (profile.role === 'lecturer' && profile.status === 'active');

  const roleKey: RoleVisualKey = isAdmin ? 'admin' : isStudent ? 'student' : 'staff';

  const roleTheme = useMemo(() => {
    if (roleKey === 'admin') {
      return {
        label: isSuperAdmin ? 'Super Admin Governance' : 'Administrator Governance',
        workspaceTitle: 'Campus Governance & System Control',
        scrim: 'from-[#1C0D06]/75 via-[#0A0F1A]/48 to-[#EA580C]/35',
        cardGlass: 'bg-[#1C0D06]/40 backdrop-blur-md border border-[#FB923C]/25 text-white',
        cardGlassSoft: 'bg-[#0A0F1A]/35 backdrop-blur-md border border-white/15 text-white',
        subGlass: 'bg-white/10 border border-white/15',
        headerLogoBg: 'bg-[#EA580C]',
        navActiveBorder: 'border-[#FB923C] text-white font-semibold',
        mobileActiveBg: 'bg-[#EA580C] text-white font-semibold',
        accentText: 'text-[#FB923C]',
        accentBorder: 'border-[#FB923C]/40',
        primaryBtn: 'bg-[#EA580C] hover:bg-[#C2410C] text-white',
        activeFilterBtn: 'bg-[#EA580C] text-white font-semibold',
        headerBadgeBg: 'bg-[#EA580C]/25 border border-[#FB923C]/40 text-[#FED7AA]',
        selectedRow: 'bg-[#EA580C]/20 border-l-2 border-l-[#FB923C]',
        glassInput:
          'bg-[#0A0F1A]/65 border border-white/25 text-white placeholder:text-slate-300/70 focus:outline-none focus:ring-2 focus:ring-[#FB923C]',
      };
    }
    if (roleKey === 'staff') {
      return {
        label: 'Lecturer Teaching Desk',
        workspaceTitle: 'Live Session Delivery & Roster Desk',
        scrim: 'from-[#051B16]/75 via-[#0A0F1A]/48 to-[#059669]/35',
        cardGlass: 'bg-[#051B16]/40 backdrop-blur-md border border-[#34D399]/25 text-white',
        cardGlassSoft: 'bg-[#0A0F1A]/35 backdrop-blur-md border border-white/15 text-white',
        subGlass: 'bg-white/10 border border-white/15',
        headerLogoBg: 'bg-[#059669]',
        navActiveBorder: 'border-[#34D399] text-white font-semibold',
        mobileActiveBg: 'bg-[#059669] text-white font-semibold',
        accentText: 'text-[#34D399]',
        accentBorder: 'border-[#34D399]/40',
        primaryBtn: 'bg-[#059669] hover:bg-[#047857] text-white',
        activeFilterBtn: 'bg-[#059669] text-white font-semibold',
        headerBadgeBg: 'bg-[#059669]/25 border border-[#34D399]/40 text-[#A7F3D0]',
        selectedRow: 'bg-[#059669]/20 border-l-2 border-l-[#34D399]',
        glassInput:
          'bg-[#0A0F1A]/65 border border-white/25 text-white placeholder:text-slate-300/70 focus:outline-none focus:ring-2 focus:ring-[#34D399]',
      };
    }
    return {
      label: 'Student Attendance Portal',
      workspaceTitle: 'Biometric Check-In & Term Standing',
      scrim: 'from-[#07152B]/75 via-[#0A0F1A]/48 to-[#0056D2]/35',
      cardGlass: 'bg-[#07152B]/40 backdrop-blur-md border border-[#60A5FA]/25 text-white',
      cardGlassSoft: 'bg-[#0A0F1A]/35 backdrop-blur-md border border-white/15 text-white',
      subGlass: 'bg-white/10 border border-white/15',
      headerLogoBg: 'bg-[#0056D2]',
      navActiveBorder: 'border-[#38BDF8] text-white font-semibold',
      mobileActiveBg: 'bg-[#0056D2] text-white font-semibold',
      accentText: 'text-[#38BDF8]',
      accentBorder: 'border-[#38BDF8]/40',
      primaryBtn: 'bg-[#0056D2] hover:bg-[#0044A8] text-white',
      activeFilterBtn: 'bg-[#0056D2] text-white font-semibold',
      headerBadgeBg: 'bg-[#0056D2]/25 border border-[#38BDF8]/40 text-[#BAE6FD]',
      selectedRow: 'bg-[#0056D2]/25 border-l-2 border-l-[#38BDF8]',
      glassInput:
        'bg-[#0A0F1A]/65 border border-white/25 text-white placeholder:text-slate-300/70 focus:outline-none focus:ring-2 focus:ring-[#38BDF8]',
    };
  }, [roleKey, isSuperAdmin]);

  const [navSection, setNavSection] = useState<NavSection>(() =>
    isAdmin ? 'admin' : 'live'
  );
  const [backdropIndex, setBackdropIndex] = useState(0);
  const currentBackdrop = CAMPUS_BACKDROPS[backdropIndex];

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setBackdropIndex((prev) => (prev + 1) % CAMPUS_BACKDROPS.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [selectedSessionRecords, setSelectedSessionRecords] = useState<AttendanceRecord[]>([]);
  const [selectedEscalations, setSelectedEscalations] = useState<SessionEscalation[]>([]);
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

  // Inline correction guardrail state (Abuse of corrections: required reason; old -> new; who; when)
  const [pendingCorrection, setPendingCorrection] = useState<{
    rec: AttendanceRecord;
    nextStatus: AttendanceStatus;
    reason: string;
  } | null>(null);

  // Sidebar Wi-Fi + GPS quick manager (staff & admins)
  const [showWifiManager, setShowWifiManager] = useState(false);
  const [wifiSsidInput, setWifiSsidInput] = useState('');
  const [wifiLocInput, setWifiLocInput] = useState('');
  const [wifiLatInput, setWifiLatInput] = useState(String(settings.coictLat));
  const [wifiLngInput, setWifiLngInput] = useState(String(settings.coictLng));
  const [wifiRadiusInput, setWifiRadiusInput] = useState(String(settings.maxRadiusMeters || 150));
  const [wifiBusy, setWifiBusy] = useState(false);
  const [wifiLocating, setWifiLocating] = useState(false);
  const [wifiError, setWifiError] = useState<string | null>(null);

  const sessionExpiredRef = useRef(false);

  const handlePossibleAuthError = useCallback(
    (err: unknown): boolean => {
      const typed = err as { status?: number; message?: string } | undefined;
      if (typed?.status === 401) {
        if (!sessionExpiredRef.current) {
          sessionExpiredRef.current = true;
          onSessionExpired?.(typed.message || 'Your session expired. Please sign in again.');
        }
        return true;
      }
      return false;
    },
    [onSessionExpired]
  );

  const fetchCoreData = useCallback(async () => {
    if (sessionExpiredRef.current) return;
    try {
      const [cList, sList, mList, settingsRes] = await Promise.all([
        apiRequest<Course[]>('/api/courses'),
        apiRequest<AttendanceSession[]>('/api/sessions'),
        apiRequest<AttendanceRecord[]>('/api/my-records'),
        apiRequest<SystemSettings>('/api/settings'),
      ]);
      setCourses(cList);
      setSessions(sList);
      setMyRecords(mList);
      onSettingsUpdated(settingsRes);
      if (sList.length > 0) {
        setSelectedSessionId((prev) =>
          prev && sList.some((s) => s.id === prev) ? prev : sList[0].id
        );
      } else {
        setSelectedSessionId(null);
      }
    } catch (err) {
      if (handlePossibleAuthError(err)) return;
      console.error('Failed to refresh live sessions:', err);
    }
  }, [onSettingsUpdated, handlePossibleAuthError]);

  const fetchSessionRecords = useCallback(
    async (sessionId: string) => {
      if (sessionExpiredRef.current) return;
      try {
        const recs = await apiRequest<AttendanceRecord[]>(
          `/api/sessions/${sessionId}/records`
        );
        setSelectedSessionRecords(recs);
        if (isStaffOrAdmin) {
          const escalations = await apiRequest<SessionEscalation[]>(
            `/api/sessions/${sessionId}/escalations`
          );
          setSelectedEscalations(escalations);
        } else {
          setSelectedEscalations([]);
        }
      } catch (err) {
        if (handlePossibleAuthError(err)) return;
        setSelectedSessionRecords([]);
        setSelectedEscalations([]);
      }
    },
    [isStaffOrAdmin, handlePossibleAuthError]
  );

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

  const myWeeklyByCourse = useMemo(() => {
    const getWeekLabel = (dateStr: string) => {
      const d = new Date(`${dateStr}T00:00:00Z`);
      if (Number.isNaN(d.getTime())) return 'Current Week';
      const dayNum = d.getUTCDay() || 7;
      d.setUTCDate(d.getUTCDate() + 4 - dayNum);
      const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
      const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
      return `Week ${weekNo} (${d.getUTCFullYear()})`;
    };

    const buckets = new Map<
      string,
      { courseCode: string; courseTitle: string; weekLabel: string; attended: number; total: number }
    >();

    for (const s of sessions) {
      if (s.status === 'scheduled') continue;
      const weekLabel = getWeekLabel(s.dateStr);
      const key = `${s.courseCode}::${weekLabel}`;
      const bucket = buckets.get(key) || {
        courseCode: s.courseCode,
        courseTitle: s.courseTitle,
        weekLabel,
        attended: 0,
        total: 0,
      };
      const rec = myRecords.find((r) => r.sessionId === s.id);
      if (rec || s.status === 'closed' || s.status === 'open') {
        bucket.total++;
        if (rec && (rec.status === 'present' || rec.status === 'late' || rec.status === 'excused')) {
          bucket.attended++;
        }
      }
      buckets.set(key, bucket);
    }

    return Array.from(buckets.values()).map((b) => {
      const pct = b.total > 0 ? Math.round((b.attended / b.total) * 100) : 100;
      return {
        ...b,
        percentage: pct,
        remark: getAttendanceRemark(pct),
      };
    });
  }, [sessions, myRecords]);

  const todaysSessions = useMemo(
    () => sessions.filter((s) => s.dateStr === todayStr),
    [sessions, todayStr]
  );

  const handleOpenCheckIn = (session: AttendanceSession) => {
    setSelectedSessionId(session.id);
    if (!isStudent) {
      setToastMessage('Face registration and biometric check-in are for students only.');
      return;
    }
    if (!isActiveStudent) {
      setToastMessage('Your student account is awaiting administrator approval before biometric enrollment or check-in.');
      return;
    }
    if (!profile.hasBiometricTemplate) {
      setToastMessage('Enroll your facial template first before checking into a session.');
      setModalMode('enroll');
      return;
    }
    setModalMode('checkin');
  };

  const handleDeleteOwnBiometricTemplate = async () => {
    try {
      await apiRequest(`/api/biometrics/${profile.uid}`, { method: 'DELETE' });
      onProfileUpdated({ hasBiometricTemplate: false });
      setToastMessage('Your encrypted facial biometric template has been deleted.');
    } catch (err) {
      setToastMessage(err instanceof Error ? err.message : 'Unable to delete biometric template.');
    }
  };

  const handleUseCurrentGpsForWifi = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setWifiError('Browser GPS geolocation is unavailable on this device.');
      return;
    }
    setWifiLocating(true);
    setWifiError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setWifiLatInput(pos.coords.latitude.toFixed(6));
        setWifiLngInput(pos.coords.longitude.toFixed(6));
        setWifiLocating(false);
      },
      (err) => {
        setWifiError(`GPS capture failed: ${err.message}. Enter coordinates manually.`);
        setWifiLocating(false);
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 0 }
    );
  };

  const handleAddWifiFromSidebar = async (e: React.FormEvent) => {
    e.preventDefault();
    setWifiError(null);
    const trimmedSsid = wifiSsidInput.trim();
    const lat = Number(wifiLatInput);
    const lng = Number(wifiLngInput);
    const radius = Number(wifiRadiusInput) || 150;
    if (!trimmedSsid) {
      setWifiError('Enter the campus Wi-Fi SSID.');
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setWifiError('Enter valid GPS latitude and longitude.');
      return;
    }
    setWifiBusy(true);
    try {
      const res = await apiRequest<{ network: WifiNetwork; settings: SystemSettings }>('/api/wifi', {
        method: 'POST',
        body: JSON.stringify({
          ssid: trimmedSsid,
          locationName: wifiLocInput.trim() || 'Campus Access Point',
          latitude: lat,
          longitude: lng,
          radiusMeters: radius,
        }),
      });
      onSettingsUpdated(res.settings);
      setWifiSsidInput('');
      setWifiLocInput('');
      setToastMessage(`Registered Wi-Fi "${res.network.ssid}" (${res.network.radiusMeters}m GPS radius).`);
    } catch (err) {
      setWifiError(err instanceof Error ? err.message : 'Failed to register Wi-Fi network.');
    } finally {
      setWifiBusy(false);
    }
  };

  const handleRemoveWifiFromSidebar = async (net: WifiNetwork) => {
    setWifiError(null);
    setWifiBusy(true);
    try {
      const res = await apiRequest<{ removed: WifiNetwork; settings: SystemSettings }>(
        `/api/wifi/${encodeURIComponent(net.id)}`,
        { method: 'DELETE' }
      );
      onSettingsUpdated(res.settings);
      setToastMessage(`Removed Wi-Fi "${res.removed.ssid}". Students can no longer check in via this network.`);
    } catch (err) {
      setWifiError(err instanceof Error ? err.message : 'Failed to remove Wi-Fi network.');
    } finally {
      setWifiBusy(false);
    }
  };

  const handleToggleSelectedSessionStatus = async (nextStatus: 'open' | 'closed') => {
    if (!selectedSession) return;
    try {
      const res = await apiRequest<AttendanceSession & { resolvedAbsences?: number }>(
        `/api/sessions/${selectedSession.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const resolvedNote =
        nextStatus === 'closed' && res.resolvedAbsences && res.resolvedAbsences > 0
          ? ` Resolved ${res.resolvedAbsences} absent record(s).`
          : '';
      setToastMessage(`Session ${selectedSession.courseCode} marked ${nextStatus.toUpperCase()}.${resolvedNote}`);
      await Promise.all([fetchCoreData(), fetchSessionRecords(selectedSession.id)]);
    } catch (err) {
      setToastMessage(err instanceof Error ? err.message : 'Unable to update session status.');
    }
  };

  const handleResolveEscalation = async (
    esc: SessionEscalation,
    chosenStatus: 'present' | 'late' | 'excused'
  ) => {
    if (!selectedSession) return;
    try {
      await apiRequest(`/api/sessions/${selectedSession.id}/manual`, {
        method: 'POST',
        body: JSON.stringify({
          studentUid: esc.studentUid,
          registrationNumber: esc.registrationNumber,
          studentName: esc.studentName,
          status: chosenStatus,
          manualReason: `Flagged 3-attempt biometric fallback verified in person (${esc.attempts} attempts failed)`,
        }),
      });
      setToastMessage(
        `Resolved escalated student ${esc.studentName} (${esc.registrationNumber}) as ${chosenStatus.toUpperCase()}.`
      );
      await Promise.all([fetchSessionRecords(selectedSession.id), fetchCoreData()]);
    } catch (err) {
      setToastMessage(err instanceof Error ? err.message : 'Unable to save fallback mark.');
    }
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

    try {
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
    } catch (err) {
      setToastMessage(err instanceof Error ? err.message : 'Unable to save manual attendance.');
    }
  };

  const handleStartRecordCorrection = (
    rec: AttendanceRecord,
    nextStatus: AttendanceStatus
  ) => {
    if (nextStatus === rec.status) return;
    setPendingCorrection({
      rec,
      nextStatus,
      reason: '',
    });
  };

  const handleConfirmRecordCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession || !pendingCorrection) return;
    if (pendingCorrection.reason.trim().length < 3) {
      setToastMessage('Enter a clear audit reason (min 3 characters) before saving correction.');
      return;
    }
    try {
      await apiRequest(
        `/api/sessions/${selectedSession.id}/records/${pendingCorrection.rec.studentUid}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: pendingCorrection.nextStatus,
            manualReason: pendingCorrection.reason.trim(),
          }),
        }
      );
      setToastMessage(
        `Corrected ${pendingCorrection.rec.studentName}: ${pendingCorrection.rec.status} -> ${pendingCorrection.nextStatus}.`
      );
      setPendingCorrection(null);
      await fetchSessionRecords(selectedSession.id);
    } catch (err) {
      setToastMessage(err instanceof Error ? err.message : 'Unable to save status correction.');
    }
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

  const openSessionsCount = useMemo(
    () => sessions.filter((s) => s.status === 'open').length,
    [sessions]
  );

  const navLinks: ReadonlyArray<{ id: NavSection; label: string }> =
    roleKey === 'admin'
      ? [
          { id: 'admin', label: 'Admin Console' },
          { id: 'live', label: 'Live Sessions' },
          { id: 'reports', label: 'Reports & Eligibility' },
          ...(isSuperAdmin ? [{ id: 'assets' as const, label: 'Code & Assets' }] : []),
        ]
      : roleKey === 'staff'
        ? [
            { id: 'live', label: 'Teaching Desk' },
            { id: 'reports', label: 'Reports & Eligibility' },
          ]
        : [
            { id: 'live', label: 'Check-In Feed' },
            { id: 'attendance', label: 'My Attendance' },
          ];

  const RoleIcon =
    roleKey === 'admin' ? Shield : roleKey === 'staff' ? BookOpen : GraduationCap;

  return (
    <div className="relative min-h-screen bg-[#060B14] text-white flex flex-col overflow-x-hidden">
      {/* Full-bleed campus slideshow backdrop behind the entire post-login workspace */}
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        {CAMPUS_BACKDROPS.map((bg, idx) => (
          <img
            key={bg.id}
            src={bg.src}
            alt=""
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-1000 ease-in-out ${
              idx === backdropIndex ? 'opacity-65' : 'opacity-0'
            }`}
          />
        ))}
        <div className={`absolute inset-0 bg-gradient-to-br ${roleTheme.scrim}`} />
      </div>

      <header className="sticky top-0 z-30 bg-[#0A0F1A]/45 backdrop-blur-xl text-white border-b border-white/15">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setNavSection(roleKey === 'admin' ? 'admin' : 'live')}
              className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2.5 cursor-pointer"
            >
              <span
                className={`w-8 h-8 rounded-lg ${roleTheme.headerLogoBg} flex items-center justify-center shadow-sm`}
              >
                <ShieldCheck className="w-5 h-5 text-white" aria-hidden="true" />
              </span>
              <span>UDSM Presence</span>
            </button>
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap ${roleTheme.headerBadgeBg}`}
            >
              <RoleIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {roleKey === 'admin' ? 'Admin' : roleKey === 'staff' ? 'Staff' : 'Student'}
              </span>
            </span>
          </div>

          <nav
            aria-label="Primary sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-200"
          >
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => setNavSection(link.id)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  navSection === link.id
                    ? roleTheme.navActiveBorder
                    : 'border-transparent hover:text-white'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {isActiveStudent && (
              <button
                type="button"
                onClick={() => setModalMode('enroll')}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-display font-semibold whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer ${
                  profile.hasBiometricTemplate
                    ? 'bg-white/15 hover:bg-white/25 border border-white/25 text-white'
                    : 'bg-[#EA580C] hover:bg-[#C2410C] text-white'
                }`}
              >
                <ScanFace className="w-4 h-4" aria-hidden="true" />
                <span>{profile.hasBiometricTemplate ? 'Face Enrolled' : 'Enroll Face'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              className="min-h-[40px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        <div className="md:hidden flex items-center gap-2 px-4 py-2 border-t border-white/15 overflow-x-auto text-xs">
          {navLinks.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => setNavSection(link.id)}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap cursor-pointer ${
                navSection === link.id ? roleTheme.mobileActiveBg : 'text-slate-200'
              }`}
            >
              {link.label}
            </button>
          ))}
        </div>
      </header>

      {/* Role-Specific Transparent Identity & Command Strip */}
      <section className="relative z-10 border-b border-white/15 bg-black/20 backdrop-blur-sm">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs text-slate-200 flex flex-wrap items-center gap-2">
              <span className={`font-semibold uppercase tracking-wide ${roleTheme.accentText}`}>
                {roleTheme.label}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-white">{profile.displayName}</span>
              {profile.registrationNumber && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular text-slate-100">
                    {profile.registrationNumber}
                  </span>
                  {isStudent && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          profile.registrarVerified
                            ? 'text-[#38BDF8] font-semibold'
                            : 'text-amber-300 font-semibold'
                        }
                      >
                        {profile.registrarVerified ? 'Registrar Verified' : 'Pending Registrar Match'}
                      </span>
                    </>
                  )}
                </>
              )}
              {profile.staffId && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular text-slate-100">
                    {profile.staffId}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="text-slate-300">{profile.email}</span>
            </div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-white">
              {roleTheme.workspaceTitle}
              <span className="hidden sm:inline font-normal text-sm text-slate-300 ml-2.5">
                — {currentBackdrop.title}
              </span>
            </h1>
          </div>

          {/* Distinct Role Summary Strip */}
          {roleKey === 'student' ? (
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
              <div className="px-3 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/20">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">
                  Face Biometric
                </div>
                <div
                  className={`text-xs font-bold mt-0.5 ${
                    profile.hasBiometricTemplate ? 'text-[#38BDF8]' : 'text-amber-300'
                  }`}
                >
                  {profile.hasBiometricTemplate ? 'Enrolled Ready' : 'Enrollment Needed'}
                </div>
              </div>
              <div className="px-3 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/20">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">
                  Campus Wi-Fi
                </div>
                <div className="text-xs font-bold font-mono-tabular text-white mt-0.5">
                  {settings.wifiNetworks.length} Active
                </div>
              </div>
              <div className="px-3 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/20">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">
                  My Standing
                </div>
                <div className="text-xs font-bold font-mono-tabular text-[#38BDF8] mt-0.5">
                  {myAttendanceRate}% · {myRemark.label}
                </div>
              </div>
            </div>
          ) : roleKey === 'staff' ? (
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
              <div className="px-3 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/20">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">
                  Open Live
                </div>
                <div className="text-xs font-bold font-mono-tabular text-[#34D399] mt-0.5">
                  {openSessionsCount} Session{openSessionsCount === 1 ? '' : 's'}
                </div>
              </div>
              <div className="px-3 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/20">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">
                  Escalations
                </div>
                <div
                  className={`text-xs font-bold font-mono-tabular mt-0.5 ${
                    selectedEscalations.length > 0 ? 'text-amber-300' : 'text-white'
                  }`}
                >
                  {selectedEscalations.length} Flagged
                </div>
              </div>
              <div className="px-3 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/20">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">
                  Wi-Fi Hotspots
                </div>
                <div className="text-xs font-bold font-mono-tabular text-white mt-0.5">
                  {settings.wifiNetworks.length} Registered
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
              <div className="px-3 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/20">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">Courses</div>
                <div className="text-xs font-bold font-mono-tabular text-white mt-0.5">
                  {courses.length}
                </div>
              </div>
              <div className="px-3 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/20">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">Sessions</div>
                <div className="text-xs font-bold font-mono-tabular text-[#FB923C] mt-0.5">
                  {sessions.length} ({openSessionsCount} live)
                </div>
              </div>
              <div className="px-3 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/20">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">
                  Wi-Fi Zones
                </div>
                <div className="text-xs font-bold font-mono-tabular text-white mt-0.5">
                  {settings.wifiNetworks.length}
                </div>
              </div>
              <div className="px-3 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/20">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">
                  Exam Cutoff
                </div>
                <div className="text-xs font-bold font-mono-tabular text-[#FB923C] mt-0.5">
                  {settings.examEligibilityThreshold}%
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {profile.status === 'pending_approval' && (
        <div className="relative z-10 bg-amber-500/20 backdrop-blur-md border-b border-amber-300/35 px-4 sm:px-6 py-3">
          <div className="max-w-[1440px] mx-auto flex items-center gap-2.5 text-sm text-amber-100">
            <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <span>
              Your <strong className="uppercase">{profile.requestedRole || profile.role}</strong> account is awaiting approval from Super Admin ({SUPER_ADMIN_EMAIL}). Meanwhile, you can view live campus sessions.
            </span>
          </div>
        </div>
      )}

      {toastMessage && (
        <div className="relative z-10 max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div
            role="status"
            className="p-3.5 rounded-xl bg-[#0A0F1A]/75 backdrop-blur-xl border border-white/25 text-white text-sm font-medium flex items-center justify-between gap-4 shadow-lg"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className={`w-4 h-4 shrink-0 ${roleTheme.accentText}`} />
              <span>{toastMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-xs underline text-slate-200 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {navSection === 'admin' && isAdmin ? (
          <AdminConsoleView
            profile={profile}
            courses={courses}
            sessions={sessions}
            settings={settings}
            onSettingsUpdated={onSettingsUpdated}
            onRefreshData={fetchCoreData}
          />
        ) : navSection === 'reports' && isStaffOrAdmin ? (
          <ReportsEligibilityView settings={settings} />
        ) : navSection === 'assets' && isSuperAdmin ? (
          <AssetKitView isSuperAdmin={isSuperAdmin} />
        ) : navSection === 'attendance' && isStudent ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-6">
              <div className={`${roleTheme.cardGlass} rounded-2xl p-6 space-y-4`}>
                <h2 className="font-display text-lg font-bold text-white">
                  Term Attendance Standing
                </h2>
                <div className="flex items-baseline justify-between">
                  <span className="font-mono-tabular text-4xl font-bold text-[#38BDF8]">
                    {myAttendanceRate}%
                  </span>
                  <span
                    className={`text-sm font-bold ${
                      myRemark.tone === 'orange'
                        ? 'text-amber-300'
                        : myRemark.tone === 'blue'
                          ? 'text-[#38BDF8]'
                          : 'text-white'
                    }`}
                  >
                    {myRemark.label}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      myRemark.tone === 'orange' ? 'bg-[#FB923C]' : 'bg-[#38BDF8]'
                    }`}
                    style={{ width: `${myAttendanceRate}%` }}
                  />
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {myRemark.meaning} Exam eligibility minimum: {settings.examEligibilityThreshold}%.
                </p>

                <div className="pt-4 border-t border-white/15 space-y-2 text-xs text-slate-200">
                  <div className="font-semibold text-white">Attendance Band Reference</div>
                  <div className="flex justify-between"><span>90–100%</span><span className="font-semibold text-[#38BDF8]">Excellent</span></div>
                  <div className="flex justify-between"><span>80–89%</span><span className="font-semibold text-[#38BDF8]">Very good</span></div>
                  <div className="flex justify-between"><span>70–79%</span><span className="font-semibold text-white">Satisfactory</span></div>
                  <div className="flex justify-between"><span>60–69%</span><span className="font-semibold text-amber-300">Low</span></div>
                  <div className="flex justify-between"><span>Below 60%</span><span className="font-semibold text-rose-300">At risk</span></div>
                </div>
              </div>

              <div className={`${roleTheme.cardGlass} rounded-2xl p-6 space-y-3`}>
                <h3 className="font-display text-sm font-bold text-white">
                  Biometric Privacy &amp; Consent
                </h3>
                <p className="text-xs text-slate-200 leading-relaxed">
                  Only encrypted 64-number facial descriptors are stored under PDPA 2022 consent. You may re-enroll or delete your facial template at any time.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!isActiveStudent}
                    onClick={() => setModalMode('enroll')}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0056D2] hover:bg-[#0044A8] disabled:bg-white/10 disabled:text-slate-400 text-white text-xs font-semibold cursor-pointer"
                  >
                    {!isActiveStudent
                      ? 'Pending Admin Approval'
                      : profile.hasBiometricTemplate
                        ? 'Update Face Angles'
                        : 'Enroll Face Now'}
                  </button>
                  {isActiveStudent && profile.hasBiometricTemplate && (
                    <button
                      type="button"
                      onClick={handleDeleteOwnBiometricTemplate}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-rose-400/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Template</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 space-y-6">
              <div className={`${roleTheme.cardGlass} rounded-2xl p-6 space-y-3`}>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-white">
                    Today&apos;s Sessions ({todaysSessions.length})
                  </h2>
                  <span className="font-mono-tabular text-xs text-slate-300">{todayStr}</span>
                </div>
                {todaysSessions.length === 0 ? (
                  <p className="text-xs text-slate-300">No campus sessions scheduled for today.</p>
                ) : (
                  <div className="divide-y divide-white/10">
                    {todaysSessions.map((s) => {
                      const rec = myRecords.find((r) => r.sessionId === s.id);
                      return (
                        <div key={s.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                          <div>
                            <div className="font-semibold text-white">
                              <span className="font-mono-tabular text-[#38BDF8]">{s.courseCode}</span> · {s.courseTitle}
                            </div>
                            <div className="text-xs text-slate-300 font-mono-tabular">
                              {s.startTime}–{s.endTime} · {s.room} · {s.wifiSsid}
                            </div>
                          </div>
                          <div>
                            {rec ? (
                              <span className="text-xs font-bold uppercase text-[#38BDF8]">
                                {rec.status}
                              </span>
                            ) : s.status === 'open' ? (
                              <button
                                type="button"
                                onClick={() => handleOpenCheckIn(s)}
                                className="min-h-[34px] px-3 py-1 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold cursor-pointer"
                              >
                                Check In Now
                              </button>
                            ) : (
                              <span className="text-xs uppercase font-semibold text-slate-300">
                                {s.status}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className={`${roleTheme.cardGlass} rounded-2xl p-6 space-y-3`}>
                <h2 className="font-display text-lg font-bold text-white">
                  Weekly Attendance by Course
                </h2>
                {myWeeklyByCourse.length === 0 ? (
                  <p className="text-xs text-slate-300">No active course weeks evaluated yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-white/15 text-xs text-slate-300">
                          <th className="py-2 pr-3 font-semibold">Course</th>
                          <th className="py-2 px-3 font-semibold">Week</th>
                          <th className="py-2 px-3 font-semibold text-right">Attended</th>
                          <th className="py-2 px-3 font-semibold text-right">Rate</th>
                          <th className="py-2 pl-3 font-semibold text-right">Remark</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {myWeeklyByCourse.map((row) => (
                          <tr key={`${row.courseCode}-${row.weekLabel}`}>
                            <td className="py-2.5 pr-3">
                              <span className="font-mono-tabular font-bold text-[#38BDF8]">{row.courseCode}</span>{' '}
                              <span className="text-xs text-slate-200">{row.courseTitle}</span>
                            </td>
                            <td className="py-2.5 px-3 text-xs text-slate-300 font-mono-tabular">
                              {row.weekLabel}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-tabular text-xs text-slate-100">
                              {row.attended}/{row.total}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-white">
                              {row.percentage}%
                            </td>
                            <td className="py-2.5 pl-3 text-right text-xs font-bold">
                              <span
                                className={
                                  row.remark.tone === 'orange'
                                    ? 'text-amber-300'
                                    : row.remark.tone === 'blue'
                                      ? 'text-[#38BDF8]'
                                      : 'text-white'
                                }
                              >
                                {row.remark.label}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className={`${roleTheme.cardGlass} rounded-2xl p-6 space-y-4`}>
                <h2 className="font-display text-lg font-bold text-white">
                  Verified Check-In &amp; Correction History ({myRecords.length})
                </h2>
                {myRecords.length === 0 ? (
                  <div className="py-8 text-center space-y-3">
                    <p className="text-sm text-slate-200">
                      No attendance check-ins recorded yet for your account.
                    </p>
                    <button
                      type="button"
                      onClick={() => setNavSection('live')}
                      className="min-h-[42px] px-4 py-2 rounded-lg bg-[#0056D2] hover:bg-[#0044A8] text-white text-sm font-semibold cursor-pointer"
                    >
                      Browse Open Sessions
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-white/10">
                    {myRecords.map((rec) => (
                      <div
                        key={rec.sessionId}
                        className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                      >
                        <div>
                          <div className="font-semibold text-white font-mono-tabular">
                            {rec.courseCode}
                          </div>
                          <div className="text-xs text-slate-300">
                            Method: {rec.method === 'face_wifi' ? 'Face + Wi-Fi' : 'Manual / Session Resolution'}
                            {rec.method === 'face_wifi' ? ` · Match ${rec.faceMatchScore}%` : ''} ·{' '}
                            {rec.wifiSsid || 'Campus'}
                            {rec.manualReason ? ` · Note: ${rec.manualReason}` : ''}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-bold uppercase ${
                            rec.status === 'present'
                              ? 'text-[#38BDF8]'
                              : rec.status === 'late' || rec.status === 'absent'
                                ? 'text-amber-300'
                                : 'text-slate-200'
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
          </div>
        ) : isStudent ? (
          /* Student-Dedicated Transparent 2-Column Check-In Layout */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section className="lg:col-span-7 space-y-4">
              <div className={`${roleTheme.cardGlass} rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2`}>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setDateFilter('all')}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      dateFilter === 'all'
                        ? 'bg-[#0056D2] text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/15'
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
                        : 'bg-white/10 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    Today ({todayStr})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter(statusFilter === 'open' ? 'all' : 'open')}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      statusFilter === 'open'
                        ? 'bg-[#38BDF8] text-[#0A0F1A]'
                        : 'bg-white/10 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    Open Only ({openSessionsCount})
                  </button>
                </div>

                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search course or venue..."
                  aria-label="Search sessions by course or venue"
                  className={`flex-1 min-w-[160px] min-h-[36px] px-3 py-1 rounded-lg text-xs ${roleTheme.glassInput}`}
                />
              </div>

              {groupedByProgramme.length === 0 ? (
                <div className={`${roleTheme.cardGlass} rounded-2xl p-8 text-center space-y-3`}>
                  <h3 className="font-display text-base font-bold text-white">
                    {sessions.length === 0
                      ? 'No Campus Sessions Scheduled Yet'
                      : 'No Sessions Match Current Filters'}
                  </h3>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {sessions.length === 0
                      ? 'Attendance sessions will appear here once added by an administrator or lecturer.'
                      : 'Reset your date or search filter to view all campus attendance sessions.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {groupedByProgramme.map(([programmeName, progSessions]) => (
                    <div
                      key={programmeName}
                      className={`${roleTheme.cardGlass} rounded-2xl overflow-hidden`}
                    >
                      <div className="px-4 py-2.5 bg-white/10 border-b border-white/15 text-white flex items-center justify-between text-xs font-semibold">
                        <span className="truncate">{programmeName}</span>
                        <span className="font-mono-tabular text-slate-300 shrink-0 ml-2">
                          {progSessions.length}{' '}
                          {progSessions.length === 1 ? 'session' : 'sessions'}
                        </span>
                      </div>

                      <div className="divide-y divide-white/10">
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
                                isSelected ? roleTheme.selectedRow : 'hover:bg-white/10'
                              }`}
                            >
                              <div className="w-24 shrink-0 space-y-0.5">
                                <div className="font-mono-tabular text-xs font-semibold text-white">
                                  {s.startTime}–{s.endTime}
                                </div>
                                <div
                                  className={`text-[11px] font-bold uppercase ${
                                    s.status === 'open'
                                      ? 'text-[#38BDF8]'
                                      : s.status === 'scheduled'
                                        ? 'text-slate-200'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {s.status === 'open' ? 'LIVE OPEN' : s.status}
                                </div>
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-bold text-white truncate">
                                  {s.courseCode} · {s.courseTitle}
                                </div>
                                <div className="text-xs text-slate-300 truncate">
                                  {s.room} · <span className="capitalize">{s.sessionType}</span> ·{' '}
                                  <span className="font-mono-tabular text-[#BAE6FD]">{s.wifiSsid}</span>
                                </div>
                              </div>

                              <div className="shrink-0 flex items-center gap-2">
                                {studentChecked ? (
                                  <span className="text-xs font-bold uppercase text-[#38BDF8]">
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
                                  <ChevronRight className="w-4 h-4 text-slate-300" />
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

            <aside className="lg:col-span-5 space-y-4">
              {selectedSession ? (
                <div className={`${roleTheme.cardGlass} rounded-2xl overflow-hidden`}>
                  <div className="bg-white/10 border-b border-white/15 p-5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono-tabular text-[#38BDF8] font-bold uppercase">
                        {selectedSession.status === 'open'
                          ? 'LIVE SESSION · ACCEPTING CHECK-INS'
                          : selectedSession.status.toUpperCase()}
                      </span>
                      <span className="font-mono-tabular text-slate-200">
                        {selectedSession.dateStr}
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-bold text-white leading-snug">
                      {selectedSession.courseCode} · {selectedSession.courseTitle}
                    </h2>
                    <div className="text-xs text-slate-200 flex flex-wrap items-center gap-2">
                      <span>{selectedSession.room}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{selectedSession.sessionType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {selectedSession.startTime}–{selectedSession.endTime}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 space-y-4">
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className={`p-3 rounded-xl ${roleTheme.subGlass}`}>
                        <div className="text-slate-300 flex items-center gap-1">
                          <Wifi className="w-3.5 h-3.5 text-[#38BDF8]" />
                          <span>Required Wi-Fi</span>
                        </div>
                        <div className="font-mono-tabular font-bold text-white mt-1 truncate">
                          {selectedSession.wifiSsid}
                        </div>
                      </div>
                      <div className={`p-3 rounded-xl ${roleTheme.subGlass}`}>
                        <div className="text-slate-300 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#FB923C]" />
                          <span>Grace / Late Limit</span>
                        </div>
                        <div className="font-mono-tabular font-bold text-white mt-1">
                          +{selectedSession.lateThresholdMinutes} min
                        </div>
                      </div>
                    </div>

                    {myRecordForSelected ? (
                      <div className="p-4 rounded-xl bg-[#0056D2]/25 border border-[#38BDF8]/40 space-y-1">
                        <div className="text-xs font-bold text-[#38BDF8] uppercase">
                          Check-In Recorded · {myRecordForSelected.status}
                        </div>
                        <p className="text-xs text-slate-100">
                          Verified via{' '}
                          {myRecordForSelected.method === 'face_wifi'
                            ? 'Facial Liveness + Wi-Fi'
                            : 'Manual / Session Resolution'}{' '}
                          {myRecordForSelected.method === 'face_wifi' && (
                            <>
                              (Score{' '}
                              <span className="font-mono-tabular">
                                {myRecordForSelected.faceMatchScore}%
                              </span>
                              )
                            </>
                          )}
                          .
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!isActiveStudent || selectedSession.status !== 'open'}
                        onClick={() => handleOpenCheckIn(selectedSession)}
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-white/10 disabled:text-slate-400 text-white font-display font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <ScanFace className="w-4 h-4" />
                        <span>
                          {!isActiveStudent
                            ? 'Pending Admin Approval'
                            : selectedSession.status === 'open'
                              ? profile.hasBiometricTemplate
                                ? 'Verify Face & Wi-Fi Check-In'
                                : 'Enroll Student Face to Check In'
                              : 'Session Not Currently Open'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className={`${roleTheme.cardGlass} rounded-2xl p-6 text-center text-sm text-slate-200`}>
                  Select any session from the feed to inspect check-in status and Wi-Fi requirements.
                </div>
              )}

              {/* Registered Campus Wi-Fi & GPS Zones for Students */}
              <div className={`${roleTheme.cardGlass} rounded-2xl p-4 space-y-3`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#38BDF8]">
                    <Wifi className="w-4 h-4" aria-hidden="true" />
                    <span>Authorized Campus Wi-Fi &amp; GPS Zones</span>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-slate-300">
                    {settings.wifiNetworks.length} zone{settings.wifiNetworks.length === 1 ? '' : 's'}
                  </span>
                </div>

                {settings.wifiNetworks.length === 0 ? (
                  <div className="rounded-xl border border-amber-300/35 bg-amber-500/15 p-3 text-xs text-amber-100">
                    No campus Wi-Fi networks registered yet. Attendance requires connecting to an authorized Wi-Fi and matching its GPS location.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                    {settings.wifiNetworks.map((net) => (
                      <div
                        key={net.id}
                        className={`rounded-xl p-2.5 text-xs space-y-0.5 ${roleTheme.subGlass}`}
                      >
                        <div className="font-mono-tabular font-semibold text-white truncate">
                          {net.ssid}
                        </div>
                        <div className="text-[11px] text-slate-200 flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3 shrink-0 text-[#38BDF8]" aria-hidden="true" />
                          <span className="truncate">{net.locationName}</span>
                        </div>
                        <div className="text-[10px] font-mono-tabular text-slate-300">
                          {net.latitude.toFixed(5)}, {net.longitude.toFixed(5)} · {net.radiusMeters}m GPS
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          </div>
        ) : (
          /* Staff & Admin Transparent 3-Column Operations Workbench */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <aside className="lg:col-span-3 space-y-4">
              <div className={`${roleTheme.cardGlass} rounded-2xl p-4 space-y-4`}>
                <div>
                  <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-300 mb-2.5">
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
                            ? roleTheme.activeFilterBtn
                            : 'text-slate-100 hover:bg-white/10'
                        }`}
                      >
                        <span>{item.label}</span>
                        <span className="font-mono-tabular text-xs opacity-90">{item.count}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-white/15">
                  <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-300 mb-2.5">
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
                            ? 'bg-white text-[#0A0F1A]'
                            : 'bg-white/10 text-slate-200 hover:bg-white/15'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                {programmesList.length > 0 && (
                  <div className="pt-3 border-t border-white/15">
                    <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                      Department / Programme
                    </h2>
                    <select
                      aria-label="Filter by academic programme"
                      value={programmeFilter}
                      onChange={(e) => setProgrammeFilter(e.target.value)}
                      className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs ${roleTheme.glassInput}`}
                    >
                      <option value="all" className="bg-[#0A0F1A] text-white">
                        All CoICT Programmes
                      </option>
                      {programmesList.map((prog) => (
                        <option key={prog} value={prog} className="bg-[#0A0F1A] text-white">
                          {prog}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className={`${roleTheme.cardGlass} rounded-2xl p-4 space-y-3`}>
                <div className="flex items-center justify-between gap-2">
                  <div className={`flex items-center gap-2 text-xs font-bold ${roleTheme.accentText}`}>
                    <Wifi className="w-4 h-4" aria-hidden="true" />
                    <span>Registered Campus Wi-Fi</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowWifiManager((prev) => !prev);
                      setWifiError(null);
                    }}
                    className={`text-[11px] font-semibold hover:underline cursor-pointer ${roleTheme.accentText}`}
                  >
                    {showWifiManager ? 'Done' : 'Manage Wi-Fi'}
                  </button>
                </div>

                {settings.wifiNetworks.length === 0 ? (
                  <div className="rounded-xl border border-amber-300/35 bg-amber-500/15 p-2.5 text-xs text-amber-100">
                    No campus Wi-Fi networks registered yet. Students cannot take attendance until an authorized Wi-Fi and GPS location are added.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {settings.wifiNetworks.map((net) => (
                      <div
                        key={net.id}
                        className={`rounded-xl p-2.5 text-xs flex items-start justify-between gap-2 ${roleTheme.subGlass}`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-mono-tabular font-semibold text-white truncate">
                            {net.ssid}
                          </div>
                          <div className="text-[11px] text-slate-200 flex items-center gap-1 truncate">
                            <MapPin className={`w-3 h-3 shrink-0 ${roleTheme.accentText}`} aria-hidden="true" />
                            <span className="truncate">{net.locationName}</span>
                          </div>
                          <div className="text-[10px] font-mono-tabular text-slate-300">
                            {net.latitude.toFixed(5)}, {net.longitude.toFixed(5)} · {net.radiusMeters}m GPS
                          </div>
                        </div>
                        {showWifiManager && (
                          <button
                            type="button"
                            disabled={wifiBusy}
                            onClick={() => void handleRemoveWifiFromSidebar(net)}
                            title={`Remove ${net.ssid}`}
                            className="shrink-0 p-1.5 rounded-md text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {showWifiManager && (
                  <form onSubmit={handleAddWifiFromSidebar} className="pt-2 border-t border-white/15 space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Add Wi-Fi &amp; GPS Location
                    </div>
                    <input
                      type="text"
                      value={wifiSsidInput}
                      onChange={(e) => setWifiSsidInput(e.target.value)}
                      placeholder="Wi-Fi SSID (e.g. UDSM-CoICT-5GHz)"
                      className={`w-full min-h-[34px] px-2.5 py-1 rounded-lg text-xs ${roleTheme.glassInput}`}
                    />
                    <input
                      type="text"
                      value={wifiLocInput}
                      onChange={(e) => setWifiLocInput(e.target.value)}
                      placeholder="Location (e.g. CoICT Block B)"
                      className={`w-full min-h-[34px] px-2.5 py-1 rounded-lg text-xs ${roleTheme.glassInput}`}
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        step="any"
                        value={wifiLatInput}
                        onChange={(e) => setWifiLatInput(e.target.value)}
                        placeholder="Latitude"
                        aria-label="Wi-Fi GPS Latitude"
                        className={`w-full min-h-[34px] px-2 py-1 rounded-lg text-xs font-mono-tabular ${roleTheme.glassInput}`}
                      />
                      <input
                        type="number"
                        step="any"
                        value={wifiLngInput}
                        onChange={(e) => setWifiLngInput(e.target.value)}
                        placeholder="Longitude"
                        aria-label="Wi-Fi GPS Longitude"
                        className={`w-full min-h-[34px] px-2 py-1 rounded-lg text-xs font-mono-tabular ${roleTheme.glassInput}`}
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={15}
                        max={2000}
                        value={wifiRadiusInput}
                        onChange={(e) => setWifiRadiusInput(e.target.value)}
                        placeholder="Radius (m)"
                        aria-label="Wi-Fi GPS Radius in meters"
                        className={`w-24 min-h-[34px] px-2 py-1 rounded-lg text-xs font-mono-tabular ${roleTheme.glassInput}`}
                      />
                      <button
                        type="button"
                        disabled={wifiLocating}
                        onClick={handleUseCurrentGpsForWifi}
                        className="flex-1 min-h-[34px] px-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        {wifiLocating ? 'Locating...' : 'Use My GPS'}
                      </button>
                    </div>
                    {wifiError && <p className="text-[11px] text-rose-300">{wifiError}</p>}
                    <button
                      type="submit"
                      disabled={wifiBusy}
                      className={`w-full min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer ${roleTheme.primaryBtn}`}
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{wifiBusy ? 'Saving...' : 'Register Wi-Fi'}</span>
                    </button>
                  </form>
                )}

                <div className="pt-2 border-t border-white/15 text-[11px] text-slate-300">
                  Attendance requires connecting to a registered Wi-Fi inside its GPS radius.
                </div>
              </div>
            </aside>

            <section className="lg:col-span-5 space-y-4">
              <div className={`${roleTheme.cardGlass} rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2`}>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setDateFilter('all')}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      dateFilter === 'all'
                        ? 'bg-white text-[#0A0F1A]'
                        : 'text-slate-200 hover:bg-white/10'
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
                        ? roleTheme.activeFilterBtn
                        : 'text-slate-200 hover:bg-white/10'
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
                  className={`flex-1 min-w-[160px] min-h-[36px] px-3 py-1 rounded-lg text-xs ${roleTheme.glassInput}`}
                />
              </div>

              {groupedByProgramme.length === 0 ? (
                <div className={`${roleTheme.cardGlass} rounded-2xl p-8 text-center space-y-3`}>
                  <h3 className="font-display text-base font-bold text-white">
                    {sessions.length === 0
                      ? 'No Campus Sessions Added Yet'
                      : 'No Sessions Match Current Filters'}
                  </h3>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {sessions.length === 0
                      ? 'Courses, venues, and attendance sessions appear here once added in Admin Console.'
                      : 'Clear your active filters to view all campus attendance sessions.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {groupedByProgramme.map(([programmeName, progSessions]) => (
                    <div
                      key={programmeName}
                      className={`${roleTheme.cardGlass} rounded-2xl overflow-hidden`}
                    >
                      <div className="px-4 py-2.5 bg-white/10 border-b border-white/15 text-white flex items-center justify-between text-xs font-semibold">
                        <span className="truncate">{programmeName}</span>
                        <span className="font-mono-tabular text-slate-300 shrink-0 ml-2">
                          {progSessions.length}{' '}
                          {progSessions.length === 1 ? 'session' : 'sessions'}
                        </span>
                      </div>

                      <div className="divide-y divide-white/10">
                        {progSessions.map((s) => {
                          const isSelected = s.id === selectedSessionId;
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
                                isSelected ? roleTheme.selectedRow : 'hover:bg-white/10'
                              }`}
                            >
                              <div className="w-24 shrink-0 space-y-0.5">
                                <div className="font-mono-tabular text-xs font-semibold text-white">
                                  {s.startTime}–{s.endTime}
                                </div>
                                <div
                                  className={`text-[11px] font-bold uppercase ${
                                    s.status === 'open'
                                      ? roleTheme.accentText
                                      : s.status === 'scheduled'
                                        ? 'text-slate-200'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {s.status === 'open' ? 'LIVE OPEN' : s.status}
                                </div>
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-bold text-white truncate">
                                  {s.courseCode} · {s.courseTitle}
                                </div>
                                <div className="text-xs text-slate-300 truncate">
                                  {s.room} · <span className="capitalize">{s.sessionType}</span> ·{' '}
                                  <span className="font-mono-tabular">{s.wifiSsid}</span>
                                </div>
                              </div>

                              <div className="shrink-0 flex items-center gap-2">
                                <ChevronRight className="w-4 h-4 text-slate-300" />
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
                <div className={`${roleTheme.cardGlass} rounded-2xl overflow-hidden`}>
                  <div className="bg-white/10 border-b border-white/15 text-white p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={`font-mono-tabular font-bold uppercase ${roleTheme.accentText}`}>
                        {selectedSession.status === 'open'
                          ? 'LIVE SESSION · ACCEPTING CHECK-INS'
                          : selectedSession.status.toUpperCase()}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular text-slate-200">
                          {selectedSession.dateStr}
                        </span>
                        {selectedSession.status === 'open' ? (
                          <button
                            type="button"
                            onClick={() => handleToggleSelectedSessionStatus('closed')}
                            className="px-2.5 py-1 rounded bg-[#EA580C] hover:bg-[#C2410C] text-white font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Square className="w-3 h-3" />
                            <span>Close Session</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleSelectedSessionStatus('open')}
                            className={`px-2.5 py-1 rounded font-semibold flex items-center gap-1 cursor-pointer ${roleTheme.primaryBtn}`}
                          >
                            <Play className="w-3 h-3" />
                            <span>Open Session</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <h2 className="font-display text-lg font-bold text-white leading-snug">
                      {selectedSession.courseCode} · {selectedSession.courseTitle}
                    </h2>
                    <div className="text-xs text-slate-200 flex flex-wrap items-center gap-2">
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
                      <div className={`p-3 rounded-xl ${roleTheme.subGlass}`}>
                        <div className="text-slate-300 flex items-center gap-1">
                          <Wifi className={`w-3.5 h-3.5 ${roleTheme.accentText}`} />
                          <span>Required Wi-Fi</span>
                        </div>
                        <div className="font-mono-tabular font-bold text-white mt-1 truncate">
                          {selectedSession.wifiSsid}
                        </div>
                      </div>
                      <div className={`p-3 rounded-xl ${roleTheme.subGlass}`}>
                        <div className="text-slate-300 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-amber-300" />
                          <span>Grace / Late Limit</span>
                        </div>
                        <div className="font-mono-tabular font-bold text-white mt-1">
                          +{selectedSession.lateThresholdMinutes} min
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      {selectedEscalations.length > 0 && (
                        <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-300/40 space-y-2.5">
                          <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5 uppercase">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>Flagged 3-Attempt Escalations ({selectedEscalations.length})</span>
                          </div>
                          <div className="space-y-2">
                            {selectedEscalations.map((esc) => (
                              <div
                                key={esc.studentUid}
                                className="p-2.5 rounded-lg bg-[#0A0F1A]/65 border border-amber-300/25 text-xs space-y-2"
                              >
                                <div>
                                  <div className="font-bold text-white">
                                    {esc.studentName}{' '}
                                    <span className={`font-mono-tabular ${roleTheme.accentText}`}>
                                      ({esc.registrationNumber})
                                    </span>
                                  </div>
                                  <div className="text-slate-300 truncate">{esc.lastReason}</div>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleResolveEscalation(esc, 'present')}
                                    className="px-2.5 py-1 rounded bg-[#059669] hover:bg-[#047857] text-white font-semibold cursor-pointer"
                                  >
                                    Mark Present
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleResolveEscalation(esc, 'late')}
                                    className="px-2.5 py-1 rounded bg-[#EA580C] hover:bg-[#C2410C] text-white font-semibold cursor-pointer"
                                  >
                                    Mark Late
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleResolveEscalation(esc, 'excused')}
                                    className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-white font-semibold cursor-pointer"
                                  >
                                    Excused
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-sm font-bold text-white">
                          Live Roster ({selectedSessionRecords.length})
                        </h3>
                        <button
                          type="button"
                          onClick={handleExportSessionCsv}
                          className={`text-xs font-semibold hover:underline flex items-center gap-1 cursor-pointer ${roleTheme.accentText}`}
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Export CSV</span>
                        </button>
                      </div>

                      {selectedSessionRecords.length === 0 ? (
                        <p className="text-xs text-slate-300">
                          No student check-ins recorded for this session yet.
                        </p>
                      ) : (
                        <div className="max-h-56 overflow-y-auto divide-y divide-white/10 border border-white/15 rounded-xl bg-white/5">
                          {selectedSessionRecords.map((rec) => (
                            <div
                              key={rec.studentUid}
                              className="px-3 py-2 text-xs flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-white truncate">
                                  {rec.studentName}
                                </div>
                                <div className="font-mono-tabular text-slate-300 truncate">
                                  {rec.registrationNumber} ·{' '}
                                  {rec.isManual
                                    ? `Manual (${rec.manualReason || 'Override'})`
                                    : rec.status === 'absent'
                                      ? 'Closed Absent'
                                      : `${rec.faceMatchScore}%`}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <select
                                  aria-label={`Attendance status for ${rec.studentName}`}
                                  value={rec.status}
                                  onChange={(e) =>
                                    handleStartRecordCorrection(
                                      rec,
                                      e.target.value as AttendanceStatus
                                    )
                                  }
                                  className="px-2 py-1 rounded border border-white/25 bg-[#0A0F1A]/80 text-white font-semibold text-xs"
                                >
                                  <option value="present" className="bg-[#0A0F1A] text-white">Present</option>
                                  <option value="late" className="bg-[#0A0F1A] text-white">Late</option>
                                  <option value="excused" className="bg-[#0A0F1A] text-white">Excused</option>
                                  <option value="absent" className="bg-[#0A0F1A] text-white">Absent</option>
                                </select>
                                {isAdmin && (
                                  <button
                                    type="button"
                                    aria-label={`Remove record for ${rec.studentName}`}
                                    onClick={() => handleDeleteAttendanceRecord(rec)}
                                    className="p-1.5 rounded border border-rose-400/40 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {pendingCorrection && (
                        <form
                          onSubmit={handleConfirmRecordCorrection}
                          className={`p-3 rounded-xl border space-y-2 text-xs bg-[#0A0F1A]/75 ${roleTheme.accentBorder}`}
                        >
                          <div className="font-semibold text-white">
                            Audit Correction: {pendingCorrection.rec.studentName} (
                            <span className="uppercase">{pendingCorrection.rec.status}</span> →{' '}
                            <span className="uppercase text-amber-300">{pendingCorrection.nextStatus}</span>)
                          </div>
                          <input
                            value={pendingCorrection.reason}
                            onChange={(e) =>
                              setPendingCorrection((prev) =>
                                prev ? { ...prev, reason: e.target.value } : prev
                              )
                            }
                            placeholder="Required correction reason (who / why)..."
                            required
                            className={`w-full min-h-[34px] px-2.5 rounded text-xs ${roleTheme.glassInput}`}
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setPendingCorrection(null)}
                              className="px-2.5 py-1 rounded border border-white/25 text-slate-200 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className={`px-3 py-1 rounded font-semibold cursor-pointer ${roleTheme.primaryBtn}`}
                            >
                              Save Audited Correction
                            </button>
                          </div>
                        </form>
                      )}

                      <form onSubmit={handleManualMark} className="space-y-2 pt-3 border-t border-white/15">
                        <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                          <UserCheck className={`w-3.5 h-3.5 ${roleTheme.accentText}`} />
                          <span>Manual Attendance Fallback (Logged)</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            value={manualRegNo}
                            onChange={(e) => setManualRegNo(e.target.value)}
                            placeholder="Reg. Number"
                            required
                            className={`min-h-[36px] px-2.5 rounded-lg text-xs font-mono-tabular ${roleTheme.glassInput}`}
                          />
                          <input
                            value={manualStudentName}
                            onChange={(e) => setManualStudentName(e.target.value)}
                            placeholder="Student Name"
                            required
                            className={`min-h-[36px] px-2.5 rounded-lg text-xs ${roleTheme.glassInput}`}
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <select
                            value={manualStatus}
                            onChange={(e) =>
                              setManualStatus(e.target.value as AttendanceStatus)
                            }
                            className={`min-h-[36px] px-2 rounded-lg text-xs ${roleTheme.glassInput}`}
                          >
                            <option value="present" className="bg-[#0A0F1A] text-white">Present</option>
                            <option value="late" className="bg-[#0A0F1A] text-white">Late</option>
                            <option value="excused" className="bg-[#0A0F1A] text-white">Excused</option>
                          </select>
                          <input
                            value={manualReason}
                            onChange={(e) => setManualReason(e.target.value)}
                            placeholder="Audit reason (required)"
                            required
                            className={`col-span-2 min-h-[36px] px-2.5 rounded-lg text-xs ${roleTheme.glassInput}`}
                          />
                        </div>
                        <button
                          type="submit"
                          className={`w-full min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${roleTheme.primaryBtn}`}
                        >
                          Save Manual Attendance Record
                        </button>
                      </form>
                    </div>
                  </div>
                </div>
              ) : (
                <div className={`${roleTheme.cardGlass} rounded-2xl p-6 text-center text-sm text-slate-200`}>
                  Select any session from the feed to inspect live attendance and roster controls.
                </div>
              )}
            </aside>
          </div>
        )}
      </main>

      {modalMode && isActiveStudent && (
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
