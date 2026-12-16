/**
 * Moneda del jardín de Kiri: dorada, con canto, brillo y el brote de Kiri en
 * relieve. Se usa donde antes iba el emoji de moneda (avisos, tienda, premios).
 */
import { useId } from "react"
import { cn } from "@/lib/utils"

export function MonedaKiri({ className, brillo = true }: { className?: string; brillo?: boolean }) {
  const id = useId().replace(/:/g, "")
  return (
    <svg viewBox="0 0 64 64" className={cn("h-6 w-6", className)} aria-hidden>
      <defs>
        <linearGradient id={`${id}-canto`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f59e0b" /><stop offset="1" stopColor="#b45309" />
        </linearGradient>
        <radialGradient id={`${id}-cara`} cx="0.38" cy="0.32" r="0.75">
          <stop offset="0" stopColor="#fef3c7" /><stop offset="0.45" stopColor="#fcd34d" /><stop offset="1" stopColor="#f59e0b" />
        </radialGradient>
      </defs>
      {/* canto (da volumen) */}
      <ellipse cx="32" cy="35" rx="27" ry="27" fill={`url(#${id}-canto)`} />
      {/* cara */}
      <circle cx="32" cy="31" r="27" fill={`url(#${id}-cara)`} />
      <circle cx="32" cy="31" r="21.5" fill="none" stroke="#d97706" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="2.2 3.1" />
      {/* brote en relieve */}
      <g transform="translate(32 33)" fill="#b45309">
        <path d="M-1.4 10 C-1.6 4 -1 0 0 -4 C1 0 1.6 4 1.4 10 Z" />
        <path d="M0 -2 C-3 -10 -12 -11 -14 -6 C-11 -2 -4 -1 0 -2 Z" />
        <path d="M0 -4 C2 -13 11 -15 14 -10 C11 -5 4 -3 0 -4 Z" />
      </g>
      {brillo && <path d="M14 22 C17 14 24 9.5 31 9" fill="none" stroke="#fff" strokeOpacity="0.75" strokeWidth="3" strokeLinecap="round" />}
    </svg>
  )
}
