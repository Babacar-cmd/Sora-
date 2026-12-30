export interface Semester {
  id: string;
  code: string;
  title: string;
  academic_year: string;
  description: string;
  sort_order: number;
  created_at: string;
  ue_count?: number;
  note_count?: number;
  doc_count?: number;
}

export interface UE {
  id: string;
  semester_id: string;
  code: string;
  title: string;
  subject: string;
  professor: string;
  credits: number;
  description: string;
  sort_order: number;
  created_at: string;
  note_count?: number;
  doc_count?: number;
  subject_count?: number;
}

export interface Subject {
  id: string;
  ue_id: string;
  name: string;
  code: string;
  professor: string;
  hours: number;
  description: string;
  sort_order: number;
  created_at: string;
  note_count?: number;
  doc_count?: number;
}

export interface Note {
  id: string;
  ue_id: string;
  subject_id?: string;
  title: string;
  content: string;
  is_pinned: number;
  created_at: string;
  updated_at: string;
  ue_code?: string;
  ue_title?: string;
  subject_name?: string;
  subject_code?: string;
  semester_id?: string;
  semester_code?: string;
}

export interface DocumentItem {
  id: string;
  ue_id: string;
  subject_id?: string;
  title: string;
  doc_type: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  external_url: string;
  description: string;
  created_at: string;
  has_file: number;
  ue_code?: string;
  ue_title?: string;
  subject_name?: string;
  subject_code?: string;
  semester_id?: string;
  semester_code?: string;
}

export interface ThesisMeta {
  id: string;
  title: string;
  subtitle: string;
  student_name: string;
  supervisor: string;
  institution: string;
  defense_date: string;
  target_words: number;
  abstract: string;
  keywords: string;
  updated_at: string;
}

export type ChapterStatus = 'à_faire' | 'en_cours' | 'révision' | 'terminé';

export interface ThesisChapter {
  id: string;
  number: string;
  title: string;
  status: ChapterStatus;
  target_words: number;
  content: string;
  jury_notes: string;
  sort_order: number;
  updated_at: string;
}

export interface ThesisTask {
  id: string;
  phase: string;
  title: string;
  due_date: string;
  is_done: number;
  created_at: string;
}

export interface ThesisReference {
  id: string;
  citation_key: string;
  authors: string;
  year: string;
  title: string;
  venue: string;
  url: string;
  created_at: string;
}

export interface ThesisData {
  meta: ThesisMeta;
  chapters: ThesisChapter[];
  tasks: ThesisTask[];
  references: ThesisReference[];
}

export interface OverviewData {
  semesters: Semester[];
  ues: UE[];
  recentNotes: Note[];
  counts: {
    semesters: number;
    ues: number;
    notes: number;
    documents: number;
    subjects?: number;
    savedVideos: number;
  };
  thesis: {
    meta: ThesisMeta;
    chapterCount: number;
    doneCount: number;
    totalWords: number;
  };
}

export interface MotivationVideo {
  videoId: string;
  title: string;
  channel: string;
  category: string;
  duration: string;
  thumbnail: string;
  publishedAt: string;
  description: string;
  source?: 'youtube_api' | 'rss' | 'curated';
}

export interface SavedVideo {
  video_id: string;
  title: string;
  channel: string;
  category: string;
  duration: string;
  thumbnail: string;
  published_at: string;
  description: string;
  personal_note: string;
  saved_at: string;
}

export type ActiveRoute =
  | { view: 'dashboard' }
  | { view: 'ue'; ueId: string }
  | { view: 'all-notes' }
  | { view: 'all-docs' }
  | { view: 'soutenance' }
  | { view: 'motivation' };

export interface ToastMessage {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}
