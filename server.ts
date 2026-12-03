import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import nodemailer, { type Transporter } from 'nodemailer';

const PORT = Number(process.env.PORT || 3000);
const SUPER_ADMIN_EMAIL = 'anuarisaidi11@gmail.com';
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'presence_store.json');

interface StoredUser {
  uid: string;
  email: string;
  displayName: string;
  passwordHash: string;
  passwordSalt: string;
  emailVerified: boolean;
  verificationCodeHash?: string;
  verificationExpiresAt?: number;
  resetCodeHash?: string;
  resetExpiresAt?: number;
  role: 'student' | 'lecturer' | 'admin' | 'super_admin';
  requestedRole?: 'student' | 'lecturer' | 'admin';
  status: 'active' | 'pending_approval' | 'suspended';
  registrationNumber?: string;
  programme?: string;
  yearOfStudy?: string;
  registrarVerified?: boolean;
  consentAccepted: boolean;
  consentVersion?: string;
  consentAt?: string;
  hasBiometricTemplate: boolean;
  createdAt: string;
  updatedAt: string;
}

interface StoredBiometricTemplate {
  uid: string;
  templateHash: string;
  vector: number[];
  consentVersion: string;
  enrolledAt: string;
  updatedAt: string;
}

interface StoredOfficialStudent {
  regNumber: string;
  fullName: string;
  programme: string;
  yearOfStudy: string;
  email?: string;
  academicStatus: 'active' | 'suspended' | 'graduated';
  importedBy: string;
  importedAt: string;
  updatedAt: string;
}

interface StoredCourse {
  id: string;
  code: string;
  title: string;
  department: string;
  programme: string;
  lecturerUid: string;
  lecturerName: string;
  semester?: string;
  visibility: 'campus';
  createdAt: string;
  updatedAt: string;
}

interface StoredSession {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  programme: string;
  sessionType: 'lecture' | 'tutorial' | 'practical';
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
  status: 'scheduled' | 'open' | 'closed';
  visibility: 'campus';
  createdAt: string;
  updatedAt: string;
}

interface StoredAttendanceRecord {
  sessionId: string;
  courseId: string;
  courseCode: string;
  lecturerUid: string;
  studentUid: string;
  studentName: string;
  registrationNumber: string;
  status: 'present' | 'late' | 'absent' | 'excused';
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
  checkedInAt: string;
  updatedAt: string;
}

interface StoredAuditLog {
  id: string;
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
  createdAt: string;
}

interface StoredVenue {
  id: string;
  name: string;
  building: string;
  campusZone: string;
  wifiSsid: string;
  capacity: number;
  createdAt: string;
  updatedAt: string;
}

interface StoredSettings {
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
  updatedAt: string;
}

interface PresenceStore {
  users: Record<string, StoredUser>;
  biometricTemplates: Record<string, StoredBiometricTemplate>;
  officialStudents: Record<string, StoredOfficialStudent>;
  venues: Record<string, StoredVenue>;
  courses: Record<string, StoredCourse>;
  sessions: Record<string, StoredSession>;
  records: Record<string, Record<string, StoredAttendanceRecord>>;
  auditLogs: StoredAuditLog[];
  settings: StoredSettings;
}

function createInitialStore(): PresenceStore {
  const now = new Date().toISOString();
  const todayStr = now.slice(0, 10);

  return {
    users: {},
    biometricTemplates: {},
    officialStudents: {
      '2023-04-04512': {
        regNumber: '2023-04-04512',
        fullName: 'Amina Hassan Juma',
        programme: 'BSc in Computer Science',
        yearOfStudy: 'Year 3',
        email: 'amina.juma@udsm.ac.tz',
        academicStatus: 'active',
        importedBy: 'system-seed',
        importedAt: now,
        updatedAt: now,
      },
      '2023-04-08190': {
        regNumber: '2023-04-08190',
        fullName: 'Baraka Emmanuel Mwamba',
        programme: 'BSc in Computer Engineering & IT',
        yearOfStudy: 'Year 3',
        email: 'baraka.mwamba@udsm.ac.tz',
        academicStatus: 'active',
        importedBy: 'system-seed',
        importedAt: now,
        updatedAt: now,
      },
      '2024-04-01124': {
        regNumber: '2024-04-01124',
        fullName: 'Neema Josephat Kilimo',
        programme: 'BSc in Telecommunications Engineering',
        yearOfStudy: 'Year 2',
        email: 'neema.kilimo@udsm.ac.tz',
        academicStatus: 'active',
        importedBy: 'system-seed',
        importedAt: now,
        updatedAt: now,
      },
    },
    venues: {
      'coict-b302': {
        id: 'coict-b302',
        name: 'CoICT B302',
        building: 'CoICT Block B',
        campusZone: 'CoICT Kijitonyama',
        wifiSsid: 'UDSM-CoICT-5GHz',
        capacity: 120,
        createdAt: now,
        updatedAt: now,
      },
      'coict-lab-a104': {
        id: 'coict-lab-a104',
        name: 'CoICT Lab A104',
        building: 'CoICT Block A',
        campusZone: 'CoICT Kijitonyama',
        wifiSsid: 'CoICT-Lab-Net',
        capacity: 65,
        createdAt: now,
        updatedAt: now,
      },
      'coict-seminar-c201': {
        id: 'coict-seminar-c201',
        name: 'CoICT Seminar C201',
        building: 'CoICT Block C',
        campusZone: 'CoICT Kijitonyama',
        wifiSsid: 'eduroam-UDSM',
        capacity: 80,
        createdAt: now,
        updatedAt: now,
      },
      'coict-lt-d101': {
        id: 'coict-lt-d101',
        name: 'CoICT Lecture Theatre D101',
        building: 'CoICT Main Wing',
        campusZone: 'CoICT Kijitonyama',
        wifiSsid: 'UDSM-CoICT-5GHz',
        capacity: 220,
        createdAt: now,
        updatedAt: now,
      },
    },
    courses: {
      'cs-341': {
        id: 'cs-341',
        code: 'CS 341',
        title: 'Artificial Intelligence & Pattern Recognition',
        department: 'Computer Science & Engineering',
        programme: 'BSc in Computer Science',
        lecturerUid: 'system-seed',
        lecturerName: 'Dr. M. K. Mwakyusa',
        semester: 'Semester I · 2026/2027',
        visibility: 'campus',
        createdAt: now,
        updatedAt: now,
      },
      'is-364': {
        id: 'is-364',
        code: 'IS 364',
        title: 'Information Systems Security & Biometrics',
        department: 'Computer Science & Engineering',
        programme: 'BSc in Computer Engineering & IT',
        lecturerUid: 'system-seed',
        lecturerName: 'Dr. S. R. Nchimbi',
        semester: 'Semester I · 2026/2027',
        visibility: 'campus',
        createdAt: now,
        updatedAt: now,
      },
      'te-212': {
        id: 'te-212',
        code: 'TE 212',
        title: 'Wireless Networks & Campus Infrastructure',
        department: 'Electronics & Telecom Engineering',
        programme: 'BSc in Telecommunications Engineering',
        lecturerUid: 'system-seed',
        lecturerName: 'Eng. J. P. Massawe',
        semester: 'Semester I · 2026/2027',
        visibility: 'campus',
        createdAt: now,
        updatedAt: now,
      },
    },
    sessions: {
      [`cs-341-lec-${todayStr}`]: {
        id: `cs-341-lec-${todayStr}`,
        courseId: 'cs-341',
        courseCode: 'CS 341',
        courseTitle: 'Artificial Intelligence & Pattern Recognition',
        programme: 'BSc in Computer Science',
        sessionType: 'lecture',
        room: 'CoICT B302',
        wifiSsid: 'UDSM-CoICT-5GHz',
        campusZone: 'CoICT Kijitonyama',
        dateStr: todayStr,
        startTime: '08:00',
        endTime: '10:00',
        lateThresholdMinutes: 15,
        gracePeriodMinutes: 15,
        expectedStudents: 112,
        lecturerUid: 'system-seed',
        lecturerName: 'Dr. M. K. Mwakyusa',
        status: 'open',
        visibility: 'campus',
        createdAt: now,
        updatedAt: now,
      },
      [`is-364-lab-${todayStr}`]: {
        id: `is-364-lab-${todayStr}`,
        courseId: 'is-364',
        courseCode: 'IS 364',
        courseTitle: 'Information Systems Security & Biometrics',
        programme: 'BSc in Computer Engineering & IT',
        sessionType: 'practical',
        room: 'CoICT Lab A104',
        wifiSsid: 'CoICT-Lab-Net',
        campusZone: 'CoICT Kijitonyama',
        dateStr: todayStr,
        startTime: '10:30',
        endTime: '12:30',
        lateThresholdMinutes: 10,
        gracePeriodMinutes: 15,
        expectedStudents: 64,
        lecturerUid: 'system-seed',
        lecturerName: 'Dr. S. R. Nchimbi',
        status: 'open',
        visibility: 'campus',
        createdAt: now,
        updatedAt: now,
      },
      [`te-212-tut-${todayStr}`]: {
        id: `te-212-tut-${todayStr}`,
        courseId: 'te-212',
        courseCode: 'TE 212',
        courseTitle: 'Wireless Networks & Campus Infrastructure',
        programme: 'BSc in Telecommunications Engineering',
        sessionType: 'tutorial',
        room: 'CoICT Seminar C201',
        wifiSsid: 'eduroam-UDSM',
        campusZone: 'CoICT Kijitonyama',
        dateStr: todayStr,
        startTime: '14:00',
        endTime: '15:30',
        lateThresholdMinutes: 10,
        gracePeriodMinutes: 15,
        expectedStudents: 78,
        lecturerUid: 'system-seed',
        lecturerName: 'Eng. J. P. Massawe',
        status: 'scheduled',
        visibility: 'campus',
        createdAt: now,
        updatedAt: now,
      },
    },
    records: {},
    auditLogs: [],
    settings: {
      campusName: 'University of Dar es Salaam (CoICT)',
      allowedSsids: [
        'UDSM-CoICT-5GHz',
        'eduroam-UDSM',
        'CoICT-Lab-Net',
        'UDSM-Library-WiFi',
      ],
      coictLat: -6.7714,
      coictLng: 39.2399,
      maxRadiusMeters: 600,
      defaultLateLectureMin: 15,
      defaultLateTutorialMin: 10,
      defaultLatePracticalMin: 10,
      examEligibilityThreshold: 75,
      updatedBy: SUPER_ADMIN_EMAIL,
      updatedAt: now,
    },
  };
}

function loadStoreSync(): PresenceStore {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createInitialStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as PresenceStore;
    if (!parsed.venues) {
      parsed.venues = createInitialStore().venues;
    }
    return parsed;
  } catch {
    const initial = createInitialStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
}

const store: PresenceStore = loadStoreSync();
let writeChain: Promise<void> = Promise.resolve();

function persistStore(): Promise<void> {
  writeChain = writeChain.then(async () => {
    const tmpPath = `${STORE_PATH}.tmp`;
    await fsp.writeFile(tmpPath, JSON.stringify(store, null, 2), 'utf8');
    await fsp.rename(tmpPath, STORE_PATH);
  });
  return writeChain;
}

// Password & token helpers
function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash: derived, salt: actualSalt };
}

function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function hashCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

function verifyCodeHash(code: string, expectedHash?: string, expiresAt?: number): boolean {
  if (!expectedHash || !expiresAt || Date.now() > expiresAt) return false;
  const candidate = Buffer.from(hashCode(code), 'hex');
  const target = Buffer.from(expectedHash, 'hex');
  if (candidate.length !== target.length) return false;
  return crypto.timingSafeEqual(candidate, target);
}

function signSessionToken(uid: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid: string;
      exp: number;
    };
    if (!decoded.uid || Date.now() > decoded.exp) return null;
    return decoded.uid;
  } catch {
    return null;
  }
}

function sanitizeUser(u: StoredUser) {
  const isOfficialMatch =
    u.role === 'student' && u.registrationNumber
      ? Boolean(store.officialStudents[u.registrationNumber])
      : false;
  return {
    uid: u.uid,
    email: u.email,
    displayName: u.displayName,
    emailVerified: u.emailVerified,
    role: u.role,
    requestedRole: u.requestedRole,
    status: u.status,
    registrationNumber: u.registrationNumber,
    programme: u.programme,
    yearOfStudy: u.yearOfStudy,
    registrarVerified: u.role === 'student' ? Boolean(u.registrarVerified || isOfficialMatch) : undefined,
    consentAccepted: u.consentAccepted,
    consentVersion: u.consentVersion,
    consentAt: u.consentAt,
    hasBiometricTemplate: u.role === 'student' ? u.hasBiometricTemplate : false,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

function findUserByEmail(email: string): StoredUser | undefined {
  const normalized = email.trim().toLowerCase();
  return Object.values(store.users).find((u) => u.email.toLowerCase() === normalized);
}

// Nodemailer transport (real SMTP when configured, free Ethereal test transport otherwise)
let cachedEtherealTransporter: Transporter | null = null;
function hasRealSmtp(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

async function getMailer(): Promise<{ transporter: Transporter; isEthereal: boolean }> {
  if (hasRealSmtp()) {
    return {
      transporter: nodemailer.createTransport({
        host: process.env.SMTP_HOST!.trim(),
        port: Number(process.env.SMTP_PORT || 587),
        secure: Number(process.env.SMTP_PORT || 587) === 465,
        auth: {
          user: process.env.SMTP_USER!.trim(),
          pass: process.env.SMTP_PASS!.trim(),
        },
      }),
      isEthereal: false,
    };
  }
  if (!cachedEtherealTransporter) {
    const testAccount = await nodemailer.createTestAccount();
    cachedEtherealTransporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
  }
  return { transporter: cachedEtherealTransporter, isEthereal: true };
}

async function sendVerificationOrResetEmail(opts: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ delivered: boolean; previewUrl: string | null }> {
  try {
    const { transporter, isEthereal } = await getMailer();
    const from =
      process.env.SMTP_FROM?.trim() ||
      process.env.SMTP_USER?.trim() ||
      'UDSM Presence <no-reply@udsm-presence.local>';
    const info = await transporter.sendMail({
      from,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html,
    });
    const preview = isEthereal ? nodemailer.getTestMessageUrl(info) || null : null;
    return { delivered: true, previewUrl: preview };
  } catch (err) {
    console.error('Mail transport error:', err);
    return { delivered: false, previewUrl: null };
  }
}

function appendAudit(entry: Omit<StoredAuditLog, 'id' | 'createdAt'>) {
  store.auditLogs.unshift({
    id: `log_${crypto.randomBytes(6).toString('hex')}`,
    ...entry,
    createdAt: new Date().toISOString(),
  });
  if (store.auditLogs.length > 500) {
    store.auditLogs.length = 500;
  }
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const uid = verifySessionToken(token);
  if (!uid || !store.users[uid]) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }
  const user = store.users[uid];
  if (!user.emailVerified) {
    res.status(403).json({ error: 'Email verification is required before accessing this resource.' });
    return;
  }
  if (user.status === 'suspended') {
    res.status(403).json({ error: 'Account is suspended.' });
    return;
  }
  req.authUser = user;
  next();
}

function isUserAdmin(user: StoredUser): boolean {
  return (
    user.email.toLowerCase() === SUPER_ADMIN_EMAIL ||
    ((user.role === 'admin' || user.role === 'super_admin') && user.status === 'active')
  );
}

function isUserStaffOrAdmin(user: StoredUser): boolean {
  return (
    isUserAdmin(user) ||
    (user.role === 'lecturer' && user.status === 'active')
  );
}

const app = express();
app.use(express.json({ limit: '2mb' }));

// Health & bootstrap status
app.get('/api/auth/bootstrap-status', (_req, res) => {
  const superUser = findUserByEmail(SUPER_ADMIN_EMAIL);
  res.json({
    superAdminEmail: SUPER_ADMIN_EMAIL,
    superAdminClaimed: Boolean(superUser),
    passcodeConfigured: Boolean(process.env.SUPER_ADMIN_PASSCODE?.trim()),
    smtpConfigured: hasRealSmtp(),
  });
});

// One-time Super Admin claim for anuarisaidi11@gmail.com when no passcode env is configured
app.post('/api/auth/claim-super-admin', async (req, res) => {
  const { password, displayName } = req.body as { password?: string; displayName?: string };
  if (process.env.SUPER_ADMIN_PASSCODE?.trim()) {
    res.status(403).json({ error: 'Super Admin password is managed via environment configuration.' });
    return;
  }
  if (findUserByEmail(SUPER_ADMIN_EMAIL)) {
    res.status(409).json({ error: 'Super Admin account has already been claimed. Please sign in.' });
    return;
  }
  if (!password || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }

  const now = new Date().toISOString();
  const uid = `usr_${crypto.randomBytes(8).toString('hex')}`;
  const { hash, salt } = hashPassword(password);
  const superUser: StoredUser = {
    uid,
    email: SUPER_ADMIN_EMAIL,
    displayName: (displayName || 'Anuari Saidi (Super Admin)').trim(),
    passwordHash: hash,
    passwordSalt: salt,
    emailVerified: true,
    role: 'super_admin',
    status: 'active',
    consentAccepted: true,
    consentVersion: 'v1.0-PDPA-2022',
    consentAt: now,
    hasBiometricTemplate: false,
    createdAt: now,
    updatedAt: now,
  };
  store.users[uid] = superUser;
  await persistStore();

  const token = signSessionToken(uid);
  res.status(201).json({ token, user: sanitizeUser(superUser) });
});

// Sign Up with Email Verification
app.post('/api/auth/signup', async (req, res) => {
  const {
    email,
    password,
    fullName,
    role,
    registrationNumber,
    programme,
    yearOfStudy,
    consentAccepted,
  } = req.body as {
    email?: string;
    password?: string;
    fullName?: string;
    role?: 'student' | 'lecturer' | 'admin';
    registrationNumber?: string;
    programme?: string;
    yearOfStudy?: string;
    consentAccepted?: boolean;
  };

  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (!password || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  if (!fullName || fullName.trim().length < 2) {
    res.status(400).json({ error: 'Please provide your full name.' });
    return;
  }
  if (cleanEmail === SUPER_ADMIN_EMAIL) {
    res.status(403).json({
      error: `Use the Super Admin activation or Login form for ${SUPER_ADMIN_EMAIL}.`,
    });
    return;
  }
  if (findUserByEmail(cleanEmail)) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    return;
  }

  const chosenRole = role === 'lecturer' || role === 'admin' ? role : 'student';
  const cleanReg = (registrationNumber || '').trim().replace(/[^a-zA-Z0-9_-]/g, '-');
  if (chosenRole === 'student') {
    if (cleanReg.length < 4) {
      res.status(400).json({ error: 'Students must enter a valid registration number.' });
      return;
    }
    if (!consentAccepted) {
      res.status(400).json({ error: 'Biometric & presence consent (PDPA 2022) is required.' });
      return;
    }
  }

  const official = cleanReg ? store.officialStudents[cleanReg] : undefined;
  const now = new Date().toISOString();
  const uid = `usr_${crypto.randomBytes(8).toString('hex')}`;
  const { hash, salt } = hashPassword(password);
  const code = String(crypto.randomInt(100000, 999999));

  const newUser: StoredUser = {
    uid,
    email: cleanEmail,
    displayName: official?.fullName || fullName.trim(),
    passwordHash: hash,
    passwordSalt: salt,
    emailVerified: false,
    verificationCodeHash: hashCode(code),
    verificationExpiresAt: Date.now() + 1000 * 60 * 60 * 24,
    role: chosenRole,
    requestedRole: chosenRole,
    status: chosenRole === 'student' ? 'active' : 'pending_approval',
    ...(chosenRole === 'student'
      ? {
          registrationNumber: cleanReg,
          programme: official?.programme || programme || 'BSc in Computer Science',
          yearOfStudy: official?.yearOfStudy || yearOfStudy || 'Year 3',
          registrarVerified: Boolean(official),
        }
      : {}),
    consentAccepted: Boolean(consentAccepted),
    consentVersion: 'v1.0-PDPA-2022',
    consentAt: now,
    hasBiometricTemplate: false,
    createdAt: now,
    updatedAt: now,
  };

  store.users[uid] = newUser;
  await persistStore();

  const mailResult = await sendVerificationOrResetEmail({
    to: cleanEmail,
    subject: 'UDSM Presence — Verify Your Email Address',
    text: `Your UDSM Presence verification code is ${code}. It expires in 24 hours.`,
    html: `<div style="font-family:sans-serif;padding:16px"><h2>UDSM Presence Email Verification</h2><p>Hello ${newUser.displayName},</p><p>Enter this 6-digit verification code to activate your account:</p><p style="font-size:28px;font-weight:700;letter-spacing:4px;color:#0056D2">${code}</p><p>This code expires in 24 hours.</p></div>`,
  });

  res.status(201).json({
    requiresVerification: true,
    email: cleanEmail,
    smtpConfigured: hasRealSmtp(),
    previewUrl: mailResult.previewUrl,
  });
});

// Verify Email Code
app.post('/api/auth/verify-email', async (req, res) => {
  const { email, code } = req.body as { email?: string; code?: string };
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanCode = (code || '').trim();
  const user = findUserByEmail(cleanEmail);

  if (!user || !verifyCodeHash(cleanCode, user.verificationCodeHash, user.verificationExpiresAt)) {
    res.status(400).json({ error: 'Invalid or expired verification code.' });
    return;
  }

  user.emailVerified = true;
  user.verificationCodeHash = undefined;
  user.verificationExpiresAt = undefined;
  user.updatedAt = new Date().toISOString();
  await persistStore();

  const token = signSessionToken(user.uid);
  res.json({ token, user: sanitizeUser(user) });
});

// Resend Verification Code
app.post('/api/auth/resend-verification', async (req, res) => {
  const { email } = req.body as { email?: string };
  const cleanEmail = (email || '').trim().toLowerCase();
  const user = findUserByEmail(cleanEmail);
  if (!user) {
    res.json({ ok: true, message: 'If an unverified account exists, a new code has been sent.' });
    return;
  }
  if (user.emailVerified) {
    res.json({ ok: true, alreadyVerified: true });
    return;
  }

  const code = String(crypto.randomInt(100000, 999999));
  user.verificationCodeHash = hashCode(code);
  user.verificationExpiresAt = Date.now() + 1000 * 60 * 60 * 24;
  await persistStore();

  const mailResult = await sendVerificationOrResetEmail({
    to: user.email,
    subject: 'UDSM Presence — New Verification Code',
    text: `Your new UDSM Presence verification code is ${code}.`,
    html: `<div style="font-family:sans-serif;padding:16px"><h2>Verification Code</h2><p style="font-size:28px;font-weight:700;letter-spacing:4px;color:#0056D2">${code}</p></div>`,
  });

  res.json({
    ok: true,
    smtpConfigured: hasRealSmtp(),
    previewUrl: mailResult.previewUrl,
  });
});

// Login
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  // Configured env passcode override for Super Admin
  const envPass = process.env.SUPER_ADMIN_PASSCODE?.trim();
  if (cleanEmail === SUPER_ADMIN_EMAIL && envPass && password === envPass) {
    let superUser = findUserByEmail(SUPER_ADMIN_EMAIL);
    if (!superUser) {
      const now = new Date().toISOString();
      const uid = `usr_${crypto.randomBytes(8).toString('hex')}`;
      const { hash, salt } = hashPassword(password);
      superUser = {
        uid,
        email: SUPER_ADMIN_EMAIL,
        displayName: 'Anuari Saidi (Super Admin)',
        passwordHash: hash,
        passwordSalt: salt,
        emailVerified: true,
        role: 'super_admin',
        status: 'active',
        consentAccepted: true,
        consentVersion: 'v1.0-PDPA-2022',
        consentAt: now,
        hasBiometricTemplate: false,
        createdAt: now,
        updatedAt: now,
      };
      store.users[uid] = superUser;
      await persistStore();
    }
    const token = signSessionToken(superUser.uid);
    res.json({ token, user: sanitizeUser(superUser) });
    return;
  }

  const user = findUserByEmail(cleanEmail);
  if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (!user.emailVerified) {
    res.status(403).json({
      requiresVerification: true,
      email: user.email,
      error: 'Please verify your email address with the 6-digit code before signing in.',
    });
    return;
  }

  if (user.status === 'suspended') {
    res.status(403).json({ error: 'This account has been suspended by an administrator.' });
    return;
  }

  const token = signSessionToken(user.uid);
  res.json({ token, user: sanitizeUser(user) });
});

// Forgot Password (never returns reset codes in HTTP response)
app.post('/api/auth/forgot-password', async (req, res) => {
  const { email } = req.body as { email?: string };
  const cleanEmail = (email || '').trim().toLowerCase();
  const user = findUserByEmail(cleanEmail);

  if (user) {
    const code = String(crypto.randomInt(100000, 999999));
    user.resetCodeHash = hashCode(code);
    user.resetExpiresAt = Date.now() + 1000 * 60 * 30;
    await persistStore();

    const mailResult = await sendVerificationOrResetEmail({
      to: user.email,
      subject: 'UDSM Presence — Password Reset Code',
      text: `Your password reset code is ${code}. It expires in 30 minutes.`,
      html: `<div style="font-family:sans-serif;padding:16px"><h2>Password Reset</h2><p>Use this code within 30 minutes to reset your UDSM Presence password:</p><p style="font-size:28px;font-weight:700;letter-spacing:4px;color:#EA580C">${code}</p></div>`,
    });
    if (mailResult.previewUrl) {
      console.log(`Password reset preview URL for ${user.email}: ${mailResult.previewUrl}`);
    }
  }

  res.json({
    ok: true,
    smtpConfigured: hasRealSmtp(),
    message: hasRealSmtp()
      ? `If an account exists for ${cleanEmail}, a 6-digit password reset code has been sent to your email.`
      : `Password reset code generated for ${cleanEmail}. Configure SMTP credentials in Secrets to deliver reset codes directly to external inboxes.`,
  });
});

// Complete Password Reset
app.post('/api/auth/reset-password', async (req, res) => {
  const { email, code, newPassword } = req.body as {
    email?: string;
    code?: string;
    newPassword?: string;
  };
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!newPassword || newPassword.length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters.' });
    return;
  }
  const user = findUserByEmail(cleanEmail);
  if (!user || !verifyCodeHash((code || '').trim(), user.resetCodeHash, user.resetExpiresAt)) {
    res.status(400).json({ error: 'Invalid or expired password reset code.' });
    return;
  }

  const { hash, salt } = hashPassword(newPassword);
  user.passwordHash = hash;
  user.passwordSalt = salt;
  user.resetCodeHash = undefined;
  user.resetExpiresAt = undefined;
  user.emailVerified = true;
  user.updatedAt = new Date().toISOString();
  await persistStore();

  res.json({ ok: true, message: 'Password updated successfully. You may now log in.' });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: sanitizeUser(req.authUser!) });
});

// Settings
app.get('/api/settings', requireAuth, (_req, res) => {
  res.json(store.settings);
});

app.put('/api/settings', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const body = req.body as Partial<StoredSettings>;
  const next: StoredSettings = {
    ...store.settings,
    campusName:
      typeof body.campusName === 'string' && body.campusName.trim().length >= 3
        ? body.campusName.trim()
        : store.settings.campusName,
    allowedSsids: Array.isArray(body.allowedSsids) && body.allowedSsids.length > 0
      ? body.allowedSsids.map((s) => String(s).trim()).filter(Boolean)
      : store.settings.allowedSsids,
    maxRadiusMeters: Number(body.maxRadiusMeters || store.settings.maxRadiusMeters),
    defaultLateLectureMin: Number(body.defaultLateLectureMin ?? store.settings.defaultLateLectureMin),
    defaultLateTutorialMin: Number(body.defaultLateTutorialMin ?? store.settings.defaultLateTutorialMin),
    defaultLatePracticalMin: Number(body.defaultLatePracticalMin ?? store.settings.defaultLatePracticalMin),
    examEligibilityThreshold: Number(body.examEligibilityThreshold ?? store.settings.examEligibilityThreshold),
    updatedBy: actor.email,
    updatedAt: new Date().toISOString(),
  };
  store.settings = next;
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'settings_updated',
    targetId: 'campus',
    details: `Updated campus Wi-Fi allowlist (${next.allowedSsids.join(', ')}) and ${next.maxRadiusMeters}m geofence.`,
  });
  await persistStore();
  res.json(next);
});

// Venues Registry
app.get('/api/venues', requireAuth, (_req, res) => {
  res.json(Object.values(store.venues).sort((a, b) => a.name.localeCompare(b.name)));
});

app.post('/api/venues', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const { name, building, campusZone, wifiSsid, capacity } = req.body as Partial<StoredVenue>;
  if (!name || name.trim().length < 2 || !wifiSsid || wifiSsid.trim().length < 2) {
    res.status(400).json({ error: 'Venue name and campus Wi-Fi SSID are required.' });
    return;
  }
  const id = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const now = new Date().toISOString();
  const venue: StoredVenue = {
    id,
    name: name.trim(),
    building: (building || 'CoICT Main Complex').trim(),
    campusZone: (campusZone || 'CoICT Kijitonyama').trim(),
    wifiSsid: wifiSsid.trim(),
    capacity: Math.max(1, Number(capacity || 60)),
    createdAt: store.venues[id]?.createdAt || now,
    updatedAt: now,
  };
  store.venues[id] = venue;
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'venue_added',
    targetId: id,
    details: `Added venue ${venue.name} (${venue.building}, Wi-Fi ${venue.wifiSsid}, cap ${venue.capacity}).`,
    newValue: venue.name,
  });
  await persistStore();
  res.status(201).json(venue);
});

app.put('/api/venues/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const existing = store.venues[req.params.id];
  if (!existing) {
    res.status(404).json({ error: 'Venue not found.' });
    return;
  }
  const { name, building, campusZone, wifiSsid, capacity } = req.body as Partial<StoredVenue>;
  if (!name || name.trim().length < 2 || !wifiSsid || wifiSsid.trim().length < 2) {
    res.status(400).json({ error: 'Venue name and campus Wi-Fi SSID are required.' });
    return;
  }
  const oldName = existing.name;
  existing.name = name.trim();
  existing.building = (building || existing.building).trim();
  existing.campusZone = (campusZone || existing.campusZone).trim();
  existing.wifiSsid = wifiSsid.trim();
  existing.capacity = Math.max(1, Number(capacity || existing.capacity));
  existing.updatedAt = new Date().toISOString();

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'venue_updated',
    targetId: existing.id,
    details: `Updated venue ${existing.name} (${existing.wifiSsid}, cap ${existing.capacity}).`,
    oldValue: oldName,
    newValue: existing.name,
  });
  await persistStore();
  res.json(existing);
});

app.delete('/api/venues/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const existing = store.venues[req.params.id];
  if (!existing) {
    res.status(404).json({ error: 'Venue not found.' });
    return;
  }
  delete store.venues[req.params.id];
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'venue_deleted',
    targetId: existing.id,
    details: `Removed venue ${existing.name} (${existing.building}).`,
    oldValue: existing.name,
  });
  await persistStore();
  res.json({ ok: true });
});

// Courses & Sessions
app.get('/api/courses', requireAuth, (_req, res) => {
  res.json(Object.values(store.courses));
});

app.post('/api/courses', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserStaffOrAdmin(actor)) {
    res.status(403).json({ error: 'Lecturer or Administrator privileges required.' });
    return;
  }
  const { code, title, department, programme, lecturerUid, lecturerName, semester } =
    req.body as Partial<StoredCourse>;
  if (!code || !title || !department || !programme) {
    res.status(400).json({ error: 'All course fields are required.' });
    return;
  }
  const assignedLecturer = lecturerUid ? store.users[lecturerUid] : undefined;
  const id = code.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const now = new Date().toISOString();
  const course: StoredCourse = {
    id,
    code: code.trim().toUpperCase(),
    title: title.trim(),
    department: department.trim(),
    programme: programme.trim(),
    lecturerUid: assignedLecturer?.uid || lecturerUid || actor.uid,
    lecturerName:
      (assignedLecturer?.displayName || lecturerName || actor.displayName).trim(),
    semester: (semester || 'Semester I · 2026/2027').trim(),
    visibility: 'campus',
    createdAt: store.courses[id]?.createdAt || now,
    updatedAt: now,
  };
  store.courses[id] = course;
  await persistStore();
  res.status(201).json(course);
});

app.put('/api/courses/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const existing = store.courses[req.params.id];
  if (!existing) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  const { code, title, department, programme, lecturerUid, lecturerName, semester } =
    req.body as Partial<StoredCourse>;
  if (!code || !title || !department || !programme) {
    res.status(400).json({ error: 'Code, title, department, and programme are required.' });
    return;
  }
  const oldCode = existing.code;
  const assignedLecturer = lecturerUid ? store.users[lecturerUid] : undefined;
  existing.code = code.trim().toUpperCase();
  existing.title = title.trim();
  existing.department = department.trim();
  existing.programme = programme.trim();
  if (assignedLecturer) {
    existing.lecturerUid = assignedLecturer.uid;
    existing.lecturerName = assignedLecturer.displayName;
  } else if (lecturerName && lecturerName.trim()) {
    existing.lecturerName = lecturerName.trim();
  }
  if (semester && semester.trim()) {
    existing.semester = semester.trim();
  }
  existing.updatedAt = new Date().toISOString();

  for (const sess of Object.values(store.sessions)) {
    if (sess.courseId === existing.id) {
      sess.courseCode = existing.code;
      sess.courseTitle = existing.title;
      sess.programme = existing.programme;
    }
  }

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'course_updated',
    targetId: existing.id,
    details: `Updated course ${existing.code} (${existing.title}) · Lecturer ${existing.lecturerName}.`,
    oldValue: oldCode,
    newValue: existing.code,
  });
  await persistStore();
  res.json(existing);
});

app.delete('/api/courses/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const existing = store.courses[req.params.id];
  if (!existing) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  delete store.courses[req.params.id];
  let removedSessions = 0;
  for (const [sessId, sess] of Object.entries(store.sessions)) {
    if (sess.courseId === existing.id) {
      delete store.sessions[sessId];
      delete store.records[sessId];
      removedSessions++;
    }
  }
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'course_deleted',
    targetId: existing.id,
    details: `Removed course ${existing.code} (${existing.title}) and ${removedSessions} linked sessions.`,
    oldValue: existing.code,
  });
  await persistStore();
  res.json({ ok: true, removedSessions });
});

app.get('/api/sessions', requireAuth, (_req, res) => {
  const list = Object.values(store.sessions).sort((a, b) =>
    `${a.dateStr} ${a.startTime}`.localeCompare(`${b.dateStr} ${b.startTime}`)
  );
  res.json(list);
});

app.post('/api/sessions', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserStaffOrAdmin(actor)) {
    res.status(403).json({ error: 'Lecturer or Administrator privileges required.' });
    return;
  }
  const {
    courseId,
    sessionType,
    room,
    wifiSsid,
    dateStr,
    startTime,
    endTime,
    lecturerUid,
    lecturerName,
    status,
    lateThresholdMinutes,
  } = req.body as {
    courseId?: string;
    sessionType?: 'lecture' | 'tutorial' | 'practical';
    room?: string;
    wifiSsid?: string;
    dateStr?: string;
    startTime?: string;
    endTime?: string;
    lecturerUid?: string;
    lecturerName?: string;
    status?: 'scheduled' | 'open' | 'closed';
    lateThresholdMinutes?: number;
  };
  const course = courseId ? store.courses[courseId] : undefined;
  if (!course || !room || !wifiSsid || !startTime || !endTime) {
    res.status(400).json({ error: 'Course, room, Wi-Fi SSID, and times are required.' });
    return;
  }
  const now = new Date().toISOString();
  const todayStr = (dateStr || now.slice(0, 10)).trim();
  const type =
    sessionType === 'tutorial' || sessionType === 'practical' ? sessionType : 'lecture';
  const assignedLecturer = lecturerUid ? store.users[lecturerUid] : undefined;
  const sessionId = `${course.id}-${Date.now()}`;
  const session: StoredSession = {
    id: sessionId,
    courseId: course.id,
    courseCode: course.code,
    courseTitle: course.title,
    programme: course.programme,
    sessionType: type,
    room: room.trim(),
    wifiSsid: wifiSsid.trim(),
    campusZone: 'CoICT Kijitonyama',
    dateStr: todayStr,
    startTime,
    endTime,
    lateThresholdMinutes:
      typeof lateThresholdMinutes === 'number' && lateThresholdMinutes >= 0
        ? lateThresholdMinutes
        : type === 'lecture'
          ? store.settings.defaultLateLectureMin
          : type === 'tutorial'
            ? store.settings.defaultLateTutorialMin
            : store.settings.defaultLatePracticalMin,
    gracePeriodMinutes: 15,
    expectedStudents: 85,
    lecturerUid: assignedLecturer?.uid || lecturerUid || course.lecturerUid || actor.uid,
    lecturerName: (
      assignedLecturer?.displayName ||
      lecturerName ||
      course.lecturerName ||
      actor.displayName
    ).trim(),
    status: status === 'scheduled' || status === 'closed' ? status : 'open',
    visibility: 'campus',
    createdAt: now,
    updatedAt: now,
  };
  store.sessions[sessionId] = session;
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'session_opened',
    targetId: session.id,
    details: `Created ${session.sessionType} session for ${session.courseCode} in ${session.room} (${session.dateStr} ${session.startTime}–${session.endTime}).`,
    newValue: session.status,
  });
  await persistStore();
  res.status(201).json(session);
});

app.put('/api/sessions/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const existing = store.sessions[req.params.id];
  if (!existing) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  const {
    courseId,
    sessionType,
    room,
    wifiSsid,
    dateStr,
    startTime,
    endTime,
    lecturerUid,
    lecturerName,
    status,
    lateThresholdMinutes,
  } = req.body as Partial<StoredSession>;

  if (courseId && store.courses[courseId]) {
    const c = store.courses[courseId];
    existing.courseId = c.id;
    existing.courseCode = c.code;
    existing.courseTitle = c.title;
    existing.programme = c.programme;
  }
  if (sessionType === 'lecture' || sessionType === 'tutorial' || sessionType === 'practical') {
    existing.sessionType = sessionType;
  }
  if (room && room.trim()) existing.room = room.trim();
  if (wifiSsid && wifiSsid.trim()) existing.wifiSsid = wifiSsid.trim();
  if (dateStr && dateStr.trim()) existing.dateStr = dateStr.trim();
  if (startTime && startTime.trim()) existing.startTime = startTime.trim();
  if (endTime && endTime.trim()) existing.endTime = endTime.trim();
  if (typeof lateThresholdMinutes === 'number' && lateThresholdMinutes >= 0) {
    existing.lateThresholdMinutes = lateThresholdMinutes;
  }
  if (status === 'scheduled' || status === 'open' || status === 'closed') {
    existing.status = status;
  }
  const assignedLecturer = lecturerUid ? store.users[lecturerUid] : undefined;
  if (assignedLecturer) {
    existing.lecturerUid = assignedLecturer.uid;
    existing.lecturerName = assignedLecturer.displayName;
  } else if (lecturerName && lecturerName.trim()) {
    existing.lecturerName = lecturerName.trim();
  }
  existing.updatedAt = new Date().toISOString();

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'session_updated',
    targetId: existing.id,
    details: `Updated session ${existing.courseCode} (${existing.room}, ${existing.dateStr} ${existing.startTime}–${existing.endTime}).`,
    newValue: existing.room,
  });
  await persistStore();
  res.json(existing);
});

app.delete('/api/sessions/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const existing = store.sessions[req.params.id];
  if (!existing) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  delete store.sessions[req.params.id];
  delete store.records[req.params.id];
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'session_deleted',
    targetId: existing.id,
    details: `Removed session ${existing.courseCode} (${existing.room}, ${existing.dateStr} ${existing.startTime}).`,
    oldValue: existing.courseCode,
  });
  await persistStore();
  res.json({ ok: true });
});

app.patch('/api/sessions/:id/status', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const session = store.sessions[req.params.id];
  if (!session) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  if (!isUserAdmin(actor) && !(actor.role === 'lecturer' && actor.status === 'active' && session.lecturerUid === actor.uid)) {
    res.status(403).json({ error: 'Not authorized to modify this session.' });
    return;
  }
  const { status } = req.body as { status?: 'open' | 'closed' | 'scheduled' };
  if (status !== 'open' && status !== 'closed' && status !== 'scheduled') {
    res.status(400).json({ error: 'Invalid session status.' });
    return;
  }
  const oldStatus = session.status;
  session.status = status;
  session.updatedAt = new Date().toISOString();
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: status === 'open' ? 'session_opened' : 'session_closed',
    targetId: session.id,
    details: `${status === 'open' ? 'Opened' : 'Closed'} ${session.courseCode} (${session.room}).`,
    oldValue: oldStatus,
    newValue: status,
  });
  await persistStore();
  res.json(session);
});

// Biometric Enrollment (student-only, numeric vector only)
app.get('/api/biometrics/me', requireAuth, (req: AuthedRequest, res) => {
  if (req.authUser!.role !== 'student') {
    res.status(403).json({ error: 'Face registration and biometric templates are for students only.' });
    return;
  }
  const tpl = store.biometricTemplates[req.authUser!.uid];
  if (!tpl) {
    res.status(404).json({ error: 'No biometric template enrolled.' });
    return;
  }
  res.json(tpl);
});

app.post('/api/biometrics/enroll', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (actor.role !== 'student') {
    res.status(403).json({ error: 'Face registration is only available for students.' });
    return;
  }
  if (!actor.registrationNumber || actor.registrationNumber.trim().length < 4) {
    res.status(400).json({ error: 'A valid student registration number is required for face registration.' });
    return;
  }
  const { vector, templateHash, consentVersion } = req.body as {
    vector?: number[];
    templateHash?: string;
    consentVersion?: string;
  };
  if (!Array.isArray(vector) || vector.length !== 64 || !templateHash) {
    res.status(400).json({ error: 'Valid 64-element numeric descriptor vector is required.' });
    return;
  }
  const now = new Date().toISOString();
  const tpl: StoredBiometricTemplate = {
    uid: actor.uid,
    templateHash: String(templateHash),
    vector: vector.map((n) => Number(n)),
    consentVersion: consentVersion || 'v1.0-PDPA-2022',
    enrolledAt: store.biometricTemplates[actor.uid]?.enrolledAt || now,
    updatedAt: now,
  };
  store.biometricTemplates[actor.uid] = tpl;
  actor.consentAccepted = true;
  actor.consentVersion = tpl.consentVersion;
  actor.consentAt = now;
  actor.hasBiometricTemplate = true;
  actor.updatedAt = now;

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'face_enrolled',
    targetId: actor.uid,
    details: `Enrolled 64-d numeric facial template (hash ${tpl.templateHash.slice(0, 12)}...). Raw frames discarded.`,
  });
  await persistStore();
  res.json({ ok: true, user: sanitizeUser(actor) });
});

app.delete('/api/biometrics/:uid', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const targetUid = req.params.uid;
  if (actor.uid !== targetUid && !isUserAdmin(actor)) {
    res.status(403).json({ error: 'Not authorized to delete this biometric template.' });
    return;
  }
  delete store.biometricTemplates[targetUid];
  const targetUser = store.users[targetUid];
  if (targetUser) {
    targetUser.hasBiometricTemplate = false;
    targetUser.updatedAt = new Date().toISOString();
  }
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'face_deleted',
    targetId: targetUid,
    details: `Deleted facial biometric template for ${targetUser?.email || targetUid}.`,
  });
  await persistStore();
  res.json({ ok: true });
});

// Attendance Check-in, Records & Manual Overrides
app.get('/api/my-records', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.authUser!.uid;
  const mine: StoredAttendanceRecord[] = [];
  for (const sessionRecords of Object.values(store.records)) {
    if (sessionRecords[uid]) {
      mine.push(sessionRecords[uid]);
    }
  }
  res.json(mine);
});

app.get('/api/sessions/:id/records', requireAuth, (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const session = store.sessions[req.params.id];
  if (!session) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  const sessionRecords = store.records[session.id] || {};
  if (isUserStaffOrAdmin(actor)) {
    res.json(Object.values(sessionRecords));
    return;
  }
  const own = sessionRecords[actor.uid];
  res.json(own ? [own] : []);
});

app.post('/api/sessions/:id/checkin', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (actor.role !== 'student') {
    res.status(403).json({ error: 'Only registered students can check in using facial verification.' });
    return;
  }
  if (!actor.hasBiometricTemplate || !store.biometricTemplates[actor.uid]) {
    res.status(400).json({ error: 'Please complete student face registration before taking attendance.' });
    return;
  }
  const session = store.sessions[req.params.id];
  if (!session) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  if (session.status !== 'open') {
    res.status(400).json({ error: 'This session is not currently open for check-in.' });
    return;
  }

  store.records[session.id] = store.records[session.id] || {};
  if (store.records[session.id][actor.uid]) {
    res.status(409).json({ error: 'You have already checked in for this session.' });
    return;
  }

  const { faceMatchScore, wifiSsid, locationVerified, distanceMeters, livenessPassed } =
    req.body as {
      faceMatchScore?: number;
      wifiSsid?: string;
      locationVerified?: boolean;
      distanceMeters?: number;
      livenessPassed?: boolean;
    };

  if (!livenessPassed || !locationVerified || Number(faceMatchScore || 0) < 65) {
    appendAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'checkin_failed',
      targetId: session.id,
      details: `Failed automated check-in for ${session.courseCode}.`,
    });
    await persistStore();
    res.status(400).json({ error: 'Biometric liveness or campus Wi-Fi verification failed.' });
    return;
  }

  // Compute Present vs Late using server clock
  const now = new Date();
  const [sh, sm] = session.startTime.split(':').map((n) => parseInt(n, 10));
  const sessionStart = new Date();
  sessionStart.setHours(sh || 0, sm || 0, 0, 0);
  const elapsedMin = Math.floor((now.getTime() - sessionStart.getTime()) / 60000);
  const status: 'present' | 'late' =
    elapsedMin > session.lateThresholdMinutes ? 'late' : 'present';

  const nowIso = now.toISOString();
  const record: StoredAttendanceRecord = {
    sessionId: session.id,
    courseId: session.courseId,
    courseCode: session.courseCode,
    lecturerUid: session.lecturerUid,
    studentUid: actor.uid,
    studentName: actor.displayName,
    registrationNumber: actor.registrationNumber || 'UNVERIFIED',
    status,
    method: 'face_wifi',
    livenessPassed: true,
    faceMatchScore: Number(faceMatchScore),
    wifiSsid: wifiSsid || session.wifiSsid,
    locationVerified: true,
    distanceMeters: Number(distanceMeters || 0),
    isManual: false,
    checkedInAt: nowIso,
    updatedAt: nowIso,
  };

  store.records[session.id][actor.uid] = record;
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'checkin_verified',
    targetId: session.id,
    details: `Verified ${status.toUpperCase()} for ${session.courseCode} (${record.faceMatchScore}% match, Wi-Fi ${record.wifiSsid}).`,
    newValue: status,
  });
  await persistStore();
  res.status(201).json(record);
});

app.post('/api/sessions/:id/manual', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const session = store.sessions[req.params.id];
  if (!session) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  if (!isUserStaffOrAdmin(actor)) {
    res.status(403).json({ error: 'Lecturer or Administrator privileges required.' });
    return;
  }
  const { registrationNumber, studentName, status, manualReason } = req.body as {
    registrationNumber?: string;
    studentName?: string;
    status?: 'present' | 'late' | 'excused' | 'absent';
    manualReason?: string;
  };
  if (!registrationNumber || !studentName || !manualReason || manualReason.trim().length < 3) {
    res.status(400).json({ error: 'Registration number, student name, and audit reason are required.' });
    return;
  }
  const cleanUid = `manual_${registrationNumber.trim().replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const nowIso = new Date().toISOString();
  const chosenStatus =
    status === 'late' || status === 'excused' || status === 'absent' ? status : 'present';

  store.records[session.id] = store.records[session.id] || {};
  const record: StoredAttendanceRecord = {
    sessionId: session.id,
    courseId: session.courseId,
    courseCode: session.courseCode,
    lecturerUid: session.lecturerUid,
    studentUid: cleanUid,
    studentName: studentName.trim(),
    registrationNumber: registrationNumber.trim(),
    status: chosenStatus,
    method: 'manual',
    livenessPassed: false,
    faceMatchScore: 0,
    wifiSsid: session.wifiSsid,
    locationVerified: false,
    isManual: true,
    manualReason: manualReason.trim(),
    markedByUid: actor.uid,
    markedByName: actor.displayName,
    checkedInAt: nowIso,
    updatedAt: nowIso,
  };
  store.records[session.id][cleanUid] = record;
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'manual_override',
    targetId: `${session.id}/${cleanUid}`,
    details: `Manual mark (${chosenStatus}) for ${record.studentName} (${record.registrationNumber}): ${record.manualReason}`,
    newValue: chosenStatus,
  });
  await persistStore();
  res.status(201).json(record);
});

app.patch('/api/sessions/:id/records/:studentUid', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const session = store.sessions[req.params.id];
  if (!session) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  if (!isUserStaffOrAdmin(actor)) {
    res.status(403).json({ error: 'Lecturer or Administrator privileges required.' });
    return;
  }
  const rec = store.records[session.id]?.[req.params.studentUid];
  if (!rec) {
    res.status(404).json({ error: 'Attendance record not found.' });
    return;
  }
  const { status } = req.body as { status?: 'present' | 'late' | 'excused' | 'absent' };
  if (status !== 'present' && status !== 'late' && status !== 'excused' && status !== 'absent') {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  const oldStatus = rec.status;
  rec.status = status;
  rec.isManual = true;
  rec.manualReason = `Corrected from ${oldStatus} to ${status} by ${actor.displayName}`;
  rec.markedByUid = actor.uid;
  rec.markedByName = actor.displayName;
  rec.updatedAt = new Date().toISOString();

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'manual_override',
    targetId: `${session.id}/${rec.studentUid}`,
    details: `Updated ${rec.studentName} (${rec.registrationNumber}) in ${session.courseCode}.`,
    oldValue: oldStatus,
    newValue: status,
  });
  await persistStore();
  res.json(rec);
});

app.delete('/api/sessions/:id/records/:studentUid', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const session = store.sessions[req.params.id];
  const rec = store.records[req.params.id]?.[req.params.studentUid];
  if (!session || !rec) {
    res.status(404).json({ error: 'Attendance record not found.' });
    return;
  }
  delete store.records[req.params.id][req.params.studentUid];
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'manual_override',
    targetId: `${session.id}/${rec.studentUid}`,
    details: `Removed attendance record for ${rec.studentName} (${rec.registrationNumber}) in ${session.courseCode}.`,
    oldValue: rec.status,
  });
  await persistStore();
  res.json({ ok: true });
});

// Official Student Registry (CSV + Individual Add/Edit/Delete + Lookup)
app.get('/api/official-students/lookup/:regNumber', requireAuth, (req, res) => {
  const cleanReg = req.params.regNumber.trim().replace(/[^a-zA-Z0-9_-]/g, '-');
  const student = store.officialStudents[cleanReg];
  if (!student) {
    res.status(404).json({ error: 'Registration number not found in official list.' });
    return;
  }
  res.json(student);
});

app.get('/api/official-students', requireAuth, (req: AuthedRequest, res) => {
  if (!isUserAdmin(req.authUser!)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  res.json(Object.values(store.officialStudents));
});

app.post('/api/official-students/single', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const { regNumber, fullName, programme, yearOfStudy, email, academicStatus } = req.body as Partial<StoredOfficialStudent>;
  const cleanReg = (regNumber || '').trim().replace(/[^a-zA-Z0-9_-]/g, '-');
  if (cleanReg.length < 4 || !fullName || fullName.trim().length < 2) {
    res.status(400).json({ error: 'Valid registration number and full name are required.' });
    return;
  }
  const now = new Date().toISOString();
  const record: StoredOfficialStudent = {
    regNumber: cleanReg,
    fullName: fullName.trim(),
    programme: (programme || 'BSc in Computer Science').trim(),
    yearOfStudy: (yearOfStudy || 'Year 3').trim(),
    email: (email || '').trim(),
    academicStatus:
      academicStatus === 'suspended' || academicStatus === 'graduated'
        ? academicStatus
        : 'active',
    importedBy: actor.uid,
    importedAt: store.officialStudents[cleanReg]?.importedAt || now,
    updatedAt: now,
  };
  store.officialStudents[cleanReg] = record;
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'csv_import',
    targetId: cleanReg,
    details: `Saved individual student ${record.fullName} (${cleanReg}) in official registry.`,
    newValue: cleanReg,
  });
  await persistStore();
  res.status(201).json(record);
});

app.put('/api/official-students/:regNumber', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const cleanReg = req.params.regNumber.trim().replace(/[^a-zA-Z0-9_-]/g, '-');
  const existing = store.officialStudents[cleanReg];
  if (!existing) {
    res.status(404).json({ error: 'Official student record not found.' });
    return;
  }
  const { fullName, programme, yearOfStudy, email, academicStatus } =
    req.body as Partial<StoredOfficialStudent>;
  if (!fullName || fullName.trim().length < 2) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }
  const oldSummary = `${existing.fullName} (${existing.academicStatus})`;
  existing.fullName = fullName.trim();
  existing.programme = (programme || existing.programme).trim();
  existing.yearOfStudy = (yearOfStudy || existing.yearOfStudy).trim();
  existing.email = (email ?? existing.email ?? '').trim();
  if (
    academicStatus === 'active' ||
    academicStatus === 'suspended' ||
    academicStatus === 'graduated'
  ) {
    existing.academicStatus = academicStatus;
  }
  existing.updatedAt = new Date().toISOString();

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'csv_import',
    targetId: cleanReg,
    details: `Updated official student ${existing.fullName} (${cleanReg}).`,
    oldValue: oldSummary,
    newValue: `${existing.fullName} (${existing.academicStatus})`,
  });
  await persistStore();
  res.json(existing);
});

app.delete('/api/official-students/:regNumber', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const cleanReg = req.params.regNumber.trim().replace(/[^a-zA-Z0-9_-]/g, '-');
  const existing = store.officialStudents[cleanReg];
  if (!existing) {
    res.status(404).json({ error: 'Official student record not found.' });
    return;
  }
  delete store.officialStudents[cleanReg];
  for (const usr of Object.values(store.users)) {
    if (usr.registrationNumber === cleanReg) {
      usr.registrarVerified = false;
    }
  }
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'student_removed',
    targetId: cleanReg,
    details: `Removed student ${existing.fullName} (${cleanReg}) from official registrar list.`,
    oldValue: cleanReg,
  });
  await persistStore();
  res.json({ ok: true });
});

app.post('/api/official-students/bulk', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const { rows } = req.body as { rows?: Array<Partial<StoredOfficialStudent>> };
  if (!Array.isArray(rows) || rows.length === 0) {
    res.status(400).json({ error: 'No student rows supplied.' });
    return;
  }
  const now = new Date().toISOString();
  let count = 0;
  for (const row of rows) {
    const cleanReg = (row.regNumber || '').trim().replace(/[^a-zA-Z0-9_-]/g, '-');
    if (cleanReg.length < 4 || !row.fullName) continue;
    store.officialStudents[cleanReg] = {
      regNumber: cleanReg,
      fullName: row.fullName.trim(),
      programme: (row.programme || 'BSc in Computer Science').trim(),
      yearOfStudy: (row.yearOfStudy || 'Year 1').trim(),
      email: (row.email || '').trim(),
      academicStatus:
        row.academicStatus === 'suspended' || row.academicStatus === 'graduated'
          ? row.academicStatus
          : 'active',
      importedBy: actor.uid,
      importedAt: store.officialStudents[cleanReg]?.importedAt || now,
      updatedAt: now,
    };
    count++;
  }
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'csv_import',
    details: `Imported ${count} official student registration records via CSV.`,
    newValue: `${count} records`,
  });
  await persistStore();
  res.status(201).json({ imported: count });
});

// Admin User & Lecturer Management + Audit Logs
app.get('/api/admin/users', requireAuth, (req: AuthedRequest, res) => {
  if (!isUserAdmin(req.authUser!)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  res.json(Object.values(store.users).map(sanitizeUser));
});

app.post('/api/admin/users', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const { email, displayName, password, role, registrationNumber, programme, yearOfStudy } =
    req.body as {
      email?: string;
      displayName?: string;
      password?: string;
      role?: 'student' | 'lecturer' | 'admin';
      registrationNumber?: string;
      programme?: string;
      yearOfStudy?: string;
    };

  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    res.status(400).json({ error: 'Valid email address is required.' });
    return;
  }
  if (!displayName || displayName.trim().length < 2) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }
  if (!password || password.length < 6) {
    res.status(400).json({ error: 'Initial password must be at least 6 characters.' });
    return;
  }
  if (cleanEmail === SUPER_ADMIN_EMAIL) {
    res.status(403).json({ error: `Cannot recreate reserved Super Admin email ${SUPER_ADMIN_EMAIL}.` });
    return;
  }
  if (findUserByEmail(cleanEmail)) {
    res.status(409).json({ error: 'A user account with this email already exists.' });
    return;
  }

  const chosenRole = role === 'lecturer' || role === 'admin' ? role : 'student';
  const cleanReg = (registrationNumber || '').trim().replace(/[^a-zA-Z0-9_-]/g, '-');
  if (chosenRole === 'student' && cleanReg.length < 4) {
    res.status(400).json({ error: 'Student accounts require a valid registration number.' });
    return;
  }

  const now = new Date().toISOString();
  const uid = `usr_${crypto.randomBytes(8).toString('hex')}`;
  const { hash, salt } = hashPassword(password);
  const created: StoredUser = {
    uid,
    email: cleanEmail,
    displayName: displayName.trim(),
    passwordHash: hash,
    passwordSalt: salt,
    emailVerified: true,
    role: chosenRole,
    requestedRole: chosenRole,
    status: 'active',
    ...(chosenRole === 'student'
      ? {
          registrationNumber: cleanReg,
          programme: (programme || 'BSc in Computer Science').trim(),
          yearOfStudy: (yearOfStudy || 'Year 3').trim(),
          registrarVerified: Boolean(store.officialStudents[cleanReg]),
        }
      : {}),
    consentAccepted: true,
    consentVersion: 'v1.0-PDPA-2022',
    consentAt: now,
    hasBiometricTemplate: false,
    createdAt: now,
    updatedAt: now,
  };
  store.users[uid] = created;

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'user_created',
    targetId: uid,
    details: `Created active ${chosenRole} account for ${created.displayName} (${created.email}).`,
    newValue: `${chosenRole}:active`,
  });
  await persistStore();
  res.status(201).json(sanitizeUser(created));
});

app.patch('/api/admin/users/:uid', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const target = store.users[req.params.uid];
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const { role, status, displayName, registrationNumber, programme, yearOfStudy } = req.body as {
    role?: 'student' | 'lecturer' | 'admin' | 'super_admin';
    status?: 'active' | 'pending_approval' | 'suspended';
    displayName?: string;
    registrationNumber?: string;
    programme?: string;
    yearOfStudy?: string;
  };
  if (target.email.toLowerCase() === SUPER_ADMIN_EMAIL && actor.email.toLowerCase() !== SUPER_ADMIN_EMAIL) {
    res.status(403).json({ error: 'Cannot modify Super Admin privileges.' });
    return;
  }
  if (role === 'super_admin' && actor.email.toLowerCase() !== SUPER_ADMIN_EMAIL) {
    res.status(403).json({ error: 'Only Super Admin can assign super_admin role.' });
    return;
  }
  const oldVal = `${target.role}:${target.status}`;
  if (role === 'student' || role === 'lecturer' || role === 'admin' || role === 'super_admin') {
    if (target.email.toLowerCase() !== SUPER_ADMIN_EMAIL) {
      target.role = role;
    }
  }
  if (status === 'active' || status === 'pending_approval' || status === 'suspended') {
    if (target.email.toLowerCase() !== SUPER_ADMIN_EMAIL) {
      target.status = status;
    }
  }
  if (displayName && displayName.trim().length >= 2) {
    target.displayName = displayName.trim();
  }
  if (typeof registrationNumber === 'string' && registrationNumber.trim().length >= 4) {
    target.registrationNumber = registrationNumber.trim().replace(/[^a-zA-Z0-9_-]/g, '-');
  }
  if (typeof programme === 'string' && programme.trim()) {
    target.programme = programme.trim();
  }
  if (typeof yearOfStudy === 'string' && yearOfStudy.trim()) {
    target.yearOfStudy = yearOfStudy.trim();
  }
  target.updatedAt = new Date().toISOString();

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'role_approved',
    targetId: target.uid,
    details: `Updated ${target.email} (${target.displayName}) to ${target.role} (${target.status}).`,
    oldValue: oldVal,
    newValue: `${target.role}:${target.status}`,
  });
  await persistStore();
  res.json(sanitizeUser(target));
});

app.delete('/api/admin/users/:uid', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const target = store.users[req.params.uid];
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (target.email.toLowerCase() === SUPER_ADMIN_EMAIL || target.role === 'super_admin') {
    res.status(403).json({ error: 'Super Admin account cannot be removed.' });
    return;
  }
  if (target.uid === actor.uid) {
    res.status(400).json({ error: 'You cannot delete your own active admin account.' });
    return;
  }
  delete store.users[target.uid];
  delete store.biometricTemplates[target.uid];
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'user_deleted',
    targetId: target.uid,
    details: `Removed ${target.role} account ${target.displayName} (${target.email}).`,
    oldValue: target.email,
  });
  await persistStore();
  res.json({ ok: true });
});

app.get('/api/admin/audit-logs', requireAuth, (req: AuthedRequest, res) => {
  if (!isUserAdmin(req.authUser!)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  res.json(store.auditLogs.slice(0, 150));
});

app.post('/api/admin/seed', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const initial = createInitialStore();
  store.venues = { ...initial.venues, ...store.venues };
  store.courses = { ...initial.courses, ...store.courses };
  store.sessions = { ...initial.sessions, ...store.sessions };
  store.officialStudents = { ...initial.officialStudents, ...store.officialStudents };
  await persistStore();
  res.json({ ok: true });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UDSM Presence server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
