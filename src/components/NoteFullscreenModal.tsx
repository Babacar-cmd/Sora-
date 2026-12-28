import { useEffect, useState } from 'react';
import { Download, Pin, Save, Trash2, X } from 'lucide-react';
import { ConfirmModal, FullscreenModal, btnGhostCls, btnPrimaryCls } from './FlowbiteUI';
import { MarkdownView } from './MarkdownView';
import { countWords, estimateReadingMinutes, formatFrenchDateTime } from '../lib/format';
import { createNote, deleteNote, updateNote } from '../lib/firestoreStore';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import type { Note, Semester, Subject, UE } from '../types';

interface NoteFullscreenModalProps {
  open: boolean;
  userId: string;
  note: Note | null;
  defaultUeId?: string;
  defaultSubjectId?: string;
  ues: UE[];
  semesters: Semester[];
  subjects: Subject[];
  onClose: () => void;
  onSaved: (note: Note) => void;
  onDeleted: (noteId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

type EditorMode = 'edit' | 'split' | 'preview';

export function NoteFullscreenModal({
  open,
  userId,
  note,
  defaultUeId,
  defaultSubjectId,
  ues,
  semesters,
  subjects,
  onClose,
  onSaved,
  onDeleted,
  onNotify,
}: NoteFullscreenModalProps) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [ueId, setUeId] = useState<string>(defaultUeId ?? ues[0]?.id ?? '');
  const [subjectId, setSubjectId] = useState<string>(defaultSubjectId ?? '');
  const [isPinned, setIsPinned] = useState(false);
  const [mode, setMode] = useState<EditorMode>('split');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (note) {
      const validSubj =
        note.subject_id && subjects.some((s) => s.id === note.subject_id && s.ue_id === note.ue_id)
          ? note.subject_id
          : '';
      setTitle(note.title);
      setContent(note.content);
      setUeId(note.ue_id);
      setSubjectId(validSubj);
      setIsPinned(Boolean(note.is_pinned));
      setMode('preview');
    } else {
      const nextUeId = defaultUeId ?? ues[0]?.id ?? '';
      const validSubj =
        defaultSubjectId && subjects.some((s) => s.id === defaultSubjectId && s.ue_id === nextUeId)
          ? defaultSubjectId
          : '';
      setTitle('');
      setContent('# Nouvelle note\n\nRédigez vos idées en **Markdown**…\n');
      setUeId(nextUeId);
      setSubjectId(validSubj);
      setIsPinned(false);
      setMode('split');
    }
    setDirty(false);
  }, [open, note, defaultUeId, defaultSubjectId, ues, subjects]);

  const ueSubjects = subjects.filter((s) => s.ue_id === ueId);

  const handleSave = async () => {
    if (!title.trim()) {
      onNotify('Veuillez renseigner un titre pour la note.', 'error');
      return;
    }
    if (!ueId) {
      onNotify('Veuillez sélectionner une unité d’enseignement.', 'error');
      return;
    }
    setSaving(true);
    try {
      const ue = ues.find((u) => u.id === ueId);
      const sem = ue ? semesters.find((s) => s.id === ue.semester_id) : undefined;
      const validSubject =
        subjectId ? subjects.find((s) => s.id === subjectId && s.ue_id === ueId) : undefined;
      const safeSubjectId = validSubject?.id ?? '';
      const meta = {
        ue_code: ue?.code,
        ue_title: ue?.title,
        subject_name: validSubject?.name,
        subject_code: validSubject?.code,
        semester_id: sem?.id,
        semester_code: sem?.code,
      };
      let saved: Note;
      if (note) {
        saved = await updateNote(
          userId,
          note.id,
          {
            title: title.trim(),
            content,
            ue_id: ueId,
            subject_id: safeSubjectId,
            is_pinned: isPinned,
            created_at: note.created_at,
          },
          meta
        );
      } else {
        saved = await createNote(
          userId,
          {
            title: title.trim(),
            content,
            ue_id: ueId,
            subject_id: safeSubjectId,
            is_pinned: isPinned,
          },
          meta
        );
      }
      setDirty(false);
      onSaved(saved);
      onNotify(note ? 'Note mise à jour.' : 'Note créée avec succès.', 'success');
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Erreur d’enregistrement.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleDelete = async () => {
    if (!note) return;
    setDeleting(true);
    try {
      await deleteNote(userId, note.id);
      setConfirmDelete(false);
      onDeleted(note.id);
      onNotify('Note supprimée.', 'info');
      onClose();
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Erreur lors de la suppression.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportMd = () => {
    const safeFile = (title || 'note-sora')
      .toLowerCase()
      .replace(/[^a-z0-9éèêàâùûôîç]+/gi, '-')
      .replace(/(^-|-$)/g, '');
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeFile || 'note-sora'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const words = countWords(content);
  const minutes = estimateReadingMinutes(content);

  return (
    <>
      <FullscreenModal
        open={open}
        onClose={onClose}
        ariaLabel={note ? `Note : ${note.title}` : 'Nouvelle note'}
        header={
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer la modal plein écran"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
              <select
                aria-label="Unité d’enseignement"
                value={ueId}
                onChange={(e) => {
                  const nextUe = e.target.value;
                  setUeId(nextUe);
                  if (!subjects.some((s) => s.id === subjectId && s.ue_id === nextUe)) {
                    setSubjectId('');
                  }
                  setDirty(true);
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 flex-1 sm:flex-none max-w-[160px] sm:max-w-[200px] min-w-0 truncate outline-none focus:border-blue-600"
              >
                {ues.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} — {u.title}
                  </option>
                ))}
              </select>
              {ueSubjects.length > 0 && (
                <select
                  aria-label="Matière"
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value);
                    setDirty(true);
                  }}
                  className="hidden sm:block rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[200px] min-w-0 truncate outline-none focus:border-blue-600"
                >
                  <option value="">Général (toute l’UE)</option>
                  {ueSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code ? `${s.code} — ${s.name}` : s.name}
                    </option>
                  ))}
                </select>
              )}
              <span className="hidden xl:inline text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                {words} mots · {minutes} min
                {note?.updated_at ? ` · ${formatFrenchDateTime(note.updated_at)}` : ''}
                {dirty ? ' · Non enregistré' : ''}
              </span>
            </div>

            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {/* Segmented mode control */}
              <div className="hidden md:flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(
                  [
                    { id: 'edit', label: 'Édition' },
                    { id: 'split', label: 'Côte à côte' },
                    { id: 'preview', label: 'Lecture' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMode(tab.id)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      mode === tab.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsPinned((p) => !p);
                  setDirty(true);
                }}
                title={isPinned ? 'Désépingler la note' : 'Épingler la note'}
                className={`${btnGhostCls} ${isPinned ? 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60' : ''}`}
              >
                <Pin className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleExportMd}
                title="Télécharger en Markdown (.md)"
                className={btnGhostCls}
              >
                <Download className="w-4 h-4" />
              </button>

              {note && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  title="Supprimer la note"
                  className="inline-flex items-center justify-center px-2.5 py-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                aria-label={saving ? 'Enregistrement…' : 'Enregistrer'}
                className={`${btnPrimaryCls} px-3 sm:px-4`}
              >
                <Save className="w-4 h-4" />
                <span className="hidden sm:inline">{saving ? 'Enregistrement…' : 'Enregistrer'}</span>
              </button>
            </div>
          </div>
        }
      >
        {/* Title strip */}
        <div className="px-4 sm:px-6 lg:px-10 py-3 sm:py-4 border-b border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-950">
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setDirty(true);
            }}
            placeholder="Titre de votre note de cours…"
            className="w-full max-w-[1200px] mx-auto block font-display text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white bg-transparent border-0 outline-none placeholder:text-slate-300 dark:placeholder:text-slate-700"
          />
          {ueSubjects.length > 0 && (
            <div className="mt-2 sm:hidden">
              <select
                aria-label="Matière"
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setDirty(true);
                }}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none focus:border-blue-600"
              >
                <option value="">Matière : Général (toute l’UE)</option>
                {ueSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code ? `${s.code} — ${s.name}` : s.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="mt-2 md:hidden flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
              {(
                [
                  { id: 'edit', label: 'Édition' },
                  { id: 'preview', label: 'Lecture' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md ${
                    mode === tab.id || (mode === 'split' && tab.id === 'edit')
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
              {words} mots · {minutes} min
            </span>
          </div>
        </div>

        {/* Editor / Preview Body */}
        <div className="flex-1 min-h-0 flex">
          {(mode === 'edit' || mode === 'split') && (
            <div
              className={`${
                mode === 'split' ? 'w-full md:w-1/2 md:border-r border-slate-200 dark:border-slate-800' : 'w-full'
              } flex flex-col min-h-0 bg-slate-50/60 dark:bg-slate-950`}
            >
              <textarea
                aria-label="Contenu Markdown de la note"
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  setDirty(true);
                }}
                placeholder="Écrivez votre note en Markdown (# Titre, **gras**, - liste, ```code```)…"
                className="flex-1 w-full resize-none bg-transparent p-4 sm:p-6 lg:px-10 text-[15px] leading-[1.7] font-mono text-slate-800 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-600"
              />
            </div>
          )}

          {(mode === 'preview' || mode === 'split') && (
            <div
              className={`${
                mode === 'split' ? 'hidden md:block md:w-1/2' : 'w-full'
              } overflow-y-auto bg-white dark:bg-slate-950 p-4 sm:p-6 lg:p-10`}
            >
              <div className={mode === 'preview' ? 'max-w-[760px] mx-auto' : 'max-w-[720px]'}>
                <MarkdownView content={content} />
              </div>
            </div>
          )}
        </div>
      </FullscreenModal>

      <ConfirmModal
        open={confirmDelete}
        title="Supprimer cette note ?"
        description={`La note « ${note?.title ?? ''} » sera définitivement supprimée de votre espace Firestore.`}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
