/** Capullo de mariposa colgando de un hilo (no hay uno en lucide). */
export function CapulloIcono({ className, lleno = true }: { className?: string; lleno?: boolean }) {
  return (
    <svg viewBox="0 0 24 32" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 1v6" />
      <path d="M12 7c4.5 0 6.5 5 6.5 10.5S15.5 30 12 30s-6.5-7-6.5-12.5S7.5 7 12 7z" fill={lleno ? "currentColor" : "none"} fillOpacity={lleno ? 0.25 : 0} />
      <path d="M6.2 13.5c3.6 1.4 8 1.4 11.6 0M5.8 18.5c3.9 1.5 8.5 1.5 12.4 0M7 23.5c3.2 1.3 6.8 1.3 10 0" strokeWidth={1.3} />
    </svg>
  )
}
