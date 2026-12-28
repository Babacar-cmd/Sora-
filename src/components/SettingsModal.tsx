import { useState } from 'react';
import { Download, Shield, Trash2, UserCheck } from 'lucide-react';
import { Modal, btnSecondaryCls } from './FlowbiteUI';
import { exportUserBackupJson } from '../lib/firestoreStore';
import { parseFirestoreErrorMessage } from '../lib/firebase';

interface SettingsModalProps {
  open: boolean;
  userId: string;
  userDisplayName: string | null;
  userEmail: string | null;
  hasAcademicData?: boolean;
  onClearAllSemesters?: () => void;
  onClose: () => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SettingsModal({
  open,
  userId,
  userDisplayName,
  userEmail,
  hasAcademicData = false,
  onClearAllSemesters,
  onClose,
  onNotify,
}: SettingsModalProps) {
  const [exporting, setExporting] = useState(false);

  const handleExportBackup = async () => {
    setExporting(true);
    try {
      const blob = await exportUserBackupJson(userId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sora-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Sauvegarde JSON téléchargée.', 'success');
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Impossible d’exporter les données.'), 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Paramètres de Sora+" maxWidthClass="max-w-lg">
      <div className="space-y-6">
        {/* Account section */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <UserCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h3>Compte connecté</h3>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3.5 space-y-0.5">
            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
              {userDisplayName || 'Compte Google'}
            </p>
            {userEmail && (
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {userEmail}
              </p>
            )}
          </div>
        </section>

        {/* Export section */}
        <section className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Shield className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h3>Synchronisation &amp; Sauvegarde</h3>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Vos semestres, UE, notes, liens et données de soutenance sont synchronisés en permanence dans Firebase Firestore. Les fichiers locaux importés restent enregistrés dans ce navigateur.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportBackup}
              className={`${btnSecondaryCls} w-full sm:w-auto`}
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? 'Exportation…' : 'Exporter mes données (.json)'}</span>
            </button>
          </div>
        </section>

        {/* Clear semesters & UEs section */}
        {onClearAllSemesters && (
          <section className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-red-600 dark:text-red-400">
              <Trash2 className="w-4 h-4" />
              <h3>Semestres &amp; UE</h3>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Supprimez tous les semestres, unités d’enseignement, notes et documents associés pour repartir d’une structure entièrement personnalisée.
            </p>
            <button
              type="button"
              disabled={!hasAcademicData}
              onClick={onClearAllSemesters}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-300 dark:border-red-900 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-45 disabled:cursor-not-allowed transition-colors w-full sm:w-auto"
            >
              <Trash2 className="w-4 h-4" />
              <span>Supprimer tous les semestres &amp; UE</span>
            </button>
          </section>
        )}
      </div>
    </Modal>
  );
}
