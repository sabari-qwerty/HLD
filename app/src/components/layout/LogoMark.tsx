/** Our own mark: a stack of two isometric blocks. */
export function LogoMark({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={`shrink-0 ${className}`}>
      <g className="stroke-line" strokeWidth="1.6" strokeLinejoin="round">
        <path className="fill-amber" d="M3 19.5 16 26l13-6.500V23l-13 6.500L3 23z" />
        <path className="fill-amber-2" d="M16 13 29 19.500 16 26 3 19.500z" />
        <path className="fill-accent-strong" d="M6 10 16 15l10-5v5l-10 5-10-5z" />
        <path className="fill-accent" d="M16 5 26 10 16 15 6 10z" />
      </g>
    </svg>
  )
}
