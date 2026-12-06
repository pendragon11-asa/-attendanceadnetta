import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import nodemailer, { type Transporter } from 'nodemailer';
import {
  getDbSessionSecret,
  initializeDatabase,
  persistStoreToDatabase,
  type PresenceStore,
  type StoredAttendanceRecord,
  type StoredAuditLog,
  type StoredBiometricTemplate,
  type StoredCourse,
  type StoredOfficialStudent,
  type StoredSession,
  type StoredSettings,
  type StoredUser,
  type StoredVenue,
  type StoredWifiNetwork,
} from './db.ts';

export const PORT = Number(process.env.PORT || 3000);
const SUPER_ADMIN_EMAIL = 'anuarisaidi11@gmail.com';
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  return getDbSessionSecret() || EPHEMERAL_SESSION_SECRET;
}

function resolveWritableDataDir(): string {
  const localDir = path.resolve(process.cwd(), 'data');
  try {
    fs.mkdirSync(localDir, { recursive: true });
    fs.accessSync(localDir, fs.constants.W_OK);
    return localDir;
  } catch {
    return path.join(os.tmpdir(), 'udsm-presence-data');
  }
}

const DATA_DIR = resolveWritableDataDir();
const STORE_PATH = path.join(DATA_DIR, 'presence_store.json');

function createInitialStore(): PresenceStore {
  const now = new Date().toISOString();

  return {
    users: {},
    biometricTemplates: {},
    officialStudents: {},
    venues: {},
    courses: {},
    sessions: {},
    records: {},
    auditLogs: [],
    settings: {
      campusName: 'University of Dar es Salaam (CoICT)',
      allowedSsids: [],
      wifiNetworks: [],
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

function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

let store: PresenceStore = createInitialStore();
let dbInitPromise: Promise<void> | null = null;

export function initDatabase(): Promise<void> {
  if (!dbInitPromise) {
    dbInitPromise = initializeDatabase(createInitialStore, STORE_PATH)
      .then((loaded) => {
        store = loaded;
      })
      .catch((err) => {
        dbInitPromise = null;
        throw err;
      });
  }
  return dbInitPromise;
}

function persistStore(): Promise<void> {
  return persistStoreToDatabase(store);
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
  const secret = getSessionSecret();
  const payload = Buffer.from(
    JSON.stringify({ uid, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): string | null {
  const secret = getSessionSecret();
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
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

interface MovementProofClaims {
  purpose: 'ai_face_movement';
  uid: string;
  mode: 'enroll' | 'checkin';
  direction: string;
  confidence: number;
  exp: number;
}

function signMovementProofToken(opts: {
  uid: string;
  mode: 'enroll' | 'checkin';
  direction: string;
  confidence: number;
}): string {
  const secret = getSessionSecret();
  const claims: MovementProofClaims = {
    purpose: 'ai_face_movement',
    uid: opts.uid,
    mode: opts.mode,
    direction: opts.direction.slice(0, 64),
    confidence: Math.max(0, Math.min(100, Math.round(opts.confidence))),
    exp: Date.now() + 1000 * 60 * 3,
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyMovementProofToken(
  token: string | undefined,
  expectedUid: string,
  expectedMode: 'enroll' | 'checkin'
): MovementProofClaims | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const secret = getSessionSecret();
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as MovementProofClaims;
    if (
      decoded.purpose !== 'ai_face_movement' ||
      decoded.uid !== expectedUid ||
      decoded.mode !== expectedMode ||
      Date.now() > decoded.exp
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseDataUrlImage(dataUrl: string): { mimeType: string; data: string } | null {
  if (typeof dataUrl !== 'string' || dataUrl.length > 450_000) return null;
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) return null;
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  return { mimeType, data: match[2] };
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
    staffId: u.staffId,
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

function normalizeRegNumber(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_-]/g, '-');
}

function normalizeStaffId(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_-]/g, '-').toUpperCase();
}

function findUserByRegistrationNumber(regNo: string): StoredUser | undefined {
  const target = normalizeRegNumber(regNo).toLowerCase();
  if (!target) return undefined;
  return Object.values(store.users).find(
    (u) =>
      u.role === 'student' &&
      Boolean(u.registrationNumber) &&
      u.registrationNumber!.trim().toLowerCase() === target
  );
}

function findUserByStaffId(staffId: string): StoredUser | undefined {
  const target = normalizeStaffId(staffId).toLowerCase();
  if (!target) return undefined;
  return Object.values(store.users).find(
    (u) =>
      (u.role === 'lecturer' || u.role === 'admin' || u.role === 'super_admin') &&
      Boolean(u.staffId) &&
      u.staffId!.trim().toLowerCase() === target
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveAppOrigin(req: Request): string {
  const forwardedProto =
    typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim()
      : req.protocol;
  const forwardedHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : req.get('host');
  const candidates = [
    typeof req.headers.origin === 'string' ? req.headers.origin : '',
    typeof req.headers.referer === 'string' ? req.headers.referer : '',
    process.env.APP_URL || '',
    `${forwardedProto || 'http'}://${forwardedHost || `localhost:${PORT}`}`,
  ];
  for (const candidate of candidates) {
    if (!candidate.trim()) continue;
    try {
      const parsed = new URL(candidate.trim());
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Try next candidate
    }
  }
  return `http://localhost:${PORT}`;
}

// Nodemailer transport (real SMTP when configured, free Ethereal test transport otherwise)
let cachedEtherealTransporter: Transporter | null = null;
function hasRealSmtp(): boolean {
  const host = process.env.SMTP_HOST?.trim() || '';
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim() || '';
  const pass = process.env.SMTP_PASS?.trim() || '';
  if (!host || !user || !pass) return false;
  // Ignore non-SMTP database ports accidentally entered into SMTP_PORT
  if (port === 3306 || port === 5432) return false;
  return true;
}

async function getEtherealMailer(): Promise<Transporter> {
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
  return cachedEtherealTransporter;
}

function getRealSmtpMailer(): Transporter {
  const port = Number(process.env.SMTP_PORT || 587);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST!.trim(),
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER!.trim(),
      pass: process.env.SMTP_PASS!.trim(),
    },
  });
}

async function sendViaGmailApi(
  gmailAccessToken: string,
  opts: {
    to: string;
    subject: string;
    text: string;
    html: string;
  }
): Promise<{ delivered: boolean; senderEmail: string | null }> {
  try {
    const profileRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
      headers: { Authorization: `Bearer ${gmailAccessToken}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!profileRes.ok) {
      return { delivered: false, senderEmail: null };
    }
    const profile = (await profileRes.json()) as { emailAddress?: string };
    const senderEmail = (profile.emailAddress || '').replace(/[\r\n]/g, '').trim() || null;

    const safeTo = opts.to.replace(/[\r\n]/g, '').trim();
    const safeSubject = opts.subject.replace(/[\r\n]/g, '').trim();
    const boundary = `udsm_${crypto.randomBytes(8).toString('hex')}`;
    const mimeLines = [
      ...(senderEmail ? [`From: UDSM Presence <${senderEmail}>`] : []),
      `To: ${safeTo}`,
      `Subject: =?UTF-8?B?${Buffer.from(safeSubject, 'utf8').toString('base64')}?=`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(opts.text, 'utf8').toString('base64'),
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(opts.html, 'utf8').toString('base64'),
      `--${boundary}--`,
    ];
    const raw = Buffer.from(mimeLines.join('\r\n'), 'utf8').toString('base64url');

    const sendRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${gmailAccessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
      signal: AbortSignal.timeout(8000),
    });
    if (!sendRes.ok) {
      return { delivered: false, senderEmail };
    }
    return { delivered: true, senderEmail };
  } catch (err) {
    console.error('Gmail API dispatch error:', err);
    return { delivered: false, senderEmail: null };
  }
}

async function sendVerificationOrResetEmail(opts: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ delivered: boolean; previewUrl: string | null; smtpFallbackUsed: boolean }> {
  const from =
    process.env.SMTP_FROM?.trim() ||
    process.env.SMTP_USER?.trim() ||
    'UDSM Presence <no-reply@udsm-presence.local>';

  const sendWithTimeout = async (transporter: Transporter, isEthereal: boolean) => {
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Mail transport timeout')), 5000)
    );
    const sendTask = async () => {
      const info = await transporter.sendMail({
        from,
        to: opts.to,
        subject: opts.subject,
        text: opts.text,
        html: opts.html,
      });
      const preview = isEthereal ? nodemailer.getTestMessageUrl(info) || null : null;
      return { delivered: true, previewUrl: preview };
    };
    return await Promise.race([sendTask(), timeoutPromise]);
  };

  let smtpFallbackUsed = false;
  if (hasRealSmtp()) {
    try {
      const res = await sendWithTimeout(getRealSmtpMailer(), false);
      return { ...res, smtpFallbackUsed: false };
    } catch (err) {
      smtpFallbackUsed = true;
      console.warn(
        'SMTP delivery failed, falling back to Ethereal preview:',
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  try {
    const ethereal = await getEtherealMailer();
    const res = await sendWithTimeout(ethereal, true);
    return { ...res, smtpFallbackUsed };
  } catch (err) {
    console.warn(
      'Ethereal fallback mail unavailable:',
      err instanceof Error ? err.message : String(err)
    );
    return { delivered: false, previewUrl: null, smtpFallbackUsed };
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

interface SessionEscalationItem {
  sessionId: string;
  studentUid: string;
  studentName: string;
  registrationNumber: string;
  studentEmail: string;
  attempts: number;
  lastReason: string;
  escalatedAt: string;
}

function getStudentFailedAttempts(sessionId: string, studentUid: string): {
  attempts: number;
  escalated: boolean;
  lastReason: string;
  lastAt: string | null;
} {
  const targetKey = `${sessionId}/${studentUid}`;
  const matching = store.auditLogs.filter(
    (log) =>
      log.action === 'checkin_failed' &&
      (log.targetId === targetKey || (log.targetId === sessionId && log.actorUid === studentUid))
  );
  const attempts = matching.length;
  const latest = matching[0];
  return {
    attempts,
    escalated: attempts >= 3,
    lastReason: latest?.details || 'Biometric verification failed',
    lastAt: latest?.createdAt || null,
  };
}

function getSessionEscalations(sessionId: string): SessionEscalationItem[] {
  const sessionRecords = store.records[sessionId] || {};
  const grouped = new Map<string, StoredAuditLog[]>();
  for (const log of store.auditLogs) {
    if (log.action !== 'checkin_failed') continue;
    const isTarget =
      log.targetId === `${sessionId}/${log.actorUid}` || log.targetId === sessionId;
    if (!isTarget) continue;
    const list = grouped.get(log.actorUid) || [];
    list.push(log);
    grouped.set(log.actorUid, list);
  }

  const results: SessionEscalationItem[] = [];
  for (const [studentUid, logs] of grouped.entries()) {
    if (logs.length < 3) continue;
    const stu = store.users[studentUid];
    const regNo = stu?.registrationNumber || 'UNVERIFIED';
    const hasRecord =
      Boolean(sessionRecords[studentUid]) ||
      Object.values(sessionRecords).some(
        (r) => r.registrationNumber.toLowerCase() === regNo.toLowerCase()
      );
    if (hasRecord) continue;
    const latest = logs[0];
    results.push({
      sessionId,
      studentUid,
      studentName: stu?.displayName || latest.actorEmail,
      registrationNumber: regNo,
      studentEmail: stu?.email || latest.actorEmail,
      attempts: logs.length,
      lastReason: latest.details,
      escalatedAt: latest.createdAt,
    });
  }
  return results;
}

function resolveSessionAbsences(session: StoredSession): number {
  store.records[session.id] = store.records[session.id] || {};
  const sessionRecords = store.records[session.id];
  const nowIso = new Date().toISOString();
  const recordedRegs = new Set(
    Object.values(sessionRecords).map((r) => r.registrationNumber.trim().toLowerCase())
  );
  let resolvedCount = 0;

  // Resolve registered active student accounts matching session programme
  for (const user of Object.values(store.users)) {
    if (user.role !== 'student' || user.status !== 'active') continue;
    if (
      session.programme &&
      user.programme &&
      user.programme.trim().toLowerCase() !== session.programme.trim().toLowerCase()
    ) {
      continue;
    }
    const regNo = (user.registrationNumber || 'UNVERIFIED').trim();
    if (sessionRecords[user.uid] || recordedRegs.has(regNo.toLowerCase())) continue;

    sessionRecords[user.uid] = {
      sessionId: session.id,
      courseId: session.courseId,
      courseCode: session.courseCode,
      lecturerUid: session.lecturerUid,
      studentUid: user.uid,
      studentName: user.displayName,
      registrationNumber: regNo,
      status: 'absent',
      method: 'manual',
      livenessPassed: false,
      faceMatchScore: 0,
      wifiSsid: session.wifiSsid,
      locationVerified: false,
      isManual: false,
      manualReason: 'Auto-resolved absent when session closed',
      checkedInAt: nowIso,
      updatedAt: nowIso,
    };
    recordedRegs.add(regNo.toLowerCase());
    resolvedCount++;
  }

  // Also resolve official registrar students in that programme not yet linked to a record
  for (const off of Object.values(store.officialStudents)) {
    if (off.academicStatus !== 'active') continue;
    if (
      session.programme &&
      off.programme &&
      off.programme.trim().toLowerCase() !== session.programme.trim().toLowerCase()
    ) {
      continue;
    }
    const cleanReg = off.regNumber.trim();
    if (recordedRegs.has(cleanReg.toLowerCase())) continue;
    const keyUid = `manual_${cleanReg.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
    if (sessionRecords[keyUid]) continue;

    sessionRecords[keyUid] = {
      sessionId: session.id,
      courseId: session.courseId,
      courseCode: session.courseCode,
      lecturerUid: session.lecturerUid,
      studentUid: keyUid,
      studentName: off.fullName,
      registrationNumber: cleanReg,
      status: 'absent',
      method: 'manual',
      livenessPassed: false,
      faceMatchScore: 0,
      wifiSsid: session.wifiSsid,
      locationVerified: false,
      isManual: false,
      manualReason: 'Auto-resolved absent when session closed',
      checkedInAt: nowIso,
      updatedAt: nowIso,
    };
    recordedRegs.add(cleanReg.toLowerCase());
    resolvedCount++;
  }

  return resolvedCount;
}

function getBandLabel(percentage: number): 'Excellent' | 'Very good' | 'Satisfactory' | 'Low' | 'At risk' {
  if (percentage >= 90) return 'Excellent';
  if (percentage >= 80) return 'Very good';
  if (percentage >= 70) return 'Satisfactory';
  if (percentage >= 60) return 'Low';
  return 'At risk';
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

function isUserSuperAdmin(user: StoredUser): boolean {
  return (
    user.status === 'active' &&
    (user.email.toLowerCase() === SUPER_ADMIN_EMAIL || user.role === 'super_admin')
  );
}

function isUserStaffOrAdmin(user: StoredUser): boolean {
  return (
    isUserAdmin(user) ||
    (user.role === 'lecturer' && user.status === 'active')
  );
}

function resolveSpringBootBaseUrl(): URL | null {
  const raw = process.env.SPRING_BOOT_API_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed;
  } catch {
    return null;
  }
}

export const app = express();
app.set('trust proxy', 1);
app.use((req, _res, next) => {
  const typed = req as Request & { _body?: boolean };
  if (typed.body !== undefined && typed.readableEnded && !typed._body) {
    typed._body = true;
  }
  next();
});
app.use(express.json({ limit: '2mb' }));
app.use('/api', async (req, res, next) => {
  const springBase = resolveSpringBootBaseUrl();
  if (springBase) {
    try {
      const targetUrl = new URL(req.originalUrl, springBase);
      if (targetUrl.origin !== springBase.origin) {
        res.status(400).json({ error: 'Invalid backend target.' });
        return;
      }
      const headers = new Headers();
      if (req.headers.authorization) {
        headers.set('Authorization', req.headers.authorization);
      }
      if (req.headers['content-type']) {
        headers.set('Content-Type', String(req.headers['content-type']));
      }
      const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
      const upstream = await fetch(targetUrl.toString(), {
        method: req.method,
        headers,
        body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
        signal: AbortSignal.timeout(8000),
      });
      const contentType = upstream.headers.get('content-type') || 'application/json';
      const payload = await upstream.text();
      res.status(upstream.status).type(contentType).send(payload);
      return;
    } catch (err) {
      console.error('Spring Boot bridge error:', err instanceof Error ? err.message : err);
      res.status(502).json({ error: 'Spring Boot backend unreachable.' });
      return;
    }
  }

  try {
    await initDatabase();
    next();
  } catch (err) {
    console.error('Database initialization failure:', err instanceof Error ? err.message : err);
    res.status(503).json({ error: 'Database unavailable.' });
  }
});

// Health & bootstrap status
app.get('/api/auth/bootstrap-status', (_req, res) => {
  const superUser = findUserByEmail(SUPER_ADMIN_EMAIL);
  res.json({
    superAdminEmail: SUPER_ADMIN_EMAIL,
    superAdminClaimed: Boolean(superUser),
    passcodeConfigured: Boolean(process.env.SUPER_ADMIN_PASSCODE?.trim()),
    smtpConfigured: hasRealSmtp(),
    persistentDb: true,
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
    staffId: 'ADM-001',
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

function buildVerificationEmailBodies(opts: {
  displayName: string;
  username: string;
  roleLabel: string;
  verificationLink: string;
  code: string;
}) {
  const safeName = escapeHtml(opts.displayName);
  const safeUsername = escapeHtml(opts.username);
  const safeRole = escapeHtml(opts.roleLabel);
  const safeLink = escapeHtml(opts.verificationLink);
  const safeCode = escapeHtml(opts.code);
  return {
    subject: 'UDSM Presence — Activate Your Account',
    text:
      `Hello ${opts.displayName},\n\n` +
      `Click this verification link to activate your ${opts.roleLabel} account (${opts.username}):\n` +
      `${opts.verificationLink}\n\n` +
      `Backup 6-digit verification code: ${opts.code}\n` +
      `Your login username is: ${opts.username}\n\n` +
      `This link and code expire in 24 hours.`,
    html:
      `<div style="font-family:sans-serif;padding:20px;max-width:560px;margin:auto;border:1px solid #e2e8f0;border-radius:12px">` +
      `<h2 style="margin-top:0;color:#0A0F1A">Activate Your UDSM Presence Account</h2>` +
      `<p>Hello ${safeName},</p>` +
      `<p>Your <strong>${safeRole}</strong> account has been created with login username <strong style="font-family:monospace">${safeUsername}</strong>.</p>` +
      `<p style="margin:24px 0"><a href="${safeLink}" style="display:inline-block;padding:12px 22px;background:#0056D2;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700">Activate Account Now</a></p>` +
      `<p style="font-size:13px;color:#475569">Or copy this link into your browser:<br/><a href="${safeLink}">${safeLink}</a></p>` +
      `<hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0"/>` +
      `<p style="font-size:13px;color:#334155">Backup 6-digit verification code:</p>` +
      `<p style="font-size:26px;font-weight:700;letter-spacing:4px;color:#0056D2;margin:8px 0">${safeCode}</p>` +
      `<p style="font-size:12px;color:#64748b">Expires in 24 hours.</p>` +
      `</div>`,
  };
}

// Sign Up with Gmail / Email Verification Link
app.post('/api/auth/signup', async (req, res) => {
  const {
    email,
    password,
    fullName,
    role,
    registrationNumber,
    staffId,
    programme,
    yearOfStudy,
    consentAccepted,
  } = req.body as {
    email?: string;
    password?: string;
    fullName?: string;
    role?: 'student' | 'lecturer' | 'admin';
    registrationNumber?: string;
    staffId?: string;
    programme?: string;
    yearOfStudy?: string;
    consentAccepted?: boolean;
  };

  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    res.status(400).json({ error: 'Please provide a valid Gmail or email address.' });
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
  const cleanReg = normalizeRegNumber(registrationNumber || '');
  const cleanStaffId = normalizeStaffId(staffId || '');

  if (chosenRole === 'student') {
    if (cleanReg.length < 4) {
      res.status(400).json({ error: 'Students must enter a valid Registration Number (e.g. 2023-04-04512).' });
      return;
    }
    if (findUserByRegistrationNumber(cleanReg)) {
      res.status(409).json({ error: 'An account with this Registration Number already exists. Please sign in.' });
      return;
    }
    if (!consentAccepted) {
      res.status(400).json({ error: 'Biometric & presence consent (PDPA 2022) is required.' });
      return;
    }
  } else {
    if (cleanStaffId.length < 3) {
      res.status(400).json({ error: 'Staff and Admin accounts require a valid Staff ID (e.g. STF-1042).' });
      return;
    }
    if (findUserByStaffId(cleanStaffId)) {
      res.status(409).json({ error: 'An account with this Staff ID already exists. Please sign in.' });
      return;
    }
  }

  const official = cleanReg ? store.officialStudents[cleanReg] : undefined;
  const isOfficialActiveStudent =
    chosenRole === 'student' && Boolean(official && official.academicStatus === 'active');
  const now = new Date().toISOString();
  const uid = `usr_${crypto.randomBytes(8).toString('hex')}`;
  const { hash, salt } = hashPassword(password);
  const code = String(crypto.randomInt(100000, 999999));
  const verifyToken = crypto.randomBytes(24).toString('base64url');

  const newUser: StoredUser = {
    uid,
    email: cleanEmail,
    displayName: official?.fullName || fullName.trim(),
    passwordHash: hash,
    passwordSalt: salt,
    emailVerified: false,
    verificationCodeHash: hashCode(code),
    verificationTokenHash: hashCode(verifyToken),
    verificationExpiresAt: Date.now() + 1000 * 60 * 60 * 24,
    role: chosenRole,
    requestedRole: chosenRole,
    status: isOfficialActiveStudent ? 'active' : 'pending_approval',
    ...(chosenRole === 'student'
      ? {
          registrationNumber: cleanReg,
          programme: official?.programme || programme || 'BSc in Computer Science',
          yearOfStudy: official?.yearOfStudy || yearOfStudy || 'Year 3',
          registrarVerified: Boolean(official),
        }
      : {
          staffId: cleanStaffId,
        }),
    consentAccepted: Boolean(consentAccepted),
    consentVersion: 'v1.0-PDPA-2022',
    consentAt: now,
    hasBiometricTemplate: false,
    createdAt: now,
    updatedAt: now,
  };

  store.users[uid] = newUser;
  await persistStore();

  const origin = resolveAppOrigin(req);
  const verificationLink = `${origin}/?verifyEmail=${encodeURIComponent(
    cleanEmail
  )}&verifyToken=${encodeURIComponent(verifyToken)}`;
  const loginUsername = chosenRole === 'student' ? cleanReg : cleanStaffId;
  const emailBodies = buildVerificationEmailBodies({
    displayName: newUser.displayName,
    username: loginUsername,
    roleLabel: chosenRole === 'lecturer' ? 'Staff / Lecturer' : chosenRole,
    verificationLink,
    code,
  });

  const gmailToken =
    typeof req.headers['x-gmail-access-token'] === 'string'
      ? req.headers['x-gmail-access-token'].trim()
      : '';

  let gmailDelivered = false;
  let gmailSender: string | null = null;
  let previewUrl: string | null = null;
  let smtpDelivered = false;
  let smtpFallbackUsed = false;

  if (gmailToken) {
    const gmailRes = await sendViaGmailApi(gmailToken, {
      to: cleanEmail,
      ...emailBodies,
    });
    gmailDelivered = gmailRes.delivered;
    gmailSender = gmailRes.senderEmail;
  }

  if (!gmailDelivered) {
    const mailResult = await sendVerificationOrResetEmail({
      to: cleanEmail,
      ...emailBodies,
    });
    previewUrl = mailResult.previewUrl;
    smtpFallbackUsed = mailResult.smtpFallbackUsed;
    smtpDelivered = mailResult.delivered && !mailResult.previewUrl;
  }

  res.status(201).json({
    requiresVerification: true,
    email: cleanEmail,
    username: loginUsername,
    role: chosenRole,
    gmailDelivered,
    gmailSender,
    smtpConfigured: smtpDelivered,
    smtpFallbackUsed,
    previewUrl,
  });
});

// Activate Account via Verification Link Token
app.post('/api/auth/verify-link', async (req, res) => {
  const { email, token } = req.body as { email?: string; token?: string };
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanToken = (token || '').trim();
  const user = findUserByEmail(cleanEmail);

  if (!user || !verifyCodeHash(cleanToken, user.verificationTokenHash, user.verificationExpiresAt)) {
    res.status(400).json({ error: 'Invalid or expired Gmail activation link.' });
    return;
  }

  user.emailVerified = true;
  user.verificationCodeHash = undefined;
  user.verificationTokenHash = undefined;
  user.verificationExpiresAt = undefined;
  user.updatedAt = new Date().toISOString();
  await persistStore();

  const sessionToken = signSessionToken(user.uid);
  res.json({ token: sessionToken, user: sanitizeUser(user) });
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
  user.verificationTokenHash = undefined;
  user.verificationExpiresAt = undefined;
  user.updatedAt = new Date().toISOString();
  await persistStore();

  const token = signSessionToken(user.uid);
  res.json({ token, user: sanitizeUser(user) });
});

// Resend Verification Link & Code
app.post('/api/auth/resend-verification', async (req, res) => {
  const { email } = req.body as { email?: string };
  const cleanEmail = (email || '').trim().toLowerCase();
  const user = findUserByEmail(cleanEmail);
  if (!user) {
    res.json({ ok: true, message: 'If an unverified account exists, a new link has been sent.' });
    return;
  }
  if (user.emailVerified) {
    res.json({ ok: true, alreadyVerified: true });
    return;
  }

  const code = String(crypto.randomInt(100000, 999999));
  const verifyToken = crypto.randomBytes(24).toString('base64url');
  user.verificationCodeHash = hashCode(code);
  user.verificationTokenHash = hashCode(verifyToken);
  user.verificationExpiresAt = Date.now() + 1000 * 60 * 60 * 24;
  await persistStore();

  const origin = resolveAppOrigin(req);
  const verificationLink = `${origin}/?verifyEmail=${encodeURIComponent(
    user.email
  )}&verifyToken=${encodeURIComponent(verifyToken)}`;
  const loginUsername = user.registrationNumber || user.staffId || user.email;
  const emailBodies = buildVerificationEmailBodies({
    displayName: user.displayName,
    username: loginUsername,
    roleLabel: user.role === 'lecturer' ? 'Staff / Lecturer' : user.role,
    verificationLink,
    code,
  });

  const gmailToken =
    typeof req.headers['x-gmail-access-token'] === 'string'
      ? req.headers['x-gmail-access-token'].trim()
      : '';

  let gmailDelivered = false;
  let gmailSender: string | null = null;
  let previewUrl: string | null = null;
  let smtpDelivered = false;
  let smtpFallbackUsed = false;

  if (gmailToken) {
    const gmailRes = await sendViaGmailApi(gmailToken, {
      to: user.email,
      ...emailBodies,
    });
    gmailDelivered = gmailRes.delivered;
    gmailSender = gmailRes.senderEmail;
  }

  if (!gmailDelivered) {
    const mailResult = await sendVerificationOrResetEmail({
      to: user.email,
      ...emailBodies,
    });
    previewUrl = mailResult.previewUrl;
    smtpFallbackUsed = mailResult.smtpFallbackUsed;
    smtpDelivered = mailResult.delivered && !mailResult.previewUrl;
  }

  res.json({
    ok: true,
    gmailDelivered,
    gmailSender,
    smtpConfigured: smtpDelivered,
    smtpFallbackUsed,
    previewUrl,
  });
});

// Login (Registration Number for Student, Staff ID for Staff, Admin Email or Staff ID for Admin)
app.post('/api/auth/login', async (req, res) => {
  const { identifier, email, portal, password } = req.body as {
    identifier?: string;
    email?: string;
    portal?: 'student' | 'staff' | 'admin';
    password?: string;
  };
  const rawIdentifier = (identifier || email || '').trim();
  if (!rawIdentifier || !password) {
    res.status(400).json({ error: 'Username and password are required.' });
    return;
  }

  const lowerId = rawIdentifier.toLowerCase();
  const upperId = normalizeStaffId(rawIdentifier);

  // Configured env passcode override for Super Admin
  const envPass = process.env.SUPER_ADMIN_PASSCODE?.trim();
  if (
    (lowerId === SUPER_ADMIN_EMAIL || upperId === 'ADM-001') &&
    envPass &&
    password === envPass
  ) {
    let superUser = findUserByEmail(SUPER_ADMIN_EMAIL);
    if (!superUser) {
      const now = new Date().toISOString();
      const uid = `usr_${crypto.randomBytes(8).toString('hex')}`;
      const { hash, salt } = hashPassword(password);
      superUser = {
        uid,
        email: SUPER_ADMIN_EMAIL,
        displayName: 'Anuari Saidi (Super Admin)',
        staffId: 'ADM-001',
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

  let user: StoredUser | undefined;
  if (portal === 'student') {
    user = findUserByRegistrationNumber(rawIdentifier);
    if (!user && rawIdentifier.includes('@')) {
      user = findUserByEmail(lowerId);
    }
  } else if (portal === 'staff') {
    user = findUserByStaffId(rawIdentifier);
    if (!user && rawIdentifier.includes('@')) {
      user = findUserByEmail(lowerId);
    }
  } else if (portal === 'admin') {
    user = findUserByEmail(lowerId) || findUserByStaffId(rawIdentifier);
  } else {
    user =
      findUserByRegistrationNumber(rawIdentifier) ||
      findUserByStaffId(rawIdentifier) ||
      findUserByEmail(lowerId);
  }

  if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
    const label =
      portal === 'student'
        ? 'Invalid Registration Number or password.'
        : portal === 'staff'
          ? 'Invalid Staff ID or password.'
          : 'Invalid credentials.';
    res.status(401).json({ error: label });
    return;
  }

  if (portal === 'student' && user.role !== 'student') {
    res.status(403).json({
      error: 'Use the Staff or Admin tab with your Staff ID to sign in to this account.',
    });
    return;
  }
  if (portal === 'staff' && user.role === 'student') {
    res.status(403).json({
      error: 'Students must sign in on the Student tab using their Registration Number.',
    });
    return;
  }
  if (portal === 'admin' && user.role !== 'admin' && user.role !== 'super_admin') {
    res.status(403).json({
      error: 'Administrator privileges are required for the Admin portal.',
    });
    return;
  }

  if (!user.emailVerified) {
    res.status(403).json({
      requiresVerification: true,
      email: user.email,
      error: 'Please activate your account via the Gmail verification link or 6-digit code before signing in.',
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

  let smtpDelivered = false;
  let smtpFallbackUsed = false;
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
    smtpFallbackUsed = mailResult.smtpFallbackUsed;
    smtpDelivered = mailResult.delivered && !mailResult.previewUrl;
    if (mailResult.previewUrl) {
      console.log(`Password reset preview URL for ${user.email}: ${mailResult.previewUrl}`);
    }
  }

  res.json({
    ok: true,
    smtpConfigured: smtpDelivered,
    smtpFallbackUsed,
    message: smtpDelivered
      ? `If an account exists for ${cleanEmail}, a 6-digit password reset code has been sent to your email.`
      : smtpFallbackUsed
        ? `SMTP credentials were rejected by the mail server (use a Google App Password in Secrets). A test reset email was generated on the server preview.`
        : `Password reset code generated for ${cleanEmail}. Configure valid SMTP credentials (such as a Google App Password) in Secrets to deliver reset codes to external inboxes.`,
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
  const now = new Date().toISOString();
  let nextNetworks = store.settings.wifiNetworks;
  if (Array.isArray(body.wifiNetworks)) {
    nextNetworks = body.wifiNetworks
      .filter((w) => w && typeof w.ssid === 'string' && w.ssid.trim().length >= 2)
      .map((w) => ({
        id: (w.id || w.ssid.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')).trim(),
        ssid: w.ssid.trim(),
        locationName: (w.locationName || store.settings.campusName).trim(),
        latitude: Number.isFinite(Number(w.latitude)) ? Number(w.latitude) : store.settings.coictLat,
        longitude: Number.isFinite(Number(w.longitude)) ? Number(w.longitude) : store.settings.coictLng,
        radiusMeters: Math.max(10, Math.min(5000, Number(w.radiusMeters || store.settings.maxRadiusMeters))),
        createdAt: typeof w.createdAt === 'string' ? w.createdAt : now,
        updatedAt: now,
      }));
  } else if (Array.isArray(body.allowedSsids)) {
    const cleanSsids = body.allowedSsids.map((s) => String(s).trim()).filter(Boolean);
    nextNetworks = cleanSsids.map((ssid) => {
      const existing = store.settings.wifiNetworks.find(
        (w) => w.ssid.toLowerCase() === ssid.toLowerCase()
      );
      return (
        existing || {
          id: ssid.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          ssid,
          locationName: store.settings.campusName,
          latitude: store.settings.coictLat,
          longitude: store.settings.coictLng,
          radiusMeters: store.settings.maxRadiusMeters,
          createdAt: now,
          updatedAt: now,
        }
      );
    });
  }

  const next: StoredSettings = {
    ...store.settings,
    campusName:
      typeof body.campusName === 'string' && body.campusName.trim().length >= 3
        ? body.campusName.trim()
        : store.settings.campusName,
    wifiNetworks: nextNetworks,
    allowedSsids: nextNetworks.map((w) => w.ssid),
    coictLat: Number.isFinite(Number(body.coictLat)) ? Number(body.coictLat) : store.settings.coictLat,
    coictLng: Number.isFinite(Number(body.coictLng)) ? Number(body.coictLng) : store.settings.coictLng,
    maxRadiusMeters: Number(body.maxRadiusMeters || store.settings.maxRadiusMeters),
    defaultLateLectureMin: Number(body.defaultLateLectureMin ?? store.settings.defaultLateLectureMin),
    defaultLateTutorialMin: Number(body.defaultLateTutorialMin ?? store.settings.defaultLateTutorialMin),
    defaultLatePracticalMin: Number(body.defaultLatePracticalMin ?? store.settings.defaultLatePracticalMin),
    examEligibilityThreshold: Number(body.examEligibilityThreshold ?? store.settings.examEligibilityThreshold),
    updatedBy: actor.email,
    updatedAt: now,
  };
  store.settings = next;
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'settings_updated',
    targetId: 'campus',
    details: `Updated campus Wi-Fi allowlist (${next.allowedSsids.join(', ') || 'None'}) and ${next.maxRadiusMeters}m geofence.`,
  });
  await persistStore();
  res.json(next);
});

// Registered Campus Wi-Fi Networks (with per-Wi-Fi GPS coordinates & radius)
app.get('/api/wifi', requireAuth, (_req, res) => {
  res.json(store.settings.wifiNetworks);
});

app.post('/api/wifi', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserStaffOrAdmin(actor)) {
    res.status(403).json({ error: 'Lecturer or Administrator privileges required.' });
    return;
  }
  const { ssid, locationName, latitude, longitude, radiusMeters } = req.body as {
    ssid?: string;
    locationName?: string;
    latitude?: number;
    longitude?: number;
    radiusMeters?: number;
  };
  const cleanSsid = (ssid || '').trim();
  if (cleanSsid.length < 2) {
    res.status(400).json({ error: 'Wi-Fi SSID must be at least 2 characters.' });
    return;
  }
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    res.status(400).json({ error: 'Valid Wi-Fi GPS latitude and longitude coordinates are required.' });
    return;
  }
  const radius = Math.max(10, Math.min(5000, Number(radiusMeters || 150)));
  const cleanLocation = (locationName || store.settings.campusName).trim();
  const id = cleanSsid.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const now = new Date().toISOString();

  const existingIdx = store.settings.wifiNetworks.findIndex(
    (w) => w.id === id || w.ssid.toLowerCase() === cleanSsid.toLowerCase()
  );
  const entry: StoredWifiNetwork = {
    id,
    ssid: cleanSsid,
    locationName: cleanLocation,
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
    radiusMeters: Math.round(radius),
    createdAt: existingIdx >= 0 ? store.settings.wifiNetworks[existingIdx].createdAt : now,
    updatedAt: now,
  };

  if (existingIdx >= 0) {
    store.settings.wifiNetworks[existingIdx] = entry;
  } else {
    store.settings.wifiNetworks.push(entry);
  }
  store.settings.allowedSsids = store.settings.wifiNetworks.map((w) => w.ssid);
  store.settings.updatedBy = actor.email;
  store.settings.updatedAt = now;

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'settings_updated',
    targetId: entry.id,
    details: `${existingIdx >= 0 ? 'Updated' : 'Added'} registered Wi-Fi ${entry.ssid} (${entry.locationName}, GPS ${entry.latitude},${entry.longitude}, radius ${entry.radiusMeters}m).`,
    newValue: entry.ssid,
  });
  await persistStore();
  res.status(201).json({ wifi: entry, settings: store.settings });
});

app.delete('/api/wifi', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const removedCount = store.settings.wifiNetworks.length;
  store.settings.wifiNetworks = [];
  store.settings.allowedSsids = [];
  store.settings.updatedBy = actor.email;
  store.settings.updatedAt = new Date().toISOString();

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'settings_updated',
    targetId: 'wifi_all',
    details: `Removed all registered Wi-Fi networks (${removedCount} removed).`,
    oldValue: `${removedCount} Wi-Fi networks`,
    newValue: '0 Wi-Fi networks',
  });
  await persistStore();
  res.json({ ok: true, removedCount, settings: store.settings });
});

app.delete('/api/wifi/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserStaffOrAdmin(actor)) {
    res.status(403).json({ error: 'Lecturer or Administrator privileges required.' });
    return;
  }
  const targetId = req.params.id;
  const existing = store.settings.wifiNetworks.find(
    (w) => w.id === targetId || w.ssid.toLowerCase() === targetId.toLowerCase()
  );
  if (!existing) {
    res.status(404).json({ error: 'Registered Wi-Fi network not found.' });
    return;
  }
  store.settings.wifiNetworks = store.settings.wifiNetworks.filter(
    (w) => w.id !== existing.id
  );
  store.settings.allowedSsids = store.settings.wifiNetworks.map((w) => w.ssid);
  store.settings.updatedBy = actor.email;
  store.settings.updatedAt = new Date().toISOString();

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'settings_updated',
    targetId: existing.id,
    details: `Removed registered Wi-Fi ${existing.ssid} (${existing.locationName}).`,
    oldValue: existing.ssid,
    newValue: 'removed',
  });
  await persistStore();
  res.json({ ok: true, settings: store.settings });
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

app.delete('/api/venues', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const removedCount = Object.keys(store.venues).length;
  store.venues = {};
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'venue_deleted',
    targetId: 'all',
    details: `Removed all campus venues (${removedCount} removed).`,
    oldValue: `${removedCount} venues`,
    newValue: '0 venues',
  });
  await persistStore();
  res.json({ ok: true, removedCount });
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
  const previousStatus = existing.status;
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

  let resolvedAbsences = 0;
  if (existing.status === 'closed' && previousStatus !== 'closed') {
    resolvedAbsences = resolveSessionAbsences(existing);
  }

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'session_updated',
    targetId: existing.id,
    details: `Updated session ${existing.courseCode} (${existing.room}, ${existing.dateStr} ${existing.startTime}–${existing.endTime})${resolvedAbsences > 0 ? `. Resolved ${resolvedAbsences} absent records` : ''}.`,
    oldValue: previousStatus,
    newValue: existing.status,
  });
  await persistStore();
  res.json(existing);
});

app.delete('/api/sessions', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const removedCount = Object.keys(store.sessions).length;
  store.sessions = {};
  store.records = {};
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'session_deleted',
    targetId: 'all',
    details: `Removed all attendance sessions and linked records (${removedCount} sessions removed).`,
    oldValue: `${removedCount} sessions`,
    newValue: '0 sessions',
  });
  await persistStore();
  res.json({ ok: true, removedCount });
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
  if (!isUserStaffOrAdmin(actor)) {
    res.status(403).json({ error: 'Lecturer or Administrator privileges required to modify this session.' });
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

  let resolvedAbsences = 0;
  if (status === 'closed' && oldStatus !== 'closed') {
    resolvedAbsences = resolveSessionAbsences(session);
  }

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: status === 'open' ? 'session_opened' : 'session_closed',
    targetId: session.id,
    details: `${status === 'open' ? 'Opened' : 'Closed'} ${session.courseCode} (${session.room})${resolvedAbsences > 0 ? `. Resolved ${resolvedAbsences} absent records` : ''}.`,
    oldValue: oldStatus,
    newValue: status,
  });
  await persistStore();
  res.json({ ...session, resolvedAbsences });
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

app.post('/api/biometrics/verify-movement', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (actor.role !== 'student') {
    res.status(403).json({ error: 'AI face movement detection is reserved for student accounts.' });
    return;
  }
  if (actor.status !== 'active') {
    res.status(403).json({
      error: 'Your student account must be approved by an administrator before biometric verification.',
    });
    return;
  }

  const { mode, challengePrompt, frames } = req.body as {
    mode?: 'enroll' | 'checkin';
    challengePrompt?: string;
    frames?: string[];
  };

  const normalizedMode = mode === 'enroll' || mode === 'checkin' ? mode : null;
  if (!normalizedMode) {
    res.status(400).json({ error: 'Verification mode must be "enroll" or "checkin".' });
    return;
  }
  if (!Array.isArray(frames) || frames.length !== 3) {
    res.status(400).json({ error: 'Exactly 3 sequential camera frames are required for AI movement detection.' });
    return;
  }

  const parsedParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];
  for (const frame of frames) {
    const img = parseDataUrlImage(frame);
    if (!img) {
      res.status(400).json({ error: 'Invalid camera frame encoding. Please recapture your face sequence.' });
      return;
    }
    parsedParts.push({ inlineData: img });
  }

  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini AI API key is not configured on the server. Check GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const cleanChallenge = (
    challengePrompt ||
    (normalizedMode === 'enroll'
      ? 'Center face, turn slightly left, then turn slightly right'
      : 'Perform natural head movement toward camera')
  )
    .trim()
    .slice(0, 180);

  const instructionText =
    `You are a strict biometric anti-spoofing and face movement detector for university student attendance.\n` +
    `You are inspecting 3 sequential camera frames (Frame 1 -> Frame 2 -> Frame 3) captured about 0.5 seconds apart.\n` +
    `Mode: ${normalizedMode === 'enroll' ? 'Face Registration (multi-angle pose movement)' : 'Live Attendance Check-in'}.\n` +
    `Expected movement prompt: "${cleanChallenge}".\n` +
    `Evaluate:\n` +
    `1. faceDetected: Is a clear human face clearly visible in all 3 frames?\n` +
    `2. singleFaceOnly: Is there only ONE person/face in the foreground (false if multiple faces or blocked)?\n` +
    `3. movementDetected: Did the person's head pose, eye blink, nod, or facial orientation visibly move across the 3 frames (not an identical frozen or static image)?\n` +
    `4. isLivePerson: Does this appear to be a real live person in front of a camera rather than a static printed photo, cutout, or phone/monitor replay screen?\n` +
    `5. movementDirection: Short snake_case label describing detected movement (e.g. "head_turn_left_right", "head_nod", "blink_and_tilt", "static_or_none").\n` +
    `6. confidence: Integer 0-100 representing confidence that a single live person performed real facial movement.\n` +
    `7. reason: Concise, helpful 1-sentence student-facing summary of what was observed.`;

  let rawText = '';
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [...parsedParts, { text: instructionText }],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            faceDetected: { type: Type.BOOLEAN },
            singleFaceOnly: { type: Type.BOOLEAN },
            movementDetected: { type: Type.BOOLEAN },
            isLivePerson: { type: Type.BOOLEAN },
            movementDirection: { type: Type.STRING },
            confidence: { type: Type.INTEGER },
            reason: { type: Type.STRING },
          },
          required: [
            'faceDetected',
            'singleFaceOnly',
            'movementDetected',
            'isLivePerson',
            'movementDirection',
            'confidence',
            'reason',
          ],
        },
      },
    });
    rawText = (response.text ?? '').trim();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Gemini face movement verification error:', msg);
    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403') || msg.includes('400')) {
      res.status(502).json({
        error: 'Gemini AI verification rejected credentials. Please check your GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
      res.status(429).json({
        error: 'AI verification quota temporarily reached. Please wait a moment and retry.',
      });
      return;
    }
    res.status(502).json({
      error: 'AI face movement verification service failed to respond. Please retry.',
    });
    return;
  }

  try {
    const parsed = JSON.parse(rawText) as {
      faceDetected: boolean;
      singleFaceOnly: boolean;
      movementDetected: boolean;
      isLivePerson: boolean;
      movementDirection: string;
      confidence: number;
      reason: string;
    };

    const confidence = Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 0)));
    const direction = String(parsed.movementDirection || 'unknown').trim().slice(0, 64);
    const verified = Boolean(
      parsed.faceDetected &&
        parsed.singleFaceOnly &&
        parsed.movementDetected &&
        parsed.isLivePerson &&
        confidence >= 65
    );

    const movementProofToken = verified
      ? signMovementProofToken({
          uid: actor.uid,
          mode: normalizedMode,
          direction,
          confidence,
        })
      : undefined;

    res.json({
      verified,
      faceDetected: Boolean(parsed.faceDetected),
      singleFaceOnly: Boolean(parsed.singleFaceOnly),
      movementDetected: Boolean(parsed.movementDetected),
      isLivePerson: Boolean(parsed.isLivePerson),
      movementDirection: direction,
      confidence,
      reason: String(parsed.reason || (verified ? 'Live face movement verified.' : 'Movement check failed.')),
      movementProofToken,
    });
  } catch {
    res.status(502).json({ error: 'Unexpected response format from AI movement analyzer. Please retry.' });
  }
});

app.post('/api/biometrics/enroll', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (actor.role !== 'student') {
    res.status(403).json({ error: 'Face registration is only available for students.' });
    return;
  }
  if (actor.status !== 'active') {
    res.status(403).json({
      error: 'Your student account must be added or approved by an administrator before enrolling biometrics.',
    });
    return;
  }
  if (!actor.registrationNumber || actor.registrationNumber.trim().length < 4) {
    res.status(400).json({ error: 'A valid student registration number is required for face registration.' });
    return;
  }
  const { vector, templateHash, consentVersion, movementProofToken } = req.body as {
    vector?: number[];
    templateHash?: string;
    consentVersion?: string;
    movementProofToken?: string;
  };
  if (!Array.isArray(vector) || vector.length !== 64 || !templateHash) {
    res.status(400).json({ error: 'Valid 64-element numeric descriptor vector is required.' });
    return;
  }
  const movementProof = verifyMovementProofToken(movementProofToken, actor.uid, 'enroll');
  if (!movementProof) {
    res.status(400).json({
      error: 'AI face movement detection proof is required or expired. Please repeat face movement capture.',
    });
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
    details: `Enrolled 64-d numeric facial template (hash ${tpl.templateHash.slice(0, 12)}...) with AI movement verified (${movementProof.direction}, ${movementProof.confidence}%). Raw frames discarded.`,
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

app.get('/api/sessions/:id/attempt-status', requireAuth, (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const session = store.sessions[req.params.id];
  if (!session) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  const state = getStudentFailedAttempts(session.id, actor.uid);
  res.json({
    sessionId: session.id,
    attempts: state.attempts,
    maxAttempts: 3,
    escalated: state.escalated,
    lastReason: state.lastReason,
    lastAt: state.lastAt,
  });
});

app.post('/api/sessions/:id/checkin-failed', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (actor.role !== 'student') {
    res.status(403).json({ error: 'Student account required.' });
    return;
  }
  if (actor.status !== 'active') {
    res.status(403).json({
      error: 'Your student account must be approved by an administrator before checking in.',
    });
    return;
  }
  const session = store.sessions[req.params.id];
  if (!session) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  const { reason } = req.body as { reason?: string };
  const prior = getStudentFailedAttempts(session.id, actor.uid);
  const nextCount = prior.attempts + 1;
  const escalated = nextCount >= 3;
  const cleanReason =
    (reason || 'Biometric liveness or facial match attempt failed').trim().slice(0, 220);

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'checkin_failed',
    targetId: `${session.id}/${actor.uid}`,
    details: `${session.courseCode} attempt ${nextCount}/3 failed: ${cleanReason}${escalated ? ' — Flagged & routed to lecturer for manual mark.' : ''}`,
    oldValue: `attempt_${nextCount}`,
    newValue: escalated ? 'escalated_manual' : 'retry_allowed',
  });
  await persistStore();
  res.json({
    sessionId: session.id,
    attempts: nextCount,
    maxAttempts: 3,
    escalated,
  });
});

app.get('/api/sessions/:id/escalations', requireAuth, (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserStaffOrAdmin(actor)) {
    res.status(403).json({ error: 'Lecturer or Administrator privileges required.' });
    return;
  }
  const session = store.sessions[req.params.id];
  if (!session) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  res.json(getSessionEscalations(session.id));
});

app.post('/api/sessions/:id/checkin', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (actor.role !== 'student') {
    res.status(403).json({ error: 'Only registered students can check in using facial verification.' });
    return;
  }
  if (actor.status !== 'active') {
    res.status(403).json({
      error: 'Your student account must be added or approved by an administrator before checking in.',
    });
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

  const attemptState = getStudentFailedAttempts(session.id, actor.uid);
  if (attemptState.escalated) {
    res.status(423).json({
      error: 'Maximum 3 biometric attempts reached. Your check-in has been flagged for lecturer manual review.',
      escalated: true,
    });
    return;
  }

  store.records[session.id] = store.records[session.id] || {};
  if (store.records[session.id][actor.uid]) {
    res.status(409).json({ error: 'You have already checked in for this session.' });
    return;
  }

  const {
    faceMatchScore,
    wifiSsid,
    latitude,
    longitude,
    locationVerified,
    distanceMeters,
    livenessPassed,
    movementProofToken,
  } = req.body as {
    faceMatchScore?: number;
    wifiSsid?: string;
    latitude?: number;
    longitude?: number;
    locationVerified?: boolean;
    distanceMeters?: number;
    livenessPassed?: boolean;
    movementProofToken?: string;
  };

  if (store.settings.wifiNetworks.length === 0) {
    res.status(403).json({
      error: 'No registered campus Wi-Fi networks are configured yet. Ask an administrator or lecturer to register a Wi-Fi network first.',
    });
    return;
  }

  const normalizedSubmittedSsid = (wifiSsid || '').trim().toLowerCase();
  const matchedWifi = store.settings.wifiNetworks.find(
    (w) => w.ssid.trim().toLowerCase() === normalizedSubmittedSsid
  );
  if (!matchedWifi) {
    res.status(403).json({
      error: 'You are not connected to a registered campus Wi-Fi network. Connect to an authorized Wi-Fi to take attendance.',
    });
    return;
  }

  const latNum = Number(latitude);
  const lngNum = Number(longitude);
  if (
    latitude === undefined ||
    longitude === undefined ||
    !Number.isFinite(latNum) ||
    !Number.isFinite(lngNum)
  ) {
    res.status(403).json({
      error: `Live GPS coordinates are required to verify proximity to registered Wi-Fi ${matchedWifi.ssid} (${matchedWifi.locationName}).`,
    });
    return;
  }

  const serverDistanceMeters = haversineDistanceMeters(
    latNum,
    lngNum,
    matchedWifi.latitude,
    matchedWifi.longitude
  );
  if (serverDistanceMeters > matchedWifi.radiusMeters) {
    res.status(403).json({
      error: `Attendance denied: your GPS location is ${serverDistanceMeters}m away from ${matchedWifi.ssid} (${matchedWifi.locationName}), exceeding its ${matchedWifi.radiusMeters}m coverage radius.`,
    });
    return;
  }

  const movementProof = verifyMovementProofToken(movementProofToken, actor.uid, 'checkin');

  if (!livenessPassed || !locationVerified || !movementProof || Number(faceMatchScore || 0) < 65) {
    const nextCount = attemptState.attempts + 1;
    const escalated = nextCount >= 3;
    appendAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'checkin_failed',
      targetId: `${session.id}/${actor.uid}`,
      details: `Failed biometric check-in attempt ${nextCount}/3 for ${session.courseCode}.${!movementProof ? ' AI face movement check missing or invalid.' : ''}${escalated ? ' Flagged for lecturer manual review.' : ''}`,
      oldValue: `attempt_${nextCount}`,
      newValue: escalated ? 'escalated_manual' : 'retry_allowed',
    });
    await persistStore();
    res.status(400).json({
      error: escalated
        ? 'Maximum 3 biometric attempts reached. Flagged for lecturer manual mark.'
        : !movementProof
          ? 'AI face movement verification is required or expired. Please retry the movement scan.'
          : 'Biometric liveness or facial verification failed.',
      attempts: nextCount,
      escalated,
    });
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
    wifiSsid: matchedWifi.ssid,
    locationVerified: true,
    distanceMeters: Number.isFinite(serverDistanceMeters)
      ? serverDistanceMeters
      : Number(distanceMeters || 0),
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
    details: `Verified ${status.toUpperCase()} for ${session.courseCode} (${record.faceMatchScore}% match, AI movement ${movementProof.direction} ${movementProof.confidence}%, Wi-Fi ${record.wifiSsid}).`,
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
  const { registrationNumber, studentName, status, manualReason, studentUid } = req.body as {
    registrationNumber?: string;
    studentName?: string;
    status?: 'present' | 'late' | 'excused' | 'absent';
    manualReason?: string;
    studentUid?: string;
  };
  if (!registrationNumber || !studentName || !manualReason || manualReason.trim().length < 3) {
    res.status(400).json({ error: 'Registration number, student name, and audit reason (3+ chars) are required.' });
    return;
  }
  const trimmedReg = registrationNumber.trim();
  const matchedUser =
    (studentUid ? store.users[studentUid] : undefined) ||
    Object.values(store.users).find(
      (u) =>
        u.role === 'student' &&
        u.registrationNumber &&
        u.registrationNumber.trim().toLowerCase() === trimmedReg.toLowerCase()
    );
  const resolvedUid =
    matchedUser?.uid || `manual_${trimmedReg.replace(/[^a-zA-Z0-9_-]/g, '-')}`;

  const nowIso = new Date().toISOString();
  const chosenStatus =
    status === 'late' || status === 'excused' || status === 'absent' ? status : 'present';

  store.records[session.id] = store.records[session.id] || {};
  const oldStatus = store.records[session.id][resolvedUid]?.status;
  const record: StoredAttendanceRecord = {
    sessionId: session.id,
    courseId: session.courseId,
    courseCode: session.courseCode,
    lecturerUid: session.lecturerUid,
    studentUid: resolvedUid,
    studentName: studentName.trim(),
    registrationNumber: trimmedReg,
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
    checkedInAt: store.records[session.id][resolvedUid]?.checkedInAt || nowIso,
    updatedAt: nowIso,
  };
  store.records[session.id][resolvedUid] = record;
  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'manual_override',
    targetId: `${session.id}/${resolvedUid}`,
    details: `Manual mark (${chosenStatus}) for ${record.studentName} (${record.registrationNumber}): ${record.manualReason}`,
    oldValue: oldStatus || 'unrecorded',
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
  const { status, manualReason } = req.body as {
    status?: 'present' | 'late' | 'excused' | 'absent';
    manualReason?: string;
  };
  if (status !== 'present' && status !== 'late' && status !== 'excused' && status !== 'absent') {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  if (!manualReason || manualReason.trim().length < 3) {
    res.status(400).json({
      error: 'A clear audit reason (minimum 3 characters) is required for any attendance correction.',
    });
    return;
  }
  const oldStatus = rec.status;
  rec.status = status;
  rec.isManual = true;
  rec.manualReason = manualReason.trim();
  rec.markedByUid = actor.uid;
  rec.markedByName = actor.displayName;
  rec.updatedAt = new Date().toISOString();

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'manual_override',
    targetId: `${session.id}/${rec.studentUid}`,
    details: `Corrected ${rec.studentName} (${rec.registrationNumber}) in ${session.courseCode} (${oldStatus} -> ${status}). Reason: ${rec.manualReason}`,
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
  for (const usr of Object.values(store.users)) {
    if (usr.role === 'student' && usr.registrationNumber === cleanReg) {
      usr.registrarVerified = true;
      if (record.academicStatus === 'active' && usr.status === 'pending_approval') {
        usr.status = 'active';
      }
      usr.updatedAt = now;
    }
  }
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

app.delete('/api/official-students', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const removedOfficialCount = Object.keys(store.officialStudents).length;
  store.officialStudents = {};

  const removeUserAccounts = String(req.query.removeUserAccounts || '') === 'true';
  let removedUserAccounts = 0;

  for (const [uid, usr] of Object.entries(store.users)) {
    if (usr.role !== 'student') continue;
    if (removeUserAccounts && usr.email.toLowerCase() !== SUPER_ADMIN_EMAIL && uid !== actor.uid) {
      delete store.users[uid];
      delete store.biometricTemplates[uid];
      removedUserAccounts++;
    } else {
      usr.registrarVerified = false;
    }
  }

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'student_removed',
    targetId: 'all',
    details: `Removed all official students (${removedOfficialCount} registrar records${removeUserAccounts ? `, ${removedUserAccounts} student accounts` : ''}).`,
    oldValue: `${removedOfficialCount} official students`,
    newValue: '0 official students',
  });
  await persistStore();
  res.json({ ok: true, removedOfficialCount, removedUserAccounts });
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
    for (const usr of Object.values(store.users)) {
      if (usr.role === 'student' && usr.registrationNumber === cleanReg) {
        usr.registrarVerified = true;
        if (store.officialStudents[cleanReg].academicStatus === 'active' && usr.status === 'pending_approval') {
          usr.status = 'active';
        }
        usr.updatedAt = now;
      }
    }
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
  const { email, displayName, password, role, registrationNumber, staffId, programme, yearOfStudy } =
    req.body as {
      email?: string;
      displayName?: string;
      password?: string;
      role?: 'student' | 'lecturer' | 'admin';
      registrationNumber?: string;
      staffId?: string;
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
  const cleanReg = normalizeRegNumber(registrationNumber || '');
  let cleanStaffId = normalizeStaffId(staffId || '');

  if (chosenRole === 'student') {
    if (cleanReg.length < 4) {
      res.status(400).json({ error: 'Student accounts require a valid registration number.' });
      return;
    }
    if (findUserByRegistrationNumber(cleanReg)) {
      res.status(409).json({ error: 'A student account with this registration number already exists.' });
      return;
    }
  } else {
    if (!cleanStaffId) {
      cleanStaffId = `${chosenRole === 'admin' ? 'ADM' : 'STF'}-${crypto.randomInt(1000, 9999)}`;
    }
    if (cleanStaffId.length < 3) {
      res.status(400).json({ error: 'Staff ID must be at least 3 characters.' });
      return;
    }
    if (findUserByStaffId(cleanStaffId)) {
      res.status(409).json({ error: 'An account with this Staff ID already exists.' });
      return;
    }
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
      : {
          staffId: cleanStaffId,
        }),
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
    details: `Created active ${chosenRole} account for ${created.displayName} (${created.staffId || created.registrationNumber || created.email}).`,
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
  const { role, status, displayName, registrationNumber, staffId, programme, yearOfStudy } = req.body as {
    role?: 'student' | 'lecturer' | 'admin' | 'super_admin';
    status?: 'active' | 'pending_approval' | 'suspended';
    displayName?: string;
    registrationNumber?: string;
    staffId?: string;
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
    const nextReg = normalizeRegNumber(registrationNumber);
    const conflict = findUserByRegistrationNumber(nextReg);
    if (conflict && conflict.uid !== target.uid) {
      res.status(409).json({ error: 'Another student already uses that registration number.' });
      return;
    }
    target.registrationNumber = nextReg;
  }
  if (typeof staffId === 'string' && staffId.trim().length >= 3) {
    const nextStaffId = normalizeStaffId(staffId);
    const conflict = findUserByStaffId(nextStaffId);
    if (conflict && conflict.uid !== target.uid) {
      res.status(409).json({ error: 'Another staff/admin member already uses that Staff ID.' });
      return;
    }
    target.staffId = nextStaffId;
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

app.patch('/api/admin/users/:uid/credentials', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserSuperAdmin(actor)) {
    res.status(403).json({
      error: 'Only Super Admin can change email or password for students and staff.',
    });
    return;
  }

  const target = store.users[req.params.uid];
  if (!target) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }
  if (target.email.toLowerCase() === SUPER_ADMIN_EMAIL || target.role === 'super_admin') {
    res.status(403).json({
      error: 'Use password reset or environment configuration for the Super Admin account.',
    });
    return;
  }

  const { email, password } = req.body as {
    email?: string;
    password?: string;
  };

  const hasEmailInput = typeof email === 'string' && email.trim().length > 0;
  const hasPasswordInput = typeof password === 'string' && password.length > 0;

  if (!hasEmailInput && !hasPasswordInput) {
    res.status(400).json({ error: 'Provide a new email address or a new password (min 6 characters).' });
    return;
  }

  const changes: string[] = [];
  const oldEmail = target.email;

  if (hasEmailInput) {
    const cleanEmail = email!.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (cleanEmail === SUPER_ADMIN_EMAIL) {
      res.status(403).json({ error: `Cannot assign reserved Super Admin email ${SUPER_ADMIN_EMAIL}.` });
      return;
    }
    const existingWithEmail = findUserByEmail(cleanEmail);
    if (existingWithEmail && existingWithEmail.uid !== target.uid) {
      res.status(409).json({ error: 'Another account already uses this email address.' });
      return;
    }
    if (cleanEmail !== target.email.toLowerCase()) {
      target.email = cleanEmail;
      target.emailVerified = true;
      changes.push(`email ${oldEmail} -> ${cleanEmail}`);
      if (
        target.role === 'student' &&
        target.registrationNumber &&
        store.officialStudents[target.registrationNumber]
      ) {
        store.officialStudents[target.registrationNumber].email = cleanEmail;
        store.officialStudents[target.registrationNumber].updatedAt = new Date().toISOString();
      }
    }
  }

  if (hasPasswordInput) {
    if (password!.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }
    const { hash, salt } = hashPassword(password!);
    target.passwordHash = hash;
    target.passwordSalt = salt;
    target.resetCodeHash = undefined;
    target.resetExpiresAt = undefined;
    target.verificationCodeHash = undefined;
    target.verificationTokenHash = undefined;
    target.verificationExpiresAt = undefined;
    target.emailVerified = true;
    changes.push('password updated');
  }

  if (changes.length === 0) {
    res.json({ ok: true, user: sanitizeUser(target) });
    return;
  }

  target.updatedAt = new Date().toISOString();

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'role_approved',
    targetId: target.uid,
    details: `Super Admin updated credentials for ${target.displayName} (${target.role}): ${changes.join(', ')}.`,
    oldValue: oldEmail,
    newValue: target.email,
  });
  await persistStore();
  res.json({ ok: true, user: sanitizeUser(target) });
});

app.delete('/api/admin/users', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (!isUserAdmin(actor)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  const roleParam = String(req.query.role || '').trim();
  if (roleParam !== 'lecturer' && roleParam !== 'student') {
    res.status(400).json({ error: 'Specify role=lecturer or role=student for bulk user removal.' });
    return;
  }

  let removedCount = 0;
  for (const [uid, target] of Object.entries(store.users)) {
    if (target.role !== roleParam) continue;
    if (target.email.toLowerCase() === SUPER_ADMIN_EMAIL) continue;
    if (uid === actor.uid) continue;
    delete store.users[uid];
    delete store.biometricTemplates[uid];
    removedCount++;
  }

  appendAudit({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'user_deleted',
    targetId: `all_${roleParam}`,
    details: `Removed all ${roleParam} accounts (${removedCount} accounts removed).`,
    oldValue: `${removedCount} ${roleParam}s`,
    newValue: `0 ${roleParam}s`,
  });
  await persistStore();
  res.json({ ok: true, removedCount });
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

app.get('/api/reports/analytics', requireAuth, (req: AuthedRequest, res) => {
  if (!isUserStaffOrAdmin(req.authUser!)) {
    res.status(403).json({ error: 'Lecturer or Administrator privileges required.' });
    return;
  }

  const allSessions = Object.values(store.sessions);
  const allCourses = Object.values(store.courses);
  const threshold = store.settings.examEligibilityThreshold;

  // Map student directory combining registered student users + official registrar records
  const studentMap = new Map<
    string,
    { studentKey: string; studentName: string; registrationNumber: string; programme: string }
  >();

  for (const off of Object.values(store.officialStudents)) {
    if (off.academicStatus !== 'active') continue;
    const key = off.regNumber.trim().toLowerCase();
    studentMap.set(key, {
      studentKey: key,
      studentName: off.fullName,
      registrationNumber: off.regNumber,
      programme: off.programme,
    });
  }
  for (const u of Object.values(store.users)) {
    if (u.role !== 'student' || u.status !== 'active') continue;
    const regNo = (u.registrationNumber || u.uid).trim();
    const key = regNo.toLowerCase();
    studentMap.set(key, {
      studentKey: key,
      studentName: u.displayName,
      registrationNumber: regNo,
      programme: u.programme || 'BSc in Computer Science',
    });
  }
  for (const sessRecs of Object.values(store.records)) {
    for (const r of Object.values(sessRecs)) {
      const regNo = r.registrationNumber.trim();
      const key = regNo.toLowerCase();
      if (!studentMap.has(key)) {
        const matchedSess = store.sessions[r.sessionId];
        studentMap.set(key, {
          studentKey: key,
          studentName: r.studentName,
          registrationNumber: regNo,
          programme: matchedSess?.programme || 'BSc in Computer Science',
        });
      }
    }
  }

  // Course summaries
  const courseSummaries = allCourses.map((course) => {
    const courseSessions = allSessions.filter((s) => s.courseId === course.id);
    const activeSessions = courseSessions.filter((s) => s.status !== 'scheduled');
    let presentCount = 0;
    let lateCount = 0;
    let excusedCount = 0;
    let absentCount = 0;

    for (const sess of courseSessions) {
      const recs = Object.values(store.records[sess.id] || {});
      for (const rec of recs) {
        if (rec.status === 'present') presentCount++;
        else if (rec.status === 'late') lateCount++;
        else if (rec.status === 'excused') excusedCount++;
        else if (rec.status === 'absent') absentCount++;
      }
    }
    const totalMarks = presentCount + lateCount + excusedCount + absentCount;
    const attended = presentCount + lateCount + excusedCount;
    const averageRate = totalMarks > 0 ? Math.round((attended / totalMarks) * 100) : 100;

    return {
      courseId: course.id,
      courseCode: course.code,
      courseTitle: course.title,
      programme: course.programme,
      lecturerName: course.lecturerName,
      totalSessions: courseSessions.length,
      heldSessions: activeSessions.length,
      presentCount,
      lateCount,
      excusedCount,
      absentCount,
      averageRate,
      remark: getBandLabel(averageRate),
    };
  });

  // Student standings across eligible courses
  const bandDistribution: Record<'Excellent' | 'Very good' | 'Satisfactory' | 'Low' | 'At risk', number> = {
    Excellent: 0,
    'Very good': 0,
    Satisfactory: 0,
    Low: 0,
    'At risk': 0,
  };

  const studentStandings = Array.from(studentMap.values()).map((stu) => {
    const relevantSessions = allSessions.filter(
      (s) =>
        s.status !== 'scheduled' &&
        (!s.programme ||
          s.programme.trim().toLowerCase() === stu.programme.trim().toLowerCase())
    );
    const denomSessions = relevantSessions.length > 0 ? relevantSessions : allSessions;

    let attended = 0;
    let present = 0;
    let late = 0;
    let excused = 0;
    let absent = 0;

    const courseBuckets = new Map<
      string,
      { courseCode: string; courseTitle: string; attended: number; total: number }
    >();

    for (const sess of denomSessions) {
      const bucket = courseBuckets.get(sess.courseId) || {
        courseCode: sess.courseCode,
        courseTitle: sess.courseTitle,
        attended: 0,
        total: 0,
      };
      const sessRecs = Object.values(store.records[sess.id] || {});
      const rec = sessRecs.find(
        (r) =>
          r.registrationNumber.trim().toLowerCase() === stu.studentKey ||
          r.studentUid === stu.studentKey
      );

      if (rec || sess.status === 'closed') {
        bucket.total++;
        if (rec && (rec.status === 'present' || rec.status === 'late' || rec.status === 'excused')) {
          attended++;
          bucket.attended++;
          if (rec.status === 'present') present++;
          else if (rec.status === 'late') late++;
          else if (rec.status === 'excused') excused++;
        } else {
          absent++;
        }
      }
      courseBuckets.set(sess.courseId, bucket);
    }

    const totalEvaluated = present + late + excused + absent;
    const percentage =
      totalEvaluated > 0 ? Math.round((attended / totalEvaluated) * 100) : 100;
    const bandLabel = getBandLabel(percentage);
    bandDistribution[bandLabel]++;

    return {
      studentKey: stu.studentKey,
      studentName: stu.studentName,
      registrationNumber: stu.registrationNumber,
      programme: stu.programme,
      attendedCount: attended,
      presentCount: present,
      lateCount: late,
      excusedCount: excused,
      absentCount: absent,
      totalSessions: totalEvaluated,
      percentage,
      bandLabel,
      examEligible: percentage >= threshold,
      coursesBreakdown: Array.from(courseBuckets.values()).map((b) => {
        const pct = b.total > 0 ? Math.round((b.attended / b.total) * 100) : 100;
        return {
          ...b,
          percentage: pct,
          bandLabel: getBandLabel(pct),
        };
      }),
    };
  });

  studentStandings.sort((a, b) => a.percentage - b.percentage);
  const atRiskStudents = studentStandings.filter((s) => s.percentage < 60);

  let escalatedCount = 0;
  for (const sess of allSessions) {
    escalatedCount += getSessionEscalations(sess.id).length;
  }

  res.json({
    examEligibilityThreshold: threshold,
    courseSummaries,
    studentStandings,
    atRiskStudents,
    bandDistribution,
    escalatedCount,
  });
});

app.get('/api/admin/audit-logs', requireAuth, (req: AuthedRequest, res) => {
  if (!isUserAdmin(req.authUser!)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  res.json(store.auditLogs.slice(0, 150));
});

// Explicit JSON 404 for unmatched API endpoints
app.use('/api', (req, res) => {
  res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
});

