import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Bookmark, ExternalLink, Play, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import {
  FullscreenModal,
  Modal,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  labelCls,
} from './FlowbiteUI';
import { deleteSavedVideo, loadSavedVideos, saveMotivationVideo } from '../lib/firestoreStore';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import { formatFrenchDate } from '../lib/format';
import type { MotivationVideo, SavedVideo } from '../types';

const MOTIVATION_HERO = '/src/assets/images/sora_motivation_arch_1797852889959.jpg';
const CATEGORIES = [
  'Tout',
  'Architecture & Code',
  'Sciences & IA',
  'Discipline & Carrière',
  'Conférences',
  'Favoris',
];

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

interface MotivationViewProps {
  userId: string;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function MotivationView({ userId, onNotify }: MotivationViewProps) {
  const [category, setCategory] = useState('Tout');
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [videos, setVideos] = useState<MotivationVideo[]>([]);
  const [saved, setSaved] = useState<SavedVideo[]>([]);
  const [source, setSource] = useState<'youtube_api' | 'rss' | 'curated'>('rss');
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState<MotivationVideo | null>(null);
  const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({});

  // Add custom YouTube video modal
  const [addOpen, setAddOpen] = useState(false);
  const [customUrl, setCustomUrl] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customChannel, setCustomChannel] = useState('');
  const [customNote, setCustomNote] = useState('');

  const loadVideos = async (cat: string, q: string) => {
    setLoading(true);
    try {
      const apiCat = cat === 'Favoris' ? 'Tout' : cat;
      const params = new URLSearchParams();
      if (apiCat && apiCat !== 'Tout') params.set('category', apiCat);
      if (q.trim()) params.set('q', q.trim());

      const [feedResp, savedList] = await Promise.all([
        fetch(`/api/motivation/videos?${params.toString()}`, { cache: 'no-store' }),
        loadSavedVideos(userId),
      ]);
      if (!feedResp.ok) {
        throw new Error('Flux vidéo momentanément indisponible.');
      }
      const res = (await feedResp.json()) as {
        items: MotivationVideo[];
        source: 'youtube_api' | 'rss' | 'curated';
      };
      setVideos(res.items ?? []);
      setSaved(savedList);
      setSource(res.source ?? 'curated');
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'Impossible de charger les vidéos.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVideos(category, submittedQuery);
  }, [category, submittedQuery, userId]);

  const savedSet = new Set(saved.map((s) => s.video_id));

  const toggleSave = async (video: MotivationVideo) => {
    if (savedSet.has(video.videoId)) {
      try {
        await deleteSavedVideo(userId, video.videoId);
        setSaved((prev) => prev.filter((s) => s.video_id !== video.videoId));
        onNotify('Retirée des favoris.', 'info');
      } catch (err) {
        onNotify(parseFirestoreErrorMessage(err, 'Erreur lors de la mise à jour.'), 'error');
      }
    } else {
      try {
        const created = await saveMotivationVideo(userId, {
          videoId: video.videoId,
          title: video.title,
          channel: video.channel,
          category: video.category,
          duration: video.duration,
          publishedAt: video.publishedAt,
          description: video.description,
        });
        setSaved((prev) => [created, ...prev.filter((s) => s.video_id !== created.video_id)]);
        onNotify('Vidéo ajoutée à vos favoris.', 'success');
      } catch (err) {
        onNotify(parseFirestoreErrorMessage(err, 'Impossible d’enregistrer cette vidéo.'), 'error');
      }
    }
  };

  const handleAddCustom = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const created = await saveMotivationVideo(userId, {
        videoId: customUrl.trim(),
        title: customTitle.trim() || 'Vidéo inspirante',
        channel: customChannel.trim() || 'YouTube',
        category: 'Conférences',
        personalNote: customNote.trim(),
      });
      setSaved((prev) => [created, ...prev.filter((s) => s.video_id !== created.video_id)]);
      setAddOpen(false);
      setCustomUrl('');
      setCustomTitle('');
      setCustomChannel('');
      setCustomNote('');
      setCategory('Favoris');
      onNotify('Vidéo ajoutée à vos favoris.', 'success');
    } catch (err) {
      onNotify(parseFirestoreErrorMessage(err, 'URL YouTube invalide.'), 'error');
    }
  };

  const displayList: MotivationVideo[] =
    category === 'Favoris'
      ? saved
          .filter((s) => {
            const q = submittedQuery.trim().toLowerCase();
            if (!q) return true;
            return (
              s.title.toLowerCase().includes(q) ||
              s.channel.toLowerCase().includes(q) ||
              s.category.toLowerCase().includes(q) ||
              (s.personal_note || '').toLowerCase().includes(q) ||
              (s.description || '').toLowerCase().includes(q)
            );
          })
          .map((s) => ({
            videoId: s.video_id,
            title: s.title,
            channel: s.channel,
            category: s.category,
            duration: s.duration,
            thumbnail: s.thumbnail,
            publishedAt: s.published_at,
            description: s.personal_note || s.description,
          }))
      : videos;

  const sourceCaption =
    source === 'youtube_api'
      ? 'Flux en direct via YouTube Data API'
      : source === 'rss'
        ? 'Flux public des chaînes MIT, 3Blue1Brown, Computerphile, Fireship & TED'
        : 'Sélection éditoriale vérifiée';

  return (
    <div className="space-y-7">
      {/* Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 text-white">
        <img
          src={MOTIVATION_HERO}
          alt="Architecture en verre et acier sous un ciel bleu profond"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/70 to-slate-950/40" />
        <div className="relative p-5 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-blue-200 leading-relaxed">
              Inspiration technologique · {sourceCaption}
            </p>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight headline-balance">
              Motivation
            </h1>
            <p className="mt-2.5 text-sm sm:text-[15px] text-slate-200 leading-relaxed">
              Prenez quelques minutes entre deux sessions de révision pour explorer des conférences d’ingénierie, de recherche et de méthode.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-white text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 w-full sm:w-fit"
          >
            <Plus className="w-4 h-4" />
            <span>Ajouter une vidéo</span>
          </button>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-x-auto max-w-full">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                category === cat
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {cat}
              {cat === 'Favoris' ? ` (${saved.length})` : ''}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSubmittedQuery(query);
          }}
          className="flex items-center gap-2 w-full sm:max-w-md xl:w-96 shrink-0"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value) setSubmittedQuery('');
              }}
              placeholder="Rechercher une conférence…"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-600"
            />
          </div>
          <button type="submit" aria-label="Rechercher" className={`${btnSecondaryCls} px-3 sm:px-4`}>
            <Search className="w-4 h-4 sm:hidden" />
            <span className="hidden sm:inline">Chercher</span>
          </button>
          <button
            type="button"
            onClick={() => loadVideos(category, submittedQuery)}
            title="Actualiser les vidéos"
            aria-label="Actualiser les vidéos"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </form>
      </div>

      {/* Video Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5 animate-pulse">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="aspect-video bg-slate-200 dark:bg-slate-800" />
              <div className="p-4 space-y-2.5">
                <div className="h-3 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-5 w-3/4 bg-slate-200 dark:bg-slate-800 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : displayList.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {category === 'Favoris' ? 'Aucun favori enregistré' : 'Aucune vidéo trouvée'}
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {category === 'Favoris'
              ? 'Enregistrez vos conférences préférées ou ajoutez un lien YouTube inspirant.'
              : 'Essayez un autre mot-clé ou changez de catégorie.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
          {displayList.map((video) => {
            const isSaved = savedSet.has(video.videoId);
            const showFallback = failedThumbs[video.videoId];
            return (
              <article
                key={video.videoId}
                className="group rounded-xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-600/60 dark:hover:border-blue-500/60 transition-colors flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setPlaying(video)}
                  className="relative aspect-video w-full bg-slate-900 overflow-hidden text-left"
                >
                  {!showFallback ? (
                    <img
                      src={video.thumbnail}
                      alt={video.title}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedThumbs((prev) => ({ ...prev, [video.videoId]: true }))}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <img
                      src={MOTIVATION_HERO}
                      alt={video.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-75"
                    />
                  )}
                  <div className="absolute inset-0 bg-slate-950/30 group-hover:bg-slate-950/45 transition-colors flex items-center justify-center">
                    <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-white/95 text-slate-900 shadow-lg transition-transform duration-200 group-hover:scale-105">
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </span>
                  </div>
                </button>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {video.channel} · {video.category}
                      {video.publishedAt ? ` · ${formatFrenchDate(video.publishedAt)}` : ''}
                    </p>
                    <h2 className="mt-1.5 font-display text-[15px] font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2">
                      <button
                        type="button"
                        onClick={() => setPlaying(video)}
                        className="text-left hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
                      >
                        {video.title}
                      </button>
                    </h2>
                    {video.description && (
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {video.description}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setPlaying(video)}
                      className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      Regarder en plein écran
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSave(video)}
                      aria-label={isSaved ? 'Retirer des favoris' : 'Enregistrer dans les favoris'}
                      className={`p-1.5 rounded-lg transition-colors ${
                        isSaved
                          ? 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60'
                          : 'text-slate-400 hover:text-slate-800 dark:hover:text-white'
                      }`}
                    >
                      {category === 'Favoris' ? (
                        <Trash2 className="w-4 h-4" />
                      ) : (
                        <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Fullscreen Cinema Modal */}
      <FullscreenModal
        open={Boolean(playing)}
        onClose={() => setPlaying(null)}
        ariaLabel={playing?.title ?? 'Lecteur vidéo'}
        header={
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setPlaying(null)}
                aria-label="Fermer le lecteur vidéo"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white truncate">
                  {playing?.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {playing?.channel} · {playing?.category}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {playing && (
                <button
                  type="button"
                  onClick={() => toggleSave(playing)}
                  className={btnSecondaryCls}
                >
                  <Bookmark
                    className={`w-4 h-4 ${savedSet.has(playing.videoId) ? 'fill-current text-blue-700 dark:text-blue-400' : ''}`}
                  />
                  <span className="hidden sm:inline">
                    {savedSet.has(playing.videoId) ? 'Enregistrée' : 'Favori'}
                  </span>
                </button>
              )}
              {playing && YOUTUBE_ID_RE.test(playing.videoId) && (
                <a
                  href={`https://www.youtube.com/watch?v=${playing.videoId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={btnSecondaryCls}
                >
                  <ExternalLink className="w-4 h-4" />
                  <span className="hidden sm:inline">YouTube</span>
                </a>
              )}
            </div>
          </div>
        }
      >
        {playing && YOUTUBE_ID_RE.test(playing.videoId) && (
          <div className="flex-1 bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-8 overflow-y-auto">
            <div className="w-full max-w-5xl aspect-video rounded-xl overflow-hidden border border-slate-800 bg-black shadow-2xl">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${playing.videoId}?autoplay=1&rel=0`}
                title={playing.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full"
              />
            </div>
            {playing.description && (
              <p className="mt-6 max-w-3xl text-sm text-slate-300 text-center leading-relaxed">
                {playing.description}
              </p>
            )}
          </div>
        )}
      </FullscreenModal>

      {/* Add Custom Video Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Ajouter une vidéo inspirante"
        subtitle="Collez un lien YouTube pour l’enregistrer dans vos favoris."
      >
        <form onSubmit={handleAddCustom} className="space-y-4">
          <div>
            <label htmlFor="vid-url" className={labelCls}>
              Lien ou identifiant YouTube
            </label>
            <input
              id="vid-url"
              type="text"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=…"
              className={inputCls}
              required
            />
          </div>
          <div>
            <label htmlFor="vid-title" className={labelCls}>
              Titre
            </label>
            <input
              id="vid-title"
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Ex. Conférence sur l’architecture logicielle"
              className={inputCls}
              required
            />
          </div>
          <div>
            <label htmlFor="vid-ch" className={labelCls}>
              Chaîne ou conférencier
            </label>
            <input
              id="vid-ch"
              type="text"
              value={customChannel}
              onChange={(e) => setCustomChannel(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="vid-note" className={labelCls}>
              Note personnelle (optionnel)
            </label>
            <textarea
              id="vid-note"
              rows={2}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="Pourquoi cette vidéo vous inspire…"
              className={inputCls}
            />
          </div>
          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
            <button type="button" onClick={() => setAddOpen(false)} className={`${btnSecondaryCls} w-full sm:w-auto`}>
              Annuler
            </button>
            <button type="submit" className={`${btnPrimaryCls} w-full sm:w-auto`}>
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
