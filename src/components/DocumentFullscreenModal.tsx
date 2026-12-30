import { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, Trash2, X } from 'lucide-react';
import { ConfirmModal, FullscreenModal, btnPrimaryCls, btnSecondaryCls } from './FlowbiteUI';
import { deleteDocument } from '../lib/firestoreStore';
import { getLocalFile } from '../lib/localFiles';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import { docTypeLabel, formatBytes, formatFrenchDate, safeExternalUrl } from '../lib/format';
import type { DocumentItem } from '../types';

interface DocumentFullscreenModalProps {
  open: boolean;
  userId: string;
  document: DocumentItem | null;
  onClose: () => void;
  onDeleted: (docId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function DocumentFullscreenModal({
  open,
  userId,
  document: doc,
  onClose,
  onDeleted,
  onNotify,
}: DocumentFullscreenModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let createdUrl: string | null = null;
    setBlobUrl(null);
    setTextPreview(null);
    setPreviewError('');

    if (!open || !doc || !doc.has_file) return;

    const canInline =
      doc.doc_type === 'pdf' || doc.doc_type === 'image' || doc.doc_type === 'texte';
    if (!canInline) return;

    setLoadingPreview(true);
    getLocalFile(doc.id)
      .then(async (blob) => {
        if (!blob) {
          setPreviewError(
            'Ce fichier a été importé depuis un autre appareil ou navigateur. Il reste accessible sur son navigateur d’origine.'
          );
          return;
        }
        if (doc.doc_type === 'texte') {
          const text = await blob.text();
          setTextPreview(text);
        } else {
          createdUrl = URL.createObjectURL(blob);
          setBlobUrl(createdUrl);
        }
      })
      .catch(() => setPreviewError('Aperçu indisponible. Vous pouvez télécharger le fichier.'))
      .finally(() => setLoadingPreview(false));

    return () => {
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [open, doc]);

  if (!doc) return null;

  const safeHref = safeExternalUrl(doc.external_url);

  const handleDownload = async () => {
    try {
      const blob = await getLocalFile(doc.id);
      if (!blob) {
        onNotify(
          'Ce fichier n’est pas présent dans ce navigateur (stocké localement lors de son import).',
          'info'
        );
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = window.document.createElement('a');
      a.href = url;
      a.download = doc.file_name || 'document';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      onNotify('Impossible de télécharger ce fichier.', 'error');
    }
  };

  const handleDelete = async () => {
    try {
      await deleteDocument(userId, doc.id);
      setConfirmDelete(false);
      onDeleted(doc.id);
      onNotify('Document supprimé.', 'info');
      onClose();
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Erreur lors de la suppression.'), 'error');
    }
  };

  return (
    <>
      <FullscreenModal
        open={open}
        onClose={onClose}
        ariaLabel={`Document : ${doc.title}`}
        header={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer l’aperçu plein écran"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white truncate">
                  {doc.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                  {doc.ue_code ?? 'UE'}
                  {doc.subject_name ? ` · ${doc.subject_name}` : ''} · {docTypeLabel(doc.doc_type)}
                  {doc.file_size > 0 ? ` · ${formatBytes(doc.file_size)}` : ''} · Ajouté le{' '}
                  {formatFrenchDate(doc.created_at)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {doc.has_file ? (
                <button
                  type="button"
                  onClick={handleDownload}
                  aria-label="Télécharger"
                  className={`${btnPrimaryCls} px-3 sm:px-4`}
                >
                  <Download className="w-4 h-4" />
                  <span className="hidden sm:inline">Télécharger</span>
                </button>
              ) : safeHref ? (
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Ouvrir la ressource"
                  className={`${btnPrimaryCls} px-3 sm:px-4`}
                >
                  <ExternalLink className="w-4 h-4" />
                  <span className="hidden sm:inline">Ouvrir la ressource</span>
                </a>
              ) : null}

              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors"
                aria-label="Supprimer le document"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        }
      >
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row bg-slate-50 dark:bg-slate-950">
          {/* Viewer Surface */}
          <div className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-6 overflow-auto">
            {loadingPreview && (
              <p className="text-sm text-slate-500 dark:text-slate-400">Chargement de l’aperçu…</p>
            )}

            {!loadingPreview && doc.has_file && doc.doc_type === 'pdf' && blobUrl && (
              <iframe
                src={blobUrl}
                title={doc.title}
                className="w-full h-full min-h-[50vh] lg:min-h-[70vh] rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
              />
            )}

            {!loadingPreview && doc.has_file && doc.doc_type === 'image' && blobUrl && (
              <img
                src={blobUrl}
                alt={doc.title}
                className="max-w-full max-h-[65dvh] lg:max-h-[80vh] rounded-xl border border-slate-200 dark:border-slate-800 object-contain"
              />
            )}

            {!loadingPreview && doc.has_file && doc.doc_type === 'texte' && textPreview !== null && (
              <pre className="w-full max-w-4xl h-full overflow-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 text-xs sm:text-sm font-mono leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
                {textPreview}
              </pre>
            )}

            {!loadingPreview && (!doc.has_file || previewError || (!blobUrl && textPreview === null)) && (
              <div className="max-w-md text-center p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <FileText className="w-10 h-10 mx-auto text-blue-700 dark:text-blue-400 mb-4" />
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {doc.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {previewError ||
                    doc.description ||
                    (safeHref
                      ? 'Cette ressource externe s’ouvre directement dans un nouvel onglet sécurisé.'
                      : 'Ce format ne dispose pas d’aperçu intégré dans le navigateur.')}
                </p>
                <div className="mt-6 flex justify-center">
                  {doc.has_file ? (
                    <button type="button" onClick={handleDownload} className={btnSecondaryCls}>
                      <Download className="w-4 h-4" />
                      <span>Télécharger {doc.file_name}</span>
                    </button>
                  ) : safeHref ? (
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={btnPrimaryCls}
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Ouvrir le lien</span>
                    </a>
                  ) : null}
                </div>
              </div>
            )}
          </div>

          {/* Quiet right metadata column */}
          <aside className="max-h-[38dvh] lg:max-h-none lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 overflow-y-auto space-y-5">
            <div>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Détails du document
              </h3>
              <dl className="space-y-3 text-sm">
                <div className="pb-2.5 border-b border-slate-100 dark:border-slate-800">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Type</dt>
                  <dd className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                    {docTypeLabel(doc.doc_type)}
                  </dd>
                </div>
                {doc.file_name && (
                  <div className="pb-2.5 border-b border-slate-100 dark:border-slate-800">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Fichier</dt>
                    <dd className="font-mono text-xs text-slate-800 dark:text-slate-200 mt-0.5 break-all">
                      {doc.file_name}
                    </dd>
                  </div>
                )}
                {safeHref && (
                  <div className="pb-2.5 border-b border-slate-100 dark:border-slate-800">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Lien source</dt>
                    <dd className="mt-0.5">
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-blue-700 dark:text-blue-400 hover:underline break-all"
                      >
                        {safeHref}
                      </a>
                    </dd>
                  </div>
                )}
                <div className={doc.subject_name ? 'pb-2.5 border-b border-slate-100 dark:border-slate-800' : ''}>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Unité d’enseignement</dt>
                  <dd className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                    {doc.ue_code} — {doc.ue_title}
                  </dd>
                </div>
                {doc.subject_name && (
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Matière</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                      {doc.subject_code ? `${doc.subject_code} — ${doc.subject_name}` : doc.subject_name}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {doc.description && (
              <div>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                  Description
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {doc.description}
                </p>
              </div>
            )}
          </aside>
        </div>
      </FullscreenModal>

      <ConfirmModal
        open={confirmDelete}
        title="Supprimer ce document ?"
        description={`« ${doc.title} » sera retiré définitivement de cette unité d’enseignement.`}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
