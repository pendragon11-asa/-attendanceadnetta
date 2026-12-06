import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import mysql, { type Pool, type PoolConnection, type RowDataPacket } from 'mysql2/promise';

export interface StoredUser {
  uid: string;
  email: string;
  displayName: string;
  passwordHash: string;
  passwordSalt: string;
  emailVerified: boolean;
  verificationCodeHash?: string;
  verificationTokenHash?: string;
  verificationExpiresAt?: number;
  resetCodeHash?: string;
  resetExpiresAt?: number;
  role: 'student' | 'lecturer' | 'admin' | 'super_admin';
  requestedRole?: 'student' | 'lecturer' | 'admin';
  status: 'active' | 'pending_approval' | 'suspended';
  registrationNumber?: string;
  staffId?: string;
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

export interface StoredBiometricTemplate {
  uid: string;
  templateHash: string;
  vector: number[];
  consentVersion: string;
  enrolledAt: string;
  updatedAt: string;
}

export interface StoredOfficialStudent {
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

export interface StoredCourse {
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

export interface StoredSession {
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

export interface StoredAttendanceRecord {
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

export interface StoredAuditLog {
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

export interface StoredVenue {
  id: string;
  name: string;
  building: string;
  campusZone: string;
  wifiSsid: string;
  capacity: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoredWifiNetwork {
  id: string;
  ssid: string;
  locationName: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoredSettings {
  campusName: string;
  allowedSsids: string[];
  wifiNetworks: StoredWifiNetwork[];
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

export interface PresenceStore {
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

type SqlParam = string | number | null;
type DbEngine = 'mysql' | 'sqlite' | 'json';

interface SqliteStatementLike {
  all: (...params: SqlParam[]) => unknown[];
  run: (...params: SqlParam[]) => unknown;
}

interface SqliteDatabaseLike {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatementLike;
}

let activeEngine: DbEngine = 'sqlite';
let mysqlPool: Pool | null = null;
let sqliteDb: SqliteDatabaseLike | null = null;
let jsonStorePath: string | null = null;
let memoryJsonStore: PresenceStore | null = null;
let dbSessionSecret: string | null = null;
let writeChain: Promise<void> = Promise.resolve();

export function getDbSessionSecret(): string | null {
  return dbSessionSecret;
}

function getSafeDbName(): string {
  const raw = (process.env.DB_NAME || process.env.MYSQL_DATABASE || 'udsm_presence').trim();
  if (!/^[a-zA-Z0-9_]+$/.test(raw)) {
    throw new Error('Invalid DB_NAME configuration.');
  }
  return raw;
}

function getDbConfig() {
  return {
    host: (process.env.DB_HOST || process.env.MYSQL_HOST || '127.0.0.1').trim(),
    port: Number(process.env.DB_PORT || process.env.MYSQL_PORT || 3306),
    user: (process.env.DB_USER || process.env.MYSQL_USER || 'root').trim(),
    password: process.env.DB_PASSWORD ?? process.env.MYSQL_PASSWORD ?? '',
    database: getSafeDbName(),
  };
}

function resolveWritableDataDir(): string | null {
  const localDir = path.resolve(process.cwd(), 'data');
  try {
    fs.mkdirSync(localDir, { recursive: true });
    fs.accessSync(localDir, fs.constants.W_OK);
    return localDir;
  } catch {
    const tmpDir = path.join(os.tmpdir(), 'udsm-presence-data');
    try {
      fs.mkdirSync(tmpDir, { recursive: true });
      fs.accessSync(tmpDir, fs.constants.W_OK);
      return tmpDir;
    } catch {
      return null;
    }
  }
}

const MYSQL_SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    uid VARCHAR(64) NOT NULL PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    display_name VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    password_salt VARCHAR(255) NOT NULL,
    email_verified TINYINT(1) NOT NULL DEFAULT 0,
    verification_code_hash VARCHAR(255) NULL,
    verification_token_hash VARCHAR(255) NULL,
    verification_expires_at BIGINT NULL,
    reset_code_hash VARCHAR(255) NULL,
    reset_expires_at BIGINT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'student',
    requested_role VARCHAR(32) NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'active',
    registration_number VARCHAR(64) NULL,
    staff_id VARCHAR(64) NULL,
    programme VARCHAR(255) NULL,
    year_of_study VARCHAR(64) NULL,
    registrar_verified TINYINT(1) NOT NULL DEFAULT 0,
    consent_accepted TINYINT(1) NOT NULL DEFAULT 0,
    consent_version VARCHAR(64) NULL,
    consent_at VARCHAR(64) NULL,
    has_biometric_template TINYINT(1) NOT NULL DEFAULT 0,
    created_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS biometric_templates (
    uid VARCHAR(64) NOT NULL PRIMARY KEY,
    template_hash VARCHAR(255) NOT NULL,
    vector_json TEXT NOT NULL,
    consent_version VARCHAR(64) NOT NULL,
    enrolled_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL,
    CONSTRAINT fk_biometric_user FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS official_students (
    reg_number VARCHAR(64) NOT NULL PRIMARY KEY,
    full_name VARCHAR(255) NOT NULL,
    programme VARCHAR(255) NOT NULL,
    year_of_study VARCHAR(64) NOT NULL,
    email VARCHAR(255) NULL,
    academic_status VARCHAR(32) NOT NULL DEFAULT 'active',
    imported_by VARCHAR(255) NOT NULL,
    imported_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS venues (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    building VARCHAR(255) NOT NULL,
    campus_zone VARCHAR(255) NOT NULL,
    wifi_ssid VARCHAR(255) NOT NULL,
    capacity INT NOT NULL DEFAULT 60,
    created_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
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
    expected_students INT NULL,
    lecturer_uid VARCHAR(64) NOT NULL,
    lecturer_name VARCHAR(255) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'scheduled',
    visibility VARCHAR(32) NOT NULL DEFAULT 'campus',
    created_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL,
    CONSTRAINT fk_session_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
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
    liveness_passed TINYINT(1) NOT NULL DEFAULT 0,
    face_match_score DOUBLE NOT NULL DEFAULT 0,
    wifi_ssid VARCHAR(255) NULL,
    location_verified TINYINT(1) NOT NULL DEFAULT 0,
    distance_meters DOUBLE NULL,
    is_manual TINYINT(1) NOT NULL DEFAULT 0,
    manual_reason TEXT NULL,
    marked_by_uid VARCHAR(64) NULL,
    marked_by_name VARCHAR(255) NULL,
    checked_in_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL,
    PRIMARY KEY (session_id, student_uid),
    CONSTRAINT fk_record_session FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    actor_uid VARCHAR(64) NOT NULL,
    actor_email VARCHAR(255) NOT NULL,
    actor_role VARCHAR(64) NOT NULL,
    action VARCHAR(64) NOT NULL,
    target_id VARCHAR(128) NULL,
    details TEXT NOT NULL,
    old_value TEXT NULL,
    new_value TEXT NULL,
    created_at VARCHAR(64) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS system_settings (
    id INT NOT NULL PRIMARY KEY,
    campus_name VARCHAR(255) NOT NULL,
    allowed_ssids_json TEXT NOT NULL,
    coict_lat DOUBLE NOT NULL,
    coict_lng DOUBLE NOT NULL,
    max_radius_meters INT NOT NULL,
    default_late_lecture_min INT NOT NULL,
    default_late_tutorial_min INT NOT NULL,
    default_late_practical_min INT NOT NULL,
    exam_eligibility_threshold INT NOT NULL,
    updated_by VARCHAR(255) NOT NULL,
    updated_at VARCHAR(64) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS app_meta (
    meta_key VARCHAR(64) NOT NULL PRIMARY KEY,
    meta_value TEXT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const SQLITE_SCHEMA_STATEMENTS: string[] = [
  `PRAGMA foreign_keys = ON`,
  `CREATE TABLE IF NOT EXISTS users (
    uid TEXT NOT NULL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
    verification_code_hash TEXT NULL,
    verification_token_hash TEXT NULL,
    verification_expires_at INTEGER NULL,
    reset_code_hash TEXT NULL,
    reset_expires_at INTEGER NULL,
    role TEXT NOT NULL DEFAULT 'student',
    requested_role TEXT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    registration_number TEXT NULL,
    staff_id TEXT NULL,
    programme TEXT NULL,
    year_of_study TEXT NULL,
    registrar_verified INTEGER NOT NULL DEFAULT 0,
    consent_accepted INTEGER NOT NULL DEFAULT 0,
    consent_version TEXT NULL,
    consent_at TEXT NULL,
    has_biometric_template INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS biometric_templates (
    uid TEXT NOT NULL PRIMARY KEY,
    template_hash TEXT NOT NULL,
    vector_json TEXT NOT NULL,
    consent_version TEXT NOT NULL,
    enrolled_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS official_students (
    reg_number TEXT NOT NULL PRIMARY KEY,
    full_name TEXT NOT NULL,
    programme TEXT NOT NULL,
    year_of_study TEXT NOT NULL,
    email TEXT NULL,
    academic_status TEXT NOT NULL DEFAULT 'active',
    imported_by TEXT NOT NULL,
    imported_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS venues (
    id TEXT NOT NULL PRIMARY KEY,
    name TEXT NOT NULL,
    building TEXT NOT NULL,
    campus_zone TEXT NOT NULL,
    wifi_ssid TEXT NOT NULL,
    capacity INTEGER NOT NULL DEFAULT 60,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS courses (
    id TEXT NOT NULL PRIMARY KEY,
    code TEXT NOT NULL,
    title TEXT NOT NULL,
    department TEXT NOT NULL,
    programme TEXT NOT NULL,
    lecturer_uid TEXT NOT NULL,
    lecturer_name TEXT NOT NULL,
    semester TEXT NULL,
    visibility TEXT NOT NULL DEFAULT 'campus',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT NOT NULL PRIMARY KEY,
    course_id TEXT NOT NULL,
    course_code TEXT NOT NULL,
    course_title TEXT NOT NULL,
    programme TEXT NOT NULL,
    session_type TEXT NOT NULL,
    room TEXT NOT NULL,
    wifi_ssid TEXT NOT NULL,
    campus_zone TEXT NULL,
    date_str TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    late_threshold_minutes INTEGER NOT NULL DEFAULT 15,
    grace_period_minutes INTEGER NOT NULL DEFAULT 15,
    expected_students INTEGER NULL,
    lecturer_uid TEXT NOT NULL,
    lecturer_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'scheduled',
    visibility TEXT NOT NULL DEFAULT 'campus',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS attendance_records (
    session_id TEXT NOT NULL,
    student_uid TEXT NOT NULL,
    course_id TEXT NOT NULL,
    course_code TEXT NOT NULL,
    lecturer_uid TEXT NOT NULL,
    student_name TEXT NOT NULL,
    registration_number TEXT NOT NULL,
    status TEXT NOT NULL,
    method TEXT NOT NULL,
    liveness_passed INTEGER NOT NULL DEFAULT 0,
    face_match_score REAL NOT NULL DEFAULT 0,
    wifi_ssid TEXT NULL,
    location_verified INTEGER NOT NULL DEFAULT 0,
    distance_meters REAL NULL,
    is_manual INTEGER NOT NULL DEFAULT 0,
    manual_reason TEXT NULL,
    marked_by_uid TEXT NULL,
    marked_by_name TEXT NULL,
    checked_in_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (session_id, student_uid),
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT NOT NULL PRIMARY KEY,
    actor_uid TEXT NOT NULL,
    actor_email TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    target_id TEXT NULL,
    details TEXT NOT NULL,
    old_value TEXT NULL,
    new_value TEXT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS system_settings (
    id INTEGER NOT NULL PRIMARY KEY,
    campus_name TEXT NOT NULL,
    allowed_ssids_json TEXT NOT NULL,
    coict_lat REAL NOT NULL,
    coict_lng REAL NOT NULL,
    max_radius_meters INTEGER NOT NULL,
    default_late_lecture_min INTEGER NOT NULL,
    default_late_tutorial_min INTEGER NOT NULL,
    default_late_practical_min INTEGER NOT NULL,
    exam_eligibility_threshold INTEGER NOT NULL,
    updated_by TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS app_meta (
    meta_key TEXT NOT NULL PRIMARY KEY,
    meta_value TEXT NOT NULL
  )`,
];

async function connectMySql(): Promise<Pool | null> {
  const cfg = getDbConfig();
  let bootstrapConn: mysql.Connection | null = null;
  try {
    bootstrapConn = await mysql.createConnection({
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      password: cfg.password,
      connectTimeout: 2000,
    });
    await bootstrapConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${cfg.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await bootstrapConn.end();
    bootstrapConn = null;

    const pool = mysql.createPool({
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      password: cfg.password,
      database: cfg.database,
      waitForConnections: true,
      connectionLimit: 10,
      connectTimeout: 2000,
    });

    const conn = await pool.getConnection();
    try {
      for (const stmt of MYSQL_SCHEMA_STATEMENTS) {
        await conn.query(stmt);
      }
      const [tokenCol] = await conn.query<RowDataPacket[]>(
        `SHOW COLUMNS FROM users LIKE 'verification_token_hash'`
      );
      if (tokenCol.length === 0) {
        await conn.query(`ALTER TABLE users ADD COLUMN verification_token_hash VARCHAR(255) NULL`);
      }
      const [staffCol] = await conn.query<RowDataPacket[]>(
        `SHOW COLUMNS FROM users LIKE 'staff_id'`
      );
      if (staffCol.length === 0) {
        await conn.query(`ALTER TABLE users ADD COLUMN staff_id VARCHAR(64) NULL`);
      }
    } finally {
      conn.release();
    }

    return pool;
  } catch {
    if (bootstrapConn) {
      try {
        await bootstrapConn.end();
      } catch {
        // Ignore cleanup failure
      }
    }
    return null;
  }
}

async function connectSqlite(): Promise<SqliteDatabaseLike | null> {
  try {
    const dir = resolveWritableDataDir();
    if (!dir) return null;
    fs.mkdirSync(dir, { recursive: true });
    const dbPath = path.join(dir, 'udsm_presence.db');
    const sqliteModuleName = 'node:sqlite';
    const sqliteMod = (await import(/* @vite-ignore */ sqliteModuleName)) as {
      DatabaseSync: new (file: string) => SqliteDatabaseLike;
    };
    const db = new sqliteMod.DatabaseSync(dbPath);
    for (const stmt of SQLITE_SCHEMA_STATEMENTS) {
      db.exec(stmt);
    }
    const cols = db.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string }>;
    const colNames = new Set(cols.map((c) => c.name));
    if (!colNames.has('verification_token_hash')) {
      db.exec(`ALTER TABLE users ADD COLUMN verification_token_hash TEXT NULL`);
    }
    if (!colNames.has('staff_id')) {
      db.exec(`ALTER TABLE users ADD COLUMN staff_id TEXT NULL`);
    }
    return db;
  } catch {
    return null;
  }
}

async function loadOrCreateSessionSecret(): Promise<string> {
  const generated = crypto.randomBytes(32).toString('hex');
  try {
    if (activeEngine === 'mysql' && mysqlPool) {
      await mysqlPool.execute(
        `INSERT IGNORE INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
        ['session_secret', generated]
      );
      const [rows] = await mysqlPool.query<RowDataPacket[]>(
        `SELECT meta_value FROM app_meta WHERE meta_key = 'session_secret' LIMIT 1`
      );
      const val = rows[0]?.meta_value ? String(rows[0].meta_value).trim() : '';
      return val.length >= 32 ? val : generated;
    }
    if (activeEngine === 'sqlite' && sqliteDb) {
      sqliteDb
        .prepare(`INSERT OR IGNORE INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('session_secret', generated);
      const rows = sqliteDb
        .prepare(`SELECT meta_value FROM app_meta WHERE meta_key = 'session_secret' LIMIT 1`)
        .all() as Array<{ meta_value?: string }>;
      const val = rows[0]?.meta_value ? String(rows[0].meta_value).trim() : '';
      return val.length >= 32 ? val : generated;
    }
  } catch {
    // Fall back to generated secret if meta query fails
  }
  return generated;
}

async function queryAll(sql: string): Promise<Record<string, unknown>[]> {
  if (activeEngine === 'mysql' && mysqlPool) {
    const [rows] = await mysqlPool.query<RowDataPacket[]>(sql);
    return rows as Record<string, unknown>[];
  }
  if (!sqliteDb) return [];
  return sqliteDb.prepare(sql).all() as Record<string, unknown>[];
}

async function writeStoreInTransaction(store: PresenceStore): Promise<void> {
  const runOps = async (
    exec: (sql: string, params?: SqlParam[]) => Promise<void> | void
  ) => {
    // Delete child tables before parent tables to honor foreign keys
    await exec('DELETE FROM attendance_records');
    await exec('DELETE FROM sessions');
    await exec('DELETE FROM courses');
    await exec('DELETE FROM venues');
    await exec('DELETE FROM official_students');
    await exec('DELETE FROM biometric_templates');
    await exec('DELETE FROM users');
    await exec('DELETE FROM audit_logs');
    await exec('DELETE FROM system_settings');

    for (const u of Object.values(store.users)) {
      await exec(
        `INSERT INTO users (
          uid, email, display_name, password_hash, password_salt, email_verified,
          verification_code_hash, verification_token_hash, verification_expires_at,
          reset_code_hash, reset_expires_at,
          role, requested_role, status, registration_number, staff_id, programme, year_of_study,
          registrar_verified, consent_accepted, consent_version, consent_at,
          has_biometric_template, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          u.uid,
          u.email,
          u.displayName,
          u.passwordHash,
          u.passwordSalt,
          u.emailVerified ? 1 : 0,
          u.verificationCodeHash ?? null,
          u.verificationTokenHash ?? null,
          u.verificationExpiresAt ?? null,
          u.resetCodeHash ?? null,
          u.resetExpiresAt ?? null,
          u.role,
          u.requestedRole ?? null,
          u.status,
          u.registrationNumber ?? null,
          u.staffId ?? null,
          u.programme ?? null,
          u.yearOfStudy ?? null,
          u.registrarVerified ? 1 : 0,
          u.consentAccepted ? 1 : 0,
          u.consentVersion ?? null,
          u.consentAt ?? null,
          u.hasBiometricTemplate ? 1 : 0,
          u.createdAt,
          u.updatedAt,
        ]
      );
    }

    for (const t of Object.values(store.biometricTemplates)) {
      if (!store.users[t.uid]) continue;
      await exec(
        `INSERT INTO biometric_templates (
          uid, template_hash, vector_json, consent_version, enrolled_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          t.uid,
          t.templateHash,
          JSON.stringify(t.vector),
          t.consentVersion,
          t.enrolledAt,
          t.updatedAt,
        ]
      );
    }

    for (const s of Object.values(store.officialStudents)) {
      await exec(
        `INSERT INTO official_students (
          reg_number, full_name, programme, year_of_study, email,
          academic_status, imported_by, imported_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          s.regNumber,
          s.fullName,
          s.programme,
          s.yearOfStudy,
          s.email ?? null,
          s.academicStatus,
          s.importedBy,
          s.importedAt,
          s.updatedAt,
        ]
      );
    }

    for (const v of Object.values(store.venues)) {
      await exec(
        `INSERT INTO venues (
          id, name, building, campus_zone, wifi_ssid, capacity, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          v.id,
          v.name,
          v.building,
          v.campusZone,
          v.wifiSsid,
          Number(v.capacity || 60),
          v.createdAt,
          v.updatedAt,
        ]
      );
    }

    for (const c of Object.values(store.courses)) {
      await exec(
        `INSERT INTO courses (
          id, code, title, department, programme, lecturer_uid, lecturer_name,
          semester, visibility, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          c.id,
          c.code,
          c.title,
          c.department,
          c.programme,
          c.lecturerUid,
          c.lecturerName,
          c.semester ?? null,
          c.visibility || 'campus',
          c.createdAt,
          c.updatedAt,
        ]
      );
    }

    for (const sess of Object.values(store.sessions)) {
      if (!store.courses[sess.courseId]) continue;
      await exec(
        `INSERT INTO sessions (
          id, course_id, course_code, course_title, programme, session_type,
          room, wifi_ssid, campus_zone, date_str, start_time, end_time,
          late_threshold_minutes, grace_period_minutes, expected_students,
          lecturer_uid, lecturer_name, status, visibility, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          sess.id,
          sess.courseId,
          sess.courseCode,
          sess.courseTitle,
          sess.programme,
          sess.sessionType,
          sess.room,
          sess.wifiSsid,
          sess.campusZone ?? null,
          sess.dateStr,
          sess.startTime,
          sess.endTime,
          sess.lateThresholdMinutes,
          sess.gracePeriodMinutes,
          sess.expectedStudents ?? null,
          sess.lecturerUid,
          sess.lecturerName,
          sess.status,
          sess.visibility || 'campus',
          sess.createdAt,
          sess.updatedAt,
        ]
      );
    }

    for (const [sessionId, sessionRecords] of Object.entries(store.records)) {
      if (!store.sessions[sessionId]) continue;
      for (const rec of Object.values(sessionRecords)) {
        await exec(
          `INSERT INTO attendance_records (
            session_id, student_uid, course_id, course_code, lecturer_uid,
            student_name, registration_number, status, method, liveness_passed,
            face_match_score, wifi_ssid, location_verified, distance_meters,
            is_manual, manual_reason, marked_by_uid, marked_by_name,
            checked_in_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            rec.sessionId,
            rec.studentUid,
            rec.courseId,
            rec.courseCode,
            rec.lecturerUid,
            rec.studentName,
            rec.registrationNumber,
            rec.status,
            rec.method,
            rec.livenessPassed ? 1 : 0,
            rec.faceMatchScore,
            rec.wifiSsid ?? null,
            rec.locationVerified ? 1 : 0,
            rec.distanceMeters ?? null,
            rec.isManual ? 1 : 0,
            rec.manualReason ?? null,
            rec.markedByUid ?? null,
            rec.markedByName ?? null,
            rec.checkedInAt,
            rec.updatedAt,
          ]
        );
      }
    }

    for (const log of store.auditLogs.slice(0, 500)) {
      await exec(
        `INSERT INTO audit_logs (
          id, actor_uid, actor_email, actor_role, action, target_id,
          details, old_value, new_value, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          log.id,
          log.actorUid,
          log.actorEmail,
          log.actorRole,
          log.action,
          log.targetId ?? null,
          log.details,
          log.oldValue ?? null,
          log.newValue ?? null,
          log.createdAt,
        ]
      );
    }

    const st = store.settings;
    const serializedWifiPayload = JSON.stringify({
      ssids: st.wifiNetworks.map((w) => w.ssid),
      networks: st.wifiNetworks,
    });
    await exec(
      `INSERT INTO system_settings (
        id, campus_name, allowed_ssids_json, coict_lat, coict_lng,
        max_radius_meters, default_late_lecture_min, default_late_tutorial_min,
        default_late_practical_min, exam_eligibility_threshold, updated_by, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        1,
        st.campusName,
        serializedWifiPayload,
        st.coictLat,
        st.coictLng,
        st.maxRadiusMeters,
        st.defaultLateLectureMin,
        st.defaultLateTutorialMin,
        st.defaultLatePracticalMin,
        st.examEligibilityThreshold,
        st.updatedBy,
        st.updatedAt,
      ]
    );
  };

  if (activeEngine === 'mysql' && mysqlPool) {
    let conn: PoolConnection | null = null;
    try {
      conn = await mysqlPool.getConnection();
      await conn.beginTransaction();
      await runOps(async (sql, params = []) => {
        await conn!.execute(sql, params);
      });
      await conn.commit();
    } catch (err) {
      if (conn) {
        try {
          await conn.rollback();
        } catch {
          // Ignore rollback failure
        }
      }
      throw err;
    } finally {
      if (conn) conn.release();
    }
    return;
  }

  if (activeEngine === 'sqlite' && sqliteDb) {
    sqliteDb.exec('BEGIN');
    try {
      await runOps((sql, params = []) => {
        sqliteDb!.prepare(sql).run(...params);
      });
      sqliteDb.exec('COMMIT');
    } catch (err) {
      try {
        sqliteDb.exec('ROLLBACK');
      } catch {
        // Ignore rollback failure
      }
      throw err;
    }
    return;
  }

  memoryJsonStore = store;
  if (jsonStorePath) {
    try {
      fs.writeFileSync(jsonStorePath, JSON.stringify(store), 'utf8');
    } catch {
      // Keep in-memory store if filesystem is read-only
    }
  }
}

async function readStoreFromDb(defaultSettings: StoredSettings): Promise<PresenceStore | null> {
  if (activeEngine === 'json') {
    if (memoryJsonStore) return memoryJsonStore;
    if (jsonStorePath && fs.existsSync(jsonStorePath)) {
      try {
        return JSON.parse(fs.readFileSync(jsonStorePath, 'utf8')) as PresenceStore;
      } catch {
        return null;
      }
    }
    return null;
  }
  const [
    userRows,
    bioRows,
    studentRows,
    venueRows,
    courseRows,
    sessionRows,
    recordRows,
    auditRows,
    settingRows,
  ] = await Promise.all([
    queryAll('SELECT * FROM users'),
    queryAll('SELECT * FROM biometric_templates'),
    queryAll('SELECT * FROM official_students'),
    queryAll('SELECT * FROM venues'),
    queryAll('SELECT * FROM courses'),
    queryAll('SELECT * FROM sessions'),
    queryAll('SELECT * FROM attendance_records'),
    queryAll('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 500'),
    queryAll('SELECT * FROM system_settings WHERE id = 1'),
  ]);

  const hasAnyRows =
    userRows.length > 0 ||
    venueRows.length > 0 ||
    courseRows.length > 0 ||
    sessionRows.length > 0 ||
    studentRows.length > 0 ||
    settingRows.length > 0;

  if (!hasAnyRows) {
    return null;
  }

  const users: Record<string, StoredUser> = {};
  for (const r of userRows) {
    const uid = String(r.uid);
    users[uid] = {
      uid,
      email: String(r.email),
      displayName: String(r.display_name),
      passwordHash: String(r.password_hash),
      passwordSalt: String(r.password_salt),
      emailVerified: Boolean(Number(r.email_verified)),
      verificationCodeHash: r.verification_code_hash ? String(r.verification_code_hash) : undefined,
      verificationTokenHash: r.verification_token_hash ? String(r.verification_token_hash) : undefined,
      verificationExpiresAt:
        r.verification_expires_at !== null && r.verification_expires_at !== undefined
          ? Number(r.verification_expires_at)
          : undefined,
      resetCodeHash: r.reset_code_hash ? String(r.reset_code_hash) : undefined,
      resetExpiresAt:
        r.reset_expires_at !== null && r.reset_expires_at !== undefined
          ? Number(r.reset_expires_at)
          : undefined,
      role: String(r.role) as StoredUser['role'],
      requestedRole: r.requested_role
        ? (String(r.requested_role) as StoredUser['requestedRole'])
        : undefined,
      status: String(r.status) as StoredUser['status'],
      registrationNumber: r.registration_number ? String(r.registration_number) : undefined,
      staffId: r.staff_id ? String(r.staff_id) : undefined,
      programme: r.programme ? String(r.programme) : undefined,
      yearOfStudy: r.year_of_study ? String(r.year_of_study) : undefined,
      registrarVerified: Boolean(Number(r.registrar_verified)),
      consentAccepted: Boolean(Number(r.consent_accepted)),
      consentVersion: r.consent_version ? String(r.consent_version) : undefined,
      consentAt: r.consent_at ? String(r.consent_at) : undefined,
      hasBiometricTemplate: Boolean(Number(r.has_biometric_template)),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  const biometricTemplates: Record<string, StoredBiometricTemplate> = {};
  for (const r of bioRows) {
    const uid = String(r.uid);
    biometricTemplates[uid] = {
      uid,
      templateHash: String(r.template_hash),
      vector: JSON.parse(String(r.vector_json || '[]')) as number[],
      consentVersion: String(r.consent_version),
      enrolledAt: String(r.enrolled_at),
      updatedAt: String(r.updated_at),
    };
  }

  const officialStudents: Record<string, StoredOfficialStudent> = {};
  for (const r of studentRows) {
    const regNumber = String(r.reg_number);
    officialStudents[regNumber] = {
      regNumber,
      fullName: String(r.full_name),
      programme: String(r.programme),
      yearOfStudy: String(r.year_of_study),
      email: r.email ? String(r.email) : undefined,
      academicStatus: String(r.academic_status) as StoredOfficialStudent['academicStatus'],
      importedBy: String(r.imported_by),
      importedAt: String(r.imported_at),
      updatedAt: String(r.updated_at),
    };
  }

  const venues: Record<string, StoredVenue> = {};
  for (const r of venueRows) {
    const id = String(r.id);
    venues[id] = {
      id,
      name: String(r.name),
      building: String(r.building),
      campusZone: String(r.campus_zone),
      wifiSsid: String(r.wifi_ssid),
      capacity: Number(r.capacity),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  const courses: Record<string, StoredCourse> = {};
  for (const r of courseRows) {
    const id = String(r.id);
    courses[id] = {
      id,
      code: String(r.code),
      title: String(r.title),
      department: String(r.department),
      programme: String(r.programme),
      lecturerUid: String(r.lecturer_uid),
      lecturerName: String(r.lecturer_name),
      semester: r.semester ? String(r.semester) : undefined,
      visibility: 'campus',
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  const sessions: Record<string, StoredSession> = {};
  for (const r of sessionRows) {
    const id = String(r.id);
    sessions[id] = {
      id,
      courseId: String(r.course_id),
      courseCode: String(r.course_code),
      courseTitle: String(r.course_title),
      programme: String(r.programme),
      sessionType: String(r.session_type) as StoredSession['sessionType'],
      room: String(r.room),
      wifiSsid: String(r.wifi_ssid),
      campusZone: r.campus_zone ? String(r.campus_zone) : undefined,
      dateStr: String(r.date_str),
      startTime: String(r.start_time),
      endTime: String(r.end_time),
      lateThresholdMinutes: Number(r.late_threshold_minutes),
      gracePeriodMinutes: Number(r.grace_period_minutes),
      expectedStudents:
        r.expected_students !== null && r.expected_students !== undefined
          ? Number(r.expected_students)
          : undefined,
      lecturerUid: String(r.lecturer_uid),
      lecturerName: String(r.lecturer_name),
      status: String(r.status) as StoredSession['status'],
      visibility: 'campus',
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  const records: Record<string, Record<string, StoredAttendanceRecord>> = {};
  for (const r of recordRows) {
    const sessionId = String(r.session_id);
    const studentUid = String(r.student_uid);
    records[sessionId] = records[sessionId] || {};
    records[sessionId][studentUid] = {
      sessionId,
      courseId: String(r.course_id),
      courseCode: String(r.course_code),
      lecturerUid: String(r.lecturer_uid),
      studentUid,
      studentName: String(r.student_name),
      registrationNumber: String(r.registration_number),
      status: String(r.status) as StoredAttendanceRecord['status'],
      method: String(r.method) as StoredAttendanceRecord['method'],
      livenessPassed: Boolean(Number(r.liveness_passed)),
      faceMatchScore: Number(r.face_match_score),
      wifiSsid: r.wifi_ssid ? String(r.wifi_ssid) : undefined,
      locationVerified: Boolean(Number(r.location_verified)),
      distanceMeters:
        r.distance_meters !== null && r.distance_meters !== undefined
          ? Number(r.distance_meters)
          : undefined,
      isManual: Boolean(Number(r.is_manual)),
      manualReason: r.manual_reason ? String(r.manual_reason) : undefined,
      markedByUid: r.marked_by_uid ? String(r.marked_by_uid) : undefined,
      markedByName: r.marked_by_name ? String(r.marked_by_name) : undefined,
      checkedInAt: String(r.checked_in_at),
      updatedAt: String(r.updated_at),
    };
  }

  const auditLogs: StoredAuditLog[] = auditRows.map((r) => ({
    id: String(r.id),
    actorUid: String(r.actor_uid),
    actorEmail: String(r.actor_email),
    actorRole: String(r.actor_role),
    action: String(r.action) as StoredAuditLog['action'],
    targetId: r.target_id ? String(r.target_id) : undefined,
    details: String(r.details),
    oldValue: r.old_value ? String(r.old_value) : undefined,
    newValue: r.new_value ? String(r.new_value) : undefined,
    createdAt: String(r.created_at),
  }));

  const sRow = settingRows[0];
  let settings: StoredSettings = defaultSettings;
  if (sRow) {
    const fallbackLat = Number(sRow.coict_lat);
    const fallbackLng = Number(sRow.coict_lng);
    const fallbackRadius = Number(sRow.max_radius_meters);
    const campusLabel = String(sRow.campus_name);
    const updatedAt = String(sRow.updated_at);
    const rawWifi = JSON.parse(String(sRow.allowed_ssids_json || '[]')) as
      | string[]
      | { ssids?: string[]; networks?: StoredWifiNetwork[] };

    let wifiNetworks: StoredWifiNetwork[] = [];
    if (Array.isArray(rawWifi)) {
      wifiNetworks = rawWifi
        .map((s) => String(s).trim())
        .filter(Boolean)
        .map((ssid) => ({
          id: ssid.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          ssid,
          locationName: campusLabel,
          latitude: fallbackLat,
          longitude: fallbackLng,
          radiusMeters: fallbackRadius,
          createdAt: updatedAt,
          updatedAt,
        }));
    } else if (rawWifi && Array.isArray(rawWifi.networks)) {
      wifiNetworks = rawWifi.networks.map((w) => ({
        id: String(w.id || String(w.ssid).toLowerCase().replace(/[^a-z0-9]+/g, '-')),
        ssid: String(w.ssid).trim(),
        locationName: String(w.locationName || campusLabel).trim(),
        latitude: Number(w.latitude ?? fallbackLat),
        longitude: Number(w.longitude ?? fallbackLng),
        radiusMeters: Math.max(10, Number(w.radiusMeters ?? fallbackRadius)),
        createdAt: String(w.createdAt || updatedAt),
        updatedAt: String(w.updatedAt || updatedAt),
      }));
    }

    settings = {
      campusName: campusLabel,
      allowedSsids: wifiNetworks.map((w) => w.ssid),
      wifiNetworks,
      coictLat: fallbackLat,
      coictLng: fallbackLng,
      maxRadiusMeters: fallbackRadius,
      defaultLateLectureMin: Number(sRow.default_late_lecture_min),
      defaultLateTutorialMin: Number(sRow.default_late_tutorial_min),
      defaultLatePracticalMin: Number(sRow.default_late_practical_min),
      examEligibilityThreshold: Number(sRow.exam_eligibility_threshold),
      updatedBy: String(sRow.updated_by),
      updatedAt,
    };
  }

  return {
    users,
    biometricTemplates,
    officialStudents,
    venues,
    courses,
    sessions,
    records,
    auditLogs,
    settings,
  };
}

export async function initializeDatabase(
  createInitialStore: () => PresenceStore,
  legacyJsonPath?: string
): Promise<PresenceStore> {
  const pool = await connectMySql();
  if (pool) {
    mysqlPool = pool;
    activeEngine = 'mysql';
  } else {
    const sqlite = await connectSqlite();
    if (sqlite) {
      sqliteDb = sqlite;
      activeEngine = 'sqlite';
    } else {
      activeEngine = 'json';
      const writableDir = resolveWritableDataDir();
      jsonStorePath = writableDir ? path.join(writableDir, 'presence_store.json') : null;
    }
  }

  dbSessionSecret = await loadOrCreateSessionSecret();

  const initial = createInitialStore();
  const existing = await readStoreFromDb(initial.settings);
  if (existing) {
    return existing;
  }

  let seedStore = initial;
  if (legacyJsonPath && fs.existsSync(legacyJsonPath)) {
    try {
      const raw = fs.readFileSync(legacyJsonPath, 'utf8');
      const parsed = JSON.parse(raw) as PresenceStore;
      seedStore = {
        ...initial,
        ...parsed,
        venues: parsed.venues || {},
        courses: parsed.courses || {},
        sessions: parsed.sessions || {},
        officialStudents: parsed.officialStudents || {},
        settings: parsed.settings || initial.settings,
      };
    } catch {
      seedStore = initial;
    }
  }

  await writeStoreInTransaction(seedStore);
  return seedStore;
}

export function persistStoreToDatabase(store: PresenceStore): Promise<void> {
  writeChain = writeChain.then(async () => {
    try {
      await writeStoreInTransaction(store);
    } catch (err) {
      console.error('Database persistence error:', err instanceof Error ? err.message : err);
    }
  });
  return writeChain;
}
