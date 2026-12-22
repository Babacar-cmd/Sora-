import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { SoraLogo } from './SoraLogo';
import { btnPrimaryCls, inputCls, labelCls } from './FlowbiteUI';
import { ApiError, apiFetch, setAuthToken } from '../lib/api';
import type { ActiveRoute, AuthStatus } from '../types';

interface HomeGateProps {
  authStatus: AuthStatus;
  apiError?: string;
  dark: boolean;
  onToggleDark: () => void;
  onAuthenticated: (targetRoute?: ActiveRoute) => void;
  onRefreshAuth?: () => void;
}

const DESTINATIONS: Array<{ label: string; route: ActiveRoute; description: string }> = [
  { label: 'Semestres & UE', route: { view: 'dashboard' }, description: 'vos semestres et unités d’enseignement' },
  { label: 'Documents', route: { view: 'all-docs' }, description: 'votre bibliothèque documentaire' },
  { label: 'Soutenance', route: { view: 'soutenance' }, description: 'votre espace Soutenance de mémoire' },
  { label: 'Motivation', route: { view: 'motivation' }, description: 'la section Motivation vidéo' },
];

export function HomeGate({
  authStatus,
  apiError,
  dark,
  onToggleDark,
  onAuthenticated,
  onRefreshAuth,
}: HomeGateProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [modeOverride, setModeOverride] = useState<'setup' | 'login' | null>(null);
  const [selectedDest, setSelectedDest] = useState<(typeof DESTINATIONS)[number] | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  const effectiveMode = modeOverride ?? authStatus.mode;
  const isSetup = effectiveMode === 'setup';

  const focusGateFor = (dest: (typeof DESTINATIONS)[number] | null) => {
    setSelectedDest(dest);
    setError('');
    passwordInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => passwordInputRef.current?.focus(), 120);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setError('');

    if (isSetup) {
      if (password.length < 6) {
        setError('Veuillez choisir un mot de passe d’au moins 6 caractères.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Les deux mots de passe ne correspondent pas.');
        return;
      }
    } else if (!password) {
      setError('Veuillez saisir votre mot de passe.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const endpoint = isSetup ? '/api/auth/setup' : '/api/auth/login';
      const body = isSetup ? { password, confirmPassword } : { password };
      const res = await apiFetch<{ token: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setAuthToken(res.token);
      setPassword('');
      setConfirmPassword('');
      onAuthenticated(selectedDest?.route);
    } catch (err) {
      if (isSetup && err instanceof ApiError && err.status === 409) {
        setModeOverride('login');
        setConfirmPassword('');
        setError('Un mot de passe est déjà configuré. Saisissez-le ci-dessous pour vous connecter.');
        onRefreshAuth?.();
        setTimeout(() => passwordInputRef.current?.focus(), 60);
      } else {
        setError(err instanceof Error ? err.message : 'Accès refusé.');
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar Contract: clean single row with working buttons */}
      <header className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-8 border-b border-slate-200/80 dark:border-slate-800/80">
        <button
          type="button"
          onClick={() => focusGateFor(null)}
          className="text-left focus-visible:outline-2 focus-visible:outline-blue-700 rounded-lg"
          aria-label="Accueil Sora+"
        >
          <SoraLogo size="md" />
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
          {DESTINATIONS.map((dest) => {
            const active = selectedDest?.label === dest.label;
            return (
              <button
                key={dest.label}
                type="button"
                onClick={() => focusGateFor(dest)}
                className={`whitespace-nowrap shrink-0 transition-colors underline-offset-4 hover:text-slate-900 dark:hover:text-white ${
                  active ? 'text-blue-700 dark:text-blue-400 underline' : 'hover:underline'
                }`}
              >
                {dest.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleDark}
            aria-label={dark ? 'Activer le thème clair' : 'Activer le thème sombre'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Split Hero */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8 lg:py-10 flex flex-col justify-center gap-8 sm:gap-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left: Brand Showcase + Password Gate */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-6 sm:gap-8 py-1 sm:py-2">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tracking-wide mb-3 sm:mb-4">
                Espace académique personnel · Année 2026–2027
              </p>
              <h1
                className="font-display font-bold tracking-[-0.035em] text-slate-900 dark:text-white leading-[1.03] headline-balance"
                style={{ fontSize: 'clamp(2.5rem, 6vw, 4.25rem)' }}
              >
                Sora
                <span className="text-blue-700 dark:text-blue-400">+</span>
              </h1>
              <p className="mt-3 sm:mt-4 text-base sm:text-xl font-display font-medium text-slate-700 dark:text-slate-200 leading-snug max-w-xl headline-balance">
                Vos notes de cours, vos documents et votre mémoire réunis sous un seul horizon clair.
              </p>
              <p className="mt-2.5 sm:mt-3 text-sm sm:text-[15px] leading-relaxed text-slate-600 dark:text-slate-400 max-w-lg">
                Organisez chaque semestre par Unités d’Enseignement, lisez en plein écran sans distraction et structurez sereinement votre soutenance.
              </p>
            </div>

            {/* Password Gate Card (single elevation) */}
            <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7">
              <div className="flex items-center gap-2.5 mb-1.5">
                {isSetup ? (
                  <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                ) : (
                  <Lock className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                )}
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {isSetup ? 'Première configuration' : 'Accès protégé'}
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-5 leading-relaxed">
                {selectedDest
                  ? `${isSetup ? 'Définissez votre mot de passe' : 'Saisissez votre mot de passe'} pour accéder directement à ${selectedDest.description}.`
                  : isSetup
                    ? 'Définissez le mot de passe unique qui protégera vos notes, vos fichiers et votre espace Soutenance.'
                    : 'Saisissez votre mot de passe unique pour ouvrir votre espace personnel Sora+.'}
              </p>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="sora-password" className={labelCls}>
                    {isSetup ? 'Nouveau mot de passe' : 'Mot de passe'}
                  </label>
                  <div className="relative">
                    <input
                      ref={passwordInputRef}
                      id="sora-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isSetup ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isSetup ? 'Minimum 6 caractères' : 'Votre mot de passe Sora+'}
                      className={`${inputCls} pr-10`}
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {isSetup && (
                  <div>
                    <label htmlFor="sora-password-confirm" className={labelCls}>
                      Confirmer le mot de passe
                    </label>
                    <input
                      id="sora-password-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Répétez le mot de passe"
                      className={inputCls}
                    />
                  </div>
                )}

                {(error || apiError) && (
                  <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                    {error || apiError}
                  </p>
                )}

                <button type="submit" disabled={submitting} className={`${btnPrimaryCls} w-full py-2.5`}>
                  <span>
                    {submitting
                      ? 'Vérification…'
                      : isSetup
                        ? 'Activer et entrer dans Sora+'
                        : selectedDest
                          ? `Ouvrir ${selectedDest.label}`
                          : 'Déverrouiller Sora+'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                {isSetup && (
                  <button
                    type="button"
                    onClick={() => {
                      setModeOverride('login');
                      setConfirmPassword('');
                      setError('');
                      setTimeout(() => passwordInputRef.current?.focus(), 60);
                    }}
                    className="w-full text-center text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 transition-colors pt-1"
                  >
                    Déjà un mot de passe ? Se connecter
                  </button>
                )}

                {!isSetup && authStatus.mode === 'setup' && (
                  <button
                    type="button"
                    onClick={() => {
                      setModeOverride('setup');
                      setError('');
                      setTimeout(() => passwordInputRef.current?.focus(), 60);
                    }}
                    className="w-full text-center text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 transition-colors pt-1"
                  >
                    Retour à la première configuration
                  </button>
                )}
              </form>
            </div>
          </div>

          {/* Right: Bare cutout portrait of Sora holding her baby boy — no frame */}
          <div className="lg:col-span-6 flex items-center justify-center lg:justify-end">
            {imgFailed ? (
              <div className="flex flex-col items-center justify-center gap-4 p-8 text-center">
                <SoraLogo size="lg" />
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Portrait de Sora
                </p>
              </div>
            ) : (
              <img
                src="/assets/aistudio/sora_baby_cutout.png"
                alt="Portrait détouré de Sora souriante tenant son bébé garçon dans ses deux mains, tous deux vêtus de la même tenue indigo à motifs blancs"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full max-w-[300px] sm:max-w-[400px] lg:max-w-[520px] xl:max-w-[560px] h-auto object-contain object-bottom origin-bottom animate-portrait-breathe select-none"
              />
            )}
          </div>
        </div>

        {/* Full-width clickable overview row below split */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 pt-6 sm:pt-8 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => focusGateFor(DESTINATIONS[0])}
            className="text-left group rounded-lg p-3 sm:p-2 sm:-m-2 hover:bg-slate-100/80 dark:hover:bg-slate-900 transition-colors"
          >
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
              01. Semestres &amp; UE
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Classez vos cours, fiches de synthèse et fichiers PDF par semestre et unité d’enseignement.
            </p>
          </button>
          <button
            type="button"
            onClick={() => focusGateFor(DESTINATIONS[2])}
            className="text-left group rounded-lg p-3 sm:p-2 sm:-m-2 hover:bg-slate-100/80 dark:hover:bg-slate-900 transition-colors"
          >
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
              02. Espace Soutenance
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Plan du mémoire, rédaction plein écran, bibliographie structurée et préparation du jury.
            </p>
          </button>
          <button
            type="button"
            onClick={() => focusGateFor(DESTINATIONS[3])}
            className="text-left group rounded-lg p-3 sm:p-2 sm:-m-2 hover:bg-slate-100/80 dark:hover:bg-slate-900 transition-colors"
          >
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
              03. Section Motivation
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Flux vidéo dédié aux conférences technologiques et scientifiques pour entretenir votre élan.
            </p>
          </button>
        </section>
      </main>
    </div>
  );
}
