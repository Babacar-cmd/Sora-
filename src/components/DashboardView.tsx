import { ArrowRight, Pencil, Pin, Plus, Trash2 } from 'lucide-react';
import { btnPrimaryCls, btnSecondaryCls } from './FlowbiteUI';
import { daysUntil, estimateReadingMinutes, formatFrenchDate } from '../lib/format';
import type { ActiveRoute, Note, OverviewData, Semester, UE } from '../types';

const THESIS_BANNER = '/src/assets/images/sora_thesis_cover_1797852888311.jpg';

interface DashboardViewProps {
  overview: OverviewData;
  onNavigate: (route: ActiveRoute) => void;
  onOpenNote: (note: Note) => void;
  onNewNote: (ueId?: string) => void;
  onNewSemester: () => void;
  onEditSemester: (sem: Semester) => void;
  onDeleteSemester: (sem: Semester) => void;
  onNewUe: (semesterId: string) => void;
  onDeleteUe: (ue: UE) => void;
  onClearAllSemesters: () => void;
}

export function DashboardView({
  overview,
  onNavigate,
  onOpenNote,
  onNewNote,
  onNewSemester,
  onEditSemester,
  onDeleteSemester,
  onNewUe,
  onDeleteUe,
  onClearAllSemesters,
}: DashboardViewProps) {
  const { counts, semesters, ues, recentNotes, thesis } = overview;
  const targetWords = thesis.meta?.target_words || 12000;
  const thesisProgress = Math.min(100, Math.round((thesis.totalWords / targetWords) * 100));
  const remainingDays = daysUntil(thesis.meta?.defense_date ?? '');

  return (
    <div className="space-y-8">
      {/* Intro Heading + Thesis Hero Split */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Tableau de bord · Année académique 2026–2027
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white headline-balance">
              Votre espace d’étude, organisé avec clarté.
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400 max-w-2xl">
              Retrouvez vos notes récentes, naviguez dans vos semestres et suivez l’avancement de votre mémoire de soutenance au même endroit.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => onNewNote(ues[0]?.id)} className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              <span>Nouvelle note</span>
            </button>
            <button type="button" onClick={() => onNavigate({ view: 'soutenance' })} className={btnSecondaryCls}>
              <span>Ouvrir la Soutenance</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Soutenance Spotlight Banner */}
        <button
          type="button"
          onClick={() => onNavigate({ view: 'soutenance' })}
          className="lg:col-span-5 group relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 text-left min-h-[190px] sm:min-h-[210px] bg-slate-900"
        >
          <img
            src={THESIS_BANNER}
            alt="Bibliothèque universitaire moderne"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover absolute inset-0 transition-transform duration-500 group-hover:scale-[1.03]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-slate-950/20" />
          <div className="relative h-full p-5 sm:p-6 flex flex-col justify-between">
            <p className="text-xs font-medium text-blue-200">
              Soutenance de mémoire
              {remainingDays !== null && remainingDays >= 0 ? ` · J-${remainingDays}` : ''}
            </p>
            <div>
              <h2 className="font-display text-lg font-semibold text-white leading-snug line-clamp-2">
                {thesis.meta?.title || 'Mon mémoire de fin d’année'}
              </h2>
              <div className="mt-3 flex items-center justify-between text-xs text-slate-200 tabular-nums">
                <span>
                  {thesis.totalWords.toLocaleString('fr-FR')} / {targetWords.toLocaleString('fr-FR')} mots
                </span>
                <span>{thesisProgress}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-400 transition-all duration-300"
                  style={{ width: `${thesisProgress}%` }}
                />
              </div>
            </div>
          </div>
        </button>
      </div>

      {/* Quiet Key Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-slate-200 dark:border-slate-800">
        {[
          { label: 'Semestres', value: counts.semesters, detail: `${counts.ues} unités d’enseignement` },
          { label: 'Notes rédigées', value: counts.notes, detail: 'Lecture & édition plein écran' },
          { label: 'Documents classés', value: counts.documents, detail: 'Fichiers & liens de référence' },
          {
            label: 'Chapitres mémoire',
            value: `${thesis.doneCount}/${thesis.chapterCount}`,
            detail: `${thesis.totalWords.toLocaleString('fr-FR')} mots écrits`,
          },
        ].map((metric, idx) => (
          <div
            key={metric.label}
            className={`py-4 sm:py-5 min-w-0 ${
              idx % 2 === 1 ? 'border-l border-slate-200 dark:border-slate-800 pl-4 sm:pl-6' : 'pr-4 sm:pr-6'
            } ${
              idx >= 2 ? 'border-t lg:border-t-0 border-slate-200 dark:border-slate-800' : ''
            } ${idx === 2 ? 'lg:border-l lg:pl-6' : ''}`}
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">{metric.label}</p>
            <p className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
              {metric.value}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-snug">{metric.detail}</p>
          </div>
        ))}
      </section>

      {/* Main Split: Semesters/UEs + Recent Notes */}
      <div className="grid xl:grid-cols-12 gap-8 items-start">
        {/* Semesters & UEs */}
        <section className="xl:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
            <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
              Semestres &amp; Unités d’Enseignement
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              {semesters.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAllSemesters}
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-red-600 dark:text-red-400 hover:underline whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Tout supprimer</span>
                </button>
              )}
              <button
                type="button"
                onClick={onNewSemester}
                className="text-xs sm:text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                + Ajouter un semestre
              </button>
            </div>
          </div>

          {semesters.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center space-y-3">
              <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Aucun semestre pour le moment
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Ajoutez vos propres semestres, vos unités d’enseignement et vos matières pour commencer.
              </p>
              <div className="pt-1">
                <button type="button" onClick={onNewSemester} className={btnPrimaryCls}>
                  <Plus className="w-4 h-4" />
                  <span>Ajouter un semestre</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {semesters.map((sem) => {
                const semUes = ues.filter((u) => u.semester_id === sem.id);
                return (
                  <div key={sem.id} className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        {sem.code} · {sem.title.replace(/^Semestre \d+\s*[—-]\s*/i, '')}
                      </h3>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {sem.academic_year} · {semUes.length} UE
                        </span>
                        <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => onNewUe(sem.id)}
                            title="Ajouter une UE"
                            aria-label={`Ajouter une UE à ${sem.code}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-blue-700 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-950/50 transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditSemester(sem)}
                            title="Modifier le semestre"
                            aria-label={`Modifier ${sem.code}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-blue-700 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-950/50 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSemester(sem)}
                            title="Supprimer le semestre"
                            aria-label={`Supprimer ${sem.code}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {semUes.length === 0 ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 py-2">
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                          Aucune unité d’enseignement enregistrée dans ce semestre.
                        </p>
                        <button
                          type="button"
                          onClick={() => onNewUe(sem.id)}
                          className="text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                        >
                          + Ajouter une UE
                        </button>
                      </div>
                    ) : (
                      <div className="grid sm:grid-cols-2 gap-3.5">
                        {semUes.map((ue) => (
                          <div
                            key={ue.id}
                            className="group relative p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-600/60 dark:hover:border-blue-500/60 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => onNavigate({ view: 'ue', ueId: ue.id })}
                              className="w-full text-left"
                            >
                              <div className="flex items-center justify-between gap-2 pr-7 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                <span className="font-mono font-medium text-blue-700 dark:text-blue-400">
                                  {ue.code}
                                </span>
                                <span>{ue.credits} ECTS</span>
                              </div>
                              <h4 className="mt-1.5 font-display text-[15px] font-semibold text-slate-900 dark:text-white leading-snug group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors line-clamp-2">
                                {ue.title}
                              </h4>
                              {ue.subject && (ue.subject_count ?? 0) === 0 && (
                                <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                                  {ue.subject}
                                </p>
                              )}
                              <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {(ue.subject_count ?? 0) > 0
                                  ? `${ue.subject_count} matière${(ue.subject_count ?? 0) > 1 ? 's' : ''} · `
                                  : ''}
                                {ue.note_count ?? 0} note{(ue.note_count ?? 0) > 1 ? 's' : ''} · {ue.doc_count ?? 0} document
                                {(ue.doc_count ?? 0) > 1 ? 's' : ''}
                                {ue.professor ? ` · ${ue.professor}` : ''}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteUe(ue);
                              }}
                              title={`Supprimer ${ue.code}`}
                              aria-label={`Supprimer ${ue.code}`}
                              className="absolute top-3 right-3 p-1.5 rounded-md text-slate-400 opacity-80 lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent / Pinned Notes */}
        <section className="xl:col-span-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Notes récentes
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'all-notes' })}
              className="text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
            >
              Tout voir
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
            {recentNotes.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Aucune note pour l’instant. Créez votre première fiche de cours.
                </p>
                <button
                  type="button"
                  onClick={() => onNewNote(ues[0]?.id)}
                  className={`${btnSecondaryCls} mt-4`}
                >
                  Créer une note
                </button>
              </div>
            ) : (
              recentNotes.slice(0, 7).map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => onOpenNote(note)}
                  className="w-full text-left px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="truncate">
                      {note.semester_code} · {note.ue_code}
                      {note.subject_name ? ` · ${note.subject_name}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {note.is_pinned ? (
                        <Pin className="w-3 h-3 text-blue-700 dark:text-blue-400" />
                      ) : null}
                      {formatFrenchDate(note.updated_at)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug line-clamp-1">
                    {note.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {estimateReadingMinutes(note.content)} min de lecture
                  </p>
                </button>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
