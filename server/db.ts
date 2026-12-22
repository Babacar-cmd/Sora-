import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'sora-data')
  : path.resolve(process.cwd(), 'data');
export const DB_PATH = process.env.SORA_DB_PATH
  ? path.resolve(process.env.SORA_DB_PATH)
  : path.join(DEFAULT_DATA_DIR, 'sora.sqlite');

export const DATA_DIR = path.dirname(DB_PATH);
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

// Enable foreign keys and WAL mode for reliability
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS revoked_sessions (
      token_hash TEXT PRIMARY KEY,
      revoked_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS semesters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      academic_year TEXT NOT NULL DEFAULT '2026-2027',
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      semester_id INTEGER NOT NULL,
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT '',
      professor TEXT NOT NULL DEFAULT '',
      credits INTEGER NOT NULL DEFAULT 4,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ue_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      is_pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (ue_id) REFERENCES ues(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ue_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      doc_type TEXT NOT NULL DEFAULT 'lien',
      file_name TEXT NOT NULL DEFAULT '',
      stored_name TEXT NOT NULL DEFAULT '',
      mime_type TEXT NOT NULL DEFAULT '',
      file_size INTEGER NOT NULL DEFAULT 0,
      external_url TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (ue_id) REFERENCES ues(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS thesis_meta (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      student_name TEXT NOT NULL DEFAULT '',
      supervisor TEXT NOT NULL DEFAULT '',
      institution TEXT NOT NULL DEFAULT '',
      defense_date TEXT NOT NULL DEFAULT '',
      target_words INTEGER NOT NULL DEFAULT 15000,
      abstract TEXT NOT NULL DEFAULT '',
      keywords TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS thesis_chapters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      number TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'à_faire',
      target_words INTEGER NOT NULL DEFAULT 2500,
      content TEXT NOT NULL DEFAULT '',
      jury_notes TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS thesis_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phase TEXT NOT NULL DEFAULT 'Rédaction',
      title TEXT NOT NULL,
      due_date TEXT NOT NULL DEFAULT '',
      is_done INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS thesis_references (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      citation_key TEXT NOT NULL DEFAULT '',
      authors TEXT NOT NULL,
      year TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      venue TEXT NOT NULL DEFAULT '',
      url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_videos (
      video_id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      channel TEXT NOT NULL,
      category TEXT NOT NULL,
      duration TEXT NOT NULL DEFAULT '',
      thumbnail TEXT NOT NULL DEFAULT '',
      published_at TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      personal_note TEXT NOT NULL DEFAULT '',
      saved_at TEXT NOT NULL
    );
  `);

  const ueCols = db.prepare('PRAGMA table_info(ues)').all() as Array<{ name: string }>;
  if (!ueCols.some((c) => c.name === 'subject')) {
    db.exec("ALTER TABLE ues ADD COLUMN subject TEXT NOT NULL DEFAULT '';");
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export function timingSafeStringMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

const ephemeralSessionKey = crypto.randomBytes(32);

function getSessionSigningKey(): Buffer | null {
  const explicitSecret = (process.env.SORA_SESSION_SECRET ?? '').trim();
  if (explicitSecret.length > 0) {
    return crypto.createHash('sha256').update(`sora-session:${explicitSecret}`, 'utf8').digest();
  }
  const envPass = (process.env.SORA_ACCESS_PASSWORD ?? '').trim();
  if (envPass.length > 0) {
    return crypto.createHash('sha256').update(`sora-env:${envPass}`, 'utf8').digest();
  }
  const storedHash = getSetting('access_password_hash');
  if (storedHash) {
    return crypto.createHash('sha256').update(`sora-db:${storedHash}`, 'utf8').digest();
  }
  return ephemeralSessionKey;
}

function signSessionPayload(payload: string): string {
  const key = getSessionSigningKey();
  if (!key) return '';
  return crypto.createHmac('sha256', key).update(payload, 'utf8').digest('hex');
}

export function createSession(): string {
  const now = Date.now();
  const expiresAt = now + 1000 * 60 * 60 * 24; // 24 hours
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = `v1.${expiresAt}.${nonce}`;
  const sig = signSessionPayload(payload);
  const rawToken = `${payload}.${sig}`;
  const tokenHash = hashToken(rawToken);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  db.prepare('DELETE FROM revoked_sessions WHERE revoked_at < ?').run(now - 1000 * 60 * 60 * 48);
  db.prepare('INSERT INTO sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)').run(
    tokenHash,
    now,
    expiresAt
  );
  return rawToken;
}

export function verifySession(rawToken: string | undefined): boolean {
  if (!rawToken || rawToken.length < 32) return false;
  const tokenHash = hashToken(rawToken);
  const now = Date.now();

  const revoked = db
    .prepare('SELECT 1 FROM revoked_sessions WHERE token_hash = ?')
    .get(tokenHash);
  if (revoked) return false;

  const row = db
    .prepare('SELECT expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash) as { expires_at: number } | undefined;
  if (row) {
    if (row.expires_at < now) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      return false;
    }
    return true;
  }

  // On Vercel serverless, allow valid HMAC-signed tokens across cold starts / instances
  if (process.env.VERCEL) {
    const parts = rawToken.split('.');
    if (parts.length !== 4 || parts[0] !== 'v1') return false;
    const [, expStr, nonce, sig] = parts;
    if (!/^\d+$/.test(expStr) || !/^[0-9a-f]{32}$/.test(nonce) || !/^[0-9a-f]{64}$/.test(sig)) {
      return false;
    }
    const expiresAt = Number(expStr);
    if (!Number.isSafeInteger(expiresAt) || expiresAt < now) return false;
    const expected = signSessionPayload(`v1.${expStr}.${nonce}`);
    if (!expected || expected.length !== sig.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'));
    } catch {
      return false;
    }
  }

  return false;
}

export function revokeSession(rawToken: string | undefined): void {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  db.prepare(
    'INSERT OR REPLACE INTO revoked_sessions (token_hash, revoked_at) VALUES (?, ?)'
  ).run(tokenHash, Date.now());
}

export function getSetting(key: string): string | null {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string): void {
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, value, new Date().toISOString());
}

export function getPasswordSource(): 'env' | 'db' | 'none' {
  const envPass = (process.env.SORA_ACCESS_PASSWORD ?? '').trim();
  if (envPass.length > 0) return 'env';
  if (getSetting('access_password_hash')) return 'db';
  return 'none';
}

export function verifyAccessPassword(password: string): boolean {
  const envPass = (process.env.SORA_ACCESS_PASSWORD ?? '').trim();
  if (envPass.length > 0) {
    return timingSafeStringMatch(password, envPass);
  }
  const stored = getSetting('access_password_hash');
  if (!stored) return false;
  return verifyPasswordHash(password, stored);
}

export function isValidHttpUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function resolveSafeUploadPath(storedName: string): string | null {
  if (!storedName || storedName.includes('/') || storedName.includes('\\') || storedName.includes('..')) {
    return null;
  }
  const baseDir = path.resolve(UPLOAD_DIR);
  const target = path.resolve(baseDir, storedName);
  if (!target.startsWith(baseDir + path.sep)) {
    return null;
  }
  return target;
}
