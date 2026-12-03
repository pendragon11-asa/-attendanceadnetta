export type UserRole = 'student' | 'lecturer' | 'admin' | 'super_admin';
export type AccountStatus = 'active' | 'pending_approval' | 'suspended';
export type SessionType = 'lecture' | 'tutorial' | 'practical';
export type SessionStatus = 'scheduled' | 'open' | 'closed';
export type AttendanceStatus = 'present' | 'late' | 'absent' | 'excused';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  requestedRole?: 'student' | 'lecturer' | 'admin';
  status: AccountStatus;
  registrationNumber?: string;
  programme?: string;
  yearOfStudy?: string;
  registrarVerified?: boolean;
  consentAccepted: boolean;
  consentVersion?: string;
  consentAt?: unknown;
  hasBiometricTemplate: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BiometricTemplate {
  uid: string;
  templateHash: string;
  vector: number[];
  consentVersion: string;
  enrolledAt?: unknown;
  updatedAt?: unknown;
}

export interface OfficialStudent {
  regNumber: string;
  fullName: string;
  programme: string;
  yearOfStudy: string;
  email?: string;
  academicStatus: 'active' | 'suspended' | 'graduated';
  importedBy: string;
  importedAt?: unknown;
  updatedAt?: unknown;
}

export interface Venue {
  id: string;
  name: string;
  building: string;
  campusZone: string;
  wifiSsid: string;
  capacity: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  department: string;
  programme: string;
  lecturerUid: string;
  lecturerName: string;
  semester?: string;
  visibility: 'campus';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceSession {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  programme: string;
  sessionType: SessionType;
  room: string;
  wifiSsid: string;
  campusZone?: string;
  dateStr: string;
  startTime: string;
  endTime: string;
  lateThresholdMinutes: number;
  gracePeriodMinutes: number;
  expectedStudents?: number;
  lecturerUid: string;
  lecturerName: string;
  status: SessionStatus;
  visibility: 'campus';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id?: string;
  sessionId: string;
  courseId: string;
  courseCode: string;
  lecturerUid: string;
  studentUid: string;
  studentName: string;
  registrationNumber: string;
  status: AttendanceStatus;
  method: 'face_wifi' | 'manual';
  livenessPassed: boolean;
  faceMatchScore: number;
  wifiSsid?: string;
  locationVerified: boolean;
  distanceMeters?: number;
  isManual: boolean;
  manualReason?: string;
  markedByUid?: string;
  markedByName?: string;
  checkedInAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id?: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action:
    | 'csv_import'
    | 'role_approved'
    | 'face_enrolled'
    | 'face_deleted'
    | 'checkin_verified'
    | 'checkin_failed'
    | 'manual_override'
    | 'session_opened'
    | 'session_closed'
    | 'session_updated'
    | 'session_deleted'
    | 'course_updated'
    | 'course_deleted'
    | 'venue_added'
    | 'venue_updated'
    | 'venue_deleted'
    | 'student_removed'
    | 'user_created'
    | 'user_deleted'
    | 'settings_updated';
  targetId?: string;
  details: string;
  oldValue?: string;
  newValue?: string;
  createdAt?: unknown;
}

export interface SystemSettings {
  campusName: string;
  allowedSsids: string[];
  coictLat: number;
  coictLng: number;
  maxRadiusMeters: number;
  defaultLateLectureMin: number;
  defaultLateTutorialMin: number;
  defaultLatePracticalMin: number;
  examEligibilityThreshold: number;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface RemarkBand {
  label: string;
  meaning: string;
  tone: 'blue' | 'black' | 'orange';
}

export function getAttendanceRemark(percentage: number): RemarkBand {
  if (percentage >= 90) {
    return { label: 'Excellent', meaning: 'Keep it up.', tone: 'blue' };
  }
  if (percentage >= 80) {
    return { label: 'Very good', meaning: 'On track.', tone: 'blue' };
  }
  if (percentage >= 70) {
    return { label: 'Satisfactory', meaning: 'Try not to miss sessions.', tone: 'black' };
  }
  if (percentage >= 60) {
    return { label: 'Low', meaning: 'Needs attention.', tone: 'orange' };
  }
  return {
    label: 'At risk',
    meaning: 'Risk of failing the attendance requirement; follow-up needed.',
    tone: 'orange',
  };
}

export interface CampusBackdrop {
  id: string;
  title: string;
  subtitle: string;
  src: string;
}

export const CAMPUS_BACKDROPS: CampusBackdrop[] = [
  {
    id: 'coict-main',
    title: 'UDSM CoICT Main Building',
    subtitle: 'College of Information and Communication Technologies · Kijitonyama',
    src: '/assets/aistudio/images__8__4421fc2c.jpeg',
  },
  {
    id: 'udsm-complex',
    title: 'UDSM Academic Complex',
    subtitle: 'Smart Campus Wi-Fi Zone · Lecture & Laboratory Wing',
    src: '/assets/aistudio/images__6__ae2656d8.jpeg',
  },
  {
    id: 'udsm-walkway',
    title: 'Campus Concourse & Palms',
    subtitle: 'University of Dar es Salaam · Main Academic Precinct',
    src: '/assets/aistudio/images__7__db5088b5.jpeg',
  },
  {
    id: 'udsm-library',
    title: 'UDSM New Library & Plaza',
    subtitle: 'Hekima ni Uhuru · Mlimani Campus',
    src: '/assets/aistudio/57029735bcdf3a558f6912d220d72633_XL_6f2196b3.jpg',
  },
];

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  campusName: 'University of Dar es Salaam (CoICT)',
  allowedSsids: ['UDSM-CoICT-5GHz', 'eduroam-UDSM', 'CoICT-Lab-Net', 'UDSM-Library-WiFi'],
  coictLat: -6.7714,
  coictLng: 39.2399,
  maxRadiusMeters: 600,
  defaultLateLectureMin: 15,
  defaultLateTutorialMin: 10,
  defaultLatePracticalMin: 10,
  examEligibilityThreshold: 75,
  updatedBy: 'anuarisaidi11@gmail.com',
};
