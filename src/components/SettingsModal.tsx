import { useState } from 'react';
import type { FormEvent } from 'react';
import { Download, KeyRound, Shield } from 'lucide-react';
import { Modal, btnPrimaryCls, btnSecondaryCls, inputCls, labelCls } from './FlowbiteUI';
import { apiFetch, apiFetchBlob } from '../lib/api';

interface SettingsModalProps {
  open: boolean;
  passwordSource: 'env' | 'db' | 'none';
  onClose: () => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SettingsModal({ open, passwordSource, onClose, onNotify }: SettingsModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNew, setConfirmNew] = useState('');
  const [saving, setSaving] = useState(false);

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      onNotify('Le nouveau mot de passe doit contenir au moins 6 caractères.', 'error');
      return;
    }
    if (newPassword !== confirmNew) {
      onNotify('Les nouveaux mots de passe ne correspondent pas.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNew('');
      onNotify('Mot de passe mis à jour.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur de mise à jour.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportBackup = async () => {
    try {
      const blob = await apiFetchBlob('/api/export');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sora-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Sauvegarde JSON téléchargée.', 'success');
    } catch {
      onNotify('Impossible d’exporter les données.', 'error');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Paramètres de Sora+" maxWidthClass="max-w-lg">
      <div className="space-y-6">
        {/* Security section */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <KeyRound className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h3>Mot de passe d’accès</h3>
          </div>

          {passwordSource === 'env' ? (
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3.5">
              Votre mot de passe est actuellement piloté par la variable d’environnement serveur{' '}
              <code className="font-mono text-xs">SORA_ACCESS_PASSWORD</code>. Modifiez-la dans vos paramètres d’hébergement pour le changer.
            </p>
          ) : (
            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label htmlFor="cur-pw" className={labelCls}>
                  Mot de passe actuel
                </label>
                <input
                  id="cur-pw"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className={inputCls}
                  required
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-pw" className={labelCls}>
                    Nouveau mot de passe
                  </label>
                  <input
                    id="new-pw"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={inputCls}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="conf-pw" className={labelCls}>
                    Confirmation
                  </label>
                  <input
                    id="conf-pw"
                    type="password"
                    value={confirmNew}
                    onChange={(e) => setConfirmNew(e.target.value)}
                    className={inputCls}
                    required
                  />
                </div>
              </div>
              <button type="submit" disabled={saving} className={`${btnPrimaryCls} w-full sm:w-auto`}>
                {saving ? 'Mise à jour…' : 'Changer le mot de passe'}
              </button>
            </form>
          )}
        </section>

        {/* Export section */}
        <section className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Shield className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h3>Sauvegarde &amp; Déploiement</h3>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Toutes vos données sont enregistrées localement dans une base SQLite. Exportez une copie JSON à tout moment avant de déployer sur Vercel ou un autre serveur.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={handleExportBackup} className={`${btnSecondaryCls} w-full sm:w-auto`}>
              <Download className="w-4 h-4" />
              <span>Exporter mes données (.json)</span>
            </button>
          </div>
        </section>
      </div>
    </Modal>
  );
}
