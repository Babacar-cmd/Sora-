import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  GraduationCap,
  Home,
  Lock,
  Menu,
  Moon,
  Pencil,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { HomeGate } from './components/HomeGate';
import { SoraLogo } from './components/SoraLogo';
import { DashboardView } from './components/DashboardView';
import { UeView } from './components/UeView';
import { SoutenanceView } from './components/SoutenanceView';
import { MotivationView } from './components/MotivationView';
import { NoteFullscreenModal } from './components/NoteFullscreenModal';
import { DocumentFullscreenModal } from './components/DocumentFullscreenModal';
import { SettingsModal } from './components/SettingsModal';
import {
  ConfirmModal,
  Modal,
  ToastStack,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  inputCompactCls,
  labelCls,
} from './components/FlowbiteUI';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { auth, parseFirestoreErrorMessage } from './lib/firebase';
import {
  clearAllAcademicData,
  createSemester,
  createUe,
  deleteSemesterCascade,
  deleteUeCascade,
  ensureUserProfile,
  loadWorkspaceData,
  updateSemester,
  updateUe,
} from './lib/firestoreStore';
import type {
  ActiveRoute,
  DocumentItem,
  Note,
  OverviewData,
  Semester,
  Subject,
  ToastMessage,
  UE,
} from './types';

export default function App() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sora_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('sora_theme', dark ? 'dark' : 'light');
    } catch {
      // Ignore storage error
    }
  }, [dark]);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [route, setRoute] = useState<ActiveRoute>({ view: 'dashboard' });
  const [expandedSemesters, setExpandedSemesters] = useState<Record<string, boolean>>({});
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileMenuOpen]);

  // Fullscreen modals
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [defaultNoteUeId, setDefaultNoteUeId] = useState<string | undefined>(undefined);
  const [defaultNoteSubjectId, setDefaultNoteSubjectId] = useState<string | undefined>(undefined);
  const [activeDoc, setActiveDoc] = useState<DocumentItem | null>(null);

  // Settings modal
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Semester / UE creation modals
  const [semModalOpen, setSemModalOpen] = useState(false);
  const [editingSem, setEditingSem] = useState<Semester | null>(null);
  const [savingSem, setSavingSem] = useState(false);
  const [semForm, setSemForm] = useState({ code: '', title: '', academic_year: '2026-2027', description: '' });
  const [deletingSem, setDeletingSem] = useState<Semester | null>(null);
  const [deletingSemLoading, setDeletingSemLoading] = useState(false);
  const [deletingUe, setDeletingUe] = useState<UE | null>(null);
  const [deletingUeLoading, setDeletingUeLoading] = useState(false);
  const [confirmClearAllSemesters, setConfirmClearAllSemesters] = useState(false);
  const [clearingAllSemesters, setClearingAllSemesters] = useState(false);

  const [ueModalOpen, setUeModalOpen] = useState(false);
  const [editingUe, setEditingUe] = useState<UE | null>(null);
  const [savingUe, setSavingUe] = useState(false);
  const [ueForm, setUeForm] = useState({
    semester_id: '',
    code: '',
    title: '',
    subject: '',
    professor: '',
    credits: 4,
    description: '',
  });

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const notify = useCallback((message: string, tone: ToastMessage['tone'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const loadWorkspace = useCallback(
    async (uid: string) => {
      setLoadingWorkspace(true);
      try {
        const res = await loadWorkspaceData(uid);
        setOverview(res.overview);
        setNotes(res.notes);
        setDocuments(res.documents);
        setSubjects(res.subjects);
        setExpandedSemesters((prev) => {
          const next = { ...prev };
          for (const s of res.overview.semesters) {
            if (next[s.id] === undefined) next[s.id] = true;
          }
          return next;
        });
      } catch (err) {
        notify(parseFirestoreErrorMessage(err, 'Erreur de chargement.'), 'error');
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        try {
          await ensureUserProfile(user);
        } catch (err) {
          notify(parseFirestoreErrorMessage(err, 'Erreur d’initialisation du profil.'), 'error');
        }
        await loadWorkspace(user.uid);
      } else {
        setOverview(null);
        setNotes([]);
        setDocuments([]);
        setSubjects([]);
        setExpandedSemesters({});
      }
    });
    return () => unsubscribe();
  }, [loadWorkspace, notify]);

  const handleAuthenticated = async (targetRoute?: ActiveRoute) => {
    if (targetRoute) {
      setRoute(targetRoute);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore sign-out error
    }
    setOverview(null);
    setNotes([]);
    setDocuments([]);
    setSubjects([]);
    setRoute({ view: 'dashboard' });
  };

  const navigate = (nextRoute: ActiveRoute) => {
    setRoute(nextRoute);
    setMobileMenuOpen(false);
  };

  const openNewNote = (ueId?: string, subjectId?: string) => {
    const fallbackUe =
      ueId ?? (route.view === 'ue' ? route.ueId : overview?.ues[0]?.id);
    if (!fallbackUe) {
      notify('Créez d’abord un semestre et une unité d’enseignement.', 'info');
      return;
    }
    setEditingNote(null);
    setDefaultNoteUeId(fallbackUe);
    setDefaultNoteSubjectId(subjectId);
    setNoteModalOpen(true);
  };

  const openExistingNote = (note: Note) => {
    setEditingNote(note);
    setDefaultNoteUeId(note.ue_id);
    setDefaultNoteSubjectId(note.subject_id || undefined);
    setNoteModalOpen(true);
  };

  const refreshOverviewSilent = () => {
    if (!authUser) return;
    loadWorkspaceData(authUser.uid)
      .then((res) => {
        setOverview(res.overview);
        setNotes(res.notes);
        setDocuments(res.documents);
        setSubjects(res.subjects);
      })
      .catch(() => undefined);
  };

  const handleNoteSaved = (saved: Note) => {
    setEditingNote(saved);
    setNotes((prev) => {
      const exists = prev.some((n) => n.id === saved.id);
      const updated = exists ? prev.map((n) => (n.id === saved.id ? saved : n)) : [saved, ...prev];
      return updated.sort((a, b) => {
        if (b.is_pinned !== a.is_pinned) return b.is_pinned - a.is_pinned;
        return b.updated_at.localeCompare(a.updated_at);
      });
    });
    refreshOverviewSilent();
  };

  const handleNoteDeleted = (noteId: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    refreshOverviewSilent();
  };

  const handleDocCreated = (doc: DocumentItem) => {
    setDocuments((prev) => [doc, ...prev]);
    refreshOverviewSilent();
  };

  const handleDocDeleted = (docId: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
    refreshOverviewSilent();
  };

  const handleSubjectCreated = (subj: Subject) => {
    setSubjects((prev) => [...prev, subj]);
    refreshOverviewSilent();
  };

  const handleSubjectUpdated = (subj: Subject) => {
    setSubjects((prev) => prev.map((s) => (s.id === subj.id ? subj : s)));
    setNotes((prev) =>
      prev.map((n) =>
        n.subject_id === subj.id
          ? { ...n, subject_name: subj.name, subject_code: subj.code }
          : n
      )
    );
    setDocuments((prev) =>
      prev.map((d) =>
        d.subject_id === subj.id
          ? { ...d, subject_name: subj.name, subject_code: subj.code }
          : d
      )
    );
    refreshOverviewSilent();
  };

  const handleSubjectDeleted = (subjectId: string) => {
    setSubjects((prev) => prev.filter((s) => s.id !== subjectId));
    setNotes((prev) =>
      prev.map((n) =>
        n.subject_id === subjectId
          ? { ...n, subject_id: '', subject_name: undefined, subject_code: undefined }
          : n
      )
    );
    setDocuments((prev) =>
      prev.map((d) =>
        d.subject_id === subjectId
          ? { ...d, subject_id: '', subject_name: undefined, subject_code: undefined }
          : d
      )
    );
    refreshOverviewSilent();
  };

  const openCreateSemester = () => {
    setUeModalOpen(false);
    setEditingUe(null);
    setEditingSem(null);
    setSemForm({ code: '', title: '', academic_year: '2026-2027', description: '' });
    setSemModalOpen(true);
  };

  const openEditSemester = (sem: Semester) => {
    setUeModalOpen(false);
    setEditingUe(null);
    setEditingSem(sem);
    setSemForm({
      code: sem.code,
      title: sem.title,
      academic_year: sem.academic_year,
      description: sem.description,
    });
    setSemModalOpen(true);
  };

  const handleSaveSemester = async (e: FormEvent) => {
    e.preventDefault();
    if (savingSem || !authUser) return;
    setSavingSem(true);
    try {
      if (editingSem) {
        const updated = await updateSemester(authUser.uid, editingSem.id, semForm);
        setOverview((prev) =>
          prev
            ? {
                ...prev,
                semesters: prev.semesters.map((s) =>
                  s.id === updated.id ? { ...s, ...updated } : s
                ),
              }
            : prev
        );
        notify(`Semestre ${semForm.code} mis à jour.`, 'success');
      } else {
        const created = await createSemester(
          authUser.uid,
          semForm,
          (overview?.semesters.length ?? 0) + 1
        );
        setOverview((prev) =>
          prev
            ? {
                ...prev,
                semesters: [
                  ...prev.semesters,
                  { ...created, ue_count: 0, note_count: 0, doc_count: 0 },
                ],
                counts: { ...prev.counts, semesters: prev.counts.semesters + 1 },
              }
            : prev
        );
        setExpandedSemesters((prev) => ({ ...prev, [created.id]: true }));
        notify(`Semestre ${created.code} ajouté.`, 'success');
      }
      setSemModalOpen(false);
      setEditingSem(null);
      setSemForm({ code: '', title: '', academic_year: '2026-2027', description: '' });
      await loadWorkspace(authUser.uid);
    } catch (err) {
      notify(parseFirestoreErrorMessage(err, 'Erreur d’enregistrement.'), 'error');
    } finally {
      setSavingSem(false);
    }
  };

  const handleDeleteSemester = async () => {
    if (!deletingSem || !authUser) return;
    setDeletingSemLoading(true);
    try {
      await deleteSemesterCascade(authUser.uid, deletingSem.id);
      setDeletingSem(null);
      setRoute({ view: 'dashboard' });
      await loadWorkspace(authUser.uid);
      notify('Semestre supprimé.', 'info');
    } catch (err) {
      notify(parseFirestoreErrorMessage(err, 'Suppression impossible.'), 'error');
    } finally {
      setDeletingSemLoading(false);
    }
  };

  const handleDeleteUe = async () => {
    if (!deletingUe || !authUser) return;
    setDeletingUeLoading(true);
    try {
      await deleteUeCascade(authUser.uid, deletingUe.id);
      const deletedId = deletingUe.id;
      setDeletingUe(null);
      if (route.view === 'ue' && route.ueId === deletedId) {
        setRoute({ view: 'dashboard' });
      }
      await loadWorkspace(authUser.uid);
      notify('Unité d’enseignement supprimée.', 'info');
    } catch (err) {
      notify(parseFirestoreErrorMessage(err, 'Suppression impossible.'), 'error');
    } finally {
      setDeletingUeLoading(false);
    }
  };

  const handleClearAllSemesters = async () => {
    if (!authUser) return;
    setClearingAllSemesters(true);
    try {
      await clearAllAcademicData(authUser.uid);
      setConfirmClearAllSemesters(false);
      setExpandedSemesters({});
      setNotes([]);
      setDocuments([]);
      setSubjects([]);
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              semesters: [],
              ues: [],
              recentNotes: [],
              counts: { ...prev.counts, semesters: 0, ues: 0, notes: 0, documents: 0, subjects: 0 },
            }
          : prev
      );
      if (route.view === 'ue') {
        setRoute({ view: 'dashboard' });
      }
      await loadWorkspace(authUser.uid);
      notify('Tous les semestres et UE ont été supprimés.', 'info');
    } catch (err) {
      notify(parseFirestoreErrorMessage(err, 'Suppression impossible.'), 'error');
    } finally {
      setClearingAllSemesters(false);
    }
  };

  const openCreateUe = (semesterId: string) => {
    setSemModalOpen(false);
    setEditingSem(null);
    setEditingUe(null);
    const validSemId = semesterId || overview?.semesters[0]?.id || '';
    setUeForm({
      semester_id: validSemId,
      code: '',
      title: '',
      subject: '',
      professor: '',
      credits: 4,
      description: '',
    });
    setUeModalOpen(true);
  };

  const openEditUe = (ue: UE) => {
    setSemModalOpen(false);
    setEditingSem(null);
    setEditingUe(ue);
    setUeForm({
      semester_id: ue.semester_id,
      code: ue.code,
      title: ue.title,
      subject: ue.subject ?? '',
      professor: ue.professor,
      credits: ue.credits,
      description: ue.description,
    });
    setUeModalOpen(true);
  };

  const handleSaveUe = async (e: FormEvent) => {
    e.preventDefault();
    if (savingUe || !authUser) return;
    const selectedSem = !editingUe
      ? overview?.semesters.find((s) => s.id === ueForm.semester_id) ?? overview?.semesters[0]
      : undefined;
    if (!editingUe && !selectedSem) {
      notify('Veuillez d’abord sélectionner ou créer un semestre.', 'error');
      return;
    }
    setSavingUe(true);
    try {
      if (editingUe) {
        await updateUe(authUser.uid, editingUe.id, ueForm);
        notify('UE mise à jour.', 'success');
      } else {
        const created = await createUe(
          authUser.uid,
          {
            semester_id: selectedSem!.id,
            code: ueForm.code,
            title: ueForm.title,
            subject: ueForm.subject,
            professor: ueForm.professor,
            credits: ueForm.credits,
            description: ueForm.description,
          },
          (overview?.ues.filter((u) => u.semester_id === selectedSem!.id).length ?? 0) + 1
        );
        setOverview((prev) =>
          prev
            ? {
                ...prev,
                ues: [...prev.ues, { ...created, note_count: 0, doc_count: 0, subject_count: 0 }],
                counts: { ...prev.counts, ues: prev.counts.ues + 1 },
              }
            : prev
        );
        setRoute({ view: 'ue', ueId: created.id });
        notify(`Unité ${created.code} créée.`, 'success');
      }
      setUeModalOpen(false);
      setEditingUe(null);
      setUeForm({
        semester_id: '',
        code: '',
        title: '',
        subject: '',
        professor: '',
        credits: 4,
        description: '',
      });
      await loadWorkspace(authUser.uid);
    } catch (err) {
      notify(parseFirestoreErrorMessage(err, 'Erreur d’enregistrement.'), 'error');
    } finally {
      setSavingUe(false);
    }
  };

  // Boot loading
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <SoraLogo size="lg" />
      </div>
    );
  }

  // Unauthenticated Home / Google Sign-In Gate
  if (!authUser) {
    return (
      <>
        <HomeGate
          dark={dark}
          onToggleDark={() => setDark((d) => !d)}
          onAuthenticated={handleAuthenticated}
        />
        <ToastStack
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  const activeUe =
    route.view === 'ue' ? overview?.ues.find((u) => u.id === route.ueId) : undefined;
  const activeSemester = activeUe
    ? overview?.semesters.find((s) => s.id === activeUe.semester_id)
    : undefined;

  const breadcrumbLabel = (() => {
    if (route.view === 'dashboard') return 'Tableau de bord';
    if (route.view === 'all-notes') return 'Toutes les notes';
    if (route.view === 'all-docs') return 'Documents';
    if (route.view === 'soutenance') return 'Soutenance de mémoire';
    if (route.view === 'motivation') return 'Motivation';
    if (route.view === 'ue' && activeUe) {
      return `${activeSemester?.code ?? ''} / ${activeUe.code}`;
    }
    return 'Sora+';
  })();

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button type="button" onClick={() => navigate({ view: 'dashboard' })} className="text-left">
          <SoraLogo size="sm" />
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Fermer le menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {/* Core links */}
        <div className="space-y-1">
          {[
            { id: 'dashboard', label: 'Tableau de bord', icon: Home, active: route.view === 'dashboard' },
            { id: 'all-notes', label: 'Toutes les notes', icon: BookOpen, active: route.view === 'all-notes' },
            { id: 'all-docs', label: 'Documents', icon: FolderOpen, active: route.view === 'all-docs' },
            { id: 'soutenance', label: 'Soutenance', icon: GraduationCap, active: route.view === 'soutenance' },
            { id: 'motivation', label: 'Motivation', icon: Sparkles, active: route.view === 'motivation' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate({ view: item.id as ActiveRoute['view'] } as ActiveRoute)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  item.active
                    ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Semesters & UE Accordion */}
        <div className="space-y-2">
          <div className="px-3 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Semestres &amp; UE
            </span>
            <div className="flex items-center gap-0.5">
              {(overview?.semesters.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmClearAllSemesters(true)}
                  title="Supprimer tous les semestres et UE"
                  aria-label="Supprimer tous les semestres et UE"
                  className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={openCreateSemester}
                title="Ajouter un semestre"
                aria-label="Ajouter un semestre"
                className="p-1 rounded text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-1">
            {(overview?.semesters ?? []).length === 0 && (
              <button
                type="button"
                onClick={openCreateSemester}
                className="w-full text-left px-3 py-2 rounded-lg text-xs text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
              >
                + Créer votre premier semestre
              </button>
            )}
            {(overview?.semesters ?? []).map((sem) => {
              const isOpen = expandedSemesters[sem.id] ?? true;
              const semUes = (overview?.ues ?? []).filter((u) => u.semester_id === sem.id);
              return (
                <div key={sem.id} className="space-y-0.5">
                  <div className="group flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/70">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSemesters((prev) => ({ ...prev, [sem.id]: !isOpen }))
                      }
                      className="flex-1 flex items-center gap-2 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 min-w-0"
                    >
                      {isOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      <span
                        className="truncate"
                        title={`${sem.code} — ${sem.title} (${sem.academic_year})`}
                      >
                        {sem.code} · {sem.title.replace(/^Semestre \d+\s*[—-]\s*/i, '') || sem.academic_year}
                      </span>
                    </button>
                    <div className="flex items-center gap-0.5 opacity-80 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditSemester(sem)}
                        title="Modifier le semestre"
                        aria-label={`Modifier ${sem.code}`}
                        className="p-1 rounded text-slate-400 hover:text-blue-700 dark:hover:text-blue-400"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openCreateUe(sem.id)}
                        title="Ajouter une UE"
                        aria-label={`Ajouter une UE à ${sem.code}`}
                        className="p-1 rounded text-slate-400 hover:text-blue-700 dark:hover:text-blue-400"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingSem(sem)}
                        title="Supprimer le semestre"
                        aria-label={`Supprimer ${sem.code}`}
                        className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="pl-5 pr-1 space-y-0.5">
                      {semUes.map((ue) => {
                        const active = route.view === 'ue' && route.ueId === ue.id;
                        return (
                          <div
                            key={ue.id}
                            className={`group/ue flex items-center gap-1 rounded-lg transition-colors ${
                              active
                                ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => navigate({ view: 'ue', ueId: ue.id })}
                              className={`flex-1 text-left px-2.5 py-1.5 text-[13px] flex items-center justify-between gap-2 min-w-0 ${
                                active ? 'font-medium' : ''
                              }`}
                            >
                              <span className="truncate">{ue.title}</span>
                              <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                                {ue.note_count ?? 0}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeletingUe(ue);
                              }}
                              title={`Supprimer ${ue.code}`}
                              aria-label={`Supprimer ${ue.code}`}
                              className="p-1 mr-1 rounded text-slate-400 opacity-80 lg:opacity-0 lg:group-hover/ue:opacity-100 focus-visible:opacity-100 hover:text-red-600 dark:hover:text-red-400 shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => openCreateUe(sem.id)}
                        className="w-full text-left px-2.5 py-1 rounded-lg text-xs text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
                      >
                        + Nouvelle UE
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-1 shrink-0">
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <Settings className="w-4 h-4 shrink-0" />
          <span>Paramètres</span>
        </button>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <Lock className="w-4 h-4 shrink-0" />
          <span>Se déconnecter</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:block w-[264px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-2xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 h-14 sm:h-16 px-3 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={() => {
                  setGlobalSearch('');
                  navigate({ view: 'dashboard' });
                }}
                className="hidden sm:inline text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
              >
                Sora+
              </button>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <span className="font-medium text-slate-900 dark:text-white truncate">
                {breadcrumbLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div className="hidden md:flex relative w-52 lg:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => {
                  setGlobalSearch(e.target.value);
                  if (e.target.value && route.view !== 'all-notes' && route.view !== 'all-docs' && route.view !== 'ue') {
                    setRoute({ view: 'all-notes' });
                  }
                }}
                placeholder="Rechercher…"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-600"
              />
            </div>

            <button
              type="button"
              onClick={() => navigate({ view: 'all-notes' })}
              aria-label="Rechercher dans les notes"
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label={dark ? 'Activer le thème clair' : 'Activer le thème sombre'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => openNewNote()}
              className={btnPrimaryCls}
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nouvelle note</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1360px] 2xl:max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
          {loadingWorkspace || !overview ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800" />
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
                <div className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
                <div className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
              </div>
            </div>
          ) : route.view === 'dashboard' ? (
            <DashboardView
              overview={overview}
              onNavigate={navigate}
              onOpenNote={openExistingNote}
              onNewNote={openNewNote}
              onNewSemester={openCreateSemester}
              onEditSemester={openEditSemester}
              onDeleteSemester={(sem) => setDeletingSem(sem)}
              onNewUe={openCreateUe}
              onDeleteUe={(ue) => setDeletingUe(ue)}
              onClearAllSemesters={() => setConfirmClearAllSemesters(true)}
            />
          ) : route.view === 'soutenance' ? (
            <SoutenanceView
              userId={authUser.uid}
              onThesisChanged={refreshOverviewSilent}
              onNotify={notify}
            />
          ) : route.view === 'motivation' ? (
            <MotivationView userId={authUser.uid} onNotify={notify} />
          ) : (
            <UeView
              mode={route.view}
              userId={authUser.uid}
              ue={activeUe}
              ues={overview.ues}
              semesters={overview.semesters}
              notes={notes}
              documents={documents}
              subjects={subjects}
              globalSearch={globalSearch}
              onOpenNote={openExistingNote}
              onNewNote={openNewNote}
              onOpenDocument={setActiveDoc}
              onDocumentCreated={handleDocCreated}
              onSubjectCreated={handleSubjectCreated}
              onSubjectUpdated={handleSubjectUpdated}
              onSubjectDeleted={handleSubjectDeleted}
              onEditUe={openEditUe}
              onUeDeleted={async () => {
                setRoute({ view: 'dashboard' });
                await loadWorkspace(authUser.uid);
              }}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Fullscreen Note Modal */}
      <NoteFullscreenModal
        open={noteModalOpen}
        userId={authUser.uid}
        note={editingNote}
        defaultUeId={defaultNoteUeId}
        defaultSubjectId={defaultNoteSubjectId}
        ues={overview?.ues ?? []}
        semesters={overview?.semesters ?? []}
        subjects={subjects}
        onClose={() => setNoteModalOpen(false)}
        onSaved={handleNoteSaved}
        onDeleted={handleNoteDeleted}
        onNotify={notify}
      />

      {/* Fullscreen Document Viewer Modal */}
      <DocumentFullscreenModal
        open={Boolean(activeDoc)}
        userId={authUser.uid}
        document={activeDoc}
        onClose={() => setActiveDoc(null)}
        onDeleted={handleDocDeleted}
        onNotify={notify}
      />

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        userId={authUser.uid}
        userDisplayName={authUser.displayName}
        userEmail={authUser.email}
        hasAcademicData={(overview?.semesters.length ?? 0) > 0 || (overview?.ues.length ?? 0) > 0}
        onClearAllSemesters={() => {
          setSettingsOpen(false);
          setConfirmClearAllSemesters(true);
        }}
        onClose={() => setSettingsOpen(false)}
        onNotify={notify}
      />

      {/* Create / Edit Semester Modal — strictly for semesters */}
      <Modal
        key="semester-modal"
        open={semModalOpen}
        onClose={() => {
          setSemModalOpen(false);
          setEditingSem(null);
        }}
        title={editingSem ? 'Modifier le semestre' : 'Ajouter un semestre'}
        subtitle="Créez une période académique (ex. Semestre 1, Semestre 2) dans laquelle vous rangerez vos UE."
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setSemModalOpen(false);
                setEditingSem(null);
              }}
              className={`${btnSecondaryCls} w-full sm:w-auto`}
            >
              Annuler
            </button>
            <button
              type="submit"
              form="semester-form"
              disabled={savingSem}
              className={`${btnPrimaryCls} w-full sm:w-auto`}
            >
              {savingSem
                ? 'Enregistrement…'
                : editingSem
                  ? 'Mettre à jour le semestre'
                  : 'Créer le semestre'}
            </button>
          </div>
        }
      >
        <form id="semester-form" onSubmit={handleSaveSemester} autoComplete="off" className="space-y-3.5">
          <div>
            <label htmlFor="sem-title" className={labelCls}>
              Nom du semestre
            </label>
            <input
              id="sem-title"
              name="semester_title"
              type="text"
              value={semForm.title}
              onChange={(e) => setSemForm({ ...semForm, title: e.target.value })}
              placeholder="Ex. Semestre 1 — Informatique"
              className={inputCls}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sem-code" className={labelCls}>
                Code du semestre
              </label>
              <input
                id="sem-code"
                name="semester_code"
                type="text"
                value={semForm.code}
                onChange={(e) => setSemForm({ ...semForm, code: e.target.value })}
                placeholder="Ex. S1"
                className={inputCls}
                required
              />
            </div>
            <div>
              <label htmlFor="sem-year" className={labelCls}>
                Année universitaire
              </label>
              <input
                id="sem-year"
                name="semester_academic_year"
                type="text"
                value={semForm.academic_year}
                onChange={(e) => setSemForm({ ...semForm, academic_year: e.target.value })}
                placeholder="Ex. 2026-2027"
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label htmlFor="sem-desc" className={labelCls}>
              Objectifs ou remarques (optionnel)
            </label>
            <textarea
              id="sem-desc"
              name="semester_description"
              rows={2}
              value={semForm.description}
              onChange={(e) => setSemForm({ ...semForm, description: e.target.value })}
              className={`${inputCls} resize-none`}
            />
          </div>
        </form>
      </Modal>

      {/* Create / Edit UE Modal — strictly for UEs & subjects */}
      <Modal
        key="ue-modal"
        open={ueModalOpen}
        onClose={() => {
          setUeModalOpen(false);
          setEditingUe(null);
        }}
        title={editingUe ? 'Modifier l’unité d’enseignement' : 'Ajouter une UE'}
        subtitle="Rattachez une unité d’enseignement et sa matière à un semestre existant."
        footer={
          (overview?.semesters.length ?? 0) === 0 && !editingUe ? (
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setUeModalOpen(false)}
                className={`${btnSecondaryCls} w-full sm:w-auto`}
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={openCreateSemester}
                className={`${btnPrimaryCls} w-full sm:w-auto`}
              >
                Créer un semestre
              </button>
            </div>
          ) : (
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  setUeModalOpen(false);
                  setEditingUe(null);
                }}
                className={`${btnSecondaryCls} w-full sm:w-auto`}
              >
                Annuler
              </button>
              <button
                type="submit"
                form="ue-form"
                disabled={savingUe}
                className={`${btnPrimaryCls} w-full sm:w-auto`}
              >
                {savingUe
                  ? 'Enregistrement…'
                  : editingUe
                    ? 'Mettre à jour l’UE'
                    : 'Ajouter l’UE'}
              </button>
            </div>
          )
        }
      >
        {(overview?.semesters.length ?? 0) === 0 && !editingUe ? (
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Vous devez d’abord créer un semestre avant de pouvoir y ajouter une unité d’enseignement.
          </p>
        ) : (
          <form id="ue-form" onSubmit={handleSaveUe} autoComplete="off" className="space-y-3">
            <div>
              <label htmlFor="ue-sem" className={labelCls}>
                Semestre de rattachement
              </label>
              <select
                id="ue-sem"
                name="ue_semester_id"
                disabled={Boolean(editingUe)}
                value={ueForm.semester_id}
                onChange={(e) => setUeForm({ ...ueForm, semester_id: e.target.value })}
                className={inputCompactCls}
                required
              >
                {(overview?.semesters ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title && s.title.trim().toLowerCase() !== s.code.trim().toLowerCase()
                      ? `${s.code} — ${s.title}`
                      : s.code}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ue-title" className={labelCls}>
                Intitulé de l’UE
              </label>
              <input
                id="ue-title"
                name="ue_title"
                type="text"
                value={ueForm.title}
                onChange={(e) => setUeForm({ ...ueForm, title: e.target.value })}
                placeholder="Ex. Intelligence Artificielle Appliquée"
                className={inputCompactCls}
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ue-subject" className={labelCls}>
                  Matière
                </label>
                <input
                  id="ue-subject"
                  name="ue_subject"
                  type="text"
                  value={ueForm.subject}
                  onChange={(e) => setUeForm({ ...ueForm, subject: e.target.value })}
                  placeholder="Ex. Algorithmique"
                  className={inputCompactCls}
                />
              </div>
              <div>
                <label htmlFor="ue-prof" className={labelCls}>
                  Enseignant(e)
                </label>
                <input
                  id="ue-prof"
                  name="ue_professor"
                  type="text"
                  value={ueForm.professor}
                  onChange={(e) => setUeForm({ ...ueForm, professor: e.target.value })}
                  placeholder="Ex. Dr. Ndiaye"
                  className={inputCompactCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ue-code" className={labelCls}>
                  Code de l’UE
                </label>
                <input
                  id="ue-code"
                  name="ue_code"
                  type="text"
                  value={ueForm.code}
                  onChange={(e) => setUeForm({ ...ueForm, code: e.target.value })}
                  placeholder="Ex. UE-101"
                  className={inputCompactCls}
                  required
                />
              </div>
              <div>
                <label htmlFor="ue-ects" className={labelCls}>
                  Crédits ECTS
                </label>
                <input
                  id="ue-ects"
                  name="ue_credits"
                  type="number"
                  min={0}
                  max={30}
                  value={ueForm.credits}
                  onChange={(e) => setUeForm({ ...ueForm, credits: Number(e.target.value) })}
                  className={inputCompactCls}
                />
              </div>
            </div>
            <div>
              <label htmlFor="ue-desc" className={labelCls}>
                Programme / notes sur l’UE (optionnel)
              </label>
              <textarea
                id="ue-desc"
                name="ue_description"
                rows={2}
                value={ueForm.description}
                onChange={(e) => setUeForm({ ...ueForm, description: e.target.value })}
                className={`${inputCompactCls} resize-none`}
              />
            </div>
          </form>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deletingSem)}
        title="Supprimer ce semestre ?"
        description={`Le semestre ${deletingSem?.code ?? ''} ainsi que toutes ses unités d’enseignement, matières, notes et documents associés seront définitivement supprimés.`}
        loading={deletingSemLoading}
        onConfirm={handleDeleteSemester}
        onCancel={() => setDeletingSem(null)}
      />

      <ConfirmModal
        open={Boolean(deletingUe)}
        title="Supprimer cette UE ?"
        description={`L’unité d’enseignement ${deletingUe?.code ?? ''} (${deletingUe?.title ?? ''}) ainsi que toutes ses matières, notes et documents associés seront définitivement supprimés.`}
        loading={deletingUeLoading}
        onConfirm={handleDeleteUe}
        onCancel={() => setDeletingUe(null)}
      />

      <ConfirmModal
        open={confirmClearAllSemesters}
        title="Supprimer tous les semestres et UE ?"
        description="Tous vos semestres, unités d’enseignement, matières, notes et documents associés seront définitivement supprimés. Ils ne seront pas recréés automatiquement au rechargement."
        loading={clearingAllSemesters}
        onConfirm={handleClearAllSemesters}
        onCancel={() => setConfirmClearAllSemesters(false)}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
