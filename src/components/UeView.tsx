import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  BookMarked,
  Eye,
  FileText,
  FolderPlus,
  LayoutGrid,
  Link2,
  List,
  Pencil,
  Pin,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ConfirmModal,
  Modal,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  inputCompactCls,
  labelCls,
} from './FlowbiteUI';
import {
  docTypeLabel,
  estimateReadingMinutes,
  formatBytes,
  formatFrenchDate,
} from '../lib/format';
import {
  createDocument,
  createSubject,
  deleteSubject,
  deleteUeCascade,
  updateSubject,
} from '../lib/firestoreStore';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import type { DocumentItem, Note, Semester, Subject, UE } from '../types';

const FLATLAY_IMAGE = '/src/assets/images/sora_workspace_flatlay_1797852890827.jpg';

interface UeViewProps {
  mode: 'ue' | 'all-notes' | 'all-docs';
  userId: string;
  ue?: UE;
  ues: UE[];
  semesters: Semester[];
  notes: Note[];
  documents: DocumentItem[];
  subjects: Subject[];
  globalSearch: string;
  onOpenNote: (note: Note) => void;
  onNewNote: (ueId?: string, subjectId?: string) => void;
  onOpenDocument: (doc: DocumentItem) => void;
  onDocumentCreated: (doc: DocumentItem) => void;
  onSubjectCreated: (subj: Subject) => void;
  onSubjectUpdated: (subj: Subject) => void;
  onSubjectDeleted: (subjectId: string) => void;
  onEditUe?: (ue: UE) => void;
  onUeDeleted?: (ueId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function UeView({
  mode,
  userId,
  ue,
  ues,
  semesters,
  notes,
  documents,
  subjects,
  globalSearch,
  onOpenNote,
  onNewNote,
  onOpenDocument,
  onDocumentCreated,
  onSubjectCreated,
  onSubjectUpdated,
  onSubjectDeleted,
  onEditUe,
  onUeDeleted,
  onNotify,
}: UeViewProps) {
  const [activeTab, setActiveTab] = useState<'notes' | 'docs' | 'subjects'>(
    mode === 'all-docs' ? 'docs' : 'notes'
  );
  const [layout, setLayout] = useState<'grid' | 'table'>('grid');
  const [localSearch, setLocalSearch] = useState('');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');
  const [selectedDocSubjectFilter, setSelectedDocSubjectFilter] = useState<string>('all');
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docMode, setDocMode] = useState<'file' | 'link'>('file');
  const [docTitle, setDocTitle] = useState('');
  const [docUeId, setDocUeId] = useState<string>(ue?.id ?? ues[0]?.id ?? '');
  const [docSubjectId, setDocSubjectId] = useState<string>('');
  const [docUrl, setDocUrl] = useState('');
  const [docDesc, setDocDesc] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmDeleteUe, setConfirmDeleteUe] = useState(false);
  const [deletingUe, setDeletingUe] = useState(false);
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [savingSubject, setSavingSubject] = useState(false);
  const [subjectForm, setSubjectForm] = useState({
    name: '',
    code: '',
    professor: '',
    hours: '',
    description: '',
  });
  const [deletingSubject, setDeletingSubject] = useState<Subject | null>(null);
  const [deletingSubjectLoading, setDeletingSubjectLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setActiveTab(mode === 'all-docs' ? 'docs' : 'notes');
    setLocalSearch('');
    setSelectedSubjectFilter('all');
    setSelectedDocSubjectFilter('all');
  }, [mode, ue?.id]);

  const effectiveTab = mode === 'all-notes' ? 'notes' : mode === 'all-docs' ? 'docs' : activeTab;
  const searchQuery = (localSearch || globalSearch).trim().toLowerCase();

  const ueSubjects = useMemo(
    () => (mode === 'ue' && ue ? subjects.filter((s) => s.ue_id === ue.id) : []),
    [mode, ue, subjects]
  );

  const ueNotes = useMemo(
    () => (mode === 'ue' && ue ? notes.filter((n) => n.ue_id === ue.id) : notes),
    [mode, ue, notes]
  );

  const filteredNotes = useMemo(() => {
    let list = ueNotes;
    if (mode === 'ue' && ue && selectedSubjectFilter !== 'all') {
      if (selectedSubjectFilter === 'none') {
        list = list.filter((n) => !n.subject_id);
      } else {
        list = list.filter((n) => n.subject_id === selectedSubjectFilter);
      }
    }
    if (searchQuery) {
      list = list.filter(
        (n) =>
          n.title.toLowerCase().includes(searchQuery) ||
          n.content.toLowerCase().includes(searchQuery) ||
          (n.ue_title ?? '').toLowerCase().includes(searchQuery) ||
          (n.ue_code ?? '').toLowerCase().includes(searchQuery) ||
          (n.subject_name ?? '').toLowerCase().includes(searchQuery)
      );
    }
    return list;
  }, [mode, ue, ueNotes, selectedSubjectFilter, searchQuery]);

  const noteCountForSubject = (subjectId: string) =>
    notes.filter((n) => n.subject_id === subjectId).length;

  const generalUeNoteCount = useMemo(
    () => (mode === 'ue' && ue ? ueNotes.filter((n) => !n.subject_id).length : 0),
    [mode, ue, ueNotes]
  );

  const activeFilterSubjectId =
    mode === 'ue' && selectedSubjectFilter !== 'all' && selectedSubjectFilter !== 'none'
      ? selectedSubjectFilter
      : undefined;

  const activeFilterSubjectName = useMemo(
    () =>
      activeFilterSubjectId
        ? ueSubjects.find((s) => s.id === activeFilterSubjectId)?.name
        : undefined,
    [activeFilterSubjectId, ueSubjects]
  );

  const ueDocs = useMemo(
    () => (mode === 'ue' && ue ? documents.filter((d) => d.ue_id === ue.id) : documents),
    [mode, ue, documents]
  );

  const filteredDocs = useMemo(() => {
    let list = ueDocs;
    if (mode === 'ue' && ue && selectedDocSubjectFilter !== 'all') {
      if (selectedDocSubjectFilter === 'none') {
        list = list.filter((d) => !d.subject_id);
      } else {
        list = list.filter((d) => d.subject_id === selectedDocSubjectFilter);
      }
    }
    if (searchQuery) {
      list = list.filter(
        (d) =>
          d.title.toLowerCase().includes(searchQuery) ||
          d.description.toLowerCase().includes(searchQuery) ||
          d.file_name.toLowerCase().includes(searchQuery) ||
          (d.ue_code ?? '').toLowerCase().includes(searchQuery) ||
          (d.subject_name ?? '').toLowerCase().includes(searchQuery)
      );
    }
    return list;
  }, [mode, ue, ueDocs, selectedDocSubjectFilter, searchQuery]);

  const docCountForSubject = (subjectId: string) =>
    documents.filter((d) => d.subject_id === subjectId).length;

  const generalUeDocCount = useMemo(
    () => (mode === 'ue' && ue ? ueDocs.filter((d) => !d.subject_id).length : 0),
    [mode, ue, ueDocs]
  );

  const activeFilterDocSubjectId =
    mode === 'ue' && selectedDocSubjectFilter !== 'all' && selectedDocSubjectFilter !== 'none'
      ? selectedDocSubjectFilter
      : undefined;

  const activeFilterDocSubjectName = useMemo(
    () =>
      activeFilterDocSubjectId
        ? ueSubjects.find((s) => s.id === activeFilterDocSubjectId)?.name
        : undefined,
    [activeFilterDocSubjectId, ueSubjects]
  );

  const docModalSubjects = useMemo(
    () => subjects.filter((s) => s.ue_id === docUeId),
    [subjects, docUeId]
  );

  const filteredSubjects = useMemo(() => {
    if (mode !== 'ue' || !ue) return [];
    let list = ueSubjects;
    if (searchQuery) {
      list = list.filter(
        (s) =>
          s.name.toLowerCase().includes(searchQuery) ||
          s.code.toLowerCase().includes(searchQuery) ||
          s.professor.toLowerCase().includes(searchQuery) ||
          s.description.toLowerCase().includes(searchQuery)
      );
    }
    return list;
  }, [mode, ue, ueSubjects, searchQuery]);

  const ueSubjectCount = ueSubjects.length;

  const openCreateSubject = () => {
    if (!ue) return;
    setEditingSubject(null);
    setSubjectForm({ name: '', code: '', professor: '', hours: '', description: '' });
    setSubjectModalOpen(true);
  };

  const openEditSubject = (subj: Subject) => {
    setEditingSubject(subj);
    setSubjectForm({
      name: subj.name,
      code: subj.code,
      professor: subj.professor,
      hours: subj.hours > 0 ? String(subj.hours) : '',
      description: subj.description,
    });
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = async (e: FormEvent) => {
    e.preventDefault();
    if (savingSubject || !ue) return;
    if (!subjectForm.name.trim()) {
      onNotify('Veuillez saisir le nom de la matière.', 'error');
      return;
    }
    const parsedHours = subjectForm.hours.trim() === '' ? 0 : Number(subjectForm.hours);
    const safeHours = Number.isFinite(parsedHours) ? Math.max(0, Math.min(500, parsedHours)) : 0;

    setSavingSubject(true);
    try {
      if (editingSubject) {
        const updated = await updateSubject(userId, editingSubject.id, {
          ue_id: editingSubject.ue_id,
          name: subjectForm.name,
          code: subjectForm.code,
          professor: subjectForm.professor,
          hours: safeHours,
          description: subjectForm.description,
          sort_order: editingSubject.sort_order,
          created_at: editingSubject.created_at,
        });
        onSubjectUpdated(updated);
        onNotify(`Matière « ${updated.name} » mise à jour.`, 'success');
      } else {
        const nextOrder = subjects.filter((s) => s.ue_id === ue.id).length + 1;
        const created = await createSubject(
          userId,
          {
            ue_id: ue.id,
            name: subjectForm.name,
            code: subjectForm.code,
            professor: subjectForm.professor,
            hours: safeHours,
            description: subjectForm.description,
          },
          nextOrder
        );
        onSubjectCreated(created);
        setActiveTab('subjects');
        onNotify(`Matière « ${created.name} » ajoutée à ${ue.code}.`, 'success');
      }
      setSubjectModalOpen(false);
      setEditingSubject(null);
      setSubjectForm({ name: '', code: '', professor: '', hours: '', description: '' });
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Erreur lors de l’enregistrement.'), 'error');
    } finally {
      setSavingSubject(false);
    }
  };

  const handleConfirmDeleteSubject = async () => {
    if (!deletingSubject) return;
    setDeletingSubjectLoading(true);
    try {
      await deleteSubject(userId, deletingSubject.id);
      const removedId = deletingSubject.id;
      setDeletingSubject(null);
      if (selectedSubjectFilter === removedId) {
        setSelectedSubjectFilter('all');
      }
      if (selectedDocSubjectFilter === removedId) {
        setSelectedDocSubjectFilter('all');
      }
      onSubjectDeleted(removedId);
      onNotify('Matière supprimée. Les notes et documents associés restent dans l’UE.', 'info');
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Impossible de supprimer cette matière.'), 'error');
    } finally {
      setDeletingSubjectLoading(false);
    }
  };

  const openDocModal = (subjectId?: string) => {
    const fallbackUeId = ue?.id ?? ues[0]?.id ?? '';
    if (!fallbackUeId) {
      onNotify('Créez d’abord un semestre et une unité d’enseignement.', 'info');
      return;
    }
    const candidateSubjId = subjectId ?? activeFilterDocSubjectId ?? '';
    const validSubj =
      candidateSubjId && subjects.some((s) => s.id === candidateSubjId && s.ue_id === fallbackUeId)
        ? candidateSubjId
        : '';
    setDocUeId(fallbackUeId);
    setDocSubjectId(validSubj);
    setDocTitle('');
    setDocUrl('');
    setDocDesc('');
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setDocMode('file');
    setDocModalOpen(true);
  };

  const handleAddDocument = async (e: FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim()) {
      onNotify('Veuillez saisir un titre pour ce document.', 'error');
      return;
    }
    if (!docUeId) {
      onNotify('Veuillez sélectionner une unité d’enseignement.', 'error');
      return;
    }

    setUploading(true);
    try {
      if (docMode === 'file') {
        if (!selectedFile) {
          onNotify('Veuillez choisir un fichier à importer.', 'error');
          setUploading(false);
          return;
        }
        if (selectedFile.size > 10 * 1024 * 1024) {
          onNotify('Le fichier dépasse la limite maximale de 10 Mo.', 'error');
          setUploading(false);
          return;
        }
      }

      const targetUe = ues.find((u) => u.id === docUeId);
      const targetSem = targetUe ? semesters.find((s) => s.id === targetUe.semester_id) : undefined;
      const validSubject = docSubjectId
        ? subjects.find((s) => s.id === docSubjectId && s.ue_id === docUeId)
        : undefined;
      const created = await createDocument(
        userId,
        {
          ue_id: docUeId,
          subject_id: validSubject?.id ?? '',
          title: docTitle.trim(),
          description: docDesc.trim(),
          external_url: docMode === 'link' ? docUrl.trim() : undefined,
          file: docMode === 'file' ? selectedFile : null,
        },
        {
          ue_code: targetUe?.code,
          ue_title: targetUe?.title,
          semester_id: targetSem?.id,
          semester_code: targetSem?.code,
          subject_name: validSubject?.name,
          subject_code: validSubject?.code,
        }
      );
      onDocumentCreated(created);
      setDocModalOpen(false);
      onNotify('Document ajouté avec succès.', 'success');
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Erreur lors de l’ajout.'), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteUe = async () => {
    if (!ue || !onUeDeleted) return;
    setDeletingUe(true);
    try {
      await deleteUeCascade(userId, ue.id);
      setConfirmDeleteUe(false);
      onUeDeleted(ue.id);
      onNotify('Unité d’enseignement supprimée.', 'info');
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Impossible de supprimer cette UE.'), 'error');
    } finally {
      setDeletingUe(false);
    }
  };

  const pageTitle =
    mode === 'ue' && ue
      ? ue.title
      : mode === 'all-notes'
        ? 'Toutes les notes'
        : 'Bibliothèque documentaire';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {mode === 'ue' && ue
              ? `${ue.code}${ueSubjectCount > 0 ? ` · ${ueSubjectCount} matière${ueSubjectCount > 1 ? 's' : ''}` : ue.subject ? ` · ${ue.subject}` : ''} · ${ue.credits} ECTS${ue.professor ? ` · ${ue.professor}` : ''}`
              : mode === 'all-notes'
                ? `${filteredNotes.length} fiche${filteredNotes.length > 1 ? 's' : ''} de cours`
                : `${filteredDocs.length} ressource${filteredDocs.length > 1 ? 's' : ''} enregistrée${filteredDocs.length > 1 ? 's' : ''}`}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white headline-balance">
            {pageTitle}
          </h1>
          {mode === 'ue' && ue?.description && (
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
              {ue.description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {mode === 'ue' && ue && onEditUe && (
            <>
              <button
                type="button"
                onClick={() => onEditUe(ue)}
                className={btnSecondaryCls}
                title="Modifier l’UE"
              >
                <Pencil className="w-4 h-4" />
                <span className="hidden sm:inline">Modifier</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteUe(true)}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 hover:border-red-300 dark:hover:text-red-400 transition-colors"
                aria-label="Supprimer cette UE"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
          {effectiveTab === 'subjects' ? (
            <button type="button" onClick={openCreateSubject} className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              <span>Ajouter une matière</span>
            </button>
          ) : effectiveTab === 'docs' ? (
            <>
              {mode === 'ue' && ue && (
                <button
                  type="button"
                  onClick={openCreateSubject}
                  title="Ajouter une matière"
                  aria-label="Ajouter une matière"
                  className={btnSecondaryCls}
                >
                  <BookMarked className="w-4 h-4" />
                  <span className="hidden sm:inline">Matière</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openDocModal(activeFilterDocSubjectId)}
                className={btnPrimaryCls}
              >
                <FolderPlus className="w-4 h-4" />
                <span>Ajouter un document</span>
              </button>
            </>
          ) : (
            <>
              {mode === 'ue' && ue && (
                <button
                  type="button"
                  onClick={openCreateSubject}
                  title="Ajouter une matière"
                  aria-label="Ajouter une matière"
                  className={btnSecondaryCls}
                >
                  <BookMarked className="w-4 h-4" />
                  <span className="hidden sm:inline">Matière</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openDocModal(activeFilterDocSubjectId)}
                className={btnSecondaryCls}
              >
                <FolderPlus className="w-4 h-4" />
                <span className="hidden sm:inline">Document</span>
              </button>
              <button
                type="button"
                onClick={() => onNewNote(ue?.id, activeFilterSubjectId)}
                className={btnPrimaryCls}
              >
                <Plus className="w-4 h-4" />
                <span>Nouvelle note</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Controls Bar: Segmented Tabs + Search + View Switch */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          {mode === 'ue' && (
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit max-w-full overflow-x-auto shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('notes')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                  activeTab === 'notes'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Notes ({filteredNotes.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('docs')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                  activeTab === 'docs'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Documents ({filteredDocs.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('subjects')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                  activeTab === 'subjects'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Matières ({filteredSubjects.length})
              </button>
            </div>
          )}

          <div className="relative w-full sm:max-w-xs min-w-0 flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder={
                effectiveTab === 'notes'
                  ? 'Filtrer les notes…'
                  : effectiveTab === 'subjects'
                    ? 'Filtrer les matières…'
                    : 'Filtrer les documents…'
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-600"
            />
          </div>

          {mode === 'ue' && effectiveTab === 'notes' && ueSubjects.length > 0 && (
            <select
              aria-label="Filtrer par matière"
              value={selectedSubjectFilter}
              onChange={(e) => setSelectedSubjectFilter(e.target.value)}
              className="w-full sm:w-auto sm:max-w-[230px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 outline-none focus:border-blue-600"
            >
              <option value="all">Toutes les matières ({ueNotes.length})</option>
              {ueSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({noteCountForSubject(s.id)})
                </option>
              ))}
              {generalUeNoteCount > 0 && (
                <option value="none">Général sans matière ({generalUeNoteCount})</option>
              )}
            </select>
          )}

          {mode === 'ue' && effectiveTab === 'docs' && ueSubjects.length > 0 && (
            <select
              aria-label="Filtrer les documents par matière"
              value={selectedDocSubjectFilter}
              onChange={(e) => setSelectedDocSubjectFilter(e.target.value)}
              className="w-full sm:w-auto sm:max-w-[230px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 outline-none focus:border-blue-600"
            >
              <option value="all">Toutes les matières ({ueDocs.length})</option>
              {ueSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({docCountForSubject(s.id)})
                </option>
              ))}
              {generalUeDocCount > 0 && (
                <option value="none">Général sans matière ({generalUeDocCount})</option>
              )}
            </select>
          )}
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit shrink-0">
          <button
            type="button"
            onClick={() => setLayout('grid')}
            aria-label="Vue grille"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
              layout === 'grid'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Grille</span>
          </button>
          <button
            type="button"
            onClick={() => setLayout('table')}
            aria-label="Vue tableau"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
              layout === 'table'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Liste</span>
          </button>
        </div>
      </div>

      {/* Content */}
      {effectiveTab === 'notes' ? (
        filteredNotes.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden grid md:grid-cols-12 items-center">
            <div className="md:col-span-7 p-6 sm:p-10">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {activeFilterSubjectName
                  ? `Aucune note pour « ${activeFilterSubjectName} »`
                  : selectedSubjectFilter === 'none'
                    ? 'Aucune note générale sans matière'
                    : 'Aucune note trouvée'}
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
                {activeFilterSubjectName
                  ? `Rédigez votre première fiche de cours rattachée à la matière « ${activeFilterSubjectName} ».`
                  : 'Créez une nouvelle note en Markdown pour capitaliser vos cours, schémas de code et points d’examen en lecture plein écran.'}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                {(searchQuery || selectedSubjectFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setLocalSearch('');
                      setSelectedSubjectFilter('all');
                    }}
                    className={btnSecondaryCls}
                  >
                    Tout afficher
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNewNote(ue?.id, activeFilterSubjectId)}
                  className={btnPrimaryCls}
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {activeFilterSubjectName ? 'Écrire une note' : 'Créer une première note'}
                  </span>
                </button>
              </div>
            </div>
            <div className="md:col-span-5 h-48 md:h-full relative hidden md:block">
              <img
                src={FLATLAY_IMAGE}
                alt="Cahier et dossiers d’archives minimalistes"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        ) : layout === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
            {filteredNotes.map((note) => {
              const snippet = note.content
                .replace(/```[\s\S]*?```/g, ' ')
                .replace(/[#>*_`|]/g, '')
                .replace(/\s+/g, ' ')
                .trim();
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => onOpenNote(note)}
                  className="group text-left p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-600/60 dark:hover:border-blue-500/60 transition-colors flex flex-col justify-between gap-4 min-h-[168px]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className="truncate">
                        {mode !== 'ue' && note.semester_code ? `${note.semester_code} · ` : ''}
                        {note.ue_code ?? ''}
                        {note.subject_name ? ` · ${note.subject_name}` : ''}
                      </span>
                      {note.is_pinned ? (
                        <Pin className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                      ) : null}
                    </div>
                    <h3 className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-white leading-snug group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors line-clamp-2">
                      {note.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {snippet || 'Note vide — cliquez pour commencer la rédaction.'}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{formatFrenchDate(note.updated_at)}</span>
                    <span>{estimateReadingMinutes(note.content)} min</span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <table className="w-full min-w-[560px] text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="px-4 py-3">Titre</th>
                  <th className="px-4 py-3 whitespace-nowrap">Matière</th>
                  <th className="px-4 py-3 whitespace-nowrap">UE</th>
                  <th className="px-4 py-3 whitespace-nowrap text-right">Lecture</th>
                  <th className="px-4 py-3 whitespace-nowrap text-right">Mise à jour</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredNotes.map((note) => (
                  <tr
                    key={note.id}
                    onClick={() => onOpenNote(note)}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      <span className="inline-flex items-center gap-2">
                        {note.is_pinned ? (
                          <Pin className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                        ) : null}
                        <span className="line-clamp-1">{note.title}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 max-w-[180px] truncate">
                      {note.subject_name || 'Général'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono">
                      {note.ue_code}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap text-right tabular-nums">
                      {estimateReadingMinutes(note.content)} min
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap text-right tabular-nums">
                      {formatFrenchDate(note.updated_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : effectiveTab === 'subjects' ? (
        filteredSubjects.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
            <BookMarked className="w-8 h-8 mx-auto text-slate-400 mb-3" />
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {searchQuery ? 'Aucune matière trouvée' : 'Aucune matière dans cette UE'}
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Ajoutez les matières qui composent « {ue?.title ?? 'cette UE'} » avec leur enseignant et leur volume horaire.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setLocalSearch('')}
                  className={btnSecondaryCls}
                >
                  Effacer le filtre
                </button>
              )}
              <button type="button" onClick={openCreateSubject} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                <span>Ajouter une matière</span>
              </button>
            </div>
          </div>
        ) : layout === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
            {filteredSubjects.map((subj) => {
              const count = noteCountForSubject(subj.id);
              const docCount = docCountForSubject(subj.id);
              return (
                <div
                  key={subj.id}
                  className="group relative p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-600/50 dark:hover:border-blue-500/50 transition-colors flex flex-col justify-between gap-4 min-h-[188px]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-mono font-medium text-blue-700 dark:text-blue-400 tabular-nums">
                        {subj.code || ue?.code || 'MAT'}
                      </span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditSubject(subj)}
                          title={`Modifier ${subj.name}`}
                          aria-label={`Modifier ${subj.name}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-blue-700 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-950/50 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingSubject(subj)}
                          title={`Supprimer ${subj.name}`}
                          aria-label={`Supprimer ${subj.name}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <h3 className="mt-1.5 font-display text-base font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2">
                      {subj.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                      {subj.professor || 'Enseignant non précisé'}
                      {subj.hours > 0 ? ` · ${subj.hours} h` : ''}
                    </p>
                    {subj.description && (
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {subj.description}
                      </p>
                    )}
                  </div>
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs tabular-nums">
                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSubjectFilter(subj.id);
                          setActiveTab('notes');
                        }}
                        className="text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 font-medium transition-colors whitespace-nowrap"
                      >
                        {count} note{count > 1 ? 's' : ''}
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocSubjectFilter(subj.id);
                          setActiveTab('docs');
                        }}
                        className="text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 font-medium transition-colors whitespace-nowrap"
                      >
                        {docCount} document{docCount > 1 ? 's' : ''}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onNewNote(ue?.id, subj.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Nouvelle note</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openDocModal(subj.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        <span>Ajouter un document</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <table className="w-full min-w-[780px] text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="px-4 py-3">Matière</th>
                  <th className="px-4 py-3 whitespace-nowrap">Code</th>
                  <th className="px-4 py-3 whitespace-nowrap">Enseignant(e)</th>
                  <th className="px-4 py-3 whitespace-nowrap text-right">Volume</th>
                  <th className="px-4 py-3 whitespace-nowrap text-right">Notes</th>
                  <th className="px-4 py-3 whitespace-nowrap text-right">Documents</th>
                  <th className="px-4 py-3 whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredSubjects.map((subj) => {
                  const count = noteCountForSubject(subj.id);
                  const docCount = docCountForSubject(subj.id);
                  return (
                    <tr
                      key={subj.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-white">{subj.name}</p>
                        {subj.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                            {subj.description}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono">
                        {subj.code || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {subj.professor || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap text-right tabular-nums">
                        {subj.hours > 0 ? `${subj.hours} h` : '—'}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-right tabular-nums">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSubjectFilter(subj.id);
                            setActiveTab('notes');
                          }}
                          className="font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          {count} note{count > 1 ? 's' : ''}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-right tabular-nums">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDocSubjectFilter(subj.id);
                            setActiveTab('docs');
                          }}
                          className="font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          {docCount} doc{docCount > 1 ? 's' : ''}
                        </button>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onNewNote(ue?.id, subj.id)}
                            title={`Nouvelle note pour ${subj.name}`}
                            aria-label={`Nouvelle note pour ${subj.name}`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Nouvelle note</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openDocModal(subj.id)}
                            title={`Ajouter un document pour ${subj.name}`}
                            aria-label={`Ajouter un document pour ${subj.name}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
                          >
                            <FolderPlus className="w-3.5 h-3.5" />
                            <span>Ajouter un document</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditSubject(subj)}
                            aria-label={`Modifier ${subj.name}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-blue-700 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-950/50 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingSubject(subj)}
                            aria-label={`Supprimer ${subj.name}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : filteredDocs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <FileText className="w-8 h-8 mx-auto text-slate-400 mb-3" />
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {activeFilterDocSubjectName
              ? `Aucun document pour « ${activeFilterDocSubjectName} »`
              : selectedDocSubjectFilter === 'none'
                ? 'Aucun document général sans matière'
                : 'Aucun document enregistré'}
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {activeFilterDocSubjectName
              ? `Ajoutez un support PDF, un fichier ou un lien externe rattaché à la matière « ${activeFilterDocSubjectName} ».`
              : 'Importez un support PDF, un diaporama, une image ou ajoutez un lien externe de référence.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {(searchQuery || selectedDocSubjectFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setLocalSearch('');
                  setSelectedDocSubjectFilter('all');
                }}
                className={btnSecondaryCls}
              >
                Tout afficher
              </button>
            )}
            <button
              type="button"
              onClick={() => openDocModal(activeFilterDocSubjectId)}
              className={btnPrimaryCls}
            >
              <FolderPlus className="w-4 h-4" />
              <span>Ajouter un document</span>
            </button>
          </div>
        </div>
      ) : layout === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
          {filteredDocs.map((doc) => (
            <button
              key={doc.id}
              type="button"
              onClick={() => onOpenDocument(doc)}
              className="group text-left p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-600/60 dark:hover:border-blue-500/60 transition-colors flex flex-col justify-between gap-4 min-h-[156px]"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span className="truncate">
                    {mode !== 'ue' && doc.semester_code ? `${doc.semester_code} · ` : ''}
                    {doc.ue_code}
                    {doc.subject_name ? ` · ${doc.subject_name}` : ''} · {docTypeLabel(doc.doc_type)}
                  </span>
                  {doc.has_file ? (
                    <FileText className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </div>
                <h3 className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-white leading-snug group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors line-clamp-2">
                  {doc.title}
                </h3>
                {doc.description && (
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {doc.description}
                  </p>
                )}
              </div>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span className="truncate">
                  {formatFrenchDate(doc.created_at)} ·{' '}
                  {doc.has_file ? formatBytes(doc.file_size) : 'Lien externe'}
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 shrink-0">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Voir</span>
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full min-w-[640px] text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3 whitespace-nowrap">Matière</th>
                <th className="px-4 py-3 whitespace-nowrap">Type</th>
                <th className="px-4 py-3 whitespace-nowrap">UE</th>
                <th className="px-4 py-3 whitespace-nowrap text-right">Taille</th>
                <th className="px-4 py-3 whitespace-nowrap text-right">Date</th>
                <th className="px-4 py-3 whitespace-nowrap text-right">Aperçu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredDocs.map((doc) => (
                <tr
                  key={doc.id}
                  onClick={() => onOpenDocument(doc)}
                  className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white line-clamp-1">
                    {doc.title}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 max-w-[180px] truncate">
                    {doc.subject_name || 'Général'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {docTypeLabel(doc.doc_type)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono">
                    {doc.ue_code}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap text-right tabular-nums">
                    {doc.has_file ? formatBytes(doc.file_size) : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap text-right tabular-nums">
                    {formatFrenchDate(doc.created_at)}
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap text-right">
                    <span className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400">
                      <Eye className="w-3.5 h-3.5" />
                      <span>Voir</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Document Modal */}
      <Modal
        open={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title="Ajouter un document"
        subtitle="Importez un fichier local (jusqu’à 10 Mo) ou référencez un lien externe synchronisé sur tous vos appareils."
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setDocModalOpen(false)}
              className={`${btnSecondaryCls} w-full sm:w-auto`}
            >
              Annuler
            </button>
            <button
              type="submit"
              form="document-form"
              disabled={uploading}
              className={`${btnPrimaryCls} w-full sm:w-auto`}
            >
              {uploading ? 'Importation…' : 'Enregistrer'}
            </button>
          </div>
        }
      >
        <form id="document-form" onSubmit={handleAddDocument} className="space-y-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-full">
            <button
              type="button"
              onClick={() => setDocMode('file')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                docMode === 'file'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Importer un fichier
            </button>
            <button
              type="button"
              onClick={() => setDocMode('link')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                docMode === 'link'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Lien externe (URL)
            </button>
          </div>

          <div>
            <label htmlFor="doc-title" className={labelCls}>
              Titre du document
            </label>
            <input
              id="doc-title"
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Ex. Polycopié CM2 — Modèle relationnel"
              className={inputCompactCls}
              required
            />
          </div>

          <div>
            <label htmlFor="doc-ue" className={labelCls}>
              Unité d’enseignement
            </label>
            <select
              id="doc-ue"
              value={docUeId}
              onChange={(e) => {
                const nextUeId = e.target.value;
                setDocUeId(nextUeId);
                if (
                  docSubjectId &&
                  !subjects.some((s) => s.id === docSubjectId && s.ue_id === nextUeId)
                ) {
                  setDocSubjectId('');
                }
              }}
              className={inputCompactCls}
            >
              {ues.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.title}
                </option>
              ))}
            </select>
          </div>

          {docModalSubjects.length > 0 && (
            <div>
              <label htmlFor="doc-subject" className={labelCls}>
                Matière (optionnel)
              </label>
              <select
                id="doc-subject"
                value={docSubjectId}
                onChange={(e) => setDocSubjectId(e.target.value)}
                className={inputCompactCls}
              >
                <option value="">Général (toute l’UE)</option>
                {docModalSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code ? `${s.code} — ` : ''}
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {docMode === 'file' ? (
            <div>
              <label className={labelCls}>Fichier (PDF, Image, DOCX, PPTX, TXT, MD, ZIP)</label>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-blue-600 dark:hover:border-blue-500 p-5 text-center transition-colors"
              >
                <Upload className="w-5 h-5 mx-auto text-slate-500 dark:text-slate-400 mb-2" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {selectedFile ? selectedFile.name : 'Choisir un fichier sur votre ordinateur'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {selectedFile ? formatBytes(selectedFile.size) : 'Taille maximale : 10 Mo · Conservé dans ce navigateur'}
                </p>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.txt,.md,.csv,.json,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setSelectedFile(file);
                  if (file && !docTitle.trim()) {
                    setDocTitle(file.name.replace(/\.[^.]+$/, ''));
                  }
                  e.target.value = '';
                }}
              />
            </div>
          ) : (
            <div>
              <label htmlFor="doc-url" className={labelCls}>
                URL de la ressource
              </label>
              <input
                id="doc-url"
                type="url"
                value={docUrl}
                onChange={(e) => setDocUrl(e.target.value)}
                placeholder="https://…"
                className={inputCompactCls}
                required
              />
            </div>
          )}

          <div>
            <label htmlFor="doc-desc" className={labelCls}>
              Description (optionnel)
            </label>
            <textarea
              id="doc-desc"
              rows={2}
              value={docDesc}
              onChange={(e) => setDocDesc(e.target.value)}
              placeholder="Résumé rapide du contenu ou consignes de révision…"
              className={`${inputCompactCls} resize-none`}
            />
          </div>
        </form>
      </Modal>

      {/* Create / Edit Subject Modal */}
      <Modal
        key="subject-modal"
        open={subjectModalOpen}
        onClose={() => {
          setSubjectModalOpen(false);
          setEditingSubject(null);
        }}
        title={editingSubject ? 'Modifier la matière' : 'Ajouter une matière'}
        subtitle={
          ue
            ? `Rattachée à l’UE ${ue.code} — ${ue.title}.`
            : 'Ajoutez une matière à cette unité d’enseignement.'
        }
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setSubjectModalOpen(false);
                setEditingSubject(null);
              }}
              className={`${btnSecondaryCls} w-full sm:w-auto`}
            >
              Annuler
            </button>
            <button
              type="submit"
              form="subject-form"
              disabled={savingSubject}
              className={`${btnPrimaryCls} w-full sm:w-auto`}
            >
              {savingSubject
                ? 'Enregistrement…'
                : editingSubject
                  ? 'Mettre à jour'
                  : 'Ajouter la matière'}
            </button>
          </div>
        }
      >
        <form id="subject-form" onSubmit={handleSaveSubject} autoComplete="off" className="space-y-3">
          <div>
            <label htmlFor="subj-name" className={labelCls}>
              Nom de la matière
            </label>
            <input
              id="subj-name"
              name="subject_name"
              type="text"
              value={subjectForm.name}
              onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
              placeholder="Ex. Virtualisation et conteneurs"
              className={inputCompactCls}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="subj-code" className={labelCls}>
                Code (optionnel)
              </label>
              <input
                id="subj-code"
                name="subject_code"
                type="text"
                value={subjectForm.code}
                onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
                placeholder="Ex. MAT-01"
                className={inputCompactCls}
              />
            </div>
            <div>
              <label htmlFor="subj-hours" className={labelCls}>
                Volume horaire (h)
              </label>
              <input
                id="subj-hours"
                name="subject_hours"
                type="number"
                min={0}
                max={500}
                step="any"
                value={subjectForm.hours}
                onChange={(e) => setSubjectForm({ ...subjectForm, hours: e.target.value })}
                placeholder="Ex. 24"
                className={inputCompactCls}
              />
            </div>
          </div>
          <div>
            <label htmlFor="subj-prof" className={labelCls}>
              Enseignant(e) (optionnel)
            </label>
            <input
              id="subj-prof"
              name="subject_professor"
              type="text"
              value={subjectForm.professor}
              onChange={(e) => setSubjectForm({ ...subjectForm, professor: e.target.value })}
              placeholder="Ex. Dr. Diop"
              className={inputCompactCls}
            />
          </div>
          <div>
            <label htmlFor="subj-desc" className={labelCls}>
              Programme / remarques (optionnel)
            </label>
            <textarea
              id="subj-desc"
              name="subject_description"
              rows={2}
              value={subjectForm.description}
              onChange={(e) => setSubjectForm({ ...subjectForm, description: e.target.value })}
              placeholder="Objectifs du cours, modalités d’examen…"
              className={`${inputCompactCls} resize-none`}
            />
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deletingSubject)}
        title="Supprimer cette matière ?"
        description={`La matière « ${deletingSubject?.name ?? ''} » sera supprimée de cette UE. Les notes et documents qui lui étaient rattachés seront conservés en tant qu’éléments généraux de l’UE.`}
        loading={deletingSubjectLoading}
        onConfirm={handleConfirmDeleteSubject}
        onCancel={() => setDeletingSubject(null)}
      />

      <ConfirmModal
        open={confirmDeleteUe}
        title="Supprimer cette unité d’enseignement ?"
        description={`Toutes les matières, notes et documents associés à « ${ue?.title ?? ''} » seront définitivement supprimés.`}
        loading={deletingUe}
        onConfirm={handleDeleteUe}
        onCancel={() => setConfirmDeleteUe(false)}
      />
    </div>
  );
}
