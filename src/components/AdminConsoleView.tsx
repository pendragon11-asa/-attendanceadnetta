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
  Database,
  Play,
  Square,
  UserPlus,
  Search,
  Building2,
  Pencil,
  BookOpen,
  AlertCircle,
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
  const [newUserProgramme, setNewUserProgramme] = useState('BSc in Computer Science');
  const [newUserYear, setNewUserYear] = useState('Year 3');
  const [creatingUser, setCreatingUser] = useState(false);

  // Course (Lecture/Module) Add/Edit State
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseCode, setCourseCode] = useState('CS 341');
  const [courseTitle, setCourseTitle] = useState('Artificial Intelligence & Pattern Recognition');
  const [courseDept, setCourseDept] = useState('Computer Science & Engineering');
  const [courseProg, setCourseProg] = useState('BSc in Computer Science');
  const [courseLecturerUid, setCourseLecturerUid] = useState('');
  const [courseLecturerName, setCourseLecturerName] = useState('');
  const [savingCourse, setSavingCourse] = useState(false);

  // Session Add/Edit State
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedVenueId, setSelectedVenueId] = useState('');
  const [sessionType, setSessionType] = useState<SessionType>('lecture');
  const [sessionRoom, setSessionRoom] = useState('CoICT B302');
  const [sessionSsid, setSessionSsid] = useState(settings.allowedSsids[0] || 'UDSM-CoICT-5GHz');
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
  const [venueBuilding, setVenueBuilding] = useState('CoICT Block B');
  const [venueZone, setVenueZone] = useState('CoICT Kijitonyama');
  const [venueSsid, setVenueSsid] = useState(settings.allowedSsids[0] || 'UDSM-CoICT-5GHz');
  const [venueCapacity, setVenueCapacity] = useState(100);
  const [savingVenue, setSavingVenue] = useState(false);

  // Settings & Seed State
  const [campusName, setCampusName] = useState(settings.campusName);
  const [ssidsText, setSsidsText] = useState(settings.allowedSsids.join(', '));
  const [radiusMeters, setRadiusMeters] = useState(settings.maxRadiusMeters);
  const [lateLecture, setLateLecture] = useState(settings.defaultLateLectureMin);
  const [lateTutorial, setLateTutorial] = useState(settings.defaultLateTutorialMin);
  const [latePractical, setLatePractical] = useState(settings.defaultLatePracticalMin);
  const [examThreshold, setExamThreshold] = useState(settings.examEligibilityThreshold);
  const [savingSettings, setSavingSettings] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const notify = (text: string, tone: 'blue' | 'orange' = 'blue') => {
    setAdminBanner({ text, tone });
  };

  useEffect(() => {
    setCampusName(settings.campusName);
    setSsidsText(settings.allowedSsids.join(', '));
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
            : {}),
        }),
      });
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserRegNo('');
      notify(`Created active ${created.role} account for ${created.displayName} (${created.email}).`);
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

  // ---------- COURSE (LECTURES/MODULES) HANDLERS ----------
  const resetCourseForm = () => {
    setEditingCourseId(null);
    setCourseCode('');
    setCourseTitle('');
    setCourseDept('Computer Science & Engineering');
    setCourseProg('BSc in Computer Science');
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
    setSessionRoom(venuesList[0]?.name || 'CoICT B302');
    setSessionSsid(venuesList[0]?.wifiSsid || settings.allowedSsids[0] || 'UDSM-CoICT-5GHz');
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
    setVenueBuilding('CoICT Block B');
    setVenueZone('CoICT Kijitonyama');
    setVenueSsid(settings.allowedSsids[0] || 'UDSM-CoICT-5GHz');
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

  // ---------- SETTINGS & SEED ----------
  const handleSeedCoictDataset = async () => {
    setSeedingDemo(true);
    try {
      await apiRequest('/api/admin/seed', { method: 'POST' });
      notify('Populated default CoICT venues, courses, sessions, and sample students.');
      await Promise.all([loadAdminCollections(), onRefreshData()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to populate data.', 'orange');
    } finally {
      setSeedingDemo(false);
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
          allowedSsids: ssidsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          maxRadiusMeters: Number(radiusMeters),
          defaultLateLectureMin: Number(lateLecture),
          defaultLateTutorialMin: Number(lateTutorial),
          defaultLatePracticalMin: Number(latePractical),
          examEligibilityThreshold: Number(examThreshold),
        }),
      });
      onSettingsUpdated(updated);
      notify('Saved campus Wi-Fi allowlist, geofence, and attendance policy thresholds.');
      await loadAdminCollections();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save settings.', 'orange');
    } finally {
      setSavingSettings(false);
    }
  };

  if (!isPrivileged) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 max-w-2xl mx-auto text-center space-y-3">
        <h2 className="font-display text-xl font-bold text-[#0A0F1A]">
          Administrator Privileges Required
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Full system administration—including adding and removing sessions, venues, students, courses, and lecturers—is restricted to Super Admin{' '}
          <span className="font-mono-tabular font-semibold text-[#0A0F1A]">{SUPER_ADMIN_EMAIL}</span>{' '}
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

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#EA580C]">
            {isSuperAdmin ? 'Super Admin Console · Full System Privileges' : 'Administrator Console'}
          </div>
          <h2 className="font-display text-xl font-bold text-[#0A0F1A]">
            Manage Students, Lecturers, Venues, Courses &amp; Sessions
          </h2>
        </div>

        <button
          type="button"
          onClick={handleSeedCoictDataset}
          disabled={seedingDemo}
          className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0056D2] hover:bg-[#0044A8] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
        >
          <Database className="w-4 h-4" />
          <span>{seedingDemo ? 'Populating...' : 'Populate CoICT Sample Data'}</span>
        </button>
      </div>

      {adminBanner && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-sm font-medium flex items-center justify-between gap-4 ${
            adminBanner.tone === 'orange'
              ? 'bg-orange-50 border-[#EA580C]/40 text-[#9A3412]'
              : 'bg-blue-50 border-[#0056D2]/30 text-[#0056D2]'
          }`}
        >
          <div className="flex items-center gap-2">
            {adminBanner.tone === 'orange' ? (
              <AlertCircle className="w-4 h-4 text-[#EA580C] shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#0056D2] shrink-0" />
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

      <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl">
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
                  ? 'bg-[#0A0F1A] text-white'
                  : 'text-slate-600 hover:text-[#0A0F1A] hover:bg-slate-100'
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
              className="bg-white rounded-xl border border-slate-200 p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-[#EA580C]" aria-hidden="true" />
                  <div>
                    <h3 className="font-display text-base font-bold text-[#0A0F1A]">
                      {editingStudentReg ? `Edit Student (${editingStudentReg})` : 'Add Individual Student'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Add or update a student registration number directly.
                    </p>
                  </div>
                </div>
                {editingStudentReg && (
                  <button
                    type="button"
                    onClick={resetStudentForm}
                    className="text-xs font-semibold text-slate-500 hover:text-[#0A0F1A] cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="single-reg" className="block text-xs font-semibold text-[#0A0F1A]">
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
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 disabled:bg-slate-100 font-mono-tabular text-sm text-[#0A0F1A]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="single-name" className="block text-xs font-semibold text-[#0A0F1A]">
                    Full Name
                  </label>
                  <input
                    id="single-name"
                    type="text"
                    value={singleFullName}
                    onChange={(e) => setSingleFullName(e.target.value)}
                    required
                    placeholder="Amina Hassan Juma"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm text-[#0A0F1A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="single-prog" className="block text-xs font-semibold text-[#0A0F1A]">
                    Programme
                  </label>
                  <select
                    id="single-prog"
                    value={singleProgramme}
                    onChange={(e) => setSingleProgramme(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs text-[#0A0F1A] bg-white"
                  >
                    <option>BSc in Computer Science</option>
                    <option>BSc in Computer Engineering &amp; IT</option>
                    <option>BSc in Telecommunications Engineering</option>
                    <option>BSc in Electronic Science &amp; Comm.</option>
                    <option>BSc in Business Information Tech.</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="single-year" className="block text-xs font-semibold text-[#0A0F1A]">
                    Year &amp; Status
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      id="single-year"
                      value={singleYear}
                      onChange={(e) => setSingleYear(e.target.value)}
                      className="min-h-[40px] px-2 rounded-lg border border-slate-300 text-xs text-[#0A0F1A] bg-white"
                    >
                      <option>Year 1</option>
                      <option>Year 2</option>
                      <option>Year 3</option>
                      <option>Year 4</option>
                    </select>
                    <select
                      aria-label="Academic status"
                      value={singleStatus}
                      onChange={(e) =>
                        setSingleStatus(e.target.value as 'active' | 'suspended' | 'graduated')
                      }
                      className="min-h-[40px] px-2 rounded-lg border border-slate-300 text-xs text-[#0A0F1A] bg-white"
                    >
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                      <option value="graduated">Graduated</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="single-email" className="block text-xs font-semibold text-[#0A0F1A]">
                  Student Email (optional)
                </label>
                <input
                  id="single-email"
                  type="email"
                  value={singleEmail}
                  onChange={(e) => setSingleEmail(e.target.value)}
                  placeholder="student@udsm.ac.tz"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm text-[#0A0F1A]"
                />
              </div>

              <button
                type="submit"
                disabled={savingSingle}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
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

            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-[#0A0F1A]">
                  Import Student Registration CSV
                </h3>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="text-xs font-semibold text-[#0056D2] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Sample CSV</span>
                </button>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                Upload a CSV file containing official student registration numbers. Columns:{' '}
                <span className="font-mono-tabular text-[#0A0F1A]">
                  registrationNumber, fullName, programme, yearOfStudy, email, academicStatus
                </span>
              </p>

              <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-[#0056D2] rounded-xl p-6 text-center cursor-pointer transition-colors bg-[#F6F8FB]">
                <Upload className="w-7 h-7 text-[#0056D2] mb-2" />
                <span className="text-sm font-semibold text-[#0A0F1A]">
                  Choose CSV File to Upload
                </span>
                <span className="text-xs text-slate-500 mt-1">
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
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0A0F1A]">
                      Preview: {csvPreview.filter((r) => r.valid).length} valid of {csvPreview.length} rows
                    </span>
                    <button
                      type="button"
                      onClick={() => setCsvPreview([])}
                      className="text-slate-500 hover:text-[#0A0F1A] cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>

                  <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {csvPreview.map((row, i) => (
                      <div key={i} className="px-3 py-2 text-xs flex items-center justify-between gap-2">
                        <div>
                          <div className="font-mono-tabular font-semibold text-[#0A0F1A]">
                            {row.regNumber || 'INVALID'} · {row.fullName}
                          </div>
                          <div className="text-slate-500">{row.programme}</div>
                        </div>
                        <span className={row.valid ? 'text-[#0056D2] font-semibold' : 'text-[#EA580C] font-semibold'}>
                          {row.valid ? 'Ready' : 'Invalid'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleCommitCsvImport}
                    disabled={importingCsv}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-semibold cursor-pointer"
                  >
                    {importingCsv
                      ? 'Importing to Official Registry...'
                      : `Confirm & Import ${csvPreview.filter((r) => r.valid).length} Students`}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold text-[#0A0F1A]">
                Official Registrar List ({officialStudents.length})
              </h3>
              <div className="flex items-center gap-2">
                <input
                  type="search"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Filter or look up reg no..."
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm text-[#0A0F1A]"
                />
                <button
                  type="button"
                  onClick={handleLookupSingleStudent}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#0056D2] hover:bg-[#0044A8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Lookup</span>
                </button>
              </div>
            </div>

            {loadingAdminData ? (
              <p className="text-sm text-slate-500">Loading official registry...</p>
            ) : filteredStudents.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                No official student records match. Add an individual student or upload a CSV file.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2.5 pr-3 font-semibold">Reg. Number</th>
                      <th className="py-2.5 px-3 font-semibold">Student</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 pl-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStudents.map((stu) => (
                      <tr key={stu.regNumber} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 font-mono-tabular font-semibold text-[#0056D2]">
                          {stu.regNumber}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-[#0A0F1A] font-medium">{stu.fullName}</div>
                          <div className="text-slate-500 text-xs">
                            {stu.programme} · {stu.yearOfStudy}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-xs font-semibold capitalize">
                          {stu.academicStatus}
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleEditStudent(stu)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-[#0A0F1A] hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveOfficialStudent(stu)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#EA580C]/40 text-xs font-semibold text-[#EA580C] hover:bg-orange-50 inline-flex items-center gap-1 cursor-pointer"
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
            className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-6 space-y-4 self-start"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-[#EA580C]" />
              <div>
                <h3 className="font-display text-base font-bold text-[#0A0F1A]">
                  Add Lecturer, Student or Admin
                </h3>
                <p className="text-xs text-slate-500">
                  Creates an active, pre-verified account immediately.
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="new-user-role" className="block text-xs font-semibold text-[#0A0F1A]">
                Role
              </label>
              <select
                id="new-user-role"
                value={newUserRole}
                onChange={(e) =>
                  setNewUserRole(e.target.value as 'lecturer' | 'student' | 'admin')
                }
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="lecturer">Lecturer (Staff)</option>
                <option value="student">Student</option>
                <option value="admin">Administrator</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="new-user-name" className="block text-xs font-semibold text-[#0A0F1A]">
                Full Name
              </label>
              <input
                id="new-user-name"
                type="text"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                required
                placeholder="Dr. M. K. Mwakyusa"
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="new-user-email" className="block text-xs font-semibold text-[#0A0F1A]">
                Email Address
              </label>
              <input
                id="new-user-email"
                type="email"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                required
                placeholder="lecturer@udsm.ac.tz"
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            {newUserRole === 'student' && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={newUserRegNo}
                  onChange={(e) => setNewUserRegNo(e.target.value)}
                  required
                  placeholder="2023-04-04512"
                  className="min-h-[40px] px-3 rounded-lg border border-slate-300 font-mono-tabular text-xs"
                />
                <select
                  value={newUserYear}
                  onChange={(e) => setNewUserYear(e.target.value)}
                  className="min-h-[40px] px-2 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  <option>Year 1</option>
                  <option>Year 2</option>
                  <option>Year 3</option>
                  <option>Year 4</option>
                </select>
                <select
                  value={newUserProgramme}
                  onChange={(e) => setNewUserProgramme(e.target.value)}
                  className="col-span-2 min-h-[40px] px-2 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  <option>BSc in Computer Science</option>
                  <option>BSc in Computer Engineering &amp; IT</option>
                  <option>BSc in Telecommunications Engineering</option>
                  <option>BSc in Electronic Science &amp; Comm.</option>
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="new-user-pass" className="block text-xs font-semibold text-[#0A0F1A]">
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
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={creatingUser}
              className="w-full min-h-[44px] rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{creatingUser ? 'Creating Account...' : 'Create Active Account'}</span>
            </button>
          </form>

          <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#0A0F1A]">
              Accounts, Lecturers, Approvals &amp; Removal ({usersList.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Member</th>
                    <th className="py-2.5 px-3 font-semibold">Role</th>
                    <th className="py-2.5 px-3 font-semibold">Biometric</th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usersList.map((u) => {
                    const isTargetSuper =
                      u.role === 'super_admin' ||
                      u.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
                    return (
                      <tr key={u.uid} className="hover:bg-slate-50">
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-[#0A0F1A]">{u.displayName}</div>
                          <div className="text-xs text-slate-500 font-mono-tabular">
                            {u.email}
                            {u.registrationNumber ? ` · ${u.registrationNumber}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs space-y-1">
                          {isTargetSuper ? (
                            <span className="font-semibold text-[#0056D2] uppercase">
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
                              className="px-2 py-1 rounded border border-slate-300 bg-white text-xs font-semibold text-[#0056D2]"
                            >
                              <option value="student">Student</option>
                              <option value="lecturer">Lecturer</option>
                              <option value="admin">Admin</option>
                            </select>
                          )}
                          <div
                            className={
                              u.status === 'pending_approval'
                                ? 'text-[#EA580C] font-semibold'
                                : u.status === 'suspended'
                                  ? 'text-red-600 font-semibold'
                                  : 'text-slate-500'
                            }
                          >
                            {u.status}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">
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
                                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#0056D2] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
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
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Suspend</span>
                              </button>
                            )}
                            {u.role === 'student' && u.hasBiometricTemplate && (
                              <button
                                type="button"
                                onClick={() => handleDeleteBiometricTemplate(u)}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#EA580C]/40 text-xs font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer"
                              >
                                Reset Face
                              </button>
                            )}
                            {!isTargetSuper && u.uid !== profile.uid && (
                              <button
                                type="button"
                                onClick={() => handleDeleteUserAccount(u)}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#EA580C]/40 text-xs font-semibold text-[#EA580C] hover:bg-orange-50 flex items-center gap-1 cursor-pointer"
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
        </div>
      )}

      {/* TAB 3: COURSES (LECTURES) & SESSIONS (ADD / EDIT / REMOVE) */}
      {activeTab === 'sessions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={handleSaveCourse}
              className="bg-white rounded-xl border border-slate-200 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#0A0F1A]">
                  {editingCourseId ? 'Edit Course / Lecture' : 'Add Course / Lecture'}
                </h3>
                {editingCourseId && (
                  <button
                    type="button"
                    onClick={resetCourseForm}
                    className="text-xs font-semibold text-slate-500 hover:text-[#0A0F1A] cursor-pointer"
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
                  className="min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm font-mono-tabular"
                />
                <input
                  value={courseDept}
                  onChange={(e) => setCourseDept(e.target.value)}
                  placeholder="Department"
                  required
                  className="min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <input
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                placeholder="Course Title"
                required
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
              />
              <input
                value={courseProg}
                onChange={(e) => setCourseProg(e.target.value)}
                placeholder="Programme"
                required
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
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
                  className="min-h-[42px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  <option value="">Select Registered Lecturer...</option>
                  {activeLecturers.map((l) => (
                    <option key={l.uid} value={l.uid}>
                      {l.displayName}
                    </option>
                  ))}
                </select>
                <input
                  value={courseLecturerName}
                  onChange={(e) => setCourseLecturerName(e.target.value)}
                  placeholder="Or Lecturer Name"
                  className="min-h-[42px] px-3 rounded-lg border border-slate-300 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={savingCourse}
                className="w-full min-h-[42px] rounded-lg bg-[#0A0F1A] hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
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
              className="bg-white rounded-xl border border-slate-200 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#0A0F1A]">
                  {editingSessionId ? 'Edit Attendance Session' : 'Create Attendance Session'}
                </h3>
                {editingSessionId && (
                  <button
                    type="button"
                    onClick={resetSessionForm}
                    className="text-xs font-semibold text-slate-500 hover:text-[#0A0F1A] cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <select
                aria-label="Course"
                value={selectedCourseId || courses[0]?.id || ''}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.title}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-3">
                <select
                  aria-label="Session format"
                  value={sessionType}
                  onChange={(e) => setSessionType(e.target.value as SessionType)}
                  className="min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="lecture">Lecture</option>
                  <option value="tutorial">Tutorial</option>
                  <option value="practical">Practical</option>
                </select>
                <select
                  aria-label="Select campus venue"
                  value={selectedVenueId}
                  onChange={(e) => handleSelectVenueForSession(e.target.value)}
                  className="min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="">Choose Venue...</option>
                  {venuesList.map((v) => (
                    <option key={v.id} value={v.id}>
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
                  className="min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                />
                <input
                  value={sessionSsid}
                  onChange={(e) => setSessionSsid(e.target.value)}
                  placeholder="Campus Wi-Fi SSID"
                  required
                  className="min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm font-mono-tabular"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="date"
                  aria-label="Session date"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="min-h-[42px] px-2 rounded-lg border border-slate-300 text-xs font-mono-tabular"
                />
                <input
                  type="time"
                  aria-label="Start time"
                  value={sessionStart}
                  onChange={(e) => setSessionStart(e.target.value)}
                  className="min-h-[42px] px-2 rounded-lg border border-slate-300 text-xs font-mono-tabular"
                />
                <input
                  type="time"
                  aria-label="End time"
                  value={sessionEnd}
                  onChange={(e) => setSessionEnd(e.target.value)}
                  className="min-h-[42px] px-2 rounded-lg border border-slate-300 text-xs font-mono-tabular"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <select
                  aria-label="Session status"
                  value={sessionStatus}
                  onChange={(e) => setSessionStatus(e.target.value as SessionStatus)}
                  className="min-h-[40px] px-2 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  <option value="open">Open Live</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="closed">Closed</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={sessionLateMin}
                  onChange={(e) => setSessionLateMin(Number(e.target.value))}
                  aria-label="Late threshold minutes"
                  placeholder="Late (min)"
                  className="min-h-[40px] px-2 rounded-lg border border-slate-300 text-xs font-mono-tabular"
                />
                <input
                  value={sessionLecturerName}
                  onChange={(e) => setSessionLecturerName(e.target.value)}
                  placeholder="Lecturer Name"
                  className="min-h-[40px] px-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={courses.length === 0 || savingSession}
                className="w-full min-h-[44px] rounded-lg bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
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
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-[#0A0F1A]">
                Courses / Lectures ({courses.length})
              </h3>
              {courses.length === 0 ? (
                <p className="text-sm text-slate-500">No courses created yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {courses.map((c) => (
                    <div key={c.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-[#0A0F1A]">
                          <span className="font-mono-tabular text-[#0056D2]">{c.code}</span> · {c.title}
                        </div>
                        <div className="text-xs text-slate-500">
                          {c.programme} · Lecturer: {c.lecturerName}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditCourse(c)}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-[#0A0F1A] hover:bg-slate-100 flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCourse(c)}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#EA580C]/40 text-xs font-semibold text-[#EA580C] hover:bg-orange-50 flex items-center gap-1 cursor-pointer"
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

            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-[#0A0F1A]">
                Manage Sessions ({sessions.length})
              </h3>
              {sessions.length === 0 ? (
                <p className="text-sm text-slate-500">No sessions scheduled yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {sessions.map((s) => (
                    <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-[#0A0F1A]">
                          {s.courseCode} · {s.courseTitle}
                        </div>
                        <div className="text-xs text-slate-600 font-mono-tabular">
                          {s.dateStr} · {s.startTime}–{s.endTime} · {s.room} · {s.wifiSsid} · {s.lecturerName}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-xs font-bold uppercase mr-1 ${
                            s.status === 'open'
                              ? 'text-[#EA580C]'
                              : s.status === 'scheduled'
                                ? 'text-[#0056D2]'
                                : 'text-slate-500'
                          }`}
                        >
                          {s.status}
                        </span>
                        {s.status !== 'open' ? (
                          <button
                            type="button"
                            onClick={() => handleToggleSessionStatus(s, 'open')}
                            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#0056D2] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            <span>Open</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleSessionStatus(s, 'closed')}
                            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#0A0F1A] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Square className="w-3 h-3" />
                            <span>Close</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleEditSession(s)}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-[#0A0F1A] hover:bg-slate-100 flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSession(s)}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#EA580C]/40 text-xs font-semibold text-[#EA580C] hover:bg-orange-50 flex items-center gap-1 cursor-pointer"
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
            className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 space-y-4 self-start"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#0056D2]" />
                <h3 className="font-display text-base font-bold text-[#0A0F1A]">
                  {editingVenueId ? 'Edit Campus Venue' : 'Add Campus Venue'}
                </h3>
              </div>
              {editingVenueId && (
                <button
                  type="button"
                  onClick={resetVenueForm}
                  className="text-xs font-semibold text-slate-500 hover:text-[#0A0F1A] cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="venue-name" className="block text-xs font-semibold text-[#0A0F1A]">
                Venue / Room Name
              </label>
              <input
                id="venue-name"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                required
                placeholder="CoICT Lab B201"
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="venue-building" className="block text-xs font-semibold text-[#0A0F1A]">
                  Building
                </label>
                <input
                  id="venue-building"
                  value={venueBuilding}
                  onChange={(e) => setVenueBuilding(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="venue-zone" className="block text-xs font-semibold text-[#0A0F1A]">
                  Campus Zone
                </label>
                <input
                  id="venue-zone"
                  value={venueZone}
                  onChange={(e) => setVenueZone(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="venue-ssid" className="block text-xs font-semibold text-[#0A0F1A]">
                  Primary Wi-Fi SSID
                </label>
                <input
                  id="venue-ssid"
                  value={venueSsid}
                  onChange={(e) => setVenueSsid(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 font-mono-tabular text-sm"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="venue-cap" className="block text-xs font-semibold text-[#0A0F1A]">
                  Seat Capacity
                </label>
                <input
                  id="venue-cap"
                  type="number"
                  min={1}
                  value={venueCapacity}
                  onChange={(e) => setVenueCapacity(Number(e.target.value))}
                  required
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 font-mono-tabular text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingVenue}
              className="w-full min-h-[44px] rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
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

          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#0A0F1A]">
              Registered Campus Venues ({venuesList.length})
            </h3>
            {venuesList.length === 0 ? (
              <p className="text-sm text-slate-500">No venues registered yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {venuesList.map((v) => (
                  <div key={v.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-[#0A0F1A]">
                        {v.name} <span className="text-xs font-normal text-slate-500">· {v.building}</span>
                      </div>
                      <div className="text-xs text-slate-600 font-mono-tabular">
                        {v.campusZone} · Wi-Fi: {v.wifiSsid} · Capacity: {v.capacity}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEditVenue(v)}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-[#0A0F1A] hover:bg-slate-100 flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteVenue(v)}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#EA580C]/40 text-xs font-semibold text-[#EA580C] hover:bg-orange-50 flex items-center gap-1 cursor-pointer"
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
        <form
          onSubmit={handleSaveSettings}
          className="bg-white rounded-xl border border-slate-200 p-6 max-w-3xl space-y-4"
        >
          <h3 className="font-display text-base font-bold text-[#0A0F1A]">
            Campus Wi-Fi Allowlist &amp; Threshold Policies
          </h3>
          <div className="space-y-1.5">
            <label htmlFor="policy-campus" className="block text-xs font-semibold text-[#0A0F1A]">
              Campus Name
            </label>
            <input
              id="policy-campus"
              value={campusName}
              onChange={(e) => setCampusName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="policy-ssids" className="block text-xs font-semibold text-[#0A0F1A]">
              Authorized Campus Wi-Fi SSIDs (comma-separated)
            </label>
            <input
              id="policy-ssids"
              value={ssidsText}
              onChange={(e) => setSsidsText(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 font-mono-tabular text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0A0F1A]">
                Geofence (m)
              </label>
              <input
                type="number"
                value={radiusMeters}
                onChange={(e) => setRadiusMeters(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 font-mono-tabular text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0A0F1A]">
                Lecture Late (m)
              </label>
              <input
                type="number"
                value={lateLecture}
                onChange={(e) => setLateLecture(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 font-mono-tabular text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0A0F1A]">
                Tutorial Late (m)
              </label>
              <input
                type="number"
                value={lateTutorial}
                onChange={(e) => setLateTutorial(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 font-mono-tabular text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0A0F1A]">
                Practical Late (m)
              </label>
              <input
                type="number"
                value={latePractical}
                onChange={(e) => setLatePractical(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 font-mono-tabular text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0A0F1A]">
                Exam Eligibility (%)
              </label>
              <input
                type="number"
                value={examThreshold}
                onChange={(e) => setExamThreshold(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 font-mono-tabular text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-semibold cursor-pointer"
          >
            {savingSettings ? 'Saving Policy...' : 'Save Campus Wi-Fi & Policy Settings'}
          </button>
        </form>
      )}

      {/* TAB 6: AUDIT TRAIL */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#0A0F1A]">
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
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#0A0F1A] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Audit CSV</span>
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-mono-tabular text-xs font-bold text-[#0056D2] uppercase">
                    {log.action}
                  </span>
                  <span className="text-xs text-slate-500"> · {log.actorEmail}</span>
                  <p className="text-sm text-[#0A0F1A] mt-0.5">{log.details}</p>
                </div>
                {(log.oldValue || log.newValue) && (
                  <div className="font-mono-tabular text-xs text-slate-500">
                    {log.oldValue ? `${log.oldValue} → ` : ''}
                    <span className="text-[#EA580C] font-semibold">{log.newValue}</span>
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
