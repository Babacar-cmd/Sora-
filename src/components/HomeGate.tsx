import { useRef, useState } from 'react';
import { ArrowRight, Moon, ShieldCheck, Sun } from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { SoraLogo } from './SoraLogo';
import { btnPrimaryCls } from './FlowbiteUI';
import { auth, googleProvider } from '../lib/firebase';
import type { ActiveRoute } from '../types';

interface HomeGateProps {
  dark: boolean;
  onToggleDark: () => void;
  onAuthenticated: (targetRoute?: ActiveRoute) => void;
}

const DESTINATIONS: Array<{ label: string; route: ActiveRoute; description: string }> = [
  { label: 'Semestres & UE', route: { view: 'dashboard' }, description: 'vos semestres et unités d’enseignement' },
  { label: 'Documents', route: { view: 'all-docs' }, description: 'votre bibliothèque documentaire' },
  { label: 'Soutenance', route: { view: 'soutenance' }, description: 'votre espace Soutenance de mémoire' },
  { label: 'Motivation', route: { view: 'motivation' }, description: 'la section Motivation vidéo' },
];

export function HomeGate({ dark, onToggleDark, onAuthenticated }: HomeGateProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [selectedDest, setSelectedDest] = useState<(typeof DESTINATIONS)[number] | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const signInBtnRef = useRef<HTMLButtonElement>(null);
  const submittingRef = useRef(false);

  const focusGateFor = (dest: (typeof DESTINATIONS)[number] | null) => {
    setSelectedDest(dest);
    setError('');
    signInBtnRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => signInBtnRef.current?.focus(), 120);
  };

  const handleGoogleSignIn = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError('');
    try {
      await signInWithPopup(auth, googleProvider);
      onAuthenticated(selectedDest?.route);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Connexion annulée.');
      } else if (code === 'auth/popup-blocked') {
        setError('La fenêtre de connexion Google a été bloquée par votre navigateur.');
      } else if (code === 'auth/unauthorized-domain') {
        setError('Ce domaine n’est pas encore autorisé dans Firebase Authentication.');
      } else {
        setError('Impossible de vous connecter avec Google. Réessayez.');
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
          {/* Left: Brand Showcase + Google Sign-In Gate */}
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

            {/* Google Sign-In Card */}
            <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-5">
              <div>
                <div className="flex items-center gap-2.5 mb-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Accès synchronisé
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {selectedDest
                    ? `Connectez-vous avec Google pour ouvrir directement ${selectedDest.description}.`
                    : 'Connectez-vous avec votre compte Google pour retrouver vos semestres, UE, notes et mémoire sur tous vos appareils.'}
                </p>
              </div>

              {error && (
                <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                  {error}
                </p>
              )}

              <button
                ref={signInBtnRef}
                type="button"
                disabled={submitting}
                onClick={handleGoogleSignIn}
                className={`${btnPrimaryCls} w-full py-2.5 justify-center`}
              >
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-white text-slate-900 font-bold text-xs shrink-0">
                  G
                </span>
                <span>
                  {submitting
                    ? 'Connexion en cours…'
                    : selectedDest
                      ? `Continuer vers ${selectedDest.label}`
                      : 'Continuer avec Google'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
                Vos données sont privées et enregistrées dans votre espace Firebase Firestore. Aucun semestre n’est créé par défaut.
              </p>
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
