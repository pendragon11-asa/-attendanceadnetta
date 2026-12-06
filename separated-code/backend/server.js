import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import express from 'express';
import mysql from 'mysql2/promise';
import nodemailer from 'nodemailer';

const PORT = Number(process.env.PORT || 3000);
const SUPER_ADMIN_EMAIL = 'anuarisaidi11@gmail.com';
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'data');

const DB_NAME = /^[a-zA-Z0-9_]+$/.test(
  (process.env.DB_NAME || process.env.MYSQL_DATABASE || 'udsm_presence').trim()
)
  ? (process.env.DB_NAME || process.env.MYSQL_DATABASE || 'udsm_presence').trim()
  : 'udsm_presence';

const DB_CONFIG = {
  host: (process.env.DB_HOST || process.env.MYSQL_HOST || '127.0.0.1').trim(),
  port: Number(process.env.DB_PORT || process.env.MYSQL_PORT || 3306),
  user: (process.env.DB_USER || process.env.MYSQL_USER || 'root').trim(),
  password: process.env.DB_PASSWORD ?? process.env.MYSQL_PASSWORD ?? '',
  database: DB_NAME,
};

let mysqlPool = null;
let sqliteDb = null;
let writeChain = Promise.resolve();

const nowIso = () => new Date().toISOString();
const store = {
  users: {},
  biometricTemplates: {},
  officialStudents: {},
  venues: {},
  courses: {},
  sessions: {},
  records: {},
};

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    uid VARCHAR(64) NOT NULL PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    display_name VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    password_salt VARCHAR(255) NOT NULL,
    email_verified TINYINT(1) NOT NULL DEFAULT 0,
    verification_code_hash VARCHAR(255) NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'student',
    status VARCHAR(32) NOT NULL DEFAULT 'active',
    registration_number VARCHAR(64) NULL,
    consent_accepted TINYINT(1) NOT NULL DEFAULT 0,
    has_biometric_template TINYINT(1) NOT NULL DEFAULT 0,
    created_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS biometric_templates (
    uid VARCHAR(64) NOT NULL PRIMARY KEY,
    template_hash VARCHAR(255) NOT NULL,
    vector_json TEXT NOT NULL,
    consent_version VARCHAR(64) NOT NULL,
    enrolled_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL,
    FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS official_students (
    reg_number VARCHAR(64) NOT NULL PRIMARY KEY,
    full_name VARCHAR(255) NOT NULL,
    programme VARCHAR(255) NOT NULL,
    year_of_study VARCHAR(64) NOT NULL,
    academic_status VARCHAR(32) NOT NULL DEFAULT 'active',
    imported_by VARCHAR(255) NOT NULL,
    imported_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS venues (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    building VARCHAR(255) NOT NULL,
    campus_zone VARCHAR(255) NOT NULL,
    wifi_ssid VARCHAR(255) NOT NULL,
    capacity INT NOT NULL DEFAULT 60,
    created_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS courses (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    code VARCHAR(64) NOT NULL,
    title VARCHAR(255) NOT NULL,
    department VARCHAR(255) NOT NULL,
    programme VARCHAR(255) NOT NULL,
    lecturer_uid VARCHAR(64) NOT NULL,
    lecturer_name VARCHAR(255) NOT NULL,
    semester VARCHAR(128) NULL,
    visibility VARCHAR(32) NOT NULL DEFAULT 'campus',
    created_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    course_id VARCHAR(64) NOT NULL,
    course_code VARCHAR(64) NOT NULL,
    course_title VARCHAR(255) NOT NULL,
    programme VARCHAR(255) NOT NULL,
    session_type VARCHAR(32) NOT NULL,
    room VARCHAR(255) NOT NULL,
    wifi_ssid VARCHAR(255) NOT NULL,
    campus_zone VARCHAR(255) NULL,
    date_str VARCHAR(32) NOT NULL,
    start_time VARCHAR(32) NOT NULL,
    end_time VARCHAR(32) NOT NULL,
    late_threshold_minutes INT NOT NULL DEFAULT 15,
    grace_period_minutes INT NOT NULL DEFAULT 15,
    lecturer_uid VARCHAR(64) NOT NULL,
    lecturer_name VARCHAR(255) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'scheduled',
    visibility VARCHAR(32) NOT NULL DEFAULT 'campus',
    created_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS attendance_records (
    session_id VARCHAR(64) NOT NULL,
    student_uid VARCHAR(64) NOT NULL,
    course_id VARCHAR(64) NOT NULL,
    course_code VARCHAR(64) NOT NULL,
    lecturer_uid VARCHAR(64) NOT NULL,
    student_name VARCHAR(255) NOT NULL,
    registration_number VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL,
    method VARCHAR(32) NOT NULL,
    wifi_ssid VARCHAR(255) NULL,
    checked_in_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL,
    PRIMARY KEY (session_id, student_uid),
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
  )`,
];

async function queryAll(sql) {
  if (mysqlPool) {
    const [rows] = await mysqlPool.query(sql);
    return rows;
  }
  return sqliteDb.prepare(sql).all();
}

async function syncRelationalTables() {
  const runOps = async (exec) => {
    await exec('DELETE FROM attendance_records');
    await exec('DELETE FROM sessions');
    await exec('DELETE FROM courses');
    await exec('DELETE FROM venues');
    await exec('DELETE FROM official_students');
    await exec('DELETE FROM biometric_templates');
    await exec('DELETE FROM users');

    const ts = nowIso();
    for (const u of Object.values(store.users)) {
      await exec(
        `INSERT INTO users (uid, email, display_name, password_hash, password_salt, email_verified, verification_code_hash, role, status, registration_number, consent_accepted, has_biometric_template, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          u.uid,
          u.email,
          u.displayName,
          u.passwordHash,
          u.passwordSalt,
          u.emailVerified ? 1 : 0,
          u.verificationHash || null,
          u.role,
          u.status,
          u.registrationNumber || null,
          u.consentAccepted ? 1 : 0,
          store.biometricTemplates[u.uid] ? 1 : 0,
          u.createdAt || ts,
          u.updatedAt || ts,
        ]
      );
    }

    for (const [uid, t] of Object.entries(store.biometricTemplates)) {
      if (!store.users[uid]) continue;
      await exec(
        `INSERT INTO biometric_templates (uid, template_hash, vector_json, consent_version, enrolled_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          uid,
          t.templateHash || crypto.createHash('sha256').update(JSON.stringify(t.vector || [])).digest('hex'),
          JSON.stringify(t.vector || []),
          t.consentVersion || 'v1.0',
          t.enrolledAt || ts,
          t.updatedAt || ts,
        ]
      );
    }

    for (const s of Object.values(store.officialStudents)) {
      await exec(
        `INSERT INTO official_students (reg_number, full_name, programme, year_of_study, academic_status, imported_by, imported_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          s.regNumber,
          s.fullName,
          s.programme || 'BSc in Computer Science',
          s.yearOfStudy || 'Year 1',
          s.academicStatus || 'active',
          s.importedBy || 'admin',
          s.importedAt || ts,
          s.updatedAt || ts,
        ]
      );
    }

    for (const v of Object.values(store.venues)) {
      await exec(
        `INSERT INTO venues (id, name, building, campus_zone, wifi_ssid, capacity, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          v.id,
          v.name,
          v.building || 'CoICT',
          v.campusZone || 'CoICT Kijitonyama',
          v.wifiSsid || 'UDSM-CoICT-5GHz',
          Number(v.capacity || 60),
          v.createdAt || ts,
          v.updatedAt || ts,
        ]
      );
    }

    for (const c of Object.values(store.courses)) {
      await exec(
        `INSERT INTO courses (id, code, title, department, programme, lecturer_uid, lecturer_name, semester, visibility, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          c.id,
          c.code,
          c.title,
          c.department || 'Computer Science & Engineering',
          c.programme || 'BSc in Computer Science',
          c.lecturerUid || '',
          c.lecturerName || 'Staff',
          c.semester || null,
          c.visibility || 'campus',
          c.createdAt || ts,
          c.updatedAt || ts,
        ]
      );
    }

    for (const sess of Object.values(store.sessions)) {
      if (!sess.courseId || !store.courses[sess.courseId]) continue;
      await exec(
        `INSERT INTO sessions (id, course_id, course_code, course_title, programme, session_type, room, wifi_ssid, campus_zone, date_str, start_time, end_time, late_threshold_minutes, grace_period_minutes, lecturer_uid, lecturer_name, status, visibility, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          sess.id,
          sess.courseId,
          sess.courseCode,
          sess.courseTitle,
          sess.programme || 'BSc in Computer Science',
          sess.sessionType || 'lecture',
          sess.room,
          sess.wifiSsid || 'UDSM-CoICT-5GHz',
          sess.campusZone || 'CoICT Kijitonyama',
          sess.dateStr,
          sess.startTime,
          sess.endTime,
          Number(sess.lateThresholdMinutes || 15),
          Number(sess.gracePeriodMinutes || 15),
          sess.lecturerUid || '',
          sess.lecturerName || 'Staff',
          sess.status || 'open',
          sess.visibility || 'campus',
          sess.createdAt || ts,
          sess.updatedAt || ts,
        ]
      );
    }

    for (const [sid, recs] of Object.entries(store.records)) {
      if (!store.sessions[sid]) continue;
      for (const r of Object.values(recs)) {
        await exec(
          `INSERT INTO attendance_records (session_id, student_uid, course_id, course_code, lecturer_uid, student_name, registration_number, status, method, wifi_ssid, checked_in_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            sid,
            r.studentUid,
            r.courseId || store.sessions[sid].courseId,
            r.courseCode || store.sessions[sid].courseCode,
            r.lecturerUid || '',
            r.studentName,
            r.registrationNumber || 'N/A',
            r.status || 'present',
            r.method || 'face_wifi',
            r.wifiSsid || 'UDSM-CoICT-5GHz',
            r.checkedInAt || ts,
            r.updatedAt || ts,
          ]
        );
      }
    }
  };

  if (mysqlPool) {
    const conn = await mysqlPool.getConnection();
    try {
      await conn.beginTransaction();
      await runOps((sql, params = []) => conn.execute(sql, params));
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
    return;
  }

  sqliteDb.exec('BEGIN');
  try {
    await runOps((sql, params = []) => sqliteDb.prepare(sql).run(...params));
    sqliteDb.exec('COMMIT');
  } catch (err) {
    sqliteDb.exec('ROLLBACK');
    throw err;
  }
}

async function initDatabase() {
  try {
    const conn = await mysql.createConnection({
      host: DB_CONFIG.host,
      port: DB_CONFIG.port,
      user: DB_CONFIG.user,
      password: DB_CONFIG.password,
      connectTimeout: 2000,
    });
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_CONFIG.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await conn.end();
    mysqlPool = mysql.createPool({ ...DB_CONFIG, waitForConnections: true, connectionLimit: 5 });
    for (const stmt of SCHEMA_STATEMENTS) {
      await mysqlPool.query(stmt);
    }
  } catch {
    mysqlPool = null;
    fs.mkdirSync(DATA_DIR, { recursive: true });
    sqliteDb = new DatabaseSync(path.join(DATA_DIR, 'udsm_presence.db'));
    sqliteDb.exec('PRAGMA foreign_keys = ON');
    for (const stmt of SCHEMA_STATEMENTS) {
      sqliteDb.exec(stmt);
    }
  }

  const [uRows, bRows, oRows, vRows, cRows, sRows, rRows] = await Promise.all([
    queryAll('SELECT * FROM users'),
    queryAll('SELECT * FROM biometric_templates'),
    queryAll('SELECT * FROM official_students'),
    queryAll('SELECT * FROM venues'),
    queryAll('SELECT * FROM courses'),
    queryAll('SELECT * FROM sessions'),
    queryAll('SELECT * FROM attendance_records'),
  ]);

  if (uRows.length + vRows.length + cRows.length + sRows.length > 0) {
    store.users = {};
    for (const r of uRows) {
      store.users[r.uid] = {
        uid: r.uid,
        email: r.email,
        displayName: r.display_name,
        passwordHash: r.password_hash,
        passwordSalt: r.password_salt,
        emailVerified: Boolean(Number(r.email_verified)),
        verificationHash: r.verification_code_hash || undefined,
        role: r.role,
        status: r.status,
        registrationNumber: r.registration_number || '',
        consentAccepted: Boolean(Number(r.consent_accepted)),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    }
    store.biometricTemplates = {};
    for (const r of bRows) {
      store.biometricTemplates[r.uid] = {
        templateHash: r.template_hash,
        vector: JSON.parse(r.vector_json || '[]'),
        consentVersion: r.consent_version,
        enrolledAt: r.enrolled_at,
        updatedAt: r.updated_at,
      };
    }
    store.officialStudents = {};
    for (const r of oRows) {
      store.officialStudents[r.reg_number] = {
        regNumber: r.reg_number,
        fullName: r.full_name,
        programme: r.programme,
        yearOfStudy: r.year_of_study,
        academicStatus: r.academic_status,
        importedBy: r.imported_by,
        importedAt: r.imported_at,
        updatedAt: r.updated_at,
      };
    }
    store.venues = {};
    for (const r of vRows) {
      store.venues[r.id] = {
        id: r.id,
        name: r.name,
        building: r.building,
        campusZone: r.campus_zone,
        wifiSsid: r.wifi_ssid,
        capacity: Number(r.capacity),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    }
    store.courses = {};
    for (const r of cRows) {
      store.courses[r.id] = {
        id: r.id,
        code: r.code,
        title: r.title,
        department: r.department,
        programme: r.programme,
        lecturerUid: r.lecturer_uid,
        lecturerName: r.lecturer_name,
        semester: r.semester,
        visibility: r.visibility,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    }
    store.sessions = {};
    for (const r of sRows) {
      store.sessions[r.id] = {
        id: r.id,
        courseId: r.course_id,
        courseCode: r.course_code,
        courseTitle: r.course_title,
        programme: r.programme,
        sessionType: r.session_type,
        room: r.room,
        wifiSsid: r.wifi_ssid,
        campusZone: r.campus_zone,
        dateStr: r.date_str,
        startTime: r.start_time,
        endTime: r.end_time,
        lateThresholdMinutes: Number(r.late_threshold_minutes),
        gracePeriodMinutes: Number(r.grace_period_minutes),
        lecturerUid: r.lecturer_uid,
        lecturerName: r.lecturer_name,
        status: r.status,
        visibility: r.visibility,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    }
    store.records = {};
    for (const r of rRows) {
      store.records[r.session_id] = store.records[r.session_id] || {};
      store.records[r.session_id][r.student_uid] = {
        sessionId: r.session_id,
        studentUid: r.student_uid,
        courseId: r.course_id,
        courseCode: r.course_code,
        lecturerUid: r.lecturer_uid,
        studentName: r.student_name,
        registrationNumber: r.registration_number,
        status: r.status,
        method: r.method,
        wifiSsid: r.wifi_ssid,
        checkedInAt: r.checked_in_at,
        updatedAt: r.updated_at,
      };
    }
  } else {
    await saveStore();
  }
}

function saveStore() {
  writeChain = writeChain.then(() => syncRelationalTables());
  return writeChain;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return {
    salt,
    hash: crypto.scryptSync(password, salt, 64).toString('hex'),
  };
}

function verifyPassword(password, expectedHash, salt) {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function signToken(uid) {
  const payload = Buffer.from(
    JSON.stringify({ uid, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  return decoded.exp > Date.now() ? decoded.uid : null;
}

function requireAuth(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const uid = verifyToken(token);
  if (!uid || !store.users[uid]) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  req.authUser = store.users[uid];
  return next();
}

function isAdmin(user) {
  return (
    user.email === SUPER_ADMIN_EMAIL ||
    user.role === 'admin' ||
    user.role === 'super_admin'
  );
}

async function sendEmailCode(to, subject, text) {
  try {
    const hasSmtp = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
    const transporter = hasSmtp
      ? nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT || 587),
          secure: Number(process.env.SMTP_PORT || 587) === 465,
          auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        })
      : await (async () => {
          const test = await nodemailer.createTestAccount();
          return nodemailer.createTransport({
            host: test.smtp.host,
            port: test.smtp.port,
            secure: test.smtp.secure,
            auth: { user: test.user, pass: test.pass },
          });
        })();
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@udsm-presence.local',
      to,
      subject,
      text,
    });
    return nodemailer.getTestMessageUrl(info) || null;
  } catch {
    return null;
  }
}

export const app = express();
app.use(express.json({ limit: '2mb' }));

app.use('/html', express.static(path.join(ROOT_DIR, 'html')));
app.use('/css', express.static(path.join(ROOT_DIR, 'css')));
app.use('/javascript', express.static(path.join(ROOT_DIR, 'javascript')));
app.use('/assets', express.static(path.join(ROOT_DIR, 'assets')));
app.get('/', (_req, res) => res.redirect('/html/index.html'));

app.post('/api/auth/signup', async (req, res) => {
  const { email, password, fullName, role, registrationNumber, consentAccepted } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !password || password.length < 6 || !fullName) {
    return res.status(400).json({ error: 'Valid name, email, and 6+ character password are required.' });
  }
  const existing = Object.values(store.users).find((u) => u.email === cleanEmail);
  if (existing) {
    return res.status(409).json({ error: 'Account already exists.' });
  }
  const uid = `usr_${crypto.randomBytes(8).toString('hex')}`;
  const { hash, salt } = hashPassword(password);
  const code = String(crypto.randomInt(100000, 999999));
  store.users[uid] = {
    uid,
    email: cleanEmail,
    displayName: String(fullName).trim(),
    passwordHash: hash,
    passwordSalt: salt,
    role: role === 'lecturer' || role === 'admin' ? role : 'student',
    status: role === 'lecturer' || role === 'admin' ? 'pending_approval' : 'active',
    registrationNumber: registrationNumber || '',
    consentAccepted: Boolean(consentAccepted),
    emailVerified: false,
    verificationHash: crypto.createHash('sha256').update(code).digest('hex'),
  };
  await saveStore();
  const previewUrl = await sendEmailCode(
    cleanEmail,
    'UDSM Presence — Verify Email',
    `Your verification code is ${code}.`
  );
  return res.status(201).json({ requiresVerification: true, email: cleanEmail, previewUrl });
});

app.post('/api/auth/verify-email', async (req, res) => {
  const { email, code } = req.body || {};
  const user = Object.values(store.users).find(
    (u) => u.email === String(email || '').trim().toLowerCase()
  );
  const codeHash = crypto.createHash('sha256').update(String(code || '').trim()).digest('hex');
  if (!user || user.verificationHash !== codeHash) {
    return res.status(400).json({ error: 'Invalid verification code.' });
  }
  user.emailVerified = true;
  delete user.verificationHash;
  await saveStore();
  return res.json({ token: signToken(user.uid), user });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const user = Object.values(store.users).find((u) => u.email === cleanEmail);
  if (!user || !verifyPassword(String(password || ''), user.passwordHash, user.passwordSalt)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (!user.emailVerified) {
    return res
      .status(403)
      .json({ requiresVerification: true, email: user.email, error: 'Email verification required.' });
  }
  return res.json({ token: signToken(user.uid), user });
});

app.get('/api/sessions', requireAuth, (_req, res) => {
  res.json(Object.values(store.sessions));
});

app.post('/api/sessions', requireAuth, async (req, res) => {
  if (!isAdmin(req.authUser)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  const id = `sess_${crypto.randomBytes(5).toString('hex')}`;
  store.sessions[id] = { id, courseId: 'cs-301', ...req.body };
  await saveStore();
  return res.status(201).json(store.sessions[id]);
});

app.get('/api/sessions/:id/records', requireAuth, (req, res) => {
  res.json(Object.values(store.records[req.params.id] || {}));
});

app.post('/api/biometrics/enroll', requireAuth, async (req, res) => {
  if (req.authUser.role !== 'student') {
    return res.status(403).json({ error: 'Face registration is restricted to student accounts.' });
  }
  store.biometricTemplates[req.authUser.uid] = {
    vector: req.body.vector,
    enrolledAt: new Date().toISOString(),
  };
  await saveStore();
  return res.json({ ok: true });
});

app.post('/api/sessions/:id/checkin', requireAuth, async (req, res) => {
  if (req.authUser.role !== 'student') {
    return res.status(403).json({ error: 'Biometric check-in is restricted to student accounts.' });
  }
  if (!store.biometricTemplates[req.authUser.uid]) {
    return res.status(400).json({ error: 'Enroll your facial template first.' });
  }
  const sid = req.params.id;
  store.records[sid] = store.records[sid] || {};
  store.records[sid][req.authUser.uid] = {
    sessionId: sid,
    studentUid: req.authUser.uid,
    studentName: req.authUser.displayName,
    registrationNumber: req.authUser.registrationNumber || 'N/A',
    status: 'present',
    method: 'face_wifi',
    wifiSsid: req.body.wifiSsid || 'UDSM-CoICT-5GHz',
  };
  await saveStore();
  return res.status(201).json(store.records[sid][req.authUser.uid]);
});

app.post('/api/official-students/bulk', requireAuth, async (req, res) => {
  if (!isAdmin(req.authUser)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  const list = Array.isArray(req.body?.students) ? req.body.students : [];
  for (const stu of list) {
    if (stu.regNumber && stu.fullName) {
      store.officialStudents[stu.regNumber] = stu;
    }
  }
  await saveStore();
  return res.json({ count: list.length });
});

app.post('/api/venues', requireAuth, async (req, res) => {
  if (!isAdmin(req.authUser)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  const id = `ven_${crypto.randomBytes(4).toString('hex')}`;
  store.venues[id] = { id, ...req.body };
  await saveStore();
  return res.status(201).json(store.venues[id]);
});

initDatabase().then(() => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Separated UDSM Presence server running on http://0.0.0.0:${PORT}`);
  });
});
