import { useEffect, useRef, useState } from 'react';
import type { TouchEvent } from 'react';
import { Pause, Play } from 'lucide-react';

interface LeaderItem {
  id: string;
  fullName: string;
  years: string;
  country: string;
  quote: string;
  src: string;
  objectPosition: string;
}

const LEADERS: LeaderItem[] = [
  {
    id: 'diop',
    fullName: 'Cheikh Anta Diop',
    years: '1923–1986',
    country: 'Sénégal',
    quote: '« La connaissance est la clé qui ouvre la renaissance de tout un continent. »',
    src: '/src/assets/images/leaders/cheikh_anta_diop.jpg',
    objectPosition: '50% 18%',
  },
  {
    id: 'lumumba',
    fullName: 'Patrice Lumumba',
    years: '1925–1961',
    country: 'RD Congo',
    quote: '« L’histoire dira un jour son mot, ce sera une histoire de gloire et de dignité. »',
    src: '/src/assets/images/leaders/patrice_lumumba.jpg',
    objectPosition: '50% 16%',
  },
  {
    id: 'mandela',
    fullName: 'Nelson Mandela',
    years: '1918–2013',
    country: 'Afrique du Sud',
    quote: '« L’éducation est l’arme la plus puissante pour changer le monde. »',
    src: '/src/assets/images/leaders/nelson_mandela.jpg',
    objectPosition: '50% 18%',
  },
  {
    id: 'sankara',
    fullName: 'Thomas Sankara',
    years: '1949–1987',
    country: 'Burkina Faso',
    quote: '« Il faut oser inventer l’avenir. »',
    src: '/src/assets/images/leaders/thomas_sankara.png',
    objectPosition: '50% 14%',
  },
];

// Slide 0: 2x2 Mosaic of all 4 leaders; Slides 1-4: Individual full portraits
const TOTAL_SLIDES = LEADERS.length + 1;
const SLIDE_INTERVAL_MS = 4500;

export function AfricanLeadersHero() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const touchStartX = useRef<number | null>(null);

  const goTo = (index: number) => {
    setActiveIndex(((index % TOTAL_SLIDES) + TOTAL_SLIDES) % TOTAL_SLIDES);
  };

  const goPrev = () => goTo(activeIndex - 1);
  const goNext = () => goTo(activeIndex + 1);

  useEffect(() => {
    if (paused || isHovered) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % TOTAL_SLIDES);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [paused, isHovered]);

  const handleTouchStart = (e: TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const diff = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(diff) > 45) {
      if (diff > 0) goPrev();
      else goNext();
    }
  };

  const activeLeader = activeIndex > 0 ? LEADERS[activeIndex - 1] : null;

  return (
    <div className="lg:col-span-6 flex flex-col justify-between rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
      {/* Flowbite Carousel */}
      <div
        id="sora-leaders-carousel"
        className="relative w-full flex-1"
        data-carousel="slide"
        role="region"
        aria-roledescription="carrousel"
        aria-label="Portraits de Cheikh Anta Diop, Patrice Lumumba, Nelson Mandela et Thomas Sankara"
        tabIndex={0}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') goPrev();
          if (e.key === 'ArrowRight') goNext();
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Carousel wrapper */}
        <div className="relative h-[400px] sm:h-[460px] lg:h-[480px] overflow-hidden bg-slate-950">
          {/* Slide 0: 2x2 Mosaic showing all 4 figures clearly */}
          <div
            data-carousel-item={activeIndex === 0 ? 'active' : ''}
            className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
              activeIndex === 0 ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
            }`}
          >
            <div className="w-full h-full grid grid-cols-2 grid-rows-2 gap-[2px] bg-slate-900">
              {LEADERS.map((leader, idx) => (
                <button
                  key={leader.id}
                  type="button"
                  onClick={() => goTo(idx + 1)}
                  aria-label={`Voir le portrait de ${leader.fullName}`}
                  className="group relative w-full h-full overflow-hidden bg-slate-900 text-left focus-visible:outline-2 focus-visible:outline-white focus-visible:z-20"
                >
                  {!failed[leader.id] ? (
                    <img
                      src={leader.src}
                      alt={leader.fullName}
                      referrerPolicy="no-referrer"
                      onError={() => setFailed((prev) => ({ ...prev, [leader.id]: true }))}
                      style={{ objectPosition: leader.objectPosition }}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full bg-slate-800" />
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-slate-950/85 to-transparent"
                  />
                  <span className="absolute left-3 bottom-2 font-display text-xs sm:text-sm font-semibold text-white truncate max-w-[calc(100%-24px)]">
                    {leader.fullName}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Slides 1–4: Individual full-visibility portraits */}
          {LEADERS.map((leader, idx) => {
            const slideNum = idx + 1;
            const isActive = activeIndex === slideNum;
            return (
              <div
                key={`slide-${leader.id}`}
                data-carousel-item={isActive ? 'active' : ''}
                className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
                  isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                }`}
              >
                {/* Soft blurred backdrop matching portrait tone */}
                {!failed[leader.id] && (
                  <img
                    src={leader.src}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-45"
                  />
                )}
                <div className="absolute inset-0 bg-slate-950/35" />
                {!failed[leader.id] ? (
                  <img
                    src={leader.src}
                    alt={leader.fullName}
                    referrerPolicy="no-referrer"
                    onError={() => setFailed((prev) => ({ ...prev, [leader.id]: true }))}
                    style={{ objectPosition: leader.objectPosition }}
                    className={`relative block w-full h-full object-contain ${
                      isActive && !paused ? 'animate-ken-burns' : ''
                    }`}
                  />
                ) : null}
              </div>
            );
          })}

          {/* Flowbite Pause / Play subtle button top-right */}
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Reprendre le défilement' : 'Mettre en pause le défilement'}
            className="absolute top-4 right-4 z-30 inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/25 hover:bg-white/40 text-white backdrop-blur-sm transition-colors focus:outline-none focus:ring-2 focus:ring-white/80"
          >
            {paused ? <Play className="w-4 h-4 ml-0.5" /> : <Pause className="w-4 h-4" />}
          </button>

          {/* Flowbite Slider indicators */}
          <div className="absolute z-30 flex -translate-x-1/2 bottom-4 left-1/2 space-x-2.5 rtl:space-x-reverse px-3 py-1.5 rounded-full bg-slate-950/45 backdrop-blur-sm">
            {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => {
              const label = idx === 0 ? 'Vue mosaïque' : LEADERS[idx - 1].fullName;
              const isCurrent = activeIndex === idx;
              return (
                <button
                  key={`ind-${idx}`}
                  type="button"
                  aria-current={isCurrent}
                  aria-label={`Diapositive ${idx + 1} : ${label}`}
                  data-carousel-slide-to={idx}
                  onClick={() => goTo(idx)}
                  className={`w-2.5 h-2.5 rounded-full transition-all focus:outline-none focus:ring-2 focus:ring-white ${
                    isCurrent ? 'bg-white scale-110' : 'bg-white/45 hover:bg-white/75'
                  }`}
                />
              );
            })}
          </div>

          {/* Flowbite Previous control */}
          <button
            type="button"
            data-carousel-prev
            onClick={goPrev}
            aria-label="Diapositive précédente"
            className="absolute top-0 start-0 z-30 flex items-center justify-center h-full px-3 sm:px-4 cursor-pointer group focus:outline-none"
          >
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/25 hover:bg-white/45 group-focus:ring-4 group-focus:ring-white/60 backdrop-blur-sm transition-colors">
              <svg
                className="w-4 h-4 text-white rtl:rotate-180"
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 6 10"
              >
                <path
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M5 1 1 5l4 4"
                />
              </svg>
              <span className="sr-only">Précédent</span>
            </span>
          </button>

          {/* Flowbite Next control */}
          <button
            type="button"
            data-carousel-next
            onClick={goNext}
            aria-label="Diapositive suivante"
            className="absolute top-0 end-0 z-30 flex items-center justify-center h-full px-3 sm:px-4 cursor-pointer group focus:outline-none"
          >
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/25 hover:bg-white/45 group-focus:ring-4 group-focus:ring-white/60 backdrop-blur-sm transition-colors">
              <svg
                className="w-4 h-4 text-white rtl:rotate-180"
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 6 10"
              >
                <path
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="m1 9 4-4-4-4"
                />
              </svg>
              <span className="sr-only">Suivant</span>
            </span>
          </button>
        </div>
      </div>

      {/* Clean caption strip below the carousel so faces stay 100% unobstructed */}
      <div className="bg-slate-950 border-t border-white/10 px-5 py-4 min-h-[78px] flex flex-col justify-center">
        <div key={activeLeader?.id ?? 'mosaic'} className="animate-caption-in">
          {activeLeader ? (
            <>
              <p className="text-xs font-medium text-amber-200/95 tabular-nums">
                {activeLeader.fullName} · {activeLeader.country} · {activeLeader.years}
              </p>
              <p className="mt-1 font-display text-sm sm:text-[15px] font-medium text-white leading-snug">
                {activeLeader.quote}
              </p>
            </>
          ) : (
            <>
              <p className="text-xs font-medium text-amber-200/95">
                Mémoire · Savoir · Dignité · Avenir
              </p>
              <p className="mt-1 font-display text-sm sm:text-[15px] font-medium text-white leading-snug">
                Cheikh Anta Diop, Patrice Lumumba, Nelson Mandela &amp; Thomas Sankara
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
