import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  ExternalLink,
  Plus,
  Printer,
  Save,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import {
  ConfirmModal,
  FullscreenModal,
  Modal,
  btnGhostCls,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  labelCls,
} from './FlowbiteUI';
import { MarkdownView } from './MarkdownView';
import {
  createThesisChapter,
  createThesisReference,
  createThesisTask,
  deleteThesisChapter,
  deleteThesisReference,
  deleteThesisTask,
  loadThesisData,
  reorderThesisChapters,
  saveThesisMeta,
  toggleThesisTask,
  updateThesisChapter,
} from '../lib/firestoreStore';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import {
  chapterStatusLabel,
  copyTextSafely,
  countWords,
  daysUntil,
  formatFrenchDate,
  safeExternalUrl,
} from '../lib/format';
import type { ChapterStatus, ThesisChapter, ThesisData, ThesisReference, ThesisTask } from '../types';

const THESIS_BANNER = '/src/assets/images/sora_thesis_cover_1797852888311.jpg';
const PHASES = ['Rédaction', 'Relecture', 'Diaporama', 'Répétition'];

interface SoutenanceViewProps {
  userId: string;
  onThesisChanged: () => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SoutenanceView({ userId, onThesisChanged, onNotify }: SoutenanceViewProps) {
  const [data, setData] = useState<ThesisData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'plan' | 'biblio' | 'checklist' | 'manuscript'>('plan');

  // Meta modal
  const [metaOpen, setMetaOpen] = useState(false);
  const [metaForm, setMetaForm] = useState({
    title: '',
    subtitle: '',
    student_name: '',
    supervisor: '',
    institution: '',
    defense_date: '',
    target_words: 12000,
    abstract: '',
    keywords: '',
  });

  // Chapter fullscreen editor modal
  const [activeChapter, setActiveChapter] = useState<ThesisChapter | null>(null);
  const [chMode, setChMode] = useState<'edit' | 'split' | 'preview'>('split');
  const [chTitle, setChTitle] = useState('');
  const [chNumber, setChNumber] = useState('');
  const [chStatus, setChStatus] = useState<ChapterStatus>('en_cours');
  const [chTarget, setChTarget] = useState(2500);
  const [chContent, setChContent] = useState('');
  const [chJury, setChJury] = useState('');
  const [chSaving, setChSaving] = useState(false);
  const [showJuryDrawer, setShowJuryDrawer] = useState(false);
  const [confirmDeleteCh, setConfirmDeleteCh] = useState(false);

  // Add Chapter modal
  const [newChOpen, setNewChOpen] = useState(false);
  const [newChTitle, setNewChTitle] = useState('');
  const [newChNumber, setNewChNumber] = useState('');
  const [newChTarget, setNewChTarget] = useState(2000);

  // Reference modal
  const [refOpen, setRefOpen] = useState(false);
  const [refForm, setRefForm] = useState({
    authors: '',
    year: '2026',
    title: '',
    venue: '',
    url: '',
    citation_key: '',
  });
  const [copiedRefId, setCopiedRefId] = useState<string | null>(null);

  // Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPhase, setTaskPhase] = useState('Rédaction');
  const [taskDate, setTaskDate] = useState('');

  const loadThesis = async () => {
    try {
      const res = await loadThesisData(userId);
      setData(res);
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Erreur de chargement du mémoire.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadThesis();
  }, [userId]);

  const totalWords = useMemo(
    () => (data?.chapters ?? []).reduce((sum, ch) => sum + countWords(ch.content), 0),
    [data]
  );

  const openChapter = (ch: ThesisChapter) => {
    setActiveChapter(ch);
    setChTitle(ch.title);
    setChNumber(ch.number);
    setChStatus(ch.status);
    setChTarget(ch.target_words);
    setChContent(ch.content);
    setChJury(ch.jury_notes);
    setChMode('split');
    setShowJuryDrawer(false);
  };

  const openMetaModal = () => {
    if (!data) return;
    setMetaForm({
      title: data.meta.title,
      subtitle: data.meta.subtitle,
      student_name: data.meta.student_name,
      supervisor: data.meta.supervisor,
      institution: data.meta.institution,
      defense_date: data.meta.defense_date,
      target_words: data.meta.target_words,
      abstract: data.meta.abstract,
      keywords: data.meta.keywords,
    });
    setMetaOpen(true);
  };

  const handleSaveMeta = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const updated = await saveThesisMeta(userId, metaForm);
      setData((prev) => (prev ? { ...prev, meta: updated } : prev));
      setMetaOpen(false);
      onThesisChanged();
      onNotify('Informations du mémoire enregistrées.', 'success');
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Erreur d’enregistrement.'), 'error');
    }
  };

  const handleSaveChapter = async () => {
    if (!activeChapter || !chTitle.trim()) return;
    setChSaving(true);
    try {
      const updated = await updateThesisChapter(userId, activeChapter.id, {
        number: chNumber.trim() || activeChapter.number,
        title: chTitle.trim(),
        status: chStatus,
        target_words: Number(chTarget) || 2000,
        content: chContent,
        jury_notes: chJury,
        sort_order: activeChapter.sort_order,
      });
      setActiveChapter(updated);
      setData((prev) =>
        prev
          ? { ...prev, chapters: prev.chapters.map((c) => (c.id === updated.id ? updated : c)) }
          : prev
      );
      onThesisChanged();
      onNotify('Chapitre enregistré.', 'success');
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Erreur d’enregistrement.'), 'error');
    } finally {
      setChSaving(false);
    }
  };

  useEffect(() => {
    if (!activeChapter) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveChapter();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleCreateChapter = async (e: FormEvent) => {
    e.preventDefault();
    if (!newChTitle.trim()) return;
    try {
      const created = await createThesisChapter(
        userId,
        {
          number: newChNumber.trim() || String((data?.chapters.length ?? 0) + 1).padStart(2, '0'),
          title: newChTitle.trim(),
          target_words: Number(newChTarget) || 2000,
          status: 'à_faire',
          content: `# ${newChTitle.trim()}\n\n`,
        },
        (data?.chapters.length ?? 0) + 1
      );
      setData((prev) => (prev ? { ...prev, chapters: [...prev.chapters, created] } : prev));
      setNewChOpen(false);
      setNewChTitle('');
      setNewChNumber('');
      onThesisChanged();
      onNotify('Chapitre ajouté au plan.', 'success');
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Erreur de création.'), 'error');
    }
  };

  const handleDeleteChapter = async () => {
    if (!activeChapter) return;
    try {
      await deleteThesisChapter(userId, activeChapter.id);
      const deletedId = activeChapter.id;
      setData((prev) =>
        prev ? { ...prev, chapters: prev.chapters.filter((c) => c.id !== deletedId) } : prev
      );
      setConfirmDeleteCh(false);
      setActiveChapter(null);
      onThesisChanged();
      onNotify('Chapitre supprimé.', 'info');
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Suppression impossible.'), 'error');
    }
  };

  const handleReorder = async (index: number, delta: -1 | 1) => {
    if (!data) return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= data.chapters.length) return;
    const next = [...data.chapters];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    const updatedOrder = next.map((c, idx) => ({ ...c, sort_order: idx + 1 }));
    setData({ ...data, chapters: updatedOrder });
    try {
      await reorderThesisChapters(
        userId,
        updatedOrder.map((ch) => ({ id: ch.id, sort_order: ch.sort_order }))
      );
    } catch {
      loadThesis();
    }
  };

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    try {
      const created = await createThesisTask(userId, {
        phase: taskPhase,
        title: taskTitle.trim(),
        due_date: taskDate,
      });
      setData((prev) => (prev ? { ...prev, tasks: [created, ...prev.tasks] } : prev));
      setTaskTitle('');
      setTaskDate('');
      onNotify('Tâche ajoutée à la préparation.', 'success');
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Erreur d’ajout.'), 'error');
    }
  };

  const handleToggleTask = async (task: ThesisTask) => {
    try {
      const updated = await toggleThesisTask(userId, task);
      setData((prev) =>
        prev ? { ...prev, tasks: prev.tasks.map((t) => (t.id === updated.id ? updated : t)) } : prev
      );
    } catch {
      onNotify('Mise à jour impossible.', 'error');
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await deleteThesisTask(userId, taskId);
      setData((prev) =>
        prev ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) } : prev
      );
    } catch {
      onNotify('Suppression impossible.', 'error');
    }
  };

  const handleAddReference = async (e: FormEvent) => {
    e.preventDefault();
    if (!refForm.authors.trim() || !refForm.title.trim()) return;
    try {
      const created = await createThesisReference(userId, refForm);
      setData((prev) =>
        prev ? { ...prev, references: [created, ...prev.references] } : prev
      );
      setRefOpen(false);
      setRefForm({ authors: '', year: '2026', title: '', venue: '', url: '', citation_key: '' });
      onNotify('Référence bibliographique ajoutée.', 'success');
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Erreur d’ajout.'), 'error');
    }
  };

  const handleDeleteReference = async (refId: string) => {
    try {
      await deleteThesisReference(userId, refId);
      setData((prev) =>
        prev ? { ...prev, references: prev.references.filter((r) => r.id !== refId) } : prev
      );
      onNotify('Référence supprimée.', 'info');
    } catch {
      onNotify('Suppression impossible.', 'error');
    }
  };

  const copyApaCitation = async (ref: ThesisReference) => {
    const apa = `${ref.authors} (${ref.year || 's.d.'}). ${ref.title}.${ref.venue ? ` ${ref.venue}.` : ''}${ref.url ? ` ${ref.url}` : ''}`;
    const ok = await copyTextSafely(apa);
    if (ok) {
      setCopiedRefId(ref.id);
      onNotify('Citation APA copiée.', 'success');
      setTimeout(() => setCopiedRefId(null), 1600);
    } else {
      onNotify('Copie impossible dans ce navigateur.', 'error');
    }
  };

  const handleExportThesisMd = () => {
    if (!data) return;
    const parts = [
      `# ${data.meta.title}`,
      data.meta.subtitle ? `\n*${data.meta.subtitle}*\n` : '',
      `- **Auteur** : ${data.meta.student_name || '—'}`,
      `- **Direction** : ${data.meta.supervisor || '—'}`,
      `- **Établissement** : ${data.meta.institution || '—'}`,
      `- **Date de soutenance** : ${data.meta.defense_date || '—'}`,
      `\n## Résumé\n\n${data.meta.abstract}\n`,
      ...data.chapters.map((ch) => `\n---\n\n<!-- Chapitre ${ch.number} : ${ch.title} -->\n\n${ch.content}\n`),
      `\n---\n\n## Bibliographie\n`,
      ...data.references.map(
        (r) => `- ${r.authors} (${r.year || 's.d.'}). *${r.title}*. ${r.venue}${r.url ? ` — ${r.url}` : ''}`
      ),
    ];
    const blob = new Blob([parts.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'memoire-soutenance-sora.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-52 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-10 w-80 rounded-lg bg-slate-200 dark:bg-slate-800" />
        <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  const remainingDays = daysUntil(data.meta.defense_date);
  const target = data.meta.target_words || 12000;
  const pct = Math.min(100, Math.round((totalWords / target) * 100));
  const doneTasks = data.tasks.filter((t) => t.is_done).length;

  return (
    <div className="space-y-7">
      {/* Cover Banner */}
      <section className="no-print relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 text-white">
        <img
          src={THESIS_BANNER}
          alt="Atrium de bibliothèque universitaire baigné de lumière"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/78 to-slate-950/55" />
        <div className="relative p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl">
            <p className="text-xs font-medium text-blue-200 tabular-nums">
              Espace Soutenance
              {data.meta.defense_date ? ` · ${formatFrenchDate(data.meta.defense_date)}` : ''}
              {remainingDays !== null && remainingDays >= 0 ? ` · J-${remainingDays}` : ''}
            </p>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight headline-balance">
              {data.meta.title}
            </h1>
            {data.meta.subtitle && (
              <p className="mt-2.5 text-sm sm:text-[15px] text-slate-200/90 max-w-2xl leading-relaxed">
                {data.meta.subtitle}
              </p>
            )}
            <p className="mt-4 text-xs text-slate-300 tabular-nums">
              {data.meta.student_name || 'Auteur non renseigné'} · Direction :{' '}
              {data.meta.supervisor || '—'} · {data.meta.institution || '—'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={openMetaModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 backdrop-blur-sm transition-colors whitespace-nowrap"
            >
              <Settings2 className="w-4 h-4" />
              <span>Fiche mémoire</span>
            </button>
            <button
              type="button"
              onClick={handleExportThesisMd}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-white text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Exporter (.md)</span>
            </button>
          </div>
        </div>
      </section>

      {/* Progress Row */}
      <section className="no-print grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Volume rédigé</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {totalWords.toLocaleString('fr-FR')}{' '}
            <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
              / {target.toLocaleString('fr-FR')} mots
            </span>
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div className="h-full rounded-full bg-blue-700 dark:bg-blue-500 transition-all duration-300" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Chapitres finalisés</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {data.chapters.filter((c) => c.status === 'terminé').length} / {data.chapters.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {data.references.length} référence{data.references.length > 1 ? 's' : ''} bibliographique
            {data.references.length > 1 ? 's' : ''}
          </p>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Préparation orale</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {doneTasks} / {data.tasks.length} tâches
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {remainingDays === null
              ? 'Définissez votre date de soutenance'
              : remainingDays > 0
                ? `${remainingDays} jours restants avant le jury`
                : 'Jour J ou date dépassée'}
          </p>
        </div>
      </section>

      {/* Segmented Navigation Tabs */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-x-auto max-w-full">
          {(
            [
              { id: 'plan', label: 'Plan & Rédaction' },
              { id: 'biblio', label: 'Bibliographie' },
              { id: 'checklist', label: 'Préparation' },
              { id: 'manuscript', label: 'Manuscrit complet' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'plan' && (
          <button
            type="button"
            onClick={() => {
              setNewChNumber(String(data.chapters.length).padStart(2, '0'));
              setNewChOpen(true);
            }}
            className={btnPrimaryCls}
          >
            <Plus className="w-4 h-4" />
            <span>Ajouter un chapitre</span>
          </button>
        )}
        {tab === 'biblio' && (
          <button type="button" onClick={() => setRefOpen(true)} className={btnPrimaryCls}>
            <Plus className="w-4 h-4" />
            <span>Ajouter une référence</span>
          </button>
        )}
        {tab === 'manuscript' && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button type="button" onClick={handleExportThesisMd} className={btnSecondaryCls}>
              <Download className="w-4 h-4" />
              <span>Exporter (.md)</span>
            </button>
            <button type="button" onClick={() => window.print()} className={btnPrimaryCls}>
              <Printer className="w-4 h-4" />
              <span>Imprimer / PDF</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: Plan & Rédaction */}
      {tab === 'plan' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
          {data.chapters.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Aucun chapitre pour le moment
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Ajoutez vos chapitres pour structurer le plan de votre mémoire et rédiger en plein écran.
              </p>
              <button
                type="button"
                onClick={() => {
                  setNewChNumber('01');
                  setNewChOpen(true);
                }}
                className={`${btnPrimaryCls} mx-auto`}
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter un chapitre</span>
              </button>
            </div>
          ) : data.chapters.map((ch, idx) => {
            const wc = countWords(ch.content);
            const chPct = Math.min(100, Math.round((wc / Math.max(1, ch.target_words)) * 100));
            return (
              <div
                key={ch.id}
                className="flex flex-col sm:flex-row sm:items-center gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => openChapter(ch)}
                  className="flex-1 text-left min-w-0 flex items-start sm:items-center gap-4"
                >
                  <span className="font-mono text-sm font-semibold text-blue-700 dark:text-blue-400 tabular-nums shrink-0 mt-0.5 sm:mt-0">
                    {ch.number}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                      {ch.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {chapterStatusLabel(ch.status)} · {wc.toLocaleString('fr-FR')} /{' '}
                      {ch.target_words.toLocaleString('fr-FR')} mots ({chPct}%)
                    </p>
                  </div>
                </button>

                <div className="flex flex-wrap items-center justify-end sm:justify-start gap-1.5 sm:gap-2 shrink-0">
                  <div className="hidden md:block w-24 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        ch.status === 'terminé' ? 'bg-emerald-600' : 'bg-blue-700 dark:bg-blue-500'
                      }`}
                      style={{ width: `${chPct}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleReorder(idx, -1)}
                    aria-label="Monter le chapitre"
                    className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white disabled:opacity-30"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === data.chapters.length - 1}
                    onClick={() => handleReorder(idx, 1)}
                    aria-label="Descendre le chapitre"
                    className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white disabled:opacity-30"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openChapter(ch)}
                    className={btnSecondaryCls}
                  >
                    Rédiger
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: Bibliographie */}
      {tab === 'biblio' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full min-w-[580px] text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Auteurs &amp; Titre</th>
                <th className="px-4 py-3 whitespace-nowrap">Année</th>
                <th className="px-4 py-3">Source / Revue</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.references.map((ref) => {
                const href = safeExternalUrl(ref.url);
                return (
                  <tr key={ref.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3.5 max-w-md">
                      <p className="font-semibold text-slate-900 dark:text-white">{ref.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {ref.authors}
                        {ref.citation_key ? ` · [${ref.citation_key}]` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {ref.year || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      {ref.venue || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => copyApaCitation(ref)}
                          title="Copier la citation APA"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors"
                        >
                          {copiedRefId === ref.id ? (
                            <Check className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                        {href && (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Ouvrir la source"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteReference(ref.id)}
                          aria-label="Supprimer la référence"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: Préparation (Checklist) */}
      {tab === 'checklist' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddTask}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row gap-3"
          >
            <div className="flex flex-col sm:flex-row gap-3 flex-1 min-w-0">
              <select
                aria-label="Phase"
                value={taskPhase}
                onChange={(e) => setTaskPhase(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-600 sm:w-40 shrink-0"
              >
                {PHASES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Ajouter une étape de préparation (ex. Répéter la démo)…"
                className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-600"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <input
                type="date"
                aria-label="Échéance"
                value={taskDate}
                onChange={(e) => setTaskDate(e.target.value)}
                className="w-full sm:w-auto rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-600"
              />
              <button type="submit" className={`${btnPrimaryCls} w-full sm:w-auto`}>
                Ajouter
              </button>
            </div>
          </form>

          <div className="grid md:grid-cols-2 gap-5">
            {PHASES.map((phase) => {
              const items = data.tasks.filter((t) => t.phase === phase);
              return (
                <div
                  key={phase}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                >
                  <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {phase}
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {items.filter((i) => i.is_done).length}/{items.length}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.length === 0 ? (
                      <p className="px-5 py-4 text-xs text-slate-400 dark:text-slate-500">
                        Aucune tâche dans cette phase.
                      </p>
                    ) : (
                      items.map((task) => (
                        <div key={task.id} className="px-5 py-3 flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={Boolean(task.is_done)}
                            onChange={() => handleToggleTask(task)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 cursor-pointer shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p
                              className={`text-sm ${
                                task.is_done
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : 'text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              {task.title}
                            </p>
                            {task.due_date && (
                              <p className="text-xs text-slate-400 tabular-nums mt-0.5">
                                Échéance : {formatFrenchDate(task.due_date)}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(task.id)}
                            aria-label="Supprimer la tâche"
                            className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: Printable Manuscript */}
      {tab === 'manuscript' && (
        <article className="print-container max-w-4xl mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-8 lg:p-12 space-y-8 sm:space-y-10">
          <header className="text-center border-b border-slate-200 dark:border-slate-800 pb-8 sm:pb-10">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {data.meta.institution}
            </p>
            <h1 className="mt-4 font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 dark:text-white headline-balance">
              {data.meta.title}
            </h1>
            {data.meta.subtitle && (
              <p className="mt-3 text-base text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
                {data.meta.subtitle}
              </p>
            )}
            <p className="mt-6 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
              Présenté par <strong className="text-slate-900 dark:text-white">{data.meta.student_name}</strong> ·
              Sous la direction de {data.meta.supervisor}
              {data.meta.defense_date ? ` · ${formatFrenchDate(data.meta.defense_date)}` : ''}
            </p>
          </header>

          {data.meta.abstract && (
            <section>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-2">
                Résumé
              </h2>
              <p className="text-[15px] leading-[1.7] text-slate-700 dark:text-slate-300">
                {data.meta.abstract}
              </p>
              {data.meta.keywords && (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  Mots-clés : {data.meta.keywords}
                </p>
              )}
            </section>
          )}

          {data.chapters.map((ch) => (
            <section key={ch.id} className="pt-6 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-mono text-blue-700 dark:text-blue-400 mb-2">
                Chapitre {ch.number}
              </p>
              <MarkdownView content={ch.content} />
            </section>
          ))}

          {data.references.length > 0 && (
            <section className="pt-6 border-t border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white mb-4">
                Bibliographie
              </h2>
              <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {data.references.map((r) => (
                  <li key={r.id}>
                    {r.authors} ({r.year || 's.d.'}). <em className="italic">{r.title}</em>.{' '}
                    {r.venue}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>
      )}

      {/* Fullscreen Chapter Editor Modal */}
      <FullscreenModal
        open={Boolean(activeChapter)}
        onClose={() => setActiveChapter(null)}
        ariaLabel={activeChapter ? `Chapitre ${activeChapter.number} : ${activeChapter.title}` : 'Chapitre'}
        header={
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setActiveChapter(null)}
                aria-label="Fermer l’éditeur de chapitre"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
              <select
                aria-label="Statut du chapitre"
                value={chStatus}
                onChange={(e) => setChStatus(e.target.value as ChapterStatus)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 min-w-0"
              >
                <option value="à_faire">À faire</option>
                <option value="en_cours">En rédaction</option>
                <option value="révision">En révision</option>
                <option value="terminé">Terminé</option>
              </select>
              <span className="hidden lg:inline text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                {countWords(chContent).toLocaleString('fr-FR')} / {chTarget.toLocaleString('fr-FR')} mots
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="hidden md:flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(
                  [
                    { id: 'edit', label: 'Édition' },
                    { id: 'split', label: 'Côte à côte' },
                    { id: 'preview', label: 'Lecture' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setChMode(m.id)}
                    className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                      chMode === m.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowJuryDrawer((v) => !v)}
                className={`${btnGhostCls} px-2.5 sm:px-3 ${showJuryDrawer ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400' : ''}`}
              >
                <span className="sm:hidden">Jury</span>
                <span className="hidden sm:inline">Notes jury</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteCh(true)}
                aria-label="Supprimer le chapitre"
                className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={chSaving}
                onClick={handleSaveChapter}
                aria-label={chSaving ? 'Enregistrement…' : 'Enregistrer'}
                className={`${btnPrimaryCls} px-3 sm:px-4`}
              >
                <Save className="w-4 h-4" />
                <span className="hidden sm:inline">{chSaving ? 'Enregistrement…' : 'Enregistrer'}</span>
              </button>
            </div>
          </div>
        }
      >
        <div className="px-4 sm:px-6 lg:px-10 py-3 sm:py-4 border-b border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-950 space-y-2.5">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <input
              type="text"
              aria-label="Numéro du chapitre"
              value={chNumber}
              onChange={(e) => setChNumber(e.target.value)}
              className="w-12 sm:w-16 font-mono text-base sm:text-lg font-semibold text-blue-700 dark:text-blue-400 bg-transparent outline-none shrink-0"
            />
            <input
              type="text"
              aria-label="Titre du chapitre"
              value={chTitle}
              onChange={(e) => setChTitle(e.target.value)}
              className="flex-1 min-w-0 font-display text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900 dark:text-white bg-transparent outline-none"
            />
            <input
              type="number"
              aria-label="Objectif de mots"
              min={100}
              step={100}
              value={chTarget}
              onChange={(e) => setChTarget(Number(e.target.value))}
              className="hidden sm:block w-24 text-right font-mono text-xs text-slate-500 bg-transparent outline-none border-b border-slate-200 dark:border-slate-700 py-1 shrink-0"
              title="Objectif de mots pour ce chapitre"
            />
          </div>
          <div className="md:hidden flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
              {(
                [
                  { id: 'edit', label: 'Édition' },
                  { id: 'preview', label: 'Lecture' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setChMode(m.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md ${
                    chMode === m.id || (chMode === 'split' && m.id === 'edit')
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {countWords(chContent).toLocaleString('fr-FR')} / {chTarget.toLocaleString('fr-FR')} mots
            </span>
          </div>
        </div>

        <div className="relative flex-1 min-h-0 flex">
          {(chMode === 'edit' || chMode === 'split') && (
            <div
              className={`${
                chMode === 'split' ? 'w-full md:w-1/2 md:border-r border-slate-200 dark:border-slate-800' : 'w-full'
              } flex flex-col min-h-0 bg-slate-50/60 dark:bg-slate-950`}
            >
              <textarea
                aria-label="Contenu du chapitre en Markdown"
                value={chContent}
                onChange={(e) => setChContent(e.target.value)}
                className="flex-1 w-full resize-none bg-transparent p-4 sm:p-6 lg:px-10 text-[15px] leading-[1.7] font-mono text-slate-800 dark:text-slate-100 outline-none"
              />
            </div>
          )}

          {(chMode === 'preview' || chMode === 'split') && (
            <div
              className={`${
                chMode === 'split' ? 'hidden md:block md:w-1/2' : 'w-full'
              } overflow-y-auto p-4 sm:p-6 lg:p-10 bg-white dark:bg-slate-950`}
            >
              <div className={chMode === 'preview' ? 'max-w-[760px] mx-auto' : 'max-w-[720px]'}>
                <MarkdownView content={chContent} />
              </div>
            </div>
          )}

          {showJuryDrawer && (
            <aside className="absolute inset-0 z-20 lg:static lg:inset-auto lg:w-80 lg:shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Notes pour le jury &amp; questions probables
                </h3>
                <button
                  type="button"
                  onClick={() => setShowJuryDrawer(false)}
                  aria-label="Fermer les notes jury"
                  className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Gardez ici vos arguments oraux, transitions et réponses aux objections attendues.
              </p>
              <textarea
                value={chJury}
                onChange={(e) => setChJury(e.target.value)}
                placeholder="Ex. Souligner le choix de SQLite WAL sur la slide 7…"
                className={`${inputCls} flex-1 resize-none`}
              />
            </aside>
          )}
        </div>
      </FullscreenModal>

      {/* Meta Modal */}
      <Modal
        open={metaOpen}
        onClose={() => setMetaOpen(false)}
        title="Fiche du mémoire de soutenance"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveMeta} className="space-y-4">
          <div>
            <label htmlFor="th-title" className={labelCls}>
              Titre du mémoire
            </label>
            <input
              id="th-title"
              type="text"
              value={metaForm.title}
              onChange={(e) => setMetaForm({ ...metaForm, title: e.target.value })}
              className={inputCls}
              required
            />
          </div>
          <div>
            <label htmlFor="th-sub" className={labelCls}>
              Sous-titre
            </label>
            <input
              id="th-sub"
              type="text"
              value={metaForm.subtitle}
              onChange={(e) => setMetaForm({ ...metaForm, subtitle: e.target.value })}
              className={inputCls}
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="th-student" className={labelCls}>
                Étudiant(e)
              </label>
              <input
                id="th-student"
                type="text"
                value={metaForm.student_name}
                onChange={(e) => setMetaForm({ ...metaForm, student_name: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="th-sup" className={labelCls}>
                Directeur / Encadrant
              </label>
              <input
                id="th-sup"
                type="text"
                value={metaForm.supervisor}
                onChange={(e) => setMetaForm({ ...metaForm, supervisor: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="th-inst" className={labelCls}>
                Établissement
              </label>
              <input
                id="th-inst"
                type="text"
                value={metaForm.institution}
                onChange={(e) => setMetaForm({ ...metaForm, institution: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="th-date" className={labelCls}>
                Date de soutenance
              </label>
              <input
                id="th-date"
                type="date"
                value={metaForm.defense_date}
                onChange={(e) => setMetaForm({ ...metaForm, defense_date: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="th-target" className={labelCls}>
                Objectif de mots
              </label>
              <input
                id="th-target"
                type="number"
                min={500}
                step={500}
                value={metaForm.target_words}
                onChange={(e) => setMetaForm({ ...metaForm, target_words: Number(e.target.value) })}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label htmlFor="th-abs" className={labelCls}>
              Résumé (Abstract)
            </label>
            <textarea
              id="th-abs"
              rows={3}
              value={metaForm.abstract}
              onChange={(e) => setMetaForm({ ...metaForm, abstract: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="th-kw" className={labelCls}>
              Mots-clés
            </label>
            <input
              id="th-kw"
              type="text"
              value={metaForm.keywords}
              onChange={(e) => setMetaForm({ ...metaForm, keywords: e.target.value })}
              className={inputCls}
            />
          </div>
          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
            <button type="button" onClick={() => setMetaOpen(false)} className={`${btnSecondaryCls} w-full sm:w-auto`}>
              Annuler
            </button>
            <button type="submit" className={`${btnPrimaryCls} w-full sm:w-auto`}>
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>

      {/* New Chapter Modal */}
      <Modal open={newChOpen} onClose={() => setNewChOpen(false)} title="Nouveau chapitre">
        <form onSubmit={handleCreateChapter} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="nch-num" className={labelCls}>
                N°
              </label>
              <input
                id="nch-num"
                type="text"
                value={newChNumber}
                onChange={(e) => setNewChNumber(e.target.value)}
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="nch-target" className={labelCls}>
                Objectif mots
              </label>
              <input
                id="nch-target"
                type="number"
                min={100}
                step={100}
                value={newChTarget}
                onChange={(e) => setNewChTarget(Number(e.target.value))}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label htmlFor="nch-title" className={labelCls}>
              Intitulé du chapitre
            </label>
            <input
              id="nch-title"
              type="text"
              value={newChTitle}
              onChange={(e) => setNewChTitle(e.target.value)}
              placeholder="Ex. Analyse expérimentale et retours utilisateurs"
              className={inputCls}
              required
            />
          </div>
          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
            <button type="button" onClick={() => setNewChOpen(false)} className={`${btnSecondaryCls} w-full sm:w-auto`}>
              Annuler
            </button>
            <button type="submit" className={`${btnPrimaryCls} w-full sm:w-auto`}>
              Ajouter
            </button>
          </div>
        </form>
      </Modal>

      {/* New Reference Modal */}
      <Modal open={refOpen} onClose={() => setRefOpen(false)} title="Nouvelle référence bibliographique">
        <form onSubmit={handleAddReference} className="space-y-4">
          <div>
            <label htmlFor="ref-authors" className={labelCls}>
              Auteur(s)
            </label>
            <input
              id="ref-authors"
              type="text"
              value={refForm.authors}
              onChange={(e) => setRefForm({ ...refForm, authors: e.target.value })}
              placeholder="Ex. Knuth, D. E."
              className={inputCls}
              required
            />
          </div>
          <div>
            <label htmlFor="ref-title" className={labelCls}>
              Titre de l’article ou ouvrage
            </label>
            <input
              id="ref-title"
              type="text"
              value={refForm.title}
              onChange={(e) => setRefForm({ ...refForm, title: e.target.value })}
              className={inputCls}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ref-year" className={labelCls}>
                Année
              </label>
              <input
                id="ref-year"
                type="text"
                value={refForm.year}
                onChange={(e) => setRefForm({ ...refForm, year: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="ref-key" className={labelCls}>
                Clé (optionnel)
              </label>
              <input
                id="ref-key"
                type="text"
                value={refForm.citation_key}
                onChange={(e) => setRefForm({ ...refForm, citation_key: e.target.value })}
                placeholder="Ex. Knuth1997"
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label htmlFor="ref-venue" className={labelCls}>
              Revue / Éditeur
            </label>
            <input
              id="ref-venue"
              type="text"
              value={refForm.venue}
              onChange={(e) => setRefForm({ ...refForm, venue: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="ref-url" className={labelCls}>
              Lien URL (optionnel)
            </label>
            <input
              id="ref-url"
              type="url"
              value={refForm.url}
              onChange={(e) => setRefForm({ ...refForm, url: e.target.value })}
              placeholder="https://…"
              className={inputCls}
            />
          </div>
          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
            <button type="button" onClick={() => setRefOpen(false)} className={`${btnSecondaryCls} w-full sm:w-auto`}>
              Annuler
            </button>
            <button type="submit" className={`${btnPrimaryCls} w-full sm:w-auto`}>
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={confirmDeleteCh}
        title="Supprimer ce chapitre ?"
        description={`Le chapitre « ${activeChapter?.title ?? ''} » et son contenu seront supprimés définitivement.`}
        onConfirm={handleDeleteChapter}
        onCancel={() => setConfirmDeleteCh(false)}
      />
    </div>
  );
}
