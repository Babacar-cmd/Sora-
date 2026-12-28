import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  UPLOAD_DIR,
  createSession,
  db,
  getPasswordSource,
  getSetting,
  hashPassword,
  initSchema,
  isValidHttpUrl,
  resolveSafeUploadPath,
  revokeSession,
  setSetting,
  verifyAccessPassword,
  verifyPasswordHash,
  verifySession,
} from './db.ts';
import { seedIfEmpty } from './seed.ts';
import { extractYouTubeId, fetchMotivationVideos } from './videos.ts';

initSchema();
seedIfEmpty();

export const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '16mb' }));

// Simple in-memory rate limit for login attempts
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 12) return false;
  entry.count += 1;
  return true;
}

function getBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  return authHeader.slice(7).trim();
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!verifySession(token)) {
    res.status(401).json({ error: 'Session expirée ou non authentifiée.' });
    return;
  }
  next();
}

function parseId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

// ---------- AUTH ROUTES ----------

app.get('/api/auth/status', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const source = getPasswordSource();
  const token = getBearerToken(req);
  const authenticated = verifySession(token);
  res.json({
    authenticated,
    mode: source === 'none' ? 'setup' : 'login',
    passwordSource: source,
  });
});

app.post('/api/auth/setup', (req: Request, res: Response) => {
  if (getPasswordSource() !== 'none') {
    res.status(409).json({ error: 'Un mot de passe d’accès est déjà configuré.' });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirm = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  if (password.length < 6) {
    res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
    return;
  }
  if (password.length > 128) {
    res.status(400).json({ error: 'Le mot de passe ne doit pas dépasser 128 caractères.' });
    return;
  }
  if (password !== confirm) {
    res.status(400).json({ error: 'Les mots de passe ne correspondent pas.' });
    return;
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    const existing = getSetting('access_password_hash');
    if (existing || (process.env.SORA_ACCESS_PASSWORD ?? '').trim().length > 0) {
      db.exec('ROLLBACK;');
      res.status(409).json({ error: 'Un mot de passe d’accès est déjà configuré.' });
      return;
    }
    setSetting('access_password_hash', hashPassword(password));
    db.exec('COMMIT;');
  } catch {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: 'Impossible d’enregistrer le mot de passe.' });
    return;
  }

  const token = createSession();
  res.status(201).json({ token, authenticated: true });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const clientIp = req.ip || 'unknown';
  if (!checkLoginRateLimit(clientIp)) {
    res.status(429).json({ error: 'Trop de tentatives. Veuillez réessayer dans quelques minutes.' });
    return;
  }
  if (getPasswordSource() === 'none') {
    res.status(400).json({ error: 'Aucun mot de passe n’est encore configuré.' });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password || !verifyAccessPassword(password)) {
    res.status(401).json({ error: 'Mot de passe incorrect.' });
    return;
  }
  loginAttempts.delete(clientIp);
  const token = createSession();
  res.json({ token, authenticated: true });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  revokeSession(getBearerToken(req));
  res.json({ ok: true });
});

app.post('/api/auth/change-password', requireAuth, (req: Request, res: Response) => {
  if (getPasswordSource() === 'env') {
    res.status(409).json({
      error: 'Le mot de passe est défini par la variable serveur SORA_ACCESS_PASSWORD.',
    });
    return;
  }
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const stored = getSetting('access_password_hash');
  if (!stored || !verifyPasswordHash(currentPassword, stored)) {
    res.status(401).json({ error: 'Mot de passe actuel incorrect.' });
    return;
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    res.status(400).json({ error: 'Le nouveau mot de passe doit contenir entre 6 et 128 caractères.' });
    return;
  }
  setSetting('access_password_hash', hashPassword(newPassword));
  res.json({ ok: true });
});

// ---------- PROTECTED API ----------

app.get('/api/overview', requireAuth, (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const semesters = db
    .prepare(
      `SELECT s.*,
        (SELECT COUNT(*) FROM ues u WHERE u.semester_id = s.id) AS ue_count,
        (SELECT COUNT(*) FROM notes n JOIN ues u ON n.ue_id = u.id WHERE u.semester_id = s.id) AS note_count,
        (SELECT COUNT(*) FROM documents d JOIN ues u ON d.ue_id = u.id WHERE u.semester_id = s.id) AS doc_count
       FROM semesters s ORDER BY s.sort_order ASC, s.id ASC`
    )
    .all();

  const ues = db
    .prepare(
      `SELECT u.*,
        (SELECT COUNT(*) FROM notes n WHERE n.ue_id = u.id) AS note_count,
        (SELECT COUNT(*) FROM documents d WHERE d.ue_id = u.id) AS doc_count
       FROM ues u ORDER BY u.sort_order ASC, u.id ASC`
    )
    .all();

  const recentNotes = db
    .prepare(
      `SELECT n.id, n.ue_id, n.title, n.content, n.is_pinned, n.created_at, n.updated_at,
        u.code AS ue_code, u.title AS ue_title, u.semester_id, s.code AS semester_code
       FROM notes n
       JOIN ues u ON n.ue_id = u.id
       JOIN semesters s ON u.semester_id = s.id
       ORDER BY n.is_pinned DESC, n.updated_at DESC
       LIMIT 12`
    )
    .all();

  const thesisMeta = db.prepare('SELECT * FROM thesis_meta WHERE id = 1').get();
  const chapters = db
    .prepare('SELECT id, number, title, status, target_words, content FROM thesis_chapters ORDER BY sort_order ASC, id ASC')
    .all() as Array<{ content: string; status: string }>;

  const totalThesisWords = chapters.reduce(
    (sum, ch) => sum + (ch.content.trim() ? ch.content.trim().split(/\s+/).length : 0),
    0
  );

  const counts = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM semesters) AS semesters,
        (SELECT COUNT(*) FROM ues) AS ues,
        (SELECT COUNT(*) FROM notes) AS notes,
        (SELECT COUNT(*) FROM documents) AS documents,
        (SELECT COUNT(*) FROM saved_videos) AS savedVideos`
    )
    .get();

  res.json({
    semesters,
    ues,
    recentNotes,
    counts,
    thesis: {
      meta: thesisMeta,
      chapterCount: chapters.length,
      doneCount: chapters.filter((c) => c.status === 'terminé').length,
      totalWords: totalThesisWords,
    },
  });
});

// Semesters CRUD
app.post('/api/semesters', requireAuth, (req: Request, res: Response) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().slice(0, 20) : '';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
  const academicYear =
    typeof req.body?.academic_year === 'string' ? req.body.academic_year.trim().slice(0, 30) : '2026-2027';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 400) : '';

  if (!code || !title) {
    res.status(400).json({ error: 'Le code et l’intitulé du semestre sont requis.' });
    return;
  }
  const maxOrderRow = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM semesters').get() as { m: number };
  const result = db
    .prepare(
      `INSERT INTO semesters (code, title, academic_year, description, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(code, title, academicYear, description, maxOrderRow.m + 1, new Date().toISOString());

  const created = db.prepare('SELECT * FROM semesters WHERE id = ?').get(Number(result.lastInsertRowid));
  setSetting('semesters_seeded', '1');
  res.status(201).json(created);
});

app.put('/api/semesters/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: 'Identifiant invalide.' });
    return;
  }
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().slice(0, 20) : '';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
  const academicYear =
    typeof req.body?.academic_year === 'string' ? req.body.academic_year.trim().slice(0, 30) : '2026-2027';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 400) : '';

  if (!code || !title) {
    res.status(400).json({ error: 'Le code et l’intitulé du semestre sont requis.' });
    return;
  }
  db.prepare(
    'UPDATE semesters SET code = ?, title = ?, academic_year = ?, description = ? WHERE id = ?'
  ).run(code, title, academicYear, description, id);
  const updated = db.prepare('SELECT * FROM semesters WHERE id = ?').get(id);
  if (!updated) {
    res.status(404).json({ error: 'Semestre introuvable.' });
    return;
  }
  res.json(updated);
});

app.delete('/api/semesters', requireAuth, (_req: Request, res: Response) => {
  const docs = db
    .prepare("SELECT stored_name FROM documents WHERE stored_name != ''")
    .all() as Array<{ stored_name: string }>;
  for (const d of docs) {
    const safePath = resolveSafeUploadPath(d.stored_name);
    if (safePath && fs.existsSync(safePath)) {
      try {
        fs.unlinkSync(safePath);
      } catch {
        // Ignore missing or busy file
      }
    }
  }
  db.exec('DELETE FROM semesters;');
  setSetting('semesters_seeded', '1');
  res.json({ ok: true });
});

app.delete('/api/semesters/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: 'Identifiant invalide.' });
    return;
  }
  // Remove stored upload files belonging to this semester before cascade delete
  const docs = db
    .prepare(
      `SELECT d.stored_name FROM documents d
       JOIN ues u ON d.ue_id = u.id
       WHERE u.semester_id = ? AND d.stored_name != ''`
    )
    .all(id) as Array<{ stored_name: string }>;
  for (const d of docs) {
    const safePath = resolveSafeUploadPath(d.stored_name);
    if (safePath && fs.existsSync(safePath)) {
      try {
        fs.unlinkSync(safePath);
      } catch {
        // Ignore missing or busy file
      }
    }
  }
  db.prepare('DELETE FROM semesters WHERE id = ?').run(id);
  setSetting('semesters_seeded', '1');
  res.json({ ok: true });
});

// UEs CRUD
app.post('/api/ues', requireAuth, (req: Request, res: Response) => {
  const semesterId = Number(req.body?.semester_id);
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().slice(0, 24) : '';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 120) : '';
  const professor = typeof req.body?.professor === 'string' ? req.body.professor.trim().slice(0, 120) : '';
  const credits = Number.isFinite(Number(req.body?.credits)) ? Math.max(0, Math.min(30, Number(req.body.credits))) : 4;
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 500) : '';

  if (!Number.isSafeInteger(semesterId) || semesterId <= 0 || !code || !title) {
    res.status(400).json({ error: 'Semestre, code et intitulé de l’UE requis.' });
    return;
  }
  let semExists = db.prepare('SELECT id FROM semesters WHERE id = ?').get(semesterId);
  if (!semExists && process.env.VERCEL && req.body?.semester && typeof req.body.semester === 'object') {
    const snap = req.body.semester as Record<string, unknown>;
    const snapCode = typeof snap.code === 'string' ? snap.code.trim().slice(0, 20) : '';
    const snapTitle = typeof snap.title === 'string' ? snap.title.trim().slice(0, 140) : '';
    const snapYear =
      typeof snap.academic_year === 'string' && snap.academic_year.trim()
        ? snap.academic_year.trim().slice(0, 30)
        : '2026-2027';
    const snapDesc = typeof snap.description === 'string' ? snap.description.trim().slice(0, 400) : '';
    if (snapCode && snapTitle) {
      db.prepare(
        `INSERT OR IGNORE INTO semesters (id, code, title, academic_year, description, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(semesterId, snapCode, snapTitle, snapYear, snapDesc, semesterId, new Date().toISOString());
      setSetting('semesters_seeded', '1');
      semExists = db.prepare('SELECT id FROM semesters WHERE id = ?').get(semesterId);
    }
  }
  if (!semExists) {
    res.status(404).json({ error: 'Semestre introuvable.' });
    return;
  }
  const maxOrderRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM ues WHERE semester_id = ?')
    .get(semesterId) as { m: number };

  const result = db
    .prepare(
      `INSERT INTO ues (semester_id, code, title, subject, professor, credits, description, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(semesterId, code, title, subject, professor, credits, description, maxOrderRow.m + 1, new Date().toISOString());

  res.status(201).json(db.prepare('SELECT * FROM ues WHERE id = ?').get(Number(result.lastInsertRowid)));
});

app.put('/api/ues/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: 'Identifiant invalide.' });
    return;
  }
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().slice(0, 24) : '';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 120) : '';
  const professor = typeof req.body?.professor === 'string' ? req.body.professor.trim().slice(0, 120) : '';
  const credits = Number.isFinite(Number(req.body?.credits)) ? Math.max(0, Math.min(30, Number(req.body.credits))) : 4;
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 500) : '';

  if (!code || !title) {
    res.status(400).json({ error: 'Code et intitulé de l’UE requis.' });
    return;
  }
  db.prepare(
    'UPDATE ues SET code = ?, title = ?, subject = ?, professor = ?, credits = ?, description = ? WHERE id = ?'
  ).run(code, title, subject, professor, credits, description, id);
  const updated = db.prepare('SELECT * FROM ues WHERE id = ?').get(id);
  if (!updated) {
    res.status(404).json({ error: 'UE introuvable.' });
    return;
  }
  res.json(updated);
});

app.delete('/api/ues/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: 'Identifiant invalide.' });
    return;
  }
  const docs = db
    .prepare("SELECT stored_name FROM documents WHERE ue_id = ? AND stored_name != ''")
    .all(id) as Array<{ stored_name: string }>;
  for (const d of docs) {
    const safePath = resolveSafeUploadPath(d.stored_name);
    if (safePath && fs.existsSync(safePath)) fs.unlinkSync(safePath);
  }
  db.prepare('DELETE FROM ues WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Notes CRUD & Search
app.get('/api/notes', requireAuth, (req: Request, res: Response) => {
  const ueIdParam = typeof req.query.ue_id === 'string' ? parseId(req.query.ue_id) : null;
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  let sql = `SELECT n.*, u.code AS ue_code, u.title AS ue_title, u.semester_id, s.code AS semester_code
             FROM notes n
             JOIN ues u ON n.ue_id = u.id
             JOIN semesters s ON u.semester_id = s.id`;
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (ueIdParam) {
    conditions.push('n.ue_id = ?');
    params.push(ueIdParam);
  }
  if (q) {
    conditions.push('(n.title LIKE ? OR n.content LIKE ? OR u.title LIKE ? OR u.code LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (conditions.length > 0) {
    sql += ` WHERE ${conditions.join(' AND ')}`;
  }
  sql += ' ORDER BY n.is_pinned DESC, n.updated_at DESC';

  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

app.post('/api/notes', requireAuth, (req: Request, res: Response) => {
  const ueId = Number(req.body?.ue_id);
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 180) : '';
  const content = typeof req.body?.content === 'string' ? req.body.content.slice(0, 200000) : '';
  const isPinned = req.body?.is_pinned ? 1 : 0;

  if (!Number.isSafeInteger(ueId) || ueId <= 0 || !title) {
    res.status(400).json({ error: 'UE et titre de la note requis.' });
    return;
  }
  const ueExists = db.prepare('SELECT id FROM ues WHERE id = ?').get(ueId);
  if (!ueExists) {
    res.status(404).json({ error: 'UE introuvable.' });
    return;
  }
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO notes (ue_id, title, content, is_pinned, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(ueId, title, content, isPinned, now, now);

  const created = db
    .prepare(
      `SELECT n.*, u.code AS ue_code, u.title AS ue_title, u.semester_id, s.code AS semester_code
       FROM notes n
       JOIN ues u ON n.ue_id = u.id
       JOIN semesters s ON u.semester_id = s.id
       WHERE n.id = ?`
    )
    .get(Number(result.lastInsertRowid));
  res.status(201).json(created);
});

app.put('/api/notes/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: 'Identifiant invalide.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM notes WHERE id = ?').get(id) as
    | { title: string; content: string; is_pinned: number; ue_id: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Note introuvable.' });
    return;
  }

  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 180) : existing.title;
  const content = typeof req.body?.content === 'string' ? req.body.content.slice(0, 200000) : existing.content;
  const isPinned =
    typeof req.body?.is_pinned === 'boolean'
      ? req.body.is_pinned
        ? 1
        : 0
      : typeof req.body?.is_pinned === 'number'
        ? req.body.is_pinned
          ? 1
          : 0
        : existing.is_pinned;
  const ueId =
    Number.isSafeInteger(Number(req.body?.ue_id)) && Number(req.body?.ue_id) > 0
      ? Number(req.body.ue_id)
      : existing.ue_id;

  if (!title) {
    res.status(400).json({ error: 'Le titre ne peut pas être vide.' });
    return;
  }

  db.prepare(
    'UPDATE notes SET ue_id = ?, title = ?, content = ?, is_pinned = ?, updated_at = ? WHERE id = ?'
  ).run(ueId, title, content, isPinned, new Date().toISOString(), id);

  const updated = db
    .prepare(
      `SELECT n.*, u.code AS ue_code, u.title AS ue_title, u.semester_id, s.code AS semester_code
       FROM notes n
       JOIN ues u ON n.ue_id = u.id
       JOIN semesters s ON u.semester_id = s.id
       WHERE n.id = ?`
    )
    .get(id);
  res.json(updated);
});

app.delete('/api/notes/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: 'Identifiant invalide.' });
    return;
  }
  db.prepare('DELETE FROM notes WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Documents CRUD + Secure file upload/download
const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.zip',
]);

app.get('/api/documents', requireAuth, (req: Request, res: Response) => {
  const ueIdParam = typeof req.query.ue_id === 'string' ? parseId(req.query.ue_id) : null;
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  let sql = `SELECT d.id, d.ue_id, d.title, d.doc_type, d.file_name, d.mime_type, d.file_size,
                    d.external_url, d.description, d.created_at,
                    CASE WHEN d.stored_name != '' THEN 1 ELSE 0 END AS has_file,
                    u.code AS ue_code, u.title AS ue_title, u.semester_id, s.code AS semester_code
             FROM documents d
             JOIN ues u ON d.ue_id = u.id
             JOIN semesters s ON u.semester_id = s.id`;
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (ueIdParam) {
    conditions.push('d.ue_id = ?');
    params.push(ueIdParam);
  }
  if (q) {
    conditions.push('(d.title LIKE ? OR d.description LIKE ? OR d.file_name LIKE ? OR u.title LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (conditions.length > 0) {
    sql += ` WHERE ${conditions.join(' AND ')}`;
  }
  sql += ' ORDER BY d.created_at DESC';

  res.json(db.prepare(sql).all(...params));
});

app.post('/api/documents', requireAuth, (req: Request, res: Response) => {
  const ueId = Number(req.body?.ue_id);
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 180) : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 600) : '';
  const externalUrl = typeof req.body?.external_url === 'string' ? req.body.external_url.trim().slice(0, 500) : '';
  const fileNameRaw = typeof req.body?.file_name === 'string' ? req.body.file_name.trim() : '';
  const mimeType = typeof req.body?.mime_type === 'string' ? req.body.mime_type.trim().slice(0, 120) : '';
  const fileDataBase64 = typeof req.body?.file_data === 'string' ? req.body.file_data : '';

  if (!Number.isSafeInteger(ueId) || ueId <= 0 || !title) {
    res.status(400).json({ error: 'UE et titre du document requis.' });
    return;
  }
  const ueExists = db.prepare('SELECT id FROM ues WHERE id = ?').get(ueId);
  if (!ueExists) {
    res.status(404).json({ error: 'UE introuvable.' });
    return;
  }

  let storedName = '';
  let cleanFileName = '';
  let fileSize = 0;
  let docType = 'lien';
  let safeUrl = '';

  if (fileDataBase64 && fileNameRaw) {
    cleanFileName = path.basename(fileNameRaw).replace(/[^\w.\- ()éèêàâùûôîçÉÈÊÀÂÙÛÔÎÇ]/g, '_').slice(0, 160);
    const ext = path.extname(cleanFileName).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      res.status(400).json({ error: `Type de fichier non autorisé (${ext || 'inconnu'}).` });
      return;
    }
    const base64Body = fileDataBase64.includes(',') ? fileDataBase64.split(',').pop() ?? '' : fileDataBase64;
    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'Le fichier doit peser entre 1 octet et 10 Mo.' });
      return;
    }
    storedName = `${crypto.randomUUID()}${ext}`;
    const destPath = resolveSafeUploadPath(storedName);
    if (!destPath) {
      res.status(400).json({ error: 'Nom de fichier invalide.' });
      return;
    }
    fs.writeFileSync(destPath, buffer);
    fileSize = buffer.length;
    if (ext === '.pdf') docType = 'pdf';
    else if (['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) docType = 'image';
    else if (['.ppt', '.pptx'].includes(ext)) docType = 'pptx';
    else if (['.doc', '.docx'].includes(ext)) docType = 'docx';
    else if (['.txt', '.md', '.csv', '.json'].includes(ext)) docType = 'texte';
    else docType = 'fichier';
  } else {
    if (!isValidHttpUrl(externalUrl)) {
      res.status(400).json({ error: 'Veuillez importer un fichier ou saisir une URL http(s) valide.' });
      return;
    }
    safeUrl = externalUrl;
    docType = 'lien';
  }

  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO documents (ue_id, title, doc_type, file_name, stored_name, mime_type, file_size, external_url, description, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(ueId, title, docType, cleanFileName, storedName, mimeType, fileSize, safeUrl, description, now);

  const created = db
    .prepare(
      `SELECT d.id, d.ue_id, d.title, d.doc_type, d.file_name, d.mime_type, d.file_size,
              d.external_url, d.description, d.created_at,
              CASE WHEN d.stored_name != '' THEN 1 ELSE 0 END AS has_file,
              u.code AS ue_code, u.title AS ue_title, u.semester_id, s.code AS semester_code
       FROM documents d
       JOIN ues u ON d.ue_id = u.id
       JOIN semesters s ON u.semester_id = s.id
       WHERE d.id = ?`
    )
    .get(Number(result.lastInsertRowid));
  res.status(201).json(created);
});

const EXT_MIME_MAP: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

app.get('/api/documents/:id/download', requireAuth, (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: 'Identifiant invalide.' });
    return;
  }
  const doc = db
    .prepare('SELECT file_name, stored_name, mime_type FROM documents WHERE id = ?')
    .get(id) as { file_name: string; stored_name: string; mime_type: string } | undefined;

  if (!doc || !doc.stored_name) {
    res.status(404).json({ error: 'Fichier introuvable.' });
    return;
  }
  const safePath = resolveSafeUploadPath(doc.stored_name);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Fichier absent du stockage.' });
    return;
  }
  const ext = path.extname(doc.stored_name).toLowerCase();
  const inline = req.query.inline === '1';
  const safeMime =
    doc.mime_type && doc.mime_type !== 'application/octet-stream'
      ? doc.mime_type
      : EXT_MIME_MAP[ext] || 'application/octet-stream';
  const baseMime = safeMime.split(';')[0].trim();
  const isSafeInline =
    baseMime === 'application/pdf' ||
    baseMime.startsWith('image/') ||
    baseMime === 'text/plain' ||
    baseMime === 'text/markdown' ||
    baseMime === 'text/csv';

  const safeDownloadName = (doc.file_name || 'document').replace(/["\r\n]/g, '_');
  res.setHeader('Content-Type', safeMime);
  res.setHeader(
    'Content-Disposition',
    `${inline && isSafeInline ? 'inline' : 'attachment'}; filename="${safeDownloadName}"`
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(safePath);
});

app.delete('/api/documents/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: 'Identifiant invalide.' });
    return;
  }
  const doc = db.prepare('SELECT stored_name FROM documents WHERE id = ?').get(id) as
    | { stored_name: string }
    | undefined;
  if (doc?.stored_name) {
    const safePath = resolveSafeUploadPath(doc.stored_name);
    if (safePath && fs.existsSync(safePath)) fs.unlinkSync(safePath);
  }
  db.prepare('DELETE FROM documents WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ---------- SOUTENANCE (THESIS) ROUTES ----------

app.get('/api/thesis', requireAuth, (_req: Request, res: Response) => {
  const meta = db.prepare('SELECT * FROM thesis_meta WHERE id = 1').get();
  const chapters = db
    .prepare('SELECT * FROM thesis_chapters ORDER BY sort_order ASC, id ASC')
    .all();
  const tasks = db
    .prepare('SELECT * FROM thesis_tasks ORDER BY is_done ASC, phase ASC, id ASC')
    .all();
  const references = db
    .prepare('SELECT * FROM thesis_references ORDER BY year DESC, authors ASC')
    .all();

  res.json({ meta, chapters, tasks, references });
});

app.put('/api/thesis/meta', requireAuth, (req: Request, res: Response) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 260) : '';
  if (!title) {
    res.status(400).json({ error: 'Le titre du mémoire est requis.' });
    return;
  }
  const subtitle = typeof req.body?.subtitle === 'string' ? req.body.subtitle.trim().slice(0, 320) : '';
  const studentName = typeof req.body?.student_name === 'string' ? req.body.student_name.trim().slice(0, 120) : '';
  const supervisor = typeof req.body?.supervisor === 'string' ? req.body.supervisor.trim().slice(0, 120) : '';
  const institution = typeof req.body?.institution === 'string' ? req.body.institution.trim().slice(0, 160) : '';
  const defenseDate = typeof req.body?.defense_date === 'string' ? req.body.defense_date.trim().slice(0, 20) : '';
  const targetWords = Number.isFinite(Number(req.body?.target_words))
    ? Math.max(500, Math.min(200000, Number(req.body.target_words)))
    : 12000;
  const abstract = typeof req.body?.abstract === 'string' ? req.body.abstract.trim().slice(0, 5000) : '';
  const keywords = typeof req.body?.keywords === 'string' ? req.body.keywords.trim().slice(0, 400) : '';

  db.prepare(
    `UPDATE thesis_meta SET
      title = ?, subtitle = ?, student_name = ?, supervisor = ?, institution = ?,
      defense_date = ?, target_words = ?, abstract = ?, keywords = ?, updated_at = ?
     WHERE id = 1`
  ).run(
    title,
    subtitle,
    studentName,
    supervisor,
    institution,
    defenseDate,
    targetWords,
    abstract,
    keywords,
    new Date().toISOString()
  );

  res.json(db.prepare('SELECT * FROM thesis_meta WHERE id = 1').get());
});

const VALID_CHAPTER_STATUSES = new Set(['à_faire', 'en_cours', 'révision', 'terminé']);

app.post('/api/thesis/chapters', requireAuth, (req: Request, res: Response) => {
  const number = typeof req.body?.number === 'string' ? req.body.number.trim().slice(0, 12) : '05';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 200) : '';
  const status =
    typeof req.body?.status === 'string' && VALID_CHAPTER_STATUSES.has(req.body.status)
      ? req.body.status
      : 'à_faire';
  const targetWords = Number.isFinite(Number(req.body?.target_words))
    ? Math.max(100, Math.min(50000, Number(req.body.target_words)))
    : 2000;
  const content = typeof req.body?.content === 'string' ? req.body.content.slice(0, 300000) : '';
  const juryNotes = typeof req.body?.jury_notes === 'string' ? req.body.jury_notes.slice(0, 10000) : '';

  if (!title) {
    res.status(400).json({ error: 'L’intitulé du chapitre est requis.' });
    return;
  }
  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM thesis_chapters').get() as {
    m: number;
  };
  const result = db
    .prepare(
      `INSERT INTO thesis_chapters (number, title, status, target_words, content, jury_notes, sort_order, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(number, title, status, targetWords, content, juryNotes, maxOrder.m + 1, new Date().toISOString());
  res.status(201).json(db.prepare('SELECT * FROM thesis_chapters WHERE id = ?').get(Number(result.lastInsertRowid)));
});

app.put('/api/thesis/chapters/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: 'Identifiant invalide.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM thesis_chapters WHERE id = ?').get(id) as
    | {
        number: string;
        title: string;
        status: string;
        target_words: number;
        content: string;
        jury_notes: string;
        sort_order: number;
      }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Chapitre introuvable.' });
    return;
  }

  const number = typeof req.body?.number === 'string' ? req.body.number.trim().slice(0, 12) : existing.number;
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 200) : existing.title;
  const status =
    typeof req.body?.status === 'string' && VALID_CHAPTER_STATUSES.has(req.body.status)
      ? req.body.status
      : existing.status;
  const targetWords = Number.isFinite(Number(req.body?.target_words))
    ? Math.max(100, Math.min(50000, Number(req.body.target_words)))
    : existing.target_words;
  const content = typeof req.body?.content === 'string' ? req.body.content.slice(0, 300000) : existing.content;
  const juryNotes =
    typeof req.body?.jury_notes === 'string' ? req.body.jury_notes.slice(0, 10000) : existing.jury_notes;
  const sortOrder = Number.isFinite(Number(req.body?.sort_order)) ? Number(req.body.sort_order) : existing.sort_order;

  db.prepare(
    `UPDATE thesis_chapters SET
      number = ?, title = ?, status = ?, target_words = ?, content = ?, jury_notes = ?, sort_order = ?, updated_at = ?
     WHERE id = ?`
  ).run(number, title, status, targetWords, content, juryNotes, sortOrder, new Date().toISOString(), id);
  res.json(db.prepare('SELECT * FROM thesis_chapters WHERE id = ?').get(id));
});

app.delete('/api/thesis/chapters/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: 'Identifiant invalide.' });
    return;
  }
  db.prepare('DELETE FROM thesis_chapters WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.post('/api/thesis/tasks', requireAuth, (req: Request, res: Response) => {
  const phase = typeof req.body?.phase === 'string' ? req.body.phase.trim().slice(0, 40) : 'Rédaction';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 220) : '';
  const dueDate = typeof req.body?.due_date === 'string' ? req.body.due_date.trim().slice(0, 20) : '';
  if (!title) {
    res.status(400).json({ error: 'L’intitulé de la tâche est requis.' });
    return;
  }
  const result = db
    .prepare('INSERT INTO thesis_tasks (phase, title, due_date, is_done, created_at) VALUES (?, ?, ?, 0, ?)')
    .run(phase, title, dueDate, new Date().toISOString());
  res.status(201).json(db.prepare('SELECT * FROM thesis_tasks WHERE id = ?').get(Number(result.lastInsertRowid)));
});

app.put('/api/thesis/tasks/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: 'Identifiant invalide.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM thesis_tasks WHERE id = ?').get(id) as
    | { is_done: number; title: string; phase: string; due_date: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Tâche introuvable.' });
    return;
  }
  const isDone =
    typeof req.body?.is_done === 'boolean'
      ? req.body.is_done
        ? 1
        : 0
      : typeof req.body?.is_done === 'number'
        ? req.body.is_done
          ? 1
          : 0
        : existing.is_done;
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 220) : existing.title;
  db.prepare('UPDATE thesis_tasks SET is_done = ?, title = ? WHERE id = ?').run(isDone, title, id);
  res.json(db.prepare('SELECT * FROM thesis_tasks WHERE id = ?').get(id));
});

app.delete('/api/thesis/tasks/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: 'Identifiant invalide.' });
    return;
  }
  db.prepare('DELETE FROM thesis_tasks WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.post('/api/thesis/references', requireAuth, (req: Request, res: Response) => {
  const authors = typeof req.body?.authors === 'string' ? req.body.authors.trim().slice(0, 220) : '';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 260) : '';
  const year = typeof req.body?.year === 'string' ? req.body.year.trim().slice(0, 12) : '';
  const venue = typeof req.body?.venue === 'string' ? req.body.venue.trim().slice(0, 200) : '';
  const citationKey = typeof req.body?.citation_key === 'string' ? req.body.citation_key.trim().slice(0, 40) : '';
  const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim().slice(0, 500) : '';
  const url = rawUrl && isValidHttpUrl(rawUrl) ? rawUrl : '';

  if (!authors || !title) {
    res.status(400).json({ error: 'Auteurs et titre de la référence sont requis.' });
    return;
  }
  if (rawUrl && !url) {
    res.status(400).json({ error: 'L’URL de la référence doit commencer par http:// ou https://.' });
    return;
  }
  const result = db
    .prepare(
      `INSERT INTO thesis_references (citation_key, authors, year, title, venue, url, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(citationKey, authors, year, title, venue, url, new Date().toISOString());
  res.status(201).json(db.prepare('SELECT * FROM thesis_references WHERE id = ?').get(Number(result.lastInsertRowid)));
});

app.delete('/api/thesis/references/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: 'Identifiant invalide.' });
    return;
  }
  db.prepare('DELETE FROM thesis_references WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ---------- MOTIVATION VIDEO API ----------

app.get('/api/motivation/videos', async (req: Request, res: Response) => {
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const query = typeof req.query.q === 'string' ? req.query.q : '';
  try {
    const data = await fetchMotivationVideos(category, query);
    res.json({
      items: data.items,
      source: data.source,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Flux vidéo momentanément indisponible.',
      items: [],
      source: 'curated',
    });
  }
});

app.post('/api/motivation/saved', requireAuth, (req: Request, res: Response) => {
  const rawId = typeof req.body?.videoId === 'string' ? req.body.videoId : '';
  const videoId = extractYouTubeId(rawId);
  if (!videoId) {
    res.status(400).json({ error: 'Identifiant ou URL YouTube invalide.' });
    return;
  }
  const title = typeof req.body?.title === 'string' && req.body.title.trim()
    ? req.body.title.trim().slice(0, 180)
    : 'Vidéo inspirante';
  const channel = typeof req.body?.channel === 'string' ? req.body.channel.trim().slice(0, 120) : 'YouTube';
  const category = typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 60) : 'Inspiration';
  const duration = typeof req.body?.duration === 'string' ? req.body.duration.trim().slice(0, 20) : 'Vidéo';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 300) : '';
  const publishedAt = typeof req.body?.publishedAt === 'string' ? req.body.publishedAt.trim().slice(0, 20) : '';
  const personalNote = typeof req.body?.personalNote === 'string' ? req.body.personalNote.trim().slice(0, 600) : '';
  const thumbnail = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  db.prepare(
    `INSERT INTO saved_videos (video_id, title, channel, category, duration, thumbnail, published_at, description, personal_note, saved_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(video_id) DO UPDATE SET
       title = excluded.title,
       channel = excluded.channel,
       category = excluded.category,
       personal_note = excluded.personal_note`
  ).run(videoId, title, channel, category, duration, thumbnail, publishedAt, description, personalNote, new Date().toISOString());

  res.status(201).json(db.prepare('SELECT * FROM saved_videos WHERE video_id = ?').get(videoId));
});

app.delete('/api/motivation/saved/:videoId', requireAuth, (req: Request, res: Response) => {
  const videoId = extractYouTubeId(String(req.params.videoId));
  if (!videoId) {
    res.status(400).json({ error: 'Identifiant vidéo invalide.' });
    return;
  }
  db.prepare('DELETE FROM saved_videos WHERE video_id = ?').run(videoId);
  res.json({ ok: true });
});

// ---------- EXPORT BACKUP ----------

app.get('/api/export', requireAuth, (_req: Request, res: Response) => {
  const payload = {
    exportedAt: new Date().toISOString(),
    app: 'Sora+',
    semesters: db.prepare('SELECT * FROM semesters ORDER BY sort_order ASC').all(),
    ues: db.prepare('SELECT * FROM ues ORDER BY sort_order ASC').all(),
    notes: db.prepare('SELECT * FROM notes ORDER BY updated_at DESC').all(),
    documents: db
      .prepare(
        'SELECT id, ue_id, title, doc_type, file_name, mime_type, file_size, external_url, description, created_at FROM documents'
      )
      .all(),
    thesis: {
      meta: db.prepare('SELECT * FROM thesis_meta WHERE id = 1').get(),
      chapters: db.prepare('SELECT * FROM thesis_chapters ORDER BY sort_order ASC').all(),
      tasks: db.prepare('SELECT * FROM thesis_tasks ORDER BY id ASC').all(),
      references: db.prepare('SELECT * FROM thesis_references ORDER BY id ASC').all(),
    },
    savedVideos: db.prepare('SELECT * FROM saved_videos ORDER BY saved_at DESC').all(),
  };
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="sora-export.json"');
  res.send(JSON.stringify(payload, null, 2));
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Route API introuvable.' });
});

export default app;
