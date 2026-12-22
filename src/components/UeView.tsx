import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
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
  labelCls,
} from './FlowbiteUI';
import {
  docTypeLabel,
  estimateReadingMinutes,
  formatBytes,
  formatFrenchDate,
} from '../lib/format';
import { apiFetch } from '../lib/api';
import type { DocumentItem, Note, UE } from '../types';

const FLATLAY_IMAGE = '/src/assets/images/sora_workspace_flatlay_1797852890827.jpg';

interface UeViewProps {
  mode: 'ue' | 'all-notes' | 'all-docs';
  ue?: UE;
  ues: UE[];
  notes: Note[];
  documents: DocumentItem[];
  globalSearch: string;
  onOpenNote: (note: Note) => void;
  onNewNote: (ueId?: number) => void;
  onOpenDocument: (doc: DocumentItem) => void;
  onDocumentCreated: (doc: DocumentItem) => void;
  onEditUe?: (ue: UE) => void;
  onUeDeleted?: (ueId: number) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function UeView({
  mode,
  ue,
  ues,
  notes,
  documents,
  globalSearch,
  onOpenNote,
  onNewNote,
  onOpenDocument,
  onDocumentCreated,
  onEditUe,
  onUeDeleted,
  onNotify,
}: UeViewProps) {
  const [activeTab, setActiveTab] = useState<'notes' | 'docs'>(mode === 'all-docs' ? 'docs' : 'notes');
  const [layout, setLayout] = useState<'grid' | 'table'>('grid');
  const [localSearch, setLocalSearch] = useState('');
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docMode, setDocMode] = useState<'file' | 'link'>('file');
  const [docTitle, setDocTitle] = useState('');
  const [docUeId, setDocUeId] = useState<number>(ue?.id ?? ues[0]?.id ?? 0);
  const [docUrl, setDocUrl] = useState('');
  const [docDesc, setDocDesc] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmDeleteUe, setConfirmDeleteUe] = useState(false);
  const [deletingUe, setDeletingUe] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setActiveTab(mode === 'all-docs' ? 'docs' : 'notes');
    setLocalSearch('');
  }, [mode, ue?.id]);

  const effectiveTab = mode === 'all-notes' ? 'notes' : mode === 'all-docs' ? 'docs' : activeTab;
  const searchQuery = (localSearch || globalSearch).trim().toLowerCase();

  const filteredNotes = useMemo(() => {
    let list = mode === 'ue' && ue ? notes.filter((n) => n.ue_id === ue.id) : notes;
    if (searchQuery) {
      list = list.filter(
        (n) =>
          n.title.toLowerCase().includes(searchQuery) ||
          n.content.toLowerCase().includes(searchQuery) ||
          (n.ue_title ?? '').toLowerCase().includes(searchQuery) ||
          (n.ue_code ?? '').toLowerCase().includes(searchQuery)
      );
    }
    return list;
  }, [mode, ue, notes, searchQuery]);

  const filteredDocs = useMemo(() => {
    let list = mode === 'ue' && ue ? documents.filter((d) => d.ue_id === ue.id) : documents;
    if (searchQuery) {
      list = list.filter(
        (d) =>
          d.title.toLowerCase().includes(searchQuery) ||
          d.description.toLowerCase().includes(searchQuery) ||
          d.file_name.toLowerCase().includes(searchQuery) ||
          (d.ue_code ?? '').toLowerCase().includes(searchQuery)
      );
    }
    return list;
  }, [mode, ue, documents, searchQuery]);

  const openDocModal = () => {
    const fallbackUeId = ue?.id ?? ues[0]?.id ?? 0;
    if (!fallbackUeId) {
      onNotify('Créez d’abord un semestre et une unité d’enseignement.', 'info');
      return;
    }
    setDocUeId(fallbackUeId);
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
      let payload: Record<string, unknown> = {
        ue_id: docUeId,
        title: docTitle.trim(),
        description: docDesc.trim(),
      };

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
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.onerror = () => reject(new Error('Lecture du fichier impossible'));
          reader.readAsDataURL(selectedFile);
        });
        payload = {
          ...payload,
          file_name: selectedFile.name,
          mime_type: selectedFile.type || 'application/octet-stream',
          file_data: base64,
        };
      } else {
        payload = { ...payload, external_url: docUrl.trim() };
      }

      const created = await apiFetch<DocumentItem>('/api/documents', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onDocumentCreated(created);
      setDocModalOpen(false);
      onNotify('Document ajouté avec succès.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur lors de l’ajout.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteUe = async () => {
    if (!ue || !onUeDeleted) return;
    setDeletingUe(true);
    try {
      await apiFetch(`/api/ues/${ue.id}`, { method: 'DELETE' });
      setConfirmDeleteUe(false);
      onUeDeleted(ue.id);
      onNotify('Unité d’enseignement supprimée.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Impossible de supprimer cette UE.', 'error');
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
              ? `${ue.code}${ue.subject ? ` · ${ue.subject}` : ''} · ${ue.credits} ECTS${ue.professor ? ` · ${ue.professor}` : ''}`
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
          {effectiveTab === 'docs' ? (
            <button type="button" onClick={openDocModal} className={btnPrimaryCls}>
              <FolderPlus className="w-4 h-4" />
              <span>Ajouter un document</span>
            </button>
          ) : (
            <>
              <button type="button" onClick={openDocModal} className={btnSecondaryCls}>
                <FolderPlus className="w-4 h-4" />
                <span className="hidden sm:inline">Document</span>
              </button>
              <button type="button" onClick={() => onNewNote(ue?.id)} className={btnPrimaryCls}>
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
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit max-w-full shrink-0">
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
            </div>
          )}

          <div className="relative w-full sm:max-w-xs min-w-0 flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder={
                effectiveTab === 'notes' ? 'Filtrer les notes…' : 'Filtrer les documents…'
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-600"
            />
          </div>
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
                Aucune note trouvée
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
                Créez une nouvelle note en Markdown pour capitaliser vos cours, schémas de code et points d’examen en lecture plein écran.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setLocalSearch('')}
                    className={btnSecondaryCls}
                  >
                    Effacer le filtre
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNewNote(ue?.id)}
                  className={btnPrimaryCls}
                >
                  <Plus className="w-4 h-4" />
                  <span>Créer une première note</span>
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
                        {note.semester_code ? `${note.semester_code} · ` : ''}
                        {note.ue_code ?? ''}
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
            <table className="w-full min-w-[520px] text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="px-4 py-3">Titre</th>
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
      ) : filteredDocs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <FileText className="w-8 h-8 mx-auto text-slate-400 mb-3" />
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Aucun document enregistré
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Importez un support PDF, un diaporama, une image ou ajoutez un lien externe de référence.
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
            <button type="button" onClick={openDocModal} className={btnPrimaryCls}>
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
                  <span>
                    {doc.ue_code} · {docTypeLabel(doc.doc_type)}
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
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>{formatFrenchDate(doc.created_at)}</span>
                <span>{doc.has_file ? formatBytes(doc.file_size) : 'Lien externe'}</span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full min-w-[560px] text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3 whitespace-nowrap">Type</th>
                <th className="px-4 py-3 whitespace-nowrap">UE</th>
                <th className="px-4 py-3 whitespace-nowrap text-right">Taille</th>
                <th className="px-4 py-3 whitespace-nowrap text-right">Date</th>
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
        subtitle="Importez un fichier local (jusqu’à 10 Mo) ou référencez un lien externe sécurisé."
      >
        <form onSubmit={handleAddDocument} className="space-y-4">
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
              className={inputCls}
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
              onChange={(e) => setDocUeId(Number(e.target.value))}
              className={inputCls}
            >
              {ues.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.title}
                </option>
              ))}
            </select>
          </div>

          {docMode === 'file' ? (
            <div>
              <label className={labelCls}>Fichier (PDF, Image, DOCX, PPTX, TXT, MD, ZIP)</label>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-blue-600 dark:hover:border-blue-500 p-6 text-center transition-colors"
              >
                <Upload className="w-5 h-5 mx-auto text-slate-500 dark:text-slate-400 mb-2" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {selectedFile ? selectedFile.name : 'Choisir un fichier sur votre ordinateur'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {selectedFile ? formatBytes(selectedFile.size) : 'Taille maximale : 10 Mo'}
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
                className={inputCls}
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
              className={inputCls}
            />
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
            <button type="button" onClick={() => setDocModalOpen(false)} className={`${btnSecondaryCls} w-full sm:w-auto`}>
              Annuler
            </button>
            <button type="submit" disabled={uploading} className={`${btnPrimaryCls} w-full sm:w-auto`}>
              {uploading ? 'Importation…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={confirmDeleteUe}
        title="Supprimer cette unité d’enseignement ?"
        description={`Toutes les notes et documents associés à « ${ue?.title ?? ''} » seront définitivement supprimés.`}
        loading={deletingUe}
        onConfirm={handleDeleteUe}
        onCancel={() => setConfirmDeleteUe(false)}
      />
    </div>
  );
}
