interface SoraLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  inverted?: boolean;
}

/**
 * Sora brand emblem: an architectural open book / rising horizon beneath a sky peak.
 */
export function SoraLogo({ size = 'md', showWordmark = true, inverted = false }: SoraLogoProps) {
  const iconDims =
    size === 'lg' ? 'w-11 h-11 rounded-xl' : size === 'sm' ? 'w-8 h-8 rounded-lg' : 'w-9 h-9 rounded-lg';
  const svgDims = size === 'lg' ? 24 : size === 'sm' ? 18 : 20;
  const wordSize =
    size === 'lg' ? 'text-2xl tracking-[-0.03em]' : size === 'sm' ? 'text-lg tracking-[-0.025em]' : 'text-xl tracking-[-0.025em]';

  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <span
        className={`inline-flex items-center justify-center shrink-0 transition-transform duration-200 ${iconDims} ${
          inverted
            ? 'bg-white text-blue-700'
            : 'bg-blue-700 text-white dark:bg-blue-600 dark:text-white'
        }`}
      >
        <svg
          width={svgDims}
          height={svgDims}
          viewBox="0 0 28 28"
          fill="none"
          aria-hidden="true"
        >
          {/* Open horizon arc (Sora = sky / clarity) */}
          <path
            d="M4.5 19.5C8.5 14.2 14.2 12.2 23.5 12.2"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          {/* Grounded page baseline */}
          <path
            d="M4.5 22.8H23.5"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          {/* Folded chevron peak representing elevation & knowledge */}
          <path
            d="M14 5.2L20.2 9.8H7.8L14 5.2Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      {showWordmark && (
        <span
          className={`font-display font-bold leading-none ${wordSize} ${
            inverted ? 'text-white' : 'text-slate-900 dark:text-white'
          }`}
        >
          Sora
          <span className={inverted ? 'text-blue-200' : 'text-blue-700 dark:text-blue-400'}>+</span>
        </span>
      )}
    </span>
  );
}
