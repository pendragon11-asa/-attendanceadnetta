import React, { useEffect, useMemo, useState } from 'react';
import {
  Upload,
  FileSpreadsheet,
  Download,
  Users,
  CheckCircle2,
  XCircle,
  Plus,
  Wifi,
  FileText,
  Trash2,
  Play,
  Square,
  UserPlus,
  Search,
  Building2,
  Pencil,
  BookOpen,
  AlertCircle,
  MapPin,
  KeyRound,
} from 'lucide-react';
import { apiRequest, SUPER_ADMIN_EMAIL } from '../lib/api';
import {
  AttendanceSession,
  AuditLog,
  Course,
  OfficialStudent,
  SessionStatus,
  SessionType,
  SystemSettings,
  UserProfile,
  UserRole,
  Venue,
  WifiNetwork,
} from '../types/attendance';

interface AdminConsoleViewProps {
  profile: UserProfile;
  courses: Course[];
  sessions: AttendanceSession[];
  settings: SystemSettings;
  onSettingsUpdated: (next: SystemSettings) => void;
  onRefreshData: () => Promise<void>;
}

interface ParsedCsvRow {
  regNumber: string;
  fullName: string;
  programme: string;
  yearOfStudy: string;
  email: string;
  academicStatus: 'active' | 'suspended' | 'graduated';
  valid: boolean;
  error?: string;
}

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({
  profile,
  courses,
  sessions,
  settings,
  onSettingsUpdated,
  onRefreshData,
}) => {
  const isSuperAdmin =
    profile.role === 'super_admin' ||
    profile.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
  const isPrivileged =
    isSuperAdmin || (profile.role === 'admin' && profile.status === 'active');

  const [activeTab, setActiveTab] = useState<
    'csv' | 'users' | 'sessions' | 'venues' | 'wifi' | 'audit'
  >('csv');

  const [adminBanner, setAdminBanner] = useState<{
    tone: 'blue' | 'orange';
    text: string;
  } | null>(null);

  // Core Admin Collections
  const [officialStudents, setOfficialStudents] = useState<OfficialStudent[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [venuesList, setVenuesList] = useState<Venue[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loadingAdminData, setLoadingAdminData] = useState(false);

  // Student CSV & Individual Add/Edit State
  const [csvPreview, setCsvPreview] = useState<ParsedCsvRow[]>([]);
  const [importingCsv, setImportingCsv] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [editingStudentReg, setEditingStudentReg] = useState<string | null>(null);
  const [singleRegNumber, setSingleRegNumber] = useState('');
  const [singleFullName, setSingleFullName] = useState('');
  const [singleProgramme, setSingleProgramme] = useState('BSc in Computer Science');
  const [singleYear, setSingleYear] = useState('Year 3');
  const [singleEmail, setSingleEmail] = useState('');
  const [singleStatus, setSingleStatus] = useState<'active' | 'suspended' | 'graduated'>('active');
  const [savingSingle, setSavingSingle] = useState(false);

  // Direct Add Lecturer / User State
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<'lecturer' | 'student' | 'admin'>('lecturer');
  const [newUserRegNo, setNewUserRegNo] = useState('');
  const [newUserStaffId, setNewUserStaffId] = useState('');
  const [newUserProgramme, setNewUserProgramme] = useState('BSc in Computer Science');
  const [newUserYear, setNewUserYear] = useState('Year 3');
  const [creatingUser, setCreatingUser] = useState(false);

  // Super Admin Email & Password Update State
  const [credTarget, setCredTarget] = useState<UserProfile | null>(null);
  const [credEmail, setCredEmail] = useState('');
  const [credPassword, setCredPassword] = useState('');
  const [credConfirmPassword, setCredConfirmPassword] = useState('');
  const [credError, setCredError] = useState<string | null>(null);
  const [savingCreds, setSavingCreds] = useState(false);

  // Course (Lecture/Module) Add/Edit State
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseCode, setCourseCode] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [courseDept, setCourseDept] = useState('');
  const [courseProg, setCourseProg] = useState('');
  const [courseLecturerUid, setCourseLecturerUid] = useState('');
  const [courseLecturerName, setCourseLecturerName] = useState('');
  const [savingCourse, setSavingCourse] = useState(false);

  // Session Add/Edit State
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedVenueId, setSelectedVenueId] = useState('');
  const [sessionType, setSessionType] = useState<SessionType>('lecture');
  const [sessionRoom, setSessionRoom] = useState('');
  const [sessionSsid, setSessionSsid] = useState('');
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sessionStart, setSessionStart] = useState('08:00');
  const [sessionEnd, setSessionEnd] = useState('10:00');
  const [sessionLecturerUid, setSessionLecturerUid] = useState('');
  const [sessionLecturerName, setSessionLecturerName] = useState('');
  const [sessionStatus, setSessionStatus] = useState<SessionStatus>('open');
  const [sessionLateMin, setSessionLateMin] = useState(settings.defaultLateLectureMin);
  const [savingSession, setSavingSession] = useState(false);

  // Venue Add/Edit State
  const [editingVenueId, setEditingVenueId] = useState<string | null>(null);
  const [venueName, setVenueName] = useState('');
  const [venueBuilding, setVenueBuilding] = useState('');
  const [venueZone, setVenueZone] = useState('');
  const [venueSsid, setVenueSsid] = useState('');
  const [venueCapacity, setVenueCapacity] = useState(100);
  const [savingVenue, setSavingVenue] = useState(false);

  // Settings & Registered Wi-Fi State
  const [campusName, setCampusName] = useState(settings.campusName);
  const [radiusMeters, setRadiusMeters] = useState(settings.maxRadiusMeters);
  const [lateLecture, setLateLecture] = useState(settings.defaultLateLectureMin);
  const [lateTutorial, setLateTutorial] = useState(settings.defaultLateTutorialMin);
  const [latePractical, setLatePractical] = useState(settings.defaultLatePracticalMin);
  const [examThreshold, setExamThreshold] = useState(settings.examEligibilityThreshold);
  const [savingSettings, setSavingSettings] = useState(false);

  const [wifiSsidInput, setWifiSsidInput] = useState('');
  const [wifiLocationInput, setWifiLocationInput] = useState('');
  const [wifiLatInput, setWifiLatInput] = useState(String(settings.coictLat));
  const [wifiLngInput, setWifiLngInput] = useState(String(settings.coictLng));
  const [wifiRadiusInput, setWifiRadiusInput] = useState(150);
  const [savingWifi, setSavingWifi] = useState(false);
  const [capturingWifiGps, setCapturingWifiGps] = useState(false);

  // Two-step inline confirmation for bulk removal
  const [confirmBulkAction, setConfirmBulkAction] = useState<
    'students' | 'lecturers' | 'sessions' | 'venues' | 'wifi' | null
  >(null);
  const [bulkRemoving, setBulkRemoving] = useState(false);

  const notify = (text: string, tone: 'blue' | 'orange' = 'blue') => {
    setAdminBanner({ text, tone });
  };

  useEffect(() => {
    setCampusName(settings.campusName);
    setRadiusMeters(settings.maxRadiusMeters);
    setLateLecture(settings.defaultLateLectureMin);
    setLateTutorial(settings.defaultLateTutorialMin);
    setLatePractical(settings.defaultLatePracticalMin);
    setExamThreshold(settings.examEligibilityThreshold);
  }, [settings]);

  const loadAdminCollections = async () => {
    setLoadingAdminData(true);
    try {
      const [stuList, usrList, venList, logList] = await Promise.all([
        apiRequest<OfficialStudent[]>('/api/official-students'),
        apiRequest<UserProfile[]>('/api/admin/users'),
        apiRequest<Venue[]>('/api/venues'),
        apiRequest<AuditLog[]>('/api/admin/audit-logs'),
      ]);
      setOfficialStudents(stuList);
      setUsersList(usrList);
      setVenuesList(venList);
      setAuditLogs(logList);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load admin records.', 'orange');
    } finally {
      setLoadingAdminData(false);
    }
  };

  useEffect(() => {
    if (!isPrivileged) return;
    void loadAdminCollections();
  }, [isPrivileged]);

  const activeLecturers = useMemo(
    () =>
      usersList.filter(
        (u) =>
          (u.role === 'lecturer' || u.role === 'admin' || u.role === 'super_admin') &&
          u.status === 'active'
      ),
    [usersList]
  );

  // ---------- STUDENT REGISTRY HANDLERS ----------
  const handleDownloadSampleCsv = () => {
    const sample = [
      'registrationNumber,fullName,programme,yearOfStudy,email,academicStatus',
      '2023-04-04512,Amina Hassan Juma,BSc in Computer Science,Year 3,amina.juma@udsm.ac.tz,active',
      '2023-04-08190,Baraka Emmanuel Mwamba,BSc in Computer Engineering & IT,Year 3,baraka.mwamba@udsm.ac.tz,active',
      '2024-04-01124,Neema Josephat Kilimo,BSc in Telecommunications Engineering,Year 2,neema.kilimo@udsm.ac.tz,active',
      '2022-04-09331,Juma Bakari Kondo,BSc in Computer Science,Year 4,juma.kondo@udsm.ac.tz,active',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'udsm_official_students_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      notify('The uploaded CSV file is empty.', 'orange');
      return;
    }

    const firstCols = lines[0].split(',').map((c) => c.trim().toLowerCase());
    const hasHeader =
      firstCols[0].includes('reg') || firstCols.includes('fullname') || firstCols.includes('name');
    const dataLines = hasHeader ? lines.slice(1) : lines;

    const parsed: ParsedCsvRow[] = dataLines.map((line) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const rawReg = cols[0] || '';
      const cleanReg = rawReg.replace(/[^a-zA-Z0-9_-]/g, '-');
      const fullName = cols[1] || 'Registered Student';
      const programme = cols[2] || 'BSc in Computer Science';
      const yearOfStudy = cols[3] || 'Year 1';
      const email = cols[4] || '';
      const rawStatus = (cols[5] || 'active').toLowerCase();
      const academicStatus: 'active' | 'suspended' | 'graduated' =
        rawStatus === 'suspended' || rawStatus === 'graduated' ? rawStatus : 'active';

      const valid = cleanReg.length >= 4 && fullName.length >= 2;
      return {
        regNumber: cleanReg,
        fullName,
        programme,
        yearOfStudy,
        email,
        academicStatus,
        valid,
        error: valid ? undefined : 'Registration number must be at least 4 characters.',
      };
    });

    setCsvPreview(parsed);
  };

  const handleCommitCsvImport = async () => {
    const validRows = csvPreview.filter((r) => r.valid);
    if (validRows.length === 0) {
      notify('No valid registration rows found to import.', 'orange');
      return;
    }

    setImportingCsv(true);
    try {
      const res = await apiRequest<{ imported: number }>('/api/official-students/bulk', {
        method: 'POST',
        body: JSON.stringify({ rows: validRows }),
      });
      setCsvPreview([]);
      notify(`Imported ${res.imported} student registration numbers into the official registry.`);
      await loadAdminCollections();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to import CSV.', 'orange');
    } finally {
      setImportingCsv(false);
    }
  };

  const resetStudentForm = () => {
    setEditingStudentReg(null);
    setSingleRegNumber('');
    setSingleFullName('');
    setSingleProgramme('BSc in Computer Science');
    setSingleYear('Year 3');
    setSingleEmail('');
    setSingleStatus('active');
  };

  const handleSaveSingleStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanReg = singleRegNumber.trim().replace(/[^a-zA-Z0-9_-]/g, '-');
    if (cleanReg.length < 4 || singleFullName.trim().length < 2) {
      notify('Valid registration number (min 4 chars) and full name are required.', 'orange');
      return;
    }

    setSavingSingle(true);
    try {
      if (editingStudentReg) {
        const updated = await apiRequest<OfficialStudent>(
          `/api/official-students/${encodeURIComponent(editingStudentReg)}`,
          {
            method: 'PUT',
            body: JSON.stringify({
              fullName: singleFullName.trim(),
              programme: singleProgramme.trim(),
              yearOfStudy: singleYear.trim(),
              email: singleEmail.trim(),
              academicStatus: singleStatus,
            }),
          }
        );
        notify(`Updated official student ${updated.fullName} (${updated.regNumber}).`);
      } else {
        const saved = await apiRequest<OfficialStudent>('/api/official-students/single', {
          method: 'POST',
          body: JSON.stringify({
            regNumber: cleanReg,
            fullName: singleFullName.trim(),
            programme: singleProgramme.trim(),
            yearOfStudy: singleYear.trim(),
            email: singleEmail.trim(),
            academicStatus: singleStatus,
          }),
        });
        notify(`Added ${saved.fullName} (${saved.regNumber}) to the official registrar list.`);
      }
      resetStudentForm();
      await loadAdminCollections();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save student record.', 'orange');
    } finally {
      setSavingSingle(false);
    }
  };

  const handleEditStudent = (stu: OfficialStudent) => {
    setEditingStudentReg(stu.regNumber);
    setSingleRegNumber(stu.regNumber);
    setSingleFullName(stu.fullName);
    setSingleProgramme(stu.programme);
    setSingleYear(stu.yearOfStudy);
    setSingleEmail(stu.email || '');
    setSingleStatus(stu.academicStatus);
  };

  const handleRemoveOfficialStudent = async (stu: OfficialStudent) => {
    try {
      await apiRequest(`/api/official-students/${encodeURIComponent(stu.regNumber)}`, {
        method: 'DELETE',
      });
      if (editingStudentReg === stu.regNumber) {
        resetStudentForm();
      }
      notify(`Removed ${stu.fullName} (${stu.regNumber}) from official student registry.`);
      await loadAdminCollections();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to remove student.', 'orange');
    }
  };

  const handleLookupSingleStudent = async () => {
    const cleanReg = studentSearch.trim().replace(/[^a-zA-Z0-9_-]/g, '-');
    if (cleanReg.length < 4) return;
    try {
      const found = await apiRequest<OfficialStudent>(
        `/api/official-students/lookup/${encodeURIComponent(cleanReg)}`
      );
      notify(`Found registrar record for ${found.fullName} (${found.regNumber}).`);
    } catch {
      notify(`No official record found for ${cleanReg}. You can add it using the form.`, 'orange');
    }
  };

  // ---------- USER & LECTURER MANAGEMENT HANDLERS ----------
  const handleCreateUserAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    try {
      const created = await apiRequest<UserProfile>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          displayName: newUserName.trim(),
          email: newUserEmail.trim(),
          password: newUserPassword,
          role: newUserRole,
          ...(newUserRole === 'student'
            ? {
                registrationNumber: newUserRegNo.trim(),
                programme: newUserProgramme,
                yearOfStudy: newUserYear,
              }
            : {
                staffId: newUserStaffId.trim().toUpperCase(),
              }),
        }),
      });
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserRegNo('');
      setNewUserStaffId('');
      notify(
        `Created active ${created.role} account for ${created.displayName} (${created.staffId || created.registrationNumber || created.email}).`
      );
      await loadAdminCollections();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to create account.', 'orange');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleApproveOrUpdateRole = async (
    targetUser: UserProfile,
    nextRole: UserRole,
    nextStatus: 'active' | 'suspended'
  ) => {
    try {
      await apiRequest(`/api/admin/users/${targetUser.uid}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole, status: nextStatus }),
      });
      notify(`Updated ${targetUser.displayName} to ${nextRole} (${nextStatus}).`);
      await loadAdminCollections();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update user.', 'orange');
    }
  };

  const handleDeleteUserAccount = async (targetUser: UserProfile) => {
    try {
      await apiRequest(`/api/admin/users/${targetUser.uid}`, {
        method: 'DELETE',
      });
      notify(`Removed account ${targetUser.displayName} (${targetUser.email}).`);
      await loadAdminCollections();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete account.', 'orange');
    }
  };

  const handleDeleteBiometricTemplate = async (targetUser: UserProfile) => {
    try {
      await apiRequest(`/api/biometrics/${targetUser.uid}`, {
        method: 'DELETE',
      });
      notify(`Reset facial template for ${targetUser.displayName}.`);
      await loadAdminCollections();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to reset facial template.', 'orange');
    }
  };

  const openCredentialsModal = (targetUser: UserProfile) => {
    setCredTarget(targetUser);
    setCredEmail(targetUser.email);
    setCredPassword('');
    setCredConfirmPassword('');
    setCredError(null);
  };

  const handleSaveUserCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credTarget || !isSuperAdmin) return;
    setCredError(null);

    const cleanEmail = credEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setCredError('Enter a valid email address.');
      return;
    }
    if (credPassword.length > 0) {
      if (credPassword.length < 6) {
        setCredError('New password must be at least 6 characters.');
        return;
      }
      if (credPassword !== credConfirmPassword) {
        setCredError('Passwords do not match.');
        return;
      }
    }

    const emailChanged = cleanEmail !== credTarget.email.toLowerCase();
    const passwordChanged = credPassword.length > 0;
    if (!emailChanged && !passwordChanged) {
      setCredError('Change the email address or enter a new password.');
      return;
    }

    setSavingCreds(true);
    try {
      const res = await apiRequest<{ ok: boolean; user: UserProfile }>(
        `/api/admin/users/${credTarget.uid}/credentials`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            ...(emailChanged ? { email: cleanEmail } : {}),
            ...(passwordChanged ? { password: credPassword } : {}),
          }),
        }
      );
      setCredTarget(null);
      setCredPassword('');
      setCredConfirmPassword('');
      notify(
        `Updated credentials for ${res.user.displayName} (${res.user.email}${passwordChanged ? ' · password reset' : ''}).`
      );
      await loadAdminCollections();
    } catch (err) {
      setCredError(err instanceof Error ? err.message : 'Unable to update credentials.');
    } finally {
      setSavingCreds(false);
    }
  };

  // ---------- COURSE (LECTURES/MODULES) HANDLERS ----------
  const resetCourseForm = () => {
    setEditingCourseId(null);
    setCourseCode('');
    setCourseTitle('');
    setCourseDept('');
    setCourseProg('');
    setCourseLecturerUid('');
    setCourseLecturerName('');
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCourse(true);
    try {
      if (editingCourseId) {
        const updated = await apiRequest<Course>(`/api/courses/${editingCourseId}`, {
          method: 'PUT',
          body: JSON.stringify({
            code: courseCode.trim(),
            title: courseTitle.trim(),
            department: courseDept.trim(),
            programme: courseProg.trim(),
            lecturerUid: courseLecturerUid || undefined,
            lecturerName: courseLecturerName.trim() || undefined,
          }),
        });
        notify(`Updated course ${updated.code} · ${updated.title}.`);
      } else {
        const created = await apiRequest<Course>('/api/courses', {
          method: 'POST',
          body: JSON.stringify({
            code: courseCode.trim(),
            title: courseTitle.trim(),
            department: courseDept.trim(),
            programme: courseProg.trim(),
            lecturerUid: courseLecturerUid || undefined,
            lecturerName: courseLecturerName.trim() || undefined,
          }),
        });
        setSelectedCourseId(created.id);
        notify(`Added course ${created.code} · ${created.title}.`);
      }
      resetCourseForm();
      await Promise.all([onRefreshData(), loadAdminCollections()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save course.', 'orange');
    } finally {
      setSavingCourse(false);
    }
  };

  const handleEditCourse = (c: Course) => {
    setEditingCourseId(c.id);
    setCourseCode(c.code);
    setCourseTitle(c.title);
    setCourseDept(c.department);
    setCourseProg(c.programme);
    setCourseLecturerUid(c.lecturerUid !== 'system-seed' ? c.lecturerUid : '');
    setCourseLecturerName(c.lecturerName);
  };

  const handleDeleteCourse = async (c: Course) => {
    try {
      const res = await apiRequest<{ removedSessions: number }>(`/api/courses/${c.id}`, {
        method: 'DELETE',
      });
      if (editingCourseId === c.id) {
        resetCourseForm();
      }
      notify(`Removed course ${c.code} and ${res.removedSessions} linked sessions.`);
      await Promise.all([onRefreshData(), loadAdminCollections()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete course.', 'orange');
    }
  };

  // ---------- SESSION HANDLERS ----------
  const resetSessionForm = () => {
    setEditingSessionId(null);
    setSessionType('lecture');
    setSessionRoom(venuesList[0]?.name || '');
    setSessionSsid(venuesList[0]?.wifiSsid || '');
    setSelectedVenueId(venuesList[0]?.id || '');
    setSessionDate(new Date().toISOString().slice(0, 10));
    setSessionStart('08:00');
    setSessionEnd('10:00');
    setSessionLecturerUid('');
    setSessionLecturerName('');
    setSessionStatus('open');
    setSessionLateMin(settings.defaultLateLectureMin);
  };

  const handleSelectVenueForSession = (venueId: string) => {
    setSelectedVenueId(venueId);
    const v = venuesList.find((item) => item.id === venueId);
    if (v) {
      setSessionRoom(v.name);
      setSessionSsid(v.wifiSsid);
    }
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const courseId = selectedCourseId || courses[0]?.id;
    if (!courseId) {
      notify('Create a course first before creating a session.', 'orange');
      return;
    }

    setSavingSession(true);
    try {
      const payload = {
        courseId,
        sessionType,
        room: sessionRoom.trim(),
        wifiSsid: sessionSsid.trim(),
        dateStr: sessionDate,
        startTime: sessionStart,
        endTime: sessionEnd,
        lecturerUid: sessionLecturerUid || undefined,
        lecturerName: sessionLecturerName.trim() || undefined,
        status: sessionStatus,
        lateThresholdMinutes: Number(sessionLateMin),
      };

      if (editingSessionId) {
        const updated = await apiRequest<AttendanceSession>(`/api/sessions/${editingSessionId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify(`Updated session ${updated.courseCode} (${updated.room}).`);
      } else {
        const created = await apiRequest<AttendanceSession>('/api/sessions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify(`Created session ${created.courseCode} in ${created.room}.`);
      }
      resetSessionForm();
      await Promise.all([onRefreshData(), loadAdminCollections()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save session.', 'orange');
    } finally {
      setSavingSession(false);
    }
  };

  const handleEditSession = (s: AttendanceSession) => {
    setEditingSessionId(s.id);
    setSelectedCourseId(s.courseId);
    const matchingVenue = venuesList.find((v) => v.name === s.room);
    setSelectedVenueId(matchingVenue?.id || '');
    setSessionType(s.sessionType);
    setSessionRoom(s.room);
    setSessionSsid(s.wifiSsid);
    setSessionDate(s.dateStr);
    setSessionStart(s.startTime);
    setSessionEnd(s.endTime);
    setSessionLecturerUid(s.lecturerUid !== 'system-seed' ? s.lecturerUid : '');
    setSessionLecturerName(s.lecturerName);
    setSessionStatus(s.status);
    setSessionLateMin(s.lateThresholdMinutes);
  };

  const handleDeleteSession = async (s: AttendanceSession) => {
    try {
      await apiRequest(`/api/sessions/${s.id}`, {
        method: 'DELETE',
      });
      if (editingSessionId === s.id) {
        resetSessionForm();
      }
      notify(`Removed session ${s.courseCode} (${s.room} · ${s.dateStr}).`);
      await Promise.all([onRefreshData(), loadAdminCollections()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete session.', 'orange');
    }
  };

  const handleToggleSessionStatus = async (
    s: AttendanceSession,
    nextStatus: 'open' | 'closed'
  ) => {
    try {
      await apiRequest(`/api/sessions/${s.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      notify(`Session ${s.courseCode} marked ${nextStatus.toUpperCase()}.`);
      await Promise.all([onRefreshData(), loadAdminCollections()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update session status.', 'orange');
    }
  };

  // ---------- VENUE HANDLERS ----------
  const resetVenueForm = () => {
    setEditingVenueId(null);
    setVenueName('');
    setVenueBuilding('');
    setVenueZone('');
    setVenueSsid('');
    setVenueCapacity(100);
  };

  const handleSaveVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVenue(true);
    try {
      if (editingVenueId) {
        const updated = await apiRequest<Venue>(`/api/venues/${editingVenueId}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: venueName.trim(),
            building: venueBuilding.trim(),
            campusZone: venueZone.trim(),
            wifiSsid: venueSsid.trim(),
            capacity: Number(venueCapacity),
          }),
        });
        notify(`Updated venue ${updated.name}.`);
      } else {
        const created = await apiRequest<Venue>('/api/venues', {
          method: 'POST',
          body: JSON.stringify({
            name: venueName.trim(),
            building: venueBuilding.trim(),
            campusZone: venueZone.trim(),
            wifiSsid: venueSsid.trim(),
            capacity: Number(venueCapacity),
          }),
        });
        notify(`Added campus venue ${created.name} (${created.wifiSsid}).`);
      }
      resetVenueForm();
      await loadAdminCollections();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save venue.', 'orange');
    } finally {
      setSavingVenue(false);
    }
  };

  const handleEditVenue = (v: Venue) => {
    setEditingVenueId(v.id);
    setVenueName(v.name);
    setVenueBuilding(v.building);
    setVenueZone(v.campusZone);
    setVenueSsid(v.wifiSsid);
    setVenueCapacity(v.capacity);
  };

  const handleDeleteVenue = async (v: Venue) => {
    try {
      await apiRequest(`/api/venues/${v.id}`, { method: 'DELETE' });
      if (editingVenueId === v.id) {
        resetVenueForm();
      }
      notify(`Removed venue ${v.name}.`);
      await loadAdminCollections();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete venue.', 'orange');
    }
  };

  // ---------- BULK REMOVAL HANDLERS ----------
  const handleRemoveAllStudents = async () => {
    setBulkRemoving(true);
    try {
      const res = await apiRequest<{
        removedOfficialCount: number;
        removedUserAccounts: number;
      }>('/api/official-students?removeUserAccounts=true', { method: 'DELETE' });
      resetStudentForm();
      setConfirmBulkAction(null);
      notify(
        `Removed all students (${res.removedOfficialCount} registrar records, ${res.removedUserAccounts} student accounts).`
      );
      await Promise.all([loadAdminCollections(), onRefreshData()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to remove all students.', 'orange');
    } finally {
      setBulkRemoving(false);
    }
  };

  const handleRemoveAllLecturers = async () => {
    setBulkRemoving(true);
    try {
      const res = await apiRequest<{ removedCount: number }>('/api/admin/users?role=lecturer', {
        method: 'DELETE',
      });
      setConfirmBulkAction(null);
      notify(`Removed all lecturer accounts (${res.removedCount} removed).`);
      await Promise.all([loadAdminCollections(), onRefreshData()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to remove all lecturers.', 'orange');
    } finally {
      setBulkRemoving(false);
    }
  };

  const handleRemoveAllSessions = async () => {
    setBulkRemoving(true);
    try {
      const res = await apiRequest<{ removedCount: number }>('/api/sessions', {
        method: 'DELETE',
      });
      resetSessionForm();
      setConfirmBulkAction(null);
      notify(`Removed all sessions and linked attendance records (${res.removedCount} sessions removed).`);
      await Promise.all([loadAdminCollections(), onRefreshData()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to remove all sessions.', 'orange');
    } finally {
      setBulkRemoving(false);
    }
  };

  const handleRemoveAllVenues = async () => {
    setBulkRemoving(true);
    try {
      const res = await apiRequest<{ removedCount: number }>('/api/venues', {
        method: 'DELETE',
      });
      resetVenueForm();
      setConfirmBulkAction(null);
      notify(`Removed all campus venues (${res.removedCount} removed).`);
      await Promise.all([loadAdminCollections(), onRefreshData()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to remove all venues.', 'orange');
    } finally {
      setBulkRemoving(false);
    }
  };

  // ---------- WI-FI & SETTINGS ----------
  const handleCaptureCurrentGpsForWifi = () => {
    if (!('geolocation' in navigator)) {
      notify('Device GPS geolocation is unavailable in this browser.', 'orange');
      return;
    }
    setCapturingWifiGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setWifiLatInput(pos.coords.latitude.toFixed(6));
        setWifiLngInput(pos.coords.longitude.toFixed(6));
        setCapturingWifiGps(false);
        notify('Captured current device GPS coordinates for the Wi-Fi access point.');
      },
      () => {
        setCapturingWifiGps(false);
        notify('Unable to read GPS location. Enter latitude/longitude manually or allow browser location.', 'orange');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleAddWifiNetwork = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWifi(true);
    try {
      const res = await apiRequest<{ wifi: WifiNetwork; settings: SystemSettings }>('/api/wifi', {
        method: 'POST',
        body: JSON.stringify({
          ssid: wifiSsidInput.trim(),
          locationName: wifiLocationInput.trim() || campusName.trim(),
          latitude: Number(wifiLatInput),
          longitude: Number(wifiLngInput),
          radiusMeters: Number(wifiRadiusInput),
        }),
      });
      onSettingsUpdated(res.settings);
      setWifiSsidInput('');
      setWifiLocationInput('');
      notify(
        `Added registered Wi-Fi ${res.wifi.ssid} (${res.wifi.locationName} · ${res.wifi.radiusMeters}m GPS radius).`
      );
      await loadAdminCollections();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to register Wi-Fi network.', 'orange');
    } finally {
      setSavingWifi(false);
    }
  };

  const handleRemoveWifiNetwork = async (w: WifiNetwork) => {
    try {
      const res = await apiRequest<{ settings: SystemSettings }>(
        `/api/wifi/${encodeURIComponent(w.id)}`,
        { method: 'DELETE' }
      );
      onSettingsUpdated(res.settings);
      notify(`Removed registered Wi-Fi ${w.ssid}. Students on this Wi-Fi can no longer check in.`);
      await loadAdminCollections();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to remove Wi-Fi network.', 'orange');
    }
  };

  const handleRemoveAllWifiNetworks = async () => {
    setBulkRemoving(true);
    try {
      const res = await apiRequest<{ removedCount: number; settings: SystemSettings }>('/api/wifi', {
        method: 'DELETE',
      });
      onSettingsUpdated(res.settings);
      setConfirmBulkAction(null);
      notify(`Removed all registered Wi-Fi networks (${res.removedCount} removed).`);
      await loadAdminCollections();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to remove all Wi-Fi networks.', 'orange');
    } finally {
      setBulkRemoving(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const updated = await apiRequest<SystemSettings>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          campusName: campusName.trim(),
          maxRadiusMeters: Number(radiusMeters),
          defaultLateLectureMin: Number(lateLecture),
          defaultLateTutorialMin: Number(lateTutorial),
          defaultLatePracticalMin: Number(latePractical),
          examEligibilityThreshold: Number(examThreshold),
        }),
      });
      onSettingsUpdated(updated);
      notify('Saved campus geofence and attendance policy thresholds.');
      await loadAdminCollections();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save settings.', 'orange');
    } finally {
      setSavingSettings(false);
    }
  };

  if (!isPrivileged) {
    return (
      <div className="bg-[#1C0D06]/35 backdrop-blur-md rounded-2xl border border-white/20 p-8 max-w-2xl mx-auto text-center space-y-3 text-white">
        <h2 className="font-display text-xl font-bold text-white">
          Administrator Privileges Required
        </h2>
        <p className="text-sm text-slate-200 leading-relaxed">
          Full system administration—including adding and removing sessions, venues, students, courses, and lecturers—is restricted to Super Admin{' '}
          <span className="font-mono-tabular font-semibold text-[#FB923C]">{SUPER_ADMIN_EMAIL}</span>{' '}
          and approved administrators.
        </p>
      </div>
    );
  }

  const filteredStudents = officialStudents.filter(
    (s) =>
      s.regNumber.toLowerCase().includes(studentSearch.toLowerCase()) ||
      s.fullName.toLowerCase().includes(studentSearch.toLowerCase()) ||
      s.programme.toLowerCase().includes(studentSearch.toLowerCase())
  );

  const glassCard = 'bg-[#1C0D06]/35 backdrop-blur-md rounded-2xl border border-white/20 text-white';
  const glassInput = 'rounded-lg bg-white/[0.08] border border-white/25 text-white placeholder:text-slate-300/75 focus:border-[#FB923C]';
  const glassSelect = 'rounded-lg bg-[#0A0F1A]/70 border border-white/25 text-white focus:border-[#FB923C]';

  return (
    <div className="space-y-6">
      <div className={`${glassCard} p-5 flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <div className="text-xs font-semibold text-[#FB923C]">
            {isSuperAdmin ? 'Super Admin Console · Full System Privileges' : 'Administrator Console'}
          </div>
          <h2 className="font-display text-xl font-bold text-white">
            Manage Students, Lecturers, Venues, Courses &amp; Sessions
          </h2>
          <p className="text-xs text-slate-200 mt-0.5">
            No students, lecturers, venues, courses, or sessions are added until created or approved by admin or staff.
          </p>
        </div>
      </div>

      {adminBanner && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border backdrop-blur-md text-sm font-medium flex items-center justify-between gap-4 ${
            adminBanner.tone === 'orange'
              ? 'bg-[#EA580C]/25 border-[#FB923C]/50 text-orange-100'
              : 'bg-[#0056D2]/25 border-[#60A5FA]/50 text-blue-100'
          }`}
        >
          <div className="flex items-center gap-2">
            {adminBanner.tone === 'orange' ? (
              <AlertCircle className="w-4 h-4 text-[#FB923C] shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#60A5FA] shrink-0" />
            )}
            <span>{adminBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setAdminBanner(null)}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#1C0D06]/35 backdrop-blur-md border border-white/20 rounded-xl">
        {(
          [
            { id: 'csv', label: 'Students', icon: FileSpreadsheet },
            { id: 'users', label: 'Lecturers & Users', icon: Users },
            { id: 'sessions', label: 'Courses & Sessions', icon: BookOpen },
            { id: 'venues', label: 'Venues', icon: Building2 },
            { id: 'wifi', label: 'Wi-Fi & Policies', icon: Wifi },
            { id: 'audit', label: 'Audit Trail', icon: FileText },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#EA580C]/90 text-white'
                  : 'text-slate-200 hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: STUDENTS (ADD / EDIT / REMOVE + BULK CSV) */}
      {activeTab === 'csv' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={handleSaveSingleStudent}
              className={`${glassCard} p-6 space-y-4`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-[#FB923C]" aria-hidden="true" />
                  <div>
                    <h3 className="font-display text-base font-bold text-white">
                      {editingStudentReg ? `Edit Student (${editingStudentReg})` : 'Add Individual Student'}
                    </h3>
                    <p className="text-xs text-slate-300">
                      Add or update a student registration number directly.
                    </p>
                  </div>
                </div>
                {editingStudentReg && (
                  <button
                    type="button"
                    onClick={resetStudentForm}
                    className="text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="single-reg" className="block text-xs font-semibold text-slate-100">
                    Registration Number
                  </label>
                  <input
                    id="single-reg"
                    type="text"
                    value={singleRegNumber}
                    onChange={(e) => setSingleRegNumber(e.target.value)}
                    disabled={Boolean(editingStudentReg)}
                    required
                    placeholder="2023-04-04512"
                    className={`w-full min-h-[40px] px-3 disabled:opacity-60 font-mono-tabular text-sm ${glassInput}`}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="single-name" className="block text-xs font-semibold text-slate-100">
                    Full Name
                  </label>
                  <input
                    id="single-name"
                    type="text"
                    value={singleFullName}
                    onChange={(e) => setSingleFullName(e.target.value)}
                    required
                    placeholder="Amina Hassan Juma"
                    className={`w-full min-h-[40px] px-3 text-sm ${glassInput}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="single-prog" className="block text-xs font-semibold text-slate-100">
                    Programme
                  </label>
                  <select
                    id="single-prog"
                    value={singleProgramme}
                    onChange={(e) => setSingleProgramme(e.target.value)}
                    className={`w-full min-h-[40px] px-3 text-xs ${glassSelect}`}
                  >
                    <option className="bg-[#0A0F1A] text-white">BSc in Computer Science</option>
                    <option className="bg-[#0A0F1A] text-white">BSc in Computer Engineering &amp; IT</option>
                    <option className="bg-[#0A0F1A] text-white">BSc in Telecommunications Engineering</option>
                    <option className="bg-[#0A0F1A] text-white">BSc in Electronic Science &amp; Comm.</option>
                    <option className="bg-[#0A0F1A] text-white">BSc in Business Information Tech.</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="single-year" className="block text-xs font-semibold text-slate-100">
                    Year &amp; Status
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      id="single-year"
                      value={singleYear}
                      onChange={(e) => setSingleYear(e.target.value)}
                      className={`min-h-[40px] px-2 text-xs ${glassSelect}`}
                    >
                      <option className="bg-[#0A0F1A] text-white">Year 1</option>
                      <option className="bg-[#0A0F1A] text-white">Year 2</option>
                      <option className="bg-[#0A0F1A] text-white">Year 3</option>
                      <option className="bg-[#0A0F1A] text-white">Year 4</option>
                    </select>
                    <select
                      aria-label="Academic status"
                      value={singleStatus}
                      onChange={(e) =>
                        setSingleStatus(e.target.value as 'active' | 'suspended' | 'graduated')
                      }
                      className={`min-h-[40px] px-2 text-xs ${glassSelect}`}
                    >
                      <option value="active" className="bg-[#0A0F1A] text-white">Active</option>
                      <option value="suspended" className="bg-[#0A0F1A] text-white">Suspended</option>
                      <option value="graduated" className="bg-[#0A0F1A] text-white">Graduated</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="single-email" className="block text-xs font-semibold text-slate-100">
                  Student Email (optional)
                </label>
                <input
                  id="single-email"
                  type="email"
                  value={singleEmail}
                  onChange={(e) => setSingleEmail(e.target.value)}
                  placeholder="student@udsm.ac.tz"
                  className={`w-full min-h-[40px] px-3 text-sm ${glassInput}`}
                />
              </div>

              <button
                type="submit"
                disabled={savingSingle}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#EA580C]/95 hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {savingSingle
                    ? 'Saving Student...'
                    : editingStudentReg
                      ? 'Save Student Changes'
                      : 'Add Student Registration Number'}
                </span>
              </button>
            </form>

            <div className={`${glassCard} p-6 space-y-4`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-white">
                  Import Student Registration CSV
                </h3>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="text-xs font-semibold text-[#38BDF8] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Sample CSV</span>
                </button>
              </div>

              <p className="text-xs text-slate-200 leading-relaxed">
                Upload a CSV file containing official student registration numbers. Columns:{' '}
                <span className="font-mono-tabular text-white">
                  registrationNumber, fullName, programme, yearOfStudy, email, academicStatus
                </span>
              </p>

              <label className="flex flex-col items-center justify-center border-2 border-dashed border-white/25 hover:border-[#FB923C] rounded-xl p-6 text-center cursor-pointer transition-colors bg-white/[0.06]">
                <Upload className="w-7 h-7 text-[#FB923C] mb-2" />
                <span className="text-sm font-semibold text-white">
                  Choose CSV File to Upload
                </span>
                <span className="text-xs text-slate-300 mt-1">
                  Supports bulk registration numbers (e.g. 2023-04-04512)
                </span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileChange}
                  className="sr-only"
                />
              </label>

              {csvPreview.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-white/15">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">
                      Preview: {csvPreview.filter((r) => r.valid).length} valid of {csvPreview.length} rows
                    </span>
                    <button
                      type="button"
                      onClick={() => setCsvPreview([])}
                      className="text-slate-300 hover:text-white cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>

                  <div className="max-h-48 overflow-y-auto border border-white/15 rounded-lg divide-y divide-white/10">
                    {csvPreview.map((row, i) => (
                      <div key={i} className="px-3 py-2 text-xs flex items-center justify-between gap-2">
                        <div>
                          <div className="font-mono-tabular font-semibold text-white">
                            {row.regNumber || 'INVALID'} · {row.fullName}
                          </div>
                          <div className="text-slate-300">{row.programme}</div>
                        </div>
                        <span className={row.valid ? 'text-[#38BDF8] font-semibold' : 'text-[#FB923C] font-semibold'}>
                          {row.valid ? 'Ready' : 'Invalid'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleCommitCsvImport}
                    disabled={importingCsv}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#EA580C]/95 hover:bg-[#EA580C] text-white text-sm font-semibold cursor-pointer"
                  >
                    {importingCsv
                      ? 'Importing to Official Registry...'
                      : `Confirm & Import ${csvPreview.filter((r) => r.valid).length} Students`}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className={`lg:col-span-7 ${glassCard} p-6 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold text-white">
                Official Registrar List ({officialStudents.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Filter or look up reg no..."
                  className={`min-h-[40px] px-3 py-1.5 text-sm ${glassInput}`}
                />
                <button
                  type="button"
                  onClick={handleLookupSingleStudent}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#0056D2]/90 hover:bg-[#0056D2] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Lookup</span>
                </button>
                {(officialStudents.length > 0 || usersList.some((u) => u.role === 'student')) && (
                  confirmBulkAction === 'students' ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={bulkRemoving}
                        onClick={handleRemoveAllStudents}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold cursor-pointer"
                      >
                        {bulkRemoving ? 'Removing...' : 'Confirm Remove All Students'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmBulkAction(null)}
                        className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-white/25 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmBulkAction('students')}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#FB923C]/50 text-xs font-semibold text-[#FB923C] hover:bg-[#EA580C]/20 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove All Students</span>
                    </button>
                  )
                )}
              </div>
            </div>

            {loadingAdminData ? (
              <p className="text-sm text-slate-300">Loading official registry...</p>
            ) : filteredStudents.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-300">
                No official student records match. Add an individual student or upload a CSV file.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-white/15 text-xs text-slate-300">
                      <th className="py-2.5 pr-3 font-semibold">Reg. Number</th>
                      <th className="py-2.5 px-3 font-semibold">Student</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 pl-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredStudents.map((stu) => (
                      <tr key={stu.regNumber} className="hover:bg-white/[0.06]">
                        <td className="py-2.5 pr-3 font-mono-tabular font-semibold text-[#38BDF8]">
                          {stu.regNumber}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-white font-medium">{stu.fullName}</div>
                          <div className="text-slate-300 text-xs">
                            {stu.programme} · {stu.yearOfStudy}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-xs font-semibold capitalize text-slate-200">
                          {stu.academicStatus}
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleEditStudent(stu)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-white/25 text-xs font-semibold text-white hover:bg-white/10 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveOfficialStudent(stu)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#FB923C]/50 text-xs font-semibold text-[#FB923C] hover:bg-[#EA580C]/20 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LECTURERS & USERS (ADD / APPROVE / CHANGE ROLE / SUSPEND / DELETE) */}
      {activeTab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateUserAccount}
            className={`lg:col-span-4 ${glassCard} p-6 space-y-4 self-start`}
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-[#FB923C]" />
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Add Lecturer, Student or Admin
                </h3>
                <p className="text-xs text-slate-300">
                  Creates an active, pre-verified account immediately.
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="new-user-role" className="block text-xs font-semibold text-slate-100">
                Role
              </label>
              <select
                id="new-user-role"
                value={newUserRole}
                onChange={(e) =>
                  setNewUserRole(e.target.value as 'lecturer' | 'student' | 'admin')
                }
                className={`w-full min-h-[40px] px-3 text-sm ${glassSelect}`}
              >
                <option value="lecturer" className="bg-[#0A0F1A] text-white">Lecturer (Staff)</option>
                <option value="student" className="bg-[#0A0F1A] text-white">Student</option>
                <option value="admin" className="bg-[#0A0F1A] text-white">Administrator</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="new-user-name" className="block text-xs font-semibold text-slate-100">
                Full Name
              </label>
              <input
                id="new-user-name"
                type="text"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                required
                placeholder="Dr. M. K. Mwakyusa"
                className={`w-full min-h-[40px] px-3 text-sm ${glassInput}`}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="new-user-email" className="block text-xs font-semibold text-slate-100">
                Email Address
              </label>
              <input
                id="new-user-email"
                type="email"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                required
                placeholder="lecturer@udsm.ac.tz"
                className={`w-full min-h-[40px] px-3 text-sm ${glassInput}`}
              />
            </div>

            {newUserRole === 'student' ? (
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={newUserRegNo}
                  onChange={(e) => setNewUserRegNo(e.target.value)}
                  required
                  placeholder="2023-04-04512"
                  className={`min-h-[40px] px-3 font-mono-tabular text-xs ${glassInput}`}
                />
                <select
                  value={newUserYear}
                  onChange={(e) => setNewUserYear(e.target.value)}
                  className={`min-h-[40px] px-2 text-xs ${glassSelect}`}
                >
                  <option className="bg-[#0A0F1A] text-white">Year 1</option>
                  <option className="bg-[#0A0F1A] text-white">Year 2</option>
                  <option className="bg-[#0A0F1A] text-white">Year 3</option>
                  <option className="bg-[#0A0F1A] text-white">Year 4</option>
                </select>
                <select
                  value={newUserProgramme}
                  onChange={(e) => setNewUserProgramme(e.target.value)}
                  className={`col-span-2 min-h-[40px] px-2 text-xs ${glassSelect}`}
                >
                  <option className="bg-[#0A0F1A] text-white">BSc in Computer Science</option>
                  <option className="bg-[#0A0F1A] text-white">BSc in Computer Engineering &amp; IT</option>
                  <option className="bg-[#0A0F1A] text-white">BSc in Telecommunications Engineering</option>
                  <option className="bg-[#0A0F1A] text-white">BSc in Electronic Science &amp; Comm.</option>
                </select>
              </div>
            ) : (
              <div className="space-y-1">
                <label htmlFor="new-user-staff-id" className="block text-xs font-semibold text-slate-100">
                  Staff ID (Login Username)
                </label>
                <input
                  id="new-user-staff-id"
                  type="text"
                  value={newUserStaffId}
                  onChange={(e) => setNewUserStaffId(e.target.value)}
                  required
                  placeholder={newUserRole === 'admin' ? 'ADM-102' : 'STF-1042'}
                  className={`w-full min-h-[40px] px-3 font-mono-tabular uppercase text-sm ${glassInput}`}
                />
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="new-user-pass" className="block text-xs font-semibold text-slate-100">
                Initial Password
              </label>
              <input
                id="new-user-pass"
                type="password"
                minLength={6}
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                required
                placeholder="Minimum 6 characters"
                className={`w-full min-h-[40px] px-3 text-sm ${glassInput}`}
              />
            </div>

            <button
              type="submit"
              disabled={creatingUser}
              className="w-full min-h-[44px] rounded-lg bg-[#EA580C]/95 hover:bg-[#EA580C] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{creatingUser ? 'Creating Account...' : 'Create Active Account'}</span>
            </button>
          </form>

          <div className={`lg:col-span-8 ${glassCard} p-6 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold text-white">
                Accounts, Lecturers, Approvals &amp; Removal ({usersList.length})
              </h3>
              {usersList.some((u) => u.role === 'lecturer') && (
                confirmBulkAction === 'lecturers' ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={bulkRemoving}
                      onClick={handleRemoveAllLecturers}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold cursor-pointer"
                    >
                      {bulkRemoving ? 'Removing...' : 'Confirm Remove All Lecturers'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBulkAction(null)}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-white/25 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmBulkAction('lecturers')}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#FB923C]/50 text-xs font-semibold text-[#FB923C] hover:bg-[#EA580C]/20 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove All Lecturers</span>
                  </button>
                )
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/15 text-xs text-slate-300">
                    <th className="py-2.5 pr-3 font-semibold">Member</th>
                    <th className="py-2.5 px-3 font-semibold">Role</th>
                    <th className="py-2.5 px-3 font-semibold">Biometric</th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {usersList.map((u) => {
                    const isTargetSuper =
                      u.role === 'super_admin' ||
                      u.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
                    return (
                      <tr key={u.uid} className="hover:bg-white/[0.06]">
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-white">{u.displayName}</div>
                          <div className="text-xs text-slate-300 font-mono-tabular">
                            {u.email}
                            {u.registrationNumber ? ` · ${u.registrationNumber}` : ''}
                            {u.staffId ? ` · ${u.staffId}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs space-y-1">
                          {isTargetSuper ? (
                            <span className="font-semibold text-[#38BDF8] uppercase">
                              SUPER ADMIN
                            </span>
                          ) : (
                            <select
                              aria-label={`Role for ${u.displayName}`}
                              value={u.role}
                              onChange={(e) =>
                                handleApproveOrUpdateRole(
                                  u,
                                  e.target.value as UserRole,
                                  u.status === 'suspended' ? 'suspended' : 'active'
                                )
                              }
                              className={`px-2 py-1 text-xs font-semibold ${glassSelect}`}
                            >
                              <option value="student" className="bg-[#0A0F1A] text-white">Student</option>
                              <option value="lecturer" className="bg-[#0A0F1A] text-white">Lecturer</option>
                              <option value="admin" className="bg-[#0A0F1A] text-white">Admin</option>
                            </select>
                          )}
                          <div
                            className={
                              u.status === 'pending_approval'
                                ? 'text-[#FB923C] font-semibold'
                                : u.status === 'suspended'
                                  ? 'text-rose-400 font-semibold'
                                  : 'text-slate-300'
                            }
                          >
                            {u.status}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-200">
                          {u.role === 'student'
                            ? u.hasBiometricTemplate
                              ? 'Enrolled'
                              : 'Not enrolled'
                            : 'N/A (Student-only)'}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {u.status === 'pending_approval' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleApproveOrUpdateRole(
                                    u,
                                    (u.requestedRole as UserRole) || 'lecturer',
                                    'active'
                                  )
                                }
                                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#059669] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                            )}
                            {!isTargetSuper && u.status === 'suspended' && (
                              <button
                                type="button"
                                onClick={() => handleApproveOrUpdateRole(u, u.role, 'active')}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#0056D2] text-white text-xs font-semibold cursor-pointer"
                              >
                                Reactivate
                              </button>
                            )}
                            {!isTargetSuper && u.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => handleApproveOrUpdateRole(u, u.role, 'suspended')}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-white/25 text-xs font-semibold text-slate-100 hover:bg-white/10 flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Suspend</span>
                              </button>
                            )}
                            {u.role === 'student' && u.hasBiometricTemplate && (
                              <button
                                type="button"
                                onClick={() => handleDeleteBiometricTemplate(u)}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#FB923C]/50 text-xs font-semibold text-[#FB923C] hover:bg-[#EA580C]/20 cursor-pointer"
                              >
                                Reset Face
                              </button>
                            )}
                            {isSuperAdmin && !isTargetSuper && (
                              <button
                                type="button"
                                onClick={() => openCredentialsModal(u)}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#38BDF8]/50 text-xs font-semibold text-[#38BDF8] hover:bg-[#0056D2]/25 flex items-center gap-1 cursor-pointer"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                <span>Email &amp; Password</span>
                              </button>
                            )}
                            {!isTargetSuper && u.uid !== profile.uid && (
                              <button
                                type="button"
                                onClick={() => handleDeleteUserAccount(u)}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#FB923C]/50 text-xs font-semibold text-[#FB923C] hover:bg-[#EA580C]/20 flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Super Admin Email & Password Update Dialog */}
          {isSuperAdmin && credTarget && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="superadmin-cred-title"
              className="fixed inset-0 z-50 bg-[#0A0F1A]/75 backdrop-blur-md flex items-center justify-center p-4"
            >
              <form
                onSubmit={handleSaveUserCredentials}
                className="max-w-md w-full bg-[#1C0D06]/90 backdrop-blur-xl border border-[#FB923C]/40 rounded-2xl p-6 space-y-4 shadow-2xl text-white"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#EA580C]/25 border border-[#FB923C]/40 flex items-center justify-center">
                      <KeyRound className="w-4 h-4 text-[#FB923C]" aria-hidden="true" />
                    </div>
                    <div>
                      <h4 id="superadmin-cred-title" className="font-display text-base font-bold text-white">
                        Change Email &amp; Password
                      </h4>
                      <p className="text-xs text-slate-300">
                        {credTarget.displayName} ({credTarget.role}
                        {credTarget.registrationNumber ? ` · ${credTarget.registrationNumber}` : ''}
                        {credTarget.staffId ? ` · ${credTarget.staffId}` : ''})
                      </p>
                    </div>
                  </div>
                </div>

                {credError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-[#EA580C]/25 border border-[#FB923C] text-xs text-orange-100 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-[#FB923C] shrink-0 mt-0.5" />
                    <span>{credError}</span>
                  </div>
                )}

                <div className="space-y-1">
                  <label htmlFor="cred-email" className="block text-xs font-semibold text-slate-100">
                    Account Email
                  </label>
                  <input
                    id="cred-email"
                    type="email"
                    value={credEmail}
                    onChange={(e) => setCredEmail(e.target.value)}
                    required
                    className={`w-full min-h-[42px] px-3 text-sm ${glassInput}`}
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="cred-pass" className="block text-xs font-semibold text-slate-100">
                    New Password (leave blank to keep current)
                  </label>
                  <input
                    id="cred-pass"
                    type="password"
                    minLength={6}
                    value={credPassword}
                    onChange={(e) => setCredPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className={`w-full min-h-[42px] px-3 text-sm ${glassInput}`}
                  />
                </div>

                {credPassword.length > 0 && (
                  <div className="space-y-1">
                    <label htmlFor="cred-pass-confirm" className="block text-xs font-semibold text-slate-100">
                      Confirm New Password
                    </label>
                    <input
                      id="cred-pass-confirm"
                      type="password"
                      minLength={6}
                      value={credConfirmPassword}
                      onChange={(e) => setCredConfirmPassword(e.target.value)}
                      required
                      placeholder="Re-enter new password"
                      className={`w-full min-h-[42px] px-3 text-sm ${glassInput}`}
                    />
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCredTarget(null)}
                    className="min-h-[40px] px-4 py-2 rounded-lg border border-white/25 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingCreds}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold cursor-pointer"
                  >
                    {savingCreds ? 'Saving...' : 'Save Email & Password'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: COURSES (LECTURES) & SESSIONS (ADD / EDIT / REMOVE) */}
      {activeTab === 'sessions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={handleSaveCourse}
              className={`${glassCard} p-5 space-y-3`}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">
                  {editingCourseId ? 'Edit Course / Lecture' : 'Add Course / Lecture'}
                </h3>
                {editingCourseId && (
                  <button
                    type="button"
                    onClick={resetCourseForm}
                    className="text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <input
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder="Code (CS 341)"
                  required
                  className={`min-h-[42px] px-3 text-sm font-mono-tabular ${glassInput}`}
                />
                <input
                  value={courseDept}
                  onChange={(e) => setCourseDept(e.target.value)}
                  placeholder="Department"
                  required
                  className={`min-h-[42px] px-3 text-sm ${glassInput}`}
                />
              </div>
              <input
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                placeholder="Course Title"
                required
                className={`w-full min-h-[42px] px-3 text-sm ${glassInput}`}
              />
              <input
                value={courseProg}
                onChange={(e) => setCourseProg(e.target.value)}
                placeholder="Programme"
                required
                className={`w-full min-h-[42px] px-3 text-sm ${glassInput}`}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  aria-label="Assign course lecturer"
                  value={courseLecturerUid}
                  onChange={(e) => {
                    const uid = e.target.value;
                    setCourseLecturerUid(uid);
                    const found = activeLecturers.find((l) => l.uid === uid);
                    if (found) setCourseLecturerName(found.displayName);
                  }}
                  className={`min-h-[42px] px-3 text-xs ${glassSelect}`}
                >
                  <option value="" className="bg-[#0A0F1A] text-white">Select Registered Lecturer...</option>
                  {activeLecturers.map((l) => (
                    <option key={l.uid} value={l.uid} className="bg-[#0A0F1A] text-white">
                      {l.displayName}
                    </option>
                  ))}
                </select>
                <input
                  value={courseLecturerName}
                  onChange={(e) => setCourseLecturerName(e.target.value)}
                  placeholder="Or Lecturer Name"
                  className={`min-h-[42px] px-3 text-xs ${glassInput}`}
                />
              </div>

              <button
                type="submit"
                disabled={savingCourse}
                className="w-full min-h-[42px] rounded-lg bg-[#0056D2]/90 hover:bg-[#0056D2] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {savingCourse
                    ? 'Saving Course...'
                    : editingCourseId
                      ? 'Save Course Changes'
                      : 'Create Course'}
                </span>
              </button>
            </form>

            <form
              onSubmit={handleSaveSession}
              className={`${glassCard} p-5 space-y-3`}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">
                  {editingSessionId ? 'Edit Attendance Session' : 'Create Attendance Session'}
                </h3>
                {editingSessionId && (
                  <button
                    type="button"
                    onClick={resetSessionForm}
                    className="text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <select
                aria-label="Course"
                value={selectedCourseId || courses[0]?.id || ''}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className={`w-full min-h-[42px] px-3 text-sm ${glassSelect}`}
              >
                {courses.length === 0 ? (
                  <option value="" className="bg-[#0A0F1A] text-white">Add a course first...</option>
                ) : (
                  courses.map((c) => (
                    <option key={c.id} value={c.id} className="bg-[#0A0F1A] text-white">
                      {c.code} · {c.title}
                    </option>
                  ))
                )}
              </select>

              <div className="grid grid-cols-2 gap-3">
                <select
                  aria-label="Session format"
                  value={sessionType}
                  onChange={(e) => setSessionType(e.target.value as SessionType)}
                  className={`min-h-[42px] px-3 text-sm ${glassSelect}`}
                >
                  <option value="lecture" className="bg-[#0A0F1A] text-white">Lecture</option>
                  <option value="tutorial" className="bg-[#0A0F1A] text-white">Tutorial</option>
                  <option value="practical" className="bg-[#0A0F1A] text-white">Practical</option>
                </select>
                <select
                  aria-label="Select campus venue"
                  value={selectedVenueId}
                  onChange={(e) => handleSelectVenueForSession(e.target.value)}
                  className={`min-h-[42px] px-3 text-sm ${glassSelect}`}
                >
                  <option value="" className="bg-[#0A0F1A] text-white">Choose Venue...</option>
                  {venuesList.map((v) => (
                    <option key={v.id} value={v.id} className="bg-[#0A0F1A] text-white">
                      {v.name} ({v.capacity} seats)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <input
                  value={sessionRoom}
                  onChange={(e) => setSessionRoom(e.target.value)}
                  placeholder="Room / Venue Name"
                  required
                  className={`min-h-[42px] px-3 text-sm ${glassInput}`}
                />
                <input
                  value={sessionSsid}
                  onChange={(e) => setSessionSsid(e.target.value)}
                  placeholder="Campus Wi-Fi SSID"
                  required
                  className={`min-h-[42px] px-3 text-sm font-mono-tabular ${glassInput}`}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="date"
                  aria-label="Session date"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className={`min-h-[42px] px-2 text-xs font-mono-tabular ${glassInput}`}
                />
                <input
                  type="time"
                  aria-label="Start time"
                  value={sessionStart}
                  onChange={(e) => setSessionStart(e.target.value)}
                  className={`min-h-[42px] px-2 text-xs font-mono-tabular ${glassInput}`}
                />
                <input
                  type="time"
                  aria-label="End time"
                  value={sessionEnd}
                  onChange={(e) => setSessionEnd(e.target.value)}
                  className={`min-h-[42px] px-2 text-xs font-mono-tabular ${glassInput}`}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <select
                  aria-label="Session status"
                  value={sessionStatus}
                  onChange={(e) => setSessionStatus(e.target.value as SessionStatus)}
                  className={`min-h-[40px] px-2 text-xs ${glassSelect}`}
                >
                  <option value="open" className="bg-[#0A0F1A] text-white">Open Live</option>
                  <option value="scheduled" className="bg-[#0A0F1A] text-white">Scheduled</option>
                  <option value="closed" className="bg-[#0A0F1A] text-white">Closed</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={sessionLateMin}
                  onChange={(e) => setSessionLateMin(Number(e.target.value))}
                  aria-label="Late threshold minutes"
                  placeholder="Late (min)"
                  className={`min-h-[40px] px-2 text-xs font-mono-tabular ${glassInput}`}
                />
                <input
                  value={sessionLecturerName}
                  onChange={(e) => setSessionLecturerName(e.target.value)}
                  placeholder="Lecturer Name"
                  className={`min-h-[40px] px-2 text-xs ${glassInput}`}
                />
              </div>

              <button
                type="submit"
                disabled={courses.length === 0 || savingSession}
                className="w-full min-h-[44px] rounded-lg bg-[#EA580C]/95 hover:bg-[#EA580C] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>
                  {savingSession
                    ? 'Saving Session...'
                    : editingSessionId
                      ? 'Save Session Changes'
                      : 'Create & Save Session'}
                </span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className={`${glassCard} p-6 space-y-3`}>
              <h3 className="font-display text-base font-bold text-white">
                Courses / Lectures ({courses.length})
              </h3>
              {courses.length === 0 ? (
                <p className="text-sm text-slate-300">No courses created yet.</p>
              ) : (
                <div className="divide-y divide-white/10">
                  {courses.map((c) => (
                    <div key={c.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-white">
                          <span className="font-mono-tabular text-[#38BDF8]">{c.code}</span> · {c.title}
                        </div>
                        <div className="text-xs text-slate-300">
                          {c.programme} · Lecturer: {c.lecturerName}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditCourse(c)}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg border border-white/25 text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCourse(c)}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#FB923C]/50 text-xs font-semibold text-[#FB923C] hover:bg-[#EA580C]/20 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`${glassCard} p-6 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-base font-bold text-white">
                  Manage Sessions ({sessions.length})
                </h3>
                {sessions.length > 0 && (
                  confirmBulkAction === 'sessions' ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={bulkRemoving}
                        onClick={handleRemoveAllSessions}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold cursor-pointer"
                      >
                        {bulkRemoving ? 'Removing...' : 'Confirm Remove All Sessions'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmBulkAction(null)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-white/25 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmBulkAction('sessions')}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#FB923C]/50 text-xs font-semibold text-[#FB923C] hover:bg-[#EA580C]/20 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove All Sessions</span>
                    </button>
                  )
                )}
              </div>
              {sessions.length === 0 ? (
                <p className="text-sm text-slate-300">No sessions scheduled yet.</p>
              ) : (
                <div className="divide-y divide-white/10">
                  {sessions.map((s) => (
                    <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-white">
                          {s.courseCode} · {s.courseTitle}
                        </div>
                        <div className="text-xs text-slate-300 font-mono-tabular">
                          {s.dateStr} · {s.startTime}–{s.endTime} · {s.room} · {s.wifiSsid} · {s.lecturerName}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-xs font-bold uppercase mr-1 ${
                            s.status === 'open'
                              ? 'text-[#FB923C]'
                              : s.status === 'scheduled'
                                ? 'text-[#38BDF8]'
                                : 'text-slate-300'
                          }`}
                        >
                          {s.status}
                        </span>
                        {s.status !== 'open' ? (
                          <button
                            type="button"
                            onClick={() => handleToggleSessionStatus(s, 'open')}
                            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#059669] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            <span>Open</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleSessionStatus(s, 'closed')}
                            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Square className="w-3 h-3" />
                            <span>Close</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleEditSession(s)}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg border border-white/25 text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSession(s)}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#FB923C]/50 text-xs font-semibold text-[#FB923C] hover:bg-[#EA580C]/20 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: VENUES (ADD / EDIT / REMOVE) */}
      {activeTab === 'venues' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveVenue}
            className={`lg:col-span-5 ${glassCard} p-6 space-y-4 self-start`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#FB923C]" />
                <h3 className="font-display text-base font-bold text-white">
                  {editingVenueId ? 'Edit Campus Venue' : 'Add Campus Venue'}
                </h3>
              </div>
              {editingVenueId && (
                <button
                  type="button"
                  onClick={resetVenueForm}
                  className="text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="venue-name" className="block text-xs font-semibold text-slate-100">
                Venue / Room Name
              </label>
              <input
                id="venue-name"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                required
                placeholder="CoICT Lab B201"
                className={`w-full min-h-[42px] px-3 text-sm ${glassInput}`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="venue-building" className="block text-xs font-semibold text-slate-100">
                  Building
                </label>
                <input
                  id="venue-building"
                  value={venueBuilding}
                  onChange={(e) => setVenueBuilding(e.target.value)}
                  placeholder="Building (e.g. CoICT Block B)"
                  required
                  className={`w-full min-h-[42px] px-3 text-sm ${glassInput}`}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="venue-zone" className="block text-xs font-semibold text-slate-100">
                  Campus Zone
                </label>
                <input
                  id="venue-zone"
                  value={venueZone}
                  onChange={(e) => setVenueZone(e.target.value)}
                  placeholder="CoICT Kijitonyama"
                  required
                  className={`w-full min-h-[42px] px-3 text-sm ${glassInput}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="venue-ssid" className="block text-xs font-semibold text-slate-100">
                  Primary Wi-Fi SSID
                </label>
                <input
                  id="venue-ssid"
                  value={venueSsid}
                  onChange={(e) => setVenueSsid(e.target.value)}
                  placeholder={settings.allowedSsids[0] || 'UDSM-CoICT-5GHz'}
                  required
                  className={`w-full min-h-[42px] px-3 font-mono-tabular text-sm ${glassInput}`}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="venue-cap" className="block text-xs font-semibold text-slate-100">
                  Seat Capacity
                </label>
                <input
                  id="venue-cap"
                  type="number"
                  min={1}
                  value={venueCapacity}
                  onChange={(e) => setVenueCapacity(Number(e.target.value))}
                  required
                  className={`w-full min-h-[42px] px-3 font-mono-tabular text-sm ${glassInput}`}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingVenue}
              className="w-full min-h-[44px] rounded-lg bg-[#EA580C]/95 hover:bg-[#EA580C] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>
                {savingVenue
                  ? 'Saving Venue...'
                  : editingVenueId
                    ? 'Save Venue Changes'
                    : 'Add Campus Venue'}
              </span>
            </button>
          </form>

          <div className={`lg:col-span-7 ${glassCard} p-6 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold text-white">
                Registered Campus Venues ({venuesList.length})
              </h3>
              {venuesList.length > 0 && (
                confirmBulkAction === 'venues' ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={bulkRemoving}
                      onClick={handleRemoveAllVenues}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold cursor-pointer"
                    >
                      {bulkRemoving ? 'Removing...' : 'Confirm Remove All Venues'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBulkAction(null)}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-white/25 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmBulkAction('venues')}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#FB923C]/50 text-xs font-semibold text-[#FB923C] hover:bg-[#EA580C]/20 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove All Venues</span>
                  </button>
                )
              )}
            </div>
            {venuesList.length === 0 ? (
              <p className="text-sm text-slate-300">No venues registered yet.</p>
            ) : (
              <div className="divide-y divide-white/10">
                {venuesList.map((v) => (
                  <div key={v.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-white">
                        {v.name} <span className="text-xs font-normal text-slate-300">· {v.building}</span>
                      </div>
                      <div className="text-xs text-slate-300 font-mono-tabular">
                        {v.campusZone} · Wi-Fi: {v.wifiSsid} · Capacity: {v.capacity}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEditVenue(v)}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg border border-white/25 text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteVenue(v)}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#FB923C]/50 text-xs font-semibold text-[#FB923C] hover:bg-[#EA580C]/20 flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: WI-FI & POLICY THRESHOLDS */}
      {activeTab === 'wifi' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-6">
            <form
              onSubmit={handleAddWifiNetwork}
              className={`${glassCard} p-6 space-y-4`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wifi className="w-5 h-5 text-[#38BDF8]" />
                  <div>
                    <h3 className="font-display text-base font-bold text-white">
                      Register Campus Wi-Fi &amp; GPS Location
                    </h3>
                    <p className="text-xs text-slate-300">
                      Students must connect to a registered Wi-Fi within its GPS radius to take attendance.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="wifi-ssid-add" className="block text-xs font-semibold text-slate-100">
                    Wi-Fi SSID
                  </label>
                  <input
                    id="wifi-ssid-add"
                    value={wifiSsidInput}
                    onChange={(e) => setWifiSsidInput(e.target.value)}
                    placeholder="e.g. UDSM-CoICT-5GHz"
                    required
                    className={`w-full min-h-[42px] px-3 font-mono-tabular text-sm ${glassInput}`}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="wifi-loc-add" className="block text-xs font-semibold text-slate-100">
                    Wi-Fi Location / Area
                  </label>
                  <input
                    id="wifi-loc-add"
                    value={wifiLocationInput}
                    onChange={(e) => setWifiLocationInput(e.target.value)}
                    placeholder="e.g. CoICT Block B"
                    required
                    className={`w-full min-h-[42px] px-3 text-sm ${glassInput}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label htmlFor="wifi-lat-add" className="block text-xs font-semibold text-slate-100">
                    GPS Latitude
                  </label>
                  <input
                    id="wifi-lat-add"
                    type="number"
                    step="any"
                    value={wifiLatInput}
                    onChange={(e) => setWifiLatInput(e.target.value)}
                    required
                    className={`w-full min-h-[42px] px-3 font-mono-tabular text-xs ${glassInput}`}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="wifi-lng-add" className="block text-xs font-semibold text-slate-100">
                    GPS Longitude
                  </label>
                  <input
                    id="wifi-lng-add"
                    type="number"
                    step="any"
                    value={wifiLngInput}
                    onChange={(e) => setWifiLngInput(e.target.value)}
                    required
                    className={`w-full min-h-[42px] px-3 font-mono-tabular text-xs ${glassInput}`}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="wifi-rad-add" className="block text-xs font-semibold text-slate-100">
                    GPS Radius (m)
                  </label>
                  <input
                    id="wifi-rad-add"
                    type="number"
                    min={10}
                    max={5000}
                    value={wifiRadiusInput}
                    onChange={(e) => setWifiRadiusInput(Number(e.target.value))}
                    required
                    className={`w-full min-h-[42px] px-3 font-mono-tabular text-xs ${glassInput}`}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCaptureCurrentGpsForWifi}
                  disabled={capturingWifiGps}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg border border-white/25 bg-white/[0.06] hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>{capturingWifiGps ? 'Reading GPS...' : 'Use My Current GPS'}</span>
                </button>
                <button
                  type="submit"
                  disabled={savingWifi}
                  className="flex-1 min-h-[42px] px-4 py-2 rounded-lg bg-[#0056D2]/90 hover:bg-[#0056D2] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{savingWifi ? 'Saving Wi-Fi...' : 'Add Registered Wi-Fi'}</span>
                </button>
              </div>
            </form>

            <form
              onSubmit={handleSaveSettings}
              className={`${glassCard} p-6 space-y-4`}
            >
              <h3 className="font-display text-base font-bold text-white">
                Campus Attendance Policy Thresholds
              </h3>
              <div className="space-y-1.5">
                <label htmlFor="policy-campus" className="block text-xs font-semibold text-slate-100">
                  Campus Name
                </label>
                <input
                  id="policy-campus"
                  value={campusName}
                  onChange={(e) => setCampusName(e.target.value)}
                  className={`w-full min-h-[44px] px-3.5 text-sm ${glassInput}`}
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-100">
                    Default Radius (m)
                  </label>
                  <input
                    type="number"
                    value={radiusMeters}
                    onChange={(e) => setRadiusMeters(Number(e.target.value))}
                    className={`w-full min-h-[42px] px-3 font-mono-tabular text-sm ${glassInput}`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-100">
                    Lecture Late (m)
                  </label>
                  <input
                    type="number"
                    value={lateLecture}
                    onChange={(e) => setLateLecture(Number(e.target.value))}
                    className={`w-full min-h-[42px] px-3 font-mono-tabular text-sm ${glassInput}`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-100">
                    Tutorial Late (m)
                  </label>
                  <input
                    type="number"
                    value={lateTutorial}
                    onChange={(e) => setLateTutorial(Number(e.target.value))}
                    className={`w-full min-h-[42px] px-3 font-mono-tabular text-sm ${glassInput}`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-100">
                    Practical Late (m)
                  </label>
                  <input
                    type="number"
                    value={latePractical}
                    onChange={(e) => setLatePractical(Number(e.target.value))}
                    className={`w-full min-h-[42px] px-3 font-mono-tabular text-sm ${glassInput}`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-100">
                    Exam Min (%)
                  </label>
                  <input
                    type="number"
                    value={examThreshold}
                    onChange={(e) => setExamThreshold(Number(e.target.value))}
                    className={`w-full min-h-[42px] px-3 font-mono-tabular text-sm ${glassInput}`}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingSettings}
                className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EA580C]/95 hover:bg-[#EA580C] text-white text-sm font-semibold cursor-pointer"
              >
                {savingSettings ? 'Saving Policy...' : 'Save Policy Thresholds'}
              </button>
            </form>
          </div>

          <div className={`lg:col-span-6 ${glassCard} p-6 space-y-4 self-start`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold text-white">
                Registered Wi-Fi Networks ({(settings.wifiNetworks || []).length})
              </h3>
              {(settings.wifiNetworks || []).length > 0 && (
                confirmBulkAction === 'wifi' ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={bulkRemoving}
                      onClick={handleRemoveAllWifiNetworks}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold cursor-pointer"
                    >
                      {bulkRemoving ? 'Removing...' : 'Confirm Remove All Wi-Fi'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBulkAction(null)}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-white/25 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmBulkAction('wifi')}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#FB923C]/50 text-xs font-semibold text-[#FB923C] hover:bg-[#EA580C]/20 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove All Wi-Fi</span>
                  </button>
                )
              )}
            </div>

            {(settings.wifiNetworks || []).length === 0 ? (
              <div className="p-4 rounded-xl bg-[#EA580C]/20 border border-[#FB923C]/40 text-xs text-orange-100 leading-relaxed">
                No campus Wi-Fi networks are registered yet. Add a Wi-Fi SSID and its GPS location on the left so students can connect and verify attendance.
              </div>
            ) : (
              <div className="divide-y divide-white/10">
                {(settings.wifiNetworks || []).map((w) => (
                  <div key={w.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-white font-mono-tabular">
                        {w.ssid}
                      </div>
                      <div className="text-xs text-slate-300">
                        {w.locationName} · GPS{' '}
                        <span className="font-mono-tabular text-white">
                          {w.latitude}, {w.longitude}
                        </span>{' '}
                        · Radius <span className="font-mono-tabular font-semibold text-[#38BDF8]">{w.radiusMeters}m</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveWifiNetwork(w)}
                      className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#FB923C]/50 text-xs font-semibold text-[#FB923C] hover:bg-[#EA580C]/20 flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: AUDIT TRAIL */}
      {activeTab === 'audit' && (
        <div className={`${glassCard} p-6 space-y-4`}>
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-white">
              System Audit Trail ({auditLogs.length})
            </h3>
            <button
              type="button"
              onClick={() => {
                const header = 'action,actorEmail,actorRole,details,oldValue,newValue\n';
                const rows = auditLogs
                  .map(
                    (l) =>
                      `"${l.action}","${l.actorEmail}","${l.actorRole}","${l.details.replace(/"/g, '""')}","${l.oldValue || ''}","${l.newValue || ''}"`
                  )
                  .join('\n');
                const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'udsm_presence_audit_trail.csv';
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#0056D2]/90 hover:bg-[#0056D2] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Audit CSV</span>
            </button>
          </div>
          <div className="divide-y divide-white/10">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-mono-tabular text-xs font-bold text-[#38BDF8] uppercase">
                    {log.action}
                  </span>
                  <span className="text-xs text-slate-300"> · {log.actorEmail}</span>
                  <p className="text-sm text-white mt-0.5">{log.details}</p>
                </div>
                {(log.oldValue || log.newValue) && (
                  <div className="font-mono-tabular text-xs text-slate-300">
                    {log.oldValue ? `${log.oldValue} → ` : ''}
                    <span className="text-[#FB923C] font-semibold">{log.newValue}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
