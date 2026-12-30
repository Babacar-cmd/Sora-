import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { clearLocalFiles, deleteLocalFile, saveLocalFile } from './localFiles';
import { countWords } from './format';
import type {
  ChapterStatus,
  DocumentItem,
  Note,
  OverviewData,
  SavedVideo,
  Semester,
  Subject,
  ThesisChapter,
  ThesisData,
  ThesisMeta,
  ThesisReference,
  ThesisTask,
  UE,
} from '../types';

const QUERY_LIMIT = 200;
const BATCH_CHUNK_SIZE = 400;

const VALID_DOC_TYPES = new Set(['pdf', 'image', 'pptx', 'docx', 'texte', 'lien', 'fichier']);
const VALID_CHAPTER_STATUSES = new Set<ChapterStatus>(['à_faire', 'en_cours', 'révision', 'terminé']);
const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function clip(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clipRaw(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen);
}

function clampNum(val: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function normalizeHttpUrl(raw: unknown, maxLen = 1000): string {
  const trimmed = clip(raw, maxLen);
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^HTTPS?:\/\//i, (m) => m.toLowerCase()).slice(0, maxLen);
  }
  return '';
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

export function extractYouTubeId(input: string): string | null {
  const raw = input.trim();
  if (YOUTUBE_ID_RE.test(raw)) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.hostname.includes('youtu.be')) {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      return YOUTUBE_ID_RE.test(id) ? id : null;
    }
    const v = parsed.searchParams.get('v');
    if (v && YOUTUBE_ID_RE.test(v)) return v;
    const match = parsed.pathname.match(/\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})/);
    if (match && YOUTUBE_ID_RE.test(match[1])) return match[1];
  } catch {
    // Not a valid URL
  }
  return null;
}

function inferDocType(fileName: string, mimeType: string, externalUrl: string): string {
  if (externalUrl && !fileName) return 'lien';
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  const mime = mimeType.toLowerCase();
  if (ext === 'pdf' || mime.includes('pdf')) return 'pdf';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext) || mime.startsWith('image/')) return 'image';
  if (['ppt', 'pptx'].includes(ext) || mime.includes('presentation')) return 'pptx';
  if (['doc', 'docx'].includes(ext) || mime.includes('wordprocessingml') || mime.includes('msword')) return 'docx';
  if (['txt', 'md', 'csv', 'json'].includes(ext) || mime.startsWith('text/')) return 'texte';
  return 'fichier';
}

export function defaultThesisMeta(): ThesisMeta {
  return {
    id: 'meta',
    title: 'Mon mémoire de fin d’études',
    subtitle: '',
    student_name: '',
    supervisor: '',
    institution: '',
    defense_date: '',
    target_words: 12000,
    abstract: '',
    keywords: '',
    updated_at: new Date().toISOString(),
  };
}

function userCol(uid: string, name: string) {
  return collection(db, 'users', uid, name);
}

function ownedQuery(uid: string, name: string, maxDocs = QUERY_LIMIT) {
  return query(userCol(uid, name), where('ownerId', '==', uid), limit(maxDocs));
}

async function commitDeleteRefs(refs: ReturnType<typeof doc>[], pathLabel: string): Promise<void> {
  for (let i = 0; i < refs.length; i += BATCH_CHUNK_SIZE) {
    const chunk = refs.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const ref of chunk) {
      batch.delete(ref);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, pathLabel);
    }
  }
}

// ---------- User Profile ----------
export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = clip(user.displayName || user.email?.split('@')[0] || 'Étudiant Sora+', 120);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (snap.data().displayName !== displayName && displayName) {
      await updateDoc(ref, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Mappers ----------
function mapSemester(id: string, d: Record<string, unknown>): Semester {
  return {
    id,
    code: String(d.code ?? ''),
    title: String(d.title ?? ''),
    academic_year: String(d.academicYear ?? ''),
    description: String(d.description ?? ''),
    sort_order: Number(d.sortOrder ?? 0),
    created_at: tsToIso(d.createdAt),
  };
}

function mapUE(id: string, d: Record<string, unknown>): UE {
  return {
    id,
    semester_id: String(d.semesterId ?? ''),
    code: String(d.code ?? ''),
    title: String(d.title ?? ''),
    subject: String(d.subject ?? ''),
    professor: String(d.professor ?? ''),
    credits: Number(d.credits ?? 0),
    description: String(d.description ?? ''),
    sort_order: Number(d.sortOrder ?? 0),
    created_at: tsToIso(d.createdAt),
  };
}

function mapSubject(id: string, d: Record<string, unknown>): Subject {
  return {
    id,
    ue_id: String(d.ueId ?? ''),
    name: String(d.name ?? ''),
    code: String(d.code ?? ''),
    professor: String(d.professor ?? ''),
    hours: Number(d.hours ?? 0),
    description: String(d.description ?? ''),
    sort_order: Number(d.sortOrder ?? 0),
    created_at: tsToIso(d.createdAt),
  };
}

function mapNote(
  id: string,
  d: Record<string, unknown>,
  ueMap?: Map<string, UE>,
  semMap?: Map<string, Semester>,
  subjectMap?: Map<string, Subject>
): Note {
  const ueId = String(d.ueId ?? '');
  const subjectId = String(d.subjectId ?? '');
  const ue = ueMap?.get(ueId);
  const sem = ue ? semMap?.get(ue.semester_id) : undefined;
  const subj = subjectId ? subjectMap?.get(subjectId) : undefined;
  return {
    id,
    ue_id: ueId,
    subject_id: subj ? subjectId : '',
    title: String(d.title ?? ''),
    content: String(d.content ?? ''),
    is_pinned: d.isPinned ? 1 : 0,
    created_at: tsToIso(d.createdAt),
    updated_at: tsToIso(d.updatedAt),
    ue_code: ue?.code,
    ue_title: ue?.title,
    subject_name: subj?.name,
    subject_code: subj?.code,
    semester_id: sem?.id,
    semester_code: sem?.code,
  };
}

function mapDocument(
  id: string,
  d: Record<string, unknown>,
  ueMap?: Map<string, UE>,
  semMap?: Map<string, Semester>,
  subjectMap?: Map<string, Subject>
): DocumentItem {
  const ueId = String(d.ueId ?? '');
  const subjectId = String(d.subjectId ?? '');
  const ue = ueMap?.get(ueId);
  const sem = ue ? semMap?.get(ue.semester_id) : undefined;
  const subj = subjectId ? subjectMap?.get(subjectId) : undefined;
  return {
    id,
    ue_id: ueId,
    subject_id: subj ? subjectId : '',
    title: String(d.title ?? ''),
    doc_type: String(d.docType ?? 'fichier'),
    file_name: String(d.fileName ?? ''),
    mime_type: String(d.mimeType ?? ''),
    file_size: Number(d.fileSize ?? 0),
    external_url: String(d.externalUrl ?? ''),
    description: String(d.description ?? ''),
    has_file: d.hasLocalFile ? 1 : 0,
    created_at: tsToIso(d.createdAt),
    ue_code: ue?.code,
    ue_title: ue?.title,
    subject_name: subj?.name,
    subject_code: subj?.code,
    semester_id: sem?.id,
    semester_code: sem?.code,
  };
}

function mapThesisMeta(d: Record<string, unknown> | undefined): ThesisMeta {
  if (!d) return defaultThesisMeta();
  return {
    id: 'meta',
    title: String(d.title ?? 'Mon mémoire de fin d’études'),
    subtitle: String(d.subtitle ?? ''),
    student_name: String(d.studentName ?? ''),
    supervisor: String(d.supervisor ?? ''),
    institution: String(d.institution ?? ''),
    defense_date: String(d.defenseDate ?? ''),
    target_words: Number(d.targetWords ?? 12000),
    abstract: String(d.abstract ?? ''),
    keywords: String(d.keywords ?? ''),
    updated_at: tsToIso(d.updatedAt),
  };
}

function mapThesisChapter(id: string, d: Record<string, unknown>): ThesisChapter {
  const rawStatus = String(d.status ?? 'à_faire') as ChapterStatus;
  return {
    id,
    number: String(d.number ?? '01'),
    title: String(d.title ?? ''),
    status: VALID_CHAPTER_STATUSES.has(rawStatus) ? rawStatus : 'à_faire',
    target_words: Number(d.targetWords ?? 2000),
    content: String(d.content ?? ''),
    jury_notes: String(d.juryNotes ?? ''),
    sort_order: Number(d.sortOrder ?? 0),
    updated_at: tsToIso(d.updatedAt),
  };
}

function mapThesisTask(id: string, d: Record<string, unknown>): ThesisTask {
  return {
    id,
    phase: String(d.phase ?? 'Rédaction'),
    title: String(d.title ?? ''),
    due_date: String(d.dueDate ?? ''),
    is_done: d.isDone ? 1 : 0,
    created_at: tsToIso(d.createdAt),
  };
}

function mapThesisReference(id: string, d: Record<string, unknown>): ThesisReference {
  return {
    id,
    citation_key: String(d.citationKey ?? ''),
    authors: String(d.authors ?? ''),
    year: String(d.year ?? ''),
    title: String(d.title ?? ''),
    venue: String(d.venue ?? ''),
    url: String(d.url ?? ''),
    created_at: tsToIso(d.createdAt),
  };
}

function mapSavedVideo(id: string, d: Record<string, unknown>): SavedVideo {
  return {
    video_id: String(d.videoId ?? id),
    title: String(d.title ?? ''),
    channel: String(d.channel ?? ''),
    category: String(d.category ?? 'Inspiration'),
    duration: String(d.duration ?? ''),
    thumbnail: String(d.thumbnail ?? ''),
    published_at: String(d.publishedAt ?? ''),
    description: String(d.description ?? ''),
    personal_note: String(d.personalNote ?? ''),
    saved_at: tsToIso(d.savedAt),
  };
}

// ---------- Workspace Loader ----------
export async function loadWorkspaceData(uid: string): Promise<{
  overview: OverviewData;
  notes: Note[];
  documents: DocumentItem[];
  subjects: Subject[];
}> {
  try {
    const [semSnap, ueSnap, subjSnap, noteSnap, docSnap, metaSnap, chSnap, vidSnap] = await Promise.all([
      getDocs(ownedQuery(uid, 'semesters')),
      getDocs(ownedQuery(uid, 'ues')),
      getDocs(ownedQuery(uid, 'subjects')),
      getDocs(ownedQuery(uid, 'notes')),
      getDocs(ownedQuery(uid, 'documents')),
      getDoc(doc(db, 'users', uid, 'thesis', 'meta')),
      getDocs(ownedQuery(uid, 'thesisChapters')),
      getDocs(ownedQuery(uid, 'savedVideos')),
    ]);

    const semesters = semSnap.docs
      .map((d) => mapSemester(d.id, d.data()))
      .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at));
    const semMap = new Map(semesters.map((s) => [s.id, s]));

    const ues = ueSnap.docs
      .map((d) => mapUE(d.id, d.data()))
      .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at));
    const ueMap = new Map(ues.map((u) => [u.id, u]));

    const subjectsRaw = subjSnap.docs
      .map((d) => mapSubject(d.id, d.data()))
      .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at));
    const subjectMap = new Map(subjectsRaw.map((s) => [s.id, s]));

    const notes = noteSnap.docs
      .map((d) => mapNote(d.id, d.data(), ueMap, semMap, subjectMap))
      .sort((a, b) => {
        if (b.is_pinned !== a.is_pinned) return b.is_pinned - a.is_pinned;
        return b.updated_at.localeCompare(a.updated_at);
      });

    const documents = docSnap.docs
      .map((d) => mapDocument(d.id, d.data(), ueMap, semMap, subjectMap))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));

    const noteCountByUe = new Map<string, number>();
    const docCountByUe = new Map<string, number>();
    const subjectCountByUe = new Map<string, number>();
    const noteCountBySubject = new Map<string, number>();
    const docCountBySubject = new Map<string, number>();
    for (const n of notes) {
      noteCountByUe.set(n.ue_id, (noteCountByUe.get(n.ue_id) ?? 0) + 1);
      if (n.subject_id) {
        noteCountBySubject.set(n.subject_id, (noteCountBySubject.get(n.subject_id) ?? 0) + 1);
      }
    }
    for (const d of documents) {
      docCountByUe.set(d.ue_id, (docCountByUe.get(d.ue_id) ?? 0) + 1);
      if (d.subject_id) {
        docCountBySubject.set(d.subject_id, (docCountBySubject.get(d.subject_id) ?? 0) + 1);
      }
    }
    for (const s of subjectsRaw) subjectCountByUe.set(s.ue_id, (subjectCountByUe.get(s.ue_id) ?? 0) + 1);

    const subjects = subjectsRaw.map((s) => ({
      ...s,
      note_count: noteCountBySubject.get(s.id) ?? 0,
      doc_count: docCountBySubject.get(s.id) ?? 0,
    }));

    const enrichedUes = ues.map((u) => ({
      ...u,
      note_count: noteCountByUe.get(u.id) ?? 0,
      doc_count: docCountByUe.get(u.id) ?? 0,
      subject_count: subjectCountByUe.get(u.id) ?? 0,
    }));

    const enrichedSemesters = semesters.map((s) => {
      const sUes = enrichedUes.filter((u) => u.semester_id === s.id);
      return {
        ...s,
        ue_count: sUes.length,
        note_count: sUes.reduce((sum, u) => sum + (u.note_count ?? 0), 0),
        doc_count: sUes.reduce((sum, u) => sum + (u.doc_count ?? 0), 0),
      };
    });

    const chapters = chSnap.docs.map((d) => mapThesisChapter(d.id, d.data()));
    const totalWords = chapters.reduce((sum, ch) => sum + countWords(ch.content), 0);
    const doneCount = chapters.filter((ch) => ch.status === 'terminé').length;
    const thesisMeta = mapThesisMeta(metaSnap.exists() ? metaSnap.data() : undefined);

    return {
      overview: {
        semesters: enrichedSemesters,
        ues: enrichedUes,
        recentNotes: notes.slice(0, 8),
        counts: {
          semesters: enrichedSemesters.length,
          ues: enrichedUes.length,
          notes: notes.length,
          documents: documents.length,
          subjects: subjects.length,
          savedVideos: vidSnap.size,
        },
        thesis: {
          meta: thesisMeta,
          chapterCount: chapters.length,
          doneCount,
          totalWords,
        },
      },
      notes,
      documents,
      subjects,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}`);
  }
}

// ---------- Semesters ----------
export async function createSemester(
  uid: string,
  input: { code: string; title: string; academic_year: string; description: string },
  sortOrder: number
): Promise<Semester> {
  const ref = doc(userCol(uid, 'semesters'));
  const code = clip(input.code, 24) || 'S';
  const title = clip(input.title, 140) || code;
  const academicYear = clip(input.academic_year, 30);
  const description = clip(input.description, 400);
  const order = clampNum(sortOrder, 0, 100000, 0);
  try {
    await setDoc(ref, {
      ownerId: uid,
      code,
      title,
      academicYear,
      description,
      sortOrder: order,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id: ref.id,
      code,
      title,
      academic_year: academicYear,
      description,
      sort_order: order,
      created_at: now,
      ue_count: 0,
      note_count: 0,
      doc_count: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/semesters/${ref.id}`);
  }
}

export async function updateSemester(
  uid: string,
  id: string,
  input: { code: string; title: string; academic_year: string; description: string; sort_order?: number }
): Promise<Partial<Semester> & { id: string }> {
  const ref = doc(db, 'users', uid, 'semesters', id);
  const code = clip(input.code, 24) || 'S';
  const title = clip(input.title, 140) || code;
  const academicYear = clip(input.academic_year, 30);
  const description = clip(input.description, 400);
  const payload: Record<string, unknown> = {
    code,
    title,
    academicYear,
    description,
    updatedAt: serverTimestamp(),
  };
  if (typeof input.sort_order === 'number') {
    payload.sortOrder = clampNum(input.sort_order, 0, 100000, 0);
  }
  try {
    await updateDoc(ref, payload);
    return {
      id,
      code,
      title,
      academic_year: academicYear,
      description,
      ...(typeof input.sort_order === 'number' ? { sort_order: payload.sortOrder as number } : {}),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/semesters/${id}`);
  }
}

export async function deleteSemesterCascade(uid: string, semesterId: string): Promise<void> {
  try {
    const ueSnap = await getDocs(
      query(userCol(uid, 'ues'), where('ownerId', '==', uid), where('semesterId', '==', semesterId), limit(QUERY_LIMIT))
    );
    const ueIds = new Set(ueSnap.docs.map((d) => d.id));
    const refsToDelete = [...ueSnap.docs.map((d) => d.ref), doc(db, 'users', uid, 'semesters', semesterId)];
    const localDocIds: string[] = [];

    if (ueIds.size > 0) {
      const [subjSnap, noteSnap, docSnap] = await Promise.all([
        getDocs(ownedQuery(uid, 'subjects')),
        getDocs(ownedQuery(uid, 'notes')),
        getDocs(ownedQuery(uid, 'documents')),
      ]);
      for (const d of subjSnap.docs) {
        if (ueIds.has(String(d.data().ueId ?? ''))) refsToDelete.push(d.ref);
      }
      for (const d of noteSnap.docs) {
        if (ueIds.has(String(d.data().ueId ?? ''))) refsToDelete.push(d.ref);
      }
      for (const d of docSnap.docs) {
        if (ueIds.has(String(d.data().ueId ?? ''))) {
          refsToDelete.push(d.ref);
          localDocIds.push(d.id);
        }
      }
    }

    await commitDeleteRefs(refsToDelete, `users/${uid}/semesters/${semesterId}`);
    await clearLocalFiles(localDocIds);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/semesters/${semesterId}`);
  }
}

export async function clearAllAcademicData(uid: string): Promise<void> {
  try {
    const [semSnap, ueSnap, subjSnap, noteSnap, docSnap] = await Promise.all([
      getDocs(ownedQuery(uid, 'semesters')),
      getDocs(ownedQuery(uid, 'ues')),
      getDocs(ownedQuery(uid, 'subjects')),
      getDocs(ownedQuery(uid, 'notes')),
      getDocs(ownedQuery(uid, 'documents')),
    ]);
    const localDocIds = docSnap.docs.map((d) => d.id);
    const refs = [
      ...docSnap.docs.map((d) => d.ref),
      ...noteSnap.docs.map((d) => d.ref),
      ...subjSnap.docs.map((d) => d.ref),
      ...ueSnap.docs.map((d) => d.ref),
      ...semSnap.docs.map((d) => d.ref),
    ];
    await commitDeleteRefs(refs, `users/${uid}/semesters`);
    await clearLocalFiles(localDocIds);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/semesters`);
  }
}

// ---------- UEs ----------
export async function createUe(
  uid: string,
  input: {
    semester_id: string;
    code: string;
    title: string;
    subject: string;
    professor: string;
    credits: number;
    description: string;
  },
  sortOrder: number
): Promise<UE> {
  const ref = doc(userCol(uid, 'ues'));
  const semesterId = clip(input.semester_id, 128);
  const code = clip(input.code, 24) || 'UE';
  const title = clip(input.title, 140) || code;
  const subject = clip(input.subject, 120);
  const professor = clip(input.professor, 120);
  const credits = clampNum(input.credits, 0, 30, 0);
  const description = clip(input.description, 500);
  const order = clampNum(sortOrder, 0, 100000, 0);
  try {
    await setDoc(ref, {
      ownerId: uid,
      semesterId,
      code,
      title,
      subject,
      professor,
      credits,
      description,
      sortOrder: order,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: ref.id,
      semester_id: semesterId,
      code,
      title,
      subject,
      professor,
      credits,
      description,
      sort_order: order,
      created_at: new Date().toISOString(),
      note_count: 0,
      doc_count: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/ues/${ref.id}`);
  }
}

export async function updateUe(
  uid: string,
  id: string,
  input: {
    code: string;
    title: string;
    subject: string;
    professor: string;
    credits: number;
    description: string;
    sort_order?: number;
  }
): Promise<Partial<UE> & { id: string }> {
  const ref = doc(db, 'users', uid, 'ues', id);
  const code = clip(input.code, 24) || 'UE';
  const title = clip(input.title, 140) || code;
  const subject = clip(input.subject, 120);
  const professor = clip(input.professor, 120);
  const credits = clampNum(input.credits, 0, 30, 0);
  const description = clip(input.description, 500);
  const payload: Record<string, unknown> = {
    code,
    title,
    subject,
    professor,
    credits,
    description,
    updatedAt: serverTimestamp(),
  };
  if (typeof input.sort_order === 'number') {
    payload.sortOrder = clampNum(input.sort_order, 0, 100000, 0);
  }
  try {
    await updateDoc(ref, payload);
    return {
      id,
      code,
      title,
      subject,
      professor,
      credits,
      description,
      ...(typeof input.sort_order === 'number' ? { sort_order: payload.sortOrder as number } : {}),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/ues/${id}`);
  }
}

export async function deleteUeCascade(uid: string, ueId: string): Promise<void> {
  try {
    const [subjSnap, noteSnap, docSnap] = await Promise.all([
      getDocs(query(userCol(uid, 'subjects'), where('ownerId', '==', uid), where('ueId', '==', ueId), limit(QUERY_LIMIT))),
      getDocs(query(userCol(uid, 'notes'), where('ownerId', '==', uid), where('ueId', '==', ueId), limit(QUERY_LIMIT))),
      getDocs(query(userCol(uid, 'documents'), where('ownerId', '==', uid), where('ueId', '==', ueId), limit(QUERY_LIMIT))),
    ]);
    const localDocIds = docSnap.docs.map((d) => d.id);
    const refs = [
      ...subjSnap.docs.map((d) => d.ref),
      ...noteSnap.docs.map((d) => d.ref),
      ...docSnap.docs.map((d) => d.ref),
      doc(db, 'users', uid, 'ues', ueId),
    ];
    await commitDeleteRefs(refs, `users/${uid}/ues/${ueId}`);
    await clearLocalFiles(localDocIds);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/ues/${ueId}`);
  }
}

// ---------- Subjects (Matières) ----------
export async function createSubject(
  uid: string,
  input: {
    ue_id: string;
    name: string;
    code: string;
    professor: string;
    hours: number;
    description: string;
  },
  sortOrder: number
): Promise<Subject> {
  const ref = doc(userCol(uid, 'subjects'));
  const ueId = clip(input.ue_id, 128);
  const name = clip(input.name, 140) || 'Matière';
  const code = clip(input.code, 24);
  const professor = clip(input.professor, 120);
  const hours = clampNum(input.hours, 0, 500, 0);
  const description = clip(input.description, 400);
  const order = clampNum(sortOrder, 0, 100000, 0);
  try {
    await setDoc(ref, {
      ownerId: uid,
      ueId,
      name,
      code,
      professor,
      hours,
      description,
      sortOrder: order,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: ref.id,
      ue_id: ueId,
      name,
      code,
      professor,
      hours,
      description,
      sort_order: order,
      created_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/subjects/${ref.id}`);
  }
}

export async function updateSubject(
  uid: string,
  id: string,
  input: {
    ue_id: string;
    name: string;
    code: string;
    professor: string;
    hours: number;
    description: string;
    sort_order: number;
    created_at?: string;
  }
): Promise<Subject> {
  const ref = doc(db, 'users', uid, 'subjects', id);
  const name = clip(input.name, 140) || 'Matière';
  const code = clip(input.code, 24);
  const professor = clip(input.professor, 120);
  const hours = clampNum(input.hours, 0, 500, 0);
  const description = clip(input.description, 400);
  try {
    await updateDoc(ref, {
      name,
      code,
      professor,
      hours,
      description,
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      ue_id: input.ue_id,
      name,
      code,
      professor,
      hours,
      description,
      sort_order: input.sort_order,
      created_at: input.created_at ?? new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/subjects/${id}`);
  }
}

export async function deleteSubject(uid: string, id: string): Promise<void> {
  try {
    const [notesSnap, docsSnap] = await Promise.all([
      getDocs(ownedQuery(uid, 'notes')),
      getDocs(ownedQuery(uid, 'documents')),
    ]);
    const refsToDetach = [
      ...notesSnap.docs.filter((d) => String(d.data().subjectId ?? '') === id).map((d) => d.ref),
      ...docsSnap.docs.filter((d) => String(d.data().subjectId ?? '') === id).map((d) => d.ref),
    ];
    for (let i = 0; i < refsToDetach.length; i += BATCH_CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const ref of refsToDetach.slice(i, i + BATCH_CHUNK_SIZE)) {
        batch.update(ref, {
          subjectId: '',
          updatedAt: serverTimestamp(),
        });
      }
      if (i + BATCH_CHUNK_SIZE >= refsToDetach.length) {
        batch.delete(doc(db, 'users', uid, 'subjects', id));
      }
      await batch.commit();
    }
    if (refsToDetach.length === 0) {
      await deleteDoc(doc(db, 'users', uid, 'subjects', id));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/subjects/${id}`);
  }
}

// ---------- Notes ----------
export async function createNote(
  uid: string,
  input: { ue_id: string; subject_id?: string; title: string; content: string; is_pinned: boolean },
  meta?: {
    ue_code?: string;
    ue_title?: string;
    subject_name?: string;
    subject_code?: string;
    semester_id?: string;
    semester_code?: string;
  }
): Promise<Note> {
  const ref = doc(userCol(uid, 'notes'));
  const ueId = clip(input.ue_id, 128);
  const subjectId = clip(input.subject_id ?? '', 128);
  const title = clip(input.title, 180) || 'Note sans titre';
  const content = clipRaw(input.content, 50000);
  const isPinned = Boolean(input.is_pinned);
  try {
    await setDoc(ref, {
      ownerId: uid,
      ueId,
      subjectId,
      title,
      content,
      isPinned,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id: ref.id,
      ue_id: ueId,
      subject_id: subjectId,
      title,
      content,
      is_pinned: isPinned ? 1 : 0,
      created_at: now,
      updated_at: now,
      ...meta,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/notes/${ref.id}`);
  }
}

export async function updateNote(
  uid: string,
  id: string,
  input: {
    ue_id: string;
    subject_id?: string;
    title: string;
    content: string;
    is_pinned: boolean;
    created_at?: string;
  },
  meta?: {
    ue_code?: string;
    ue_title?: string;
    subject_name?: string;
    subject_code?: string;
    semester_id?: string;
    semester_code?: string;
  }
): Promise<Note> {
  const ref = doc(db, 'users', uid, 'notes', id);
  const ueId = clip(input.ue_id, 128);
  const subjectId = clip(input.subject_id ?? '', 128);
  const title = clip(input.title, 180) || 'Note sans titre';
  const content = clipRaw(input.content, 50000);
  const isPinned = Boolean(input.is_pinned);
  try {
    await updateDoc(ref, {
      ueId,
      subjectId,
      title,
      content,
      isPinned,
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      ue_id: ueId,
      subject_id: subjectId,
      title,
      content,
      is_pinned: isPinned ? 1 : 0,
      created_at: input.created_at ?? new Date().toISOString(),
      updated_at: new Date().toISOString(),
      ...meta,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/notes/${id}`);
  }
}

export async function deleteNote(uid: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/notes/${id}`);
  }
}

// ---------- Documents ----------
export async function createDocument(
  uid: string,
  input: {
    ue_id: string;
    subject_id?: string;
    title: string;
    description: string;
    external_url?: string;
    file?: File | null;
  },
  meta?: {
    ue_code?: string;
    ue_title?: string;
    subject_name?: string;
    subject_code?: string;
    semester_id?: string;
    semester_code?: string;
  }
): Promise<DocumentItem> {
  const ref = doc(userCol(uid, 'documents'));
  const ueId = clip(input.ue_id, 128);
  const subjectId = clip(input.subject_id ?? '', 128);
  const title = clip(input.title, 180) || 'Document';
  const description = clip(input.description, 600);
  const file = input.file ?? null;
  const externalUrl = file ? '' : normalizeHttpUrl(input.external_url ?? '', 1000);
  if (!file && input.external_url && !externalUrl) {
    throw new Error('Veuillez saisir une URL valide commençant par https:// ou http://.');
  }
  const fileName = file ? clip(file.name, 200) : '';
  const mimeType = file ? clip(file.type || 'application/octet-stream', 120) : '';
  const fileSize = file ? clampNum(file.size, 0, 104857600, 0) : 0;
  const rawType = inferDocType(fileName, mimeType, externalUrl);
  const docType = VALID_DOC_TYPES.has(rawType) ? rawType : 'fichier';
  const hasLocalFile = Boolean(file);

  if (file) {
    await saveLocalFile(ref.id, file);
  }

  try {
    await setDoc(ref, {
      ownerId: uid,
      ueId,
      subjectId,
      title,
      docType,
      fileName,
      mimeType,
      fileSize,
      externalUrl,
      description,
      hasLocalFile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: ref.id,
      ue_id: ueId,
      subject_id: subjectId,
      title,
      doc_type: docType,
      file_name: fileName,
      mime_type: mimeType,
      file_size: fileSize,
      external_url: externalUrl,
      description,
      has_file: hasLocalFile ? 1 : 0,
      created_at: new Date().toISOString(),
      ...meta,
    };
  } catch (error) {
    if (file) await deleteLocalFile(ref.id);
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/documents/${ref.id}`);
  }
}

export async function deleteDocument(uid: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'documents', id));
    await deleteLocalFile(id);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/documents/${id}`);
  }
}

// ---------- Thesis / Soutenance ----------
export async function loadThesisData(uid: string): Promise<ThesisData> {
  try {
    const [metaSnap, chSnap, taskSnap, refSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid, 'thesis', 'meta')),
      getDocs(ownedQuery(uid, 'thesisChapters')),
      getDocs(ownedQuery(uid, 'thesisTasks')),
      getDocs(ownedQuery(uid, 'thesisReferences')),
    ]);

    const chapters = chSnap.docs
      .map((d) => mapThesisChapter(d.id, d.data()))
      .sort((a, b) => a.sort_order - b.sort_order || a.number.localeCompare(b.number));
    const tasks = taskSnap.docs
      .map((d) => mapThesisTask(d.id, d.data()))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const references = refSnap.docs
      .map((d) => mapThesisReference(d.id, d.data()))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));

    return {
      meta: mapThesisMeta(metaSnap.exists() ? metaSnap.data() : undefined),
      chapters,
      tasks,
      references,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/thesis`);
  }
}

export async function saveThesisMeta(
  uid: string,
  input: Omit<ThesisMeta, 'id' | 'updated_at'>
): Promise<ThesisMeta> {
  const ref = doc(db, 'users', uid, 'thesis', 'meta');
  const title = clip(input.title, 240) || 'Mon mémoire de fin d’études';
  const subtitle = clip(input.subtitle, 300);
  const studentName = clip(input.student_name, 120);
  const supervisor = clip(input.supervisor, 120);
  const institution = clip(input.institution, 160);
  const defenseDate = clip(input.defense_date, 20);
  const targetWords = clampNum(input.target_words, 0, 500000, 12000);
  const abstract = clipRaw(input.abstract, 3000);
  const keywords = clip(input.keywords, 400);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        title,
        subtitle,
        studentName,
        supervisor,
        institution,
        defenseDate,
        targetWords,
        abstract,
        keywords,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title,
        subtitle,
        studentName,
        supervisor,
        institution,
        defenseDate,
        targetWords,
        abstract,
        keywords,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: 'meta',
      title,
      subtitle,
      student_name: studentName,
      supervisor,
      institution,
      defense_date: defenseDate,
      target_words: targetWords,
      abstract,
      keywords,
      updated_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/thesis/meta`);
  }
}

export async function createThesisChapter(
  uid: string,
  input: { number: string; title: string; target_words: number; status: ChapterStatus; content: string },
  sortOrder: number
): Promise<ThesisChapter> {
  const ref = doc(userCol(uid, 'thesisChapters'));
  const number = clip(input.number, 20) || '01';
  const title = clip(input.title, 180) || 'Chapitre';
  const status: ChapterStatus = VALID_CHAPTER_STATUSES.has(input.status) ? input.status : 'à_faire';
  const targetWords = clampNum(input.target_words, 0, 200000, 2000);
  const content = clipRaw(input.content, 80000);
  const order = clampNum(sortOrder, 0, 10000, 0);
  try {
    await setDoc(ref, {
      ownerId: uid,
      number,
      title,
      status,
      targetWords,
      content,
      juryNotes: '',
      sortOrder: order,
      updatedAt: serverTimestamp(),
    });
    return {
      id: ref.id,
      number,
      title,
      status,
      target_words: targetWords,
      content,
      jury_notes: '',
      sort_order: order,
      updated_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/thesisChapters/${ref.id}`);
  }
}

export async function updateThesisChapter(
  uid: string,
  id: string,
  input: {
    number: string;
    title: string;
    status: ChapterStatus;
    target_words: number;
    content: string;
    jury_notes: string;
    sort_order: number;
  }
): Promise<ThesisChapter> {
  const ref = doc(db, 'users', uid, 'thesisChapters', id);
  const number = clip(input.number, 20) || '01';
  const title = clip(input.title, 180) || 'Chapitre';
  const status: ChapterStatus = VALID_CHAPTER_STATUSES.has(input.status) ? input.status : 'à_faire';
  const targetWords = clampNum(input.target_words, 0, 200000, 2000);
  const content = clipRaw(input.content, 80000);
  const juryNotes = clipRaw(input.jury_notes, 2000);
  try {
    await updateDoc(ref, {
      number,
      title,
      status,
      targetWords,
      content,
      juryNotes,
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      number,
      title,
      status,
      target_words: targetWords,
      content,
      jury_notes: juryNotes,
      sort_order: input.sort_order,
      updated_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/thesisChapters/${id}`);
  }
}

export async function reorderThesisChapters(
  uid: string,
  orderedChapters: Array<{ id: string; sort_order: number }>
): Promise<void> {
  const batch = writeBatch(db);
  for (const ch of orderedChapters) {
    batch.update(doc(db, 'users', uid, 'thesisChapters', ch.id), {
      sortOrder: clampNum(ch.sort_order, 0, 10000, 0),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/thesisChapters`);
  }
}

export async function deleteThesisChapter(uid: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'thesisChapters', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/thesisChapters/${id}`);
  }
}

export async function createThesisTask(
  uid: string,
  input: { phase: string; title: string; due_date: string }
): Promise<ThesisTask> {
  const ref = doc(userCol(uid, 'thesisTasks'));
  const phase = clip(input.phase, 60) || 'Rédaction';
  const title = clip(input.title, 220) || 'Tâche';
  const dueDate = clip(input.due_date, 20);
  try {
    await setDoc(ref, {
      ownerId: uid,
      phase,
      title,
      dueDate,
      isDone: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: ref.id,
      phase,
      title,
      due_date: dueDate,
      is_done: 0,
      created_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/thesisTasks/${ref.id}`);
  }
}

export async function toggleThesisTask(uid: string, task: ThesisTask): Promise<ThesisTask> {
  const nextDone = !task.is_done;
  const ref = doc(db, 'users', uid, 'thesisTasks', task.id);
  try {
    await updateDoc(ref, {
      isDone: nextDone,
      updatedAt: serverTimestamp(),
    });
    return { ...task, is_done: nextDone ? 1 : 0 };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/thesisTasks/${task.id}`);
  }
}

export async function deleteThesisTask(uid: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'thesisTasks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/thesisTasks/${id}`);
  }
}

export async function createThesisReference(
  uid: string,
  input: { citation_key: string; authors: string; year: string; title: string; venue: string; url: string }
): Promise<ThesisReference> {
  const ref = doc(userCol(uid, 'thesisReferences'));
  const citationKey = clip(input.citation_key, 60);
  const authors = clip(input.authors, 240) || 'Auteur';
  const year = clip(input.year, 12);
  const title = clip(input.title, 300) || 'Référence';
  const venue = clip(input.venue, 200);
  const url = normalizeHttpUrl(input.url, 1000);
  if (input.url.trim() && !url) {
    throw new Error('Veuillez saisir une URL valide commençant par https:// ou http://.');
  }
  try {
    await setDoc(ref, {
      ownerId: uid,
      citationKey,
      authors,
      year,
      title,
      venue,
      url,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: ref.id,
      citation_key: citationKey,
      authors,
      year,
      title,
      venue,
      url,
      created_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/thesisReferences/${ref.id}`);
  }
}

export async function deleteThesisReference(uid: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'thesisReferences', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/thesisReferences/${id}`);
  }
}

// ---------- Saved Videos ----------
export async function loadSavedVideos(uid: string): Promise<SavedVideo[]> {
  try {
    const snap = await getDocs(ownedQuery(uid, 'savedVideos'));
    return snap.docs
      .map((d) => mapSavedVideo(d.id, d.data()))
      .sort((a, b) => b.saved_at.localeCompare(a.saved_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/savedVideos`);
  }
}

export async function saveMotivationVideo(
  uid: string,
  input: {
    videoId: string;
    title: string;
    channel: string;
    category: string;
    duration?: string;
    publishedAt?: string;
    description?: string;
    personalNote?: string;
  }
): Promise<SavedVideo> {
  const videoId = extractYouTubeId(input.videoId);
  if (!videoId) {
    throw new Error('Identifiant ou URL YouTube invalide.');
  }
  const ref = doc(db, 'users', uid, 'savedVideos', videoId);
  const title = clip(input.title, 200) || 'Vidéo inspirante';
  const channel = clip(input.channel, 120) || 'YouTube';
  const category = clip(input.category, 60) || 'Inspiration';
  const duration = clip(input.duration ?? '', 20) || 'Vidéo';
  const thumbnail = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  const publishedAt = clip(input.publishedAt ?? '', 30);
  const description = clip(input.description ?? '', 300);
  const personalNote = clip(input.personalNote ?? '', 600);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        videoId,
        title,
        channel,
        category,
        duration,
        thumbnail,
        publishedAt,
        description,
        personalNote,
        savedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title,
        channel,
        category,
        personalNote,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      video_id: videoId,
      title,
      channel,
      category,
      duration,
      thumbnail,
      published_at: publishedAt,
      description,
      personal_note: personalNote,
      saved_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/savedVideos/${videoId}`);
  }
}

export async function deleteSavedVideo(uid: string, videoId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedVideos', videoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/savedVideos/${videoId}`);
  }
}

// ---------- Full Backup Export ----------
export async function exportUserBackupJson(uid: string): Promise<Blob> {
  const [workspace, thesis, savedVideos] = await Promise.all([
    loadWorkspaceData(uid),
    loadThesisData(uid),
    loadSavedVideos(uid),
  ]);
  const payload = {
    exportedAt: new Date().toISOString(),
    app: 'Sora+',
    semesters: workspace.overview.semesters,
    ues: workspace.overview.ues,
    subjects: workspace.subjects,
    notes: workspace.notes,
    documents: workspace.documents,
    thesis,
    savedVideos,
  };
  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
}
