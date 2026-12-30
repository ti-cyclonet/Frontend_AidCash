"use client"

/**
 * Piezas del Presupuesto con el lenguaje del árbol Kiri:
 *  - ArbolPresupuesto: el árbol de la categoría. Diez ramos de hojas = el 100 %
 *    del límite; lo que se gasta se cae y queda seco en el pasto.
 *  - Enredadera: barra de avance que crece como un tallo, con una hoja en la punta.
 *  - ConsejoMascota: el consejo dicho por la matica de Kiri (sin halo).
 *  - Hojita / SUPERFICIE: hoja suelta y fondo con volumen para las tarjetas.
 */

import type { ReactNode } from "react"
import { motion, useReducedMotion } from "framer-motion"
import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { tr } from "@/lib/i18n"
import { MascotaKiri, type EstadoMascota } from "@/components/coach/VozYEscaner"
import { FONDO_MASCOTA } from "@/components/coach/CoachVivo"

/** Fondo con luz y sombra para que las tarjetas no se vean planas. */
export const SUPERFICIE = "relative overflow-hidden rounded-[1.75rem] border border-white/70 bg-gradient-to-b from-white to-card shadow-[0_20px_44px_-26px_rgba(20,70,48,0.55)] dark:border-white/5 dark:from-[#16291f] dark:to-card"
/** Fila elevada dentro de una tarjeta. */
export const FILA = "rounded-2xl border border-white/80 bg-white/75 shadow-[0_6px_16px_-10px_rgba(20,70,48,0.45)] dark:border-white/5 dark:bg-white/[0.04]"

const HOJA = "M0 0C7-5 9-14 0-24C-9-14-7-5 0 0Z"

/** Hoja suelta (adorno). */
export function Hojita({ color = "#52B788", className }: { color?: string; className?: string }) {
  return (
    <svg viewBox="-10 -25 20 26" className={className} aria-hidden="true">
      <path d={HOJA} fill={color} />
      <path d="M0 0V-20" stroke="#fff" strokeOpacity={0.45} strokeWidth={1.1} strokeLinecap="round" />
    </svg>
  )
}

// ─── Árbol de la categoría ────────────────────────────────────────────────────

/** Puntas de las ramas [x, y, tamaño], en el orden en que se caen (primero las de afuera). */
const RAMOS = [
  [38, 78, 0.92], [164, 74, 0.92], [54, 50, 1], [147, 46, 1], [70, 86, 0.9],
  [133, 84, 0.9], [78, 28, 1.02], [123, 26, 1.02], [84, 58, 1.08], [113, 54, 1.12],
] as const
/** Dónde quedan las hojas secas en el pasto [x, y, giro]. */
const CAIDAS = [
  [46, 151, 70], [158, 152, -64], [66, 157, 110], [140, 158, -100], [30, 156, 40],
  [172, 158, -30], [82, 162, 84], [122, 163, -78], [54, 163, -60], [150, 164, 66],
] as const
const VERDES = ["#2D6A4F", "#40916C", "#52B788", "#74C69D"]

function Ramo() {
  return (
    <>
      <circle cy={-1} r={13} fill="#2D6A4F" />
      {[-150, -100, -50, 0, 50, 100, 150].map((a, i) => <path key={a} d={HOJA} fill={VERDES[i % 3]} transform={`rotate(${a})`} />)}
      {[-70, -15, 40].map(a => <path key={a} d={HOJA} fill={VERDES[3]} transform={`rotate(${a}) scale(.66)`} />)}
    </>
  )
}

export function ArbolPresupuesto({ ratio, color, icono: Icono, className }: { ratio: number; color: string; icono: React.ComponentType<{ size?: number; color?: string }>; className?: string }) {
  const quieto = useReducedMotion()
  // Mientras quede algo de presupuesto queda al menos un ramo; si se pasó, ninguno
  const caidos = ratio >= 1 ? 10 : Math.min(9, Math.max(ratio > 0.02 ? 1 : 0, Math.round(ratio * 10)))
  return (
    <svg viewBox="0 0 200 172" className={cn("overflow-visible", className)} role="img"
      aria-label={tr("Tu árbol conserva {0} de 10 ramos de hojas", [10 - caidos])}>
      <defs>
        <linearGradient id="kp-tronco" x1="0" x2="1"><stop offset="0" stopColor="#A9744A" /><stop offset="1" stopColor="#6E4529" /></linearGradient>
        <linearGradient id="kp-tabla" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#E2B27C" /><stop offset="1" stopColor="#C08A54" /></linearGradient>
      </defs>
      <ellipse cx={100} cy={156} rx={92} ry={15} className="fill-[#7CC08A] dark:fill-[#25573d]" />
      <ellipse cx={100} cy={153} rx={34} ry={7} fill="#7A4E2D" />
      <ellipse cx={104} cy={160} rx={58} ry={6} fill="#123524" opacity={0.14} />
      <motion.g style={{ transformOrigin: "100px 152px" }} animate={quieto ? undefined : { rotate: [-0.8, 0.8, -0.8] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}>
        {/* Ramas hasta cada ramo y tronco */}
        {RAMOS.map(([x, y], i) => (
          <path key={i} d={`M100 ${i > 7 ? 96 : 112} Q${(100 + x) / 2 + (x < 100 ? 6 : -6)} ${y + 24} ${x} ${y}`} fill="none" stroke="url(#kp-tronco)" strokeWidth={i > 5 ? 5 : 4} strokeLinecap="round" />
        ))}
        <path d="M88 154C94 138 93 116 95 96H106C107 116 107 138 114 154Q101 148 88 154Z" fill="url(#kp-tronco)" />
        {RAMOS.map(([x, y, s], i) => i >= caidos && (
          <motion.g key={i} initial={quieto ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 210, damping: 15, delay: 0.1 + (10 - i) * 0.04 }} style={{ transformOrigin: `${x}px ${y}px` }}>
            <g transform={`translate(${x} ${y}) scale(${s})`}><Ramo /></g>
          </motion.g>
        ))}
      </motion.g>
      {/* Lo gastado: hojas secas en el pasto */}
      {CAIDAS.slice(0, caidos).map(([x, y, g], i) => (
        <motion.g key={i} initial={quieto ? false : { y: -70, opacity: 0, rotate: 120 }} animate={{ y: 0, opacity: 1, rotate: 0 }}
          transition={{ duration: 1.1, delay: 0.25 + i * 0.07, ease: "easeOut" }} style={{ transformOrigin: `${x}px ${y}px` }}>
          <path d={HOJA} transform={`translate(${x} ${y}) rotate(${g}) scale(.62)`} fill={["#E09F3E", "#C8752D", "#D98A3A"][i % 3]} />
        </motion.g>
      ))}
      {/* Letrero de madera con el ícono de la categoría */}
      <rect x={14.5} y={128} width={5} height={30} rx={2} fill="#8A5A35" />
      <rect x={1} y={106} width={32} height={27} rx={6} fill="url(#kp-tabla)" stroke="#8A5A35" strokeWidth={1.4} />
      <circle cx={17} cy={119.5} r={10} fill={color} />
      <g transform="translate(11 113.5)"><Icono size={12} color="#fff" /></g>
    </svg>
  )
}

/** Cielo y colinas detrás del árbol. */
export function PaisajeSuave({ seco, sol = "right-[21%] top-4 h-12 w-12" }: { seco?: boolean; sol?: string }) {
  return (
    <div className={cn("absolute inset-0 overflow-hidden bg-gradient-to-b", seco ? "from-[#F7DFB9] to-[#EEF3DC] dark:from-[#3a2c18] dark:to-[#16291f]" : "from-[#BFE6EC] to-[#E6F6E4] dark:from-[#12343c] dark:to-[#16291f]")} aria-hidden="true">
      <div className={cn("absolute rounded-full bg-[#FFE08A] shadow-[0_0_34px_12px_rgba(255,224,138,0.65)] dark:opacity-30", sol)} />
      <svg viewBox="0 0 400 100" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[52%] w-full">
        <path d="M0 52Q70 10 160 44T330 30T400 46V100H0Z" className="fill-[#B5DFBC] dark:fill-[#1c4631]" />
        <path d="M0 78Q110 40 220 70T400 62V100H0Z" className="fill-[#94CFA0] dark:fill-[#21513a]" />
      </svg>
    </div>
  )
}

// ─── Barra que crece como un tallo ────────────────────────────────────────────

export function Enredadera({ pct, color, className }: { pct: number; color: string; className?: string }) {
  const quieto = useReducedMotion()
  const ancho = Math.max(3, Math.min(pct, 100))
  return (
    <div className={cn("relative h-2 rounded-full bg-[#2D6A4F]/10 shadow-[inset_0_1px_2px_rgba(20,60,40,0.18)] dark:bg-white/10", className)}>
      <motion.div className="absolute inset-y-0 left-0 rounded-full" initial={quieto ? false : { width: 0 }} animate={{ width: `${ancho}%` }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${color} 65%, white), ${color})` }}>
        <Hojita color={color} className="absolute -right-1.5 -top-[11px] h-3.5 w-3 rotate-[28deg]" />
      </motion.div>
    </div>
  )
}

// ─── Consejo dicho por la matica ──────────────────────────────────────────────

export function ConsejoMascota({ children, estado = "quieto", tono = "verde", titulo = tr("Consejo Kiri"), pie, onClick, className }: {
  children: ReactNode; estado?: EstadoMascota; tono?: "verde" | "ambar" | "rojo"; titulo?: string; pie?: ReactNode; onClick?: () => void; className?: string
}) {
  const burbuja = {
    verde: "border-emerald-500/25 bg-[#F1FAF3] dark:bg-emerald-500/10",
    ambar: "border-amber-500/35 bg-[#FFF8E8] dark:bg-amber-500/10",
    rojo: "border-red-500/30 bg-[#FFF1EE] dark:bg-red-500/10",
  }[tono]
  const Caja = onClick ? "button" : "div"
  return (
    <Caja {...(onClick ? { type: "button" as const, onClick } : {})} className={cn("flex w-full items-end gap-3 text-left", className)}>
      <span className="flex h-12 w-12 shrink-0 items-end justify-center overflow-hidden rounded-full border-2 border-white shadow-md dark:border-white/15" style={{ background: FONDO_MASCOTA }}>
        <MascotaKiri estado={estado} className="-mb-[14%] h-[118%] w-[118%] drop-shadow-none" />
      </span>
      <span className={cn("relative block min-w-0 flex-1 rounded-2xl rounded-bl-md border px-3.5 py-3 text-xs leading-relaxed text-muted-foreground shadow-[0_8px_20px_-14px_rgba(20,70,48,0.6)]", burbuja)}>
        <strong className="mb-0.5 block text-foreground">{titulo}</strong>
        {children}
        {pie && <span className="mt-1.5 block text-[11px] font-bold text-kiri-emerald dark:text-emerald-400">{pie}</span>}
      </span>
    </Caja>
  )
}

// ─── Mayores consumos como plantas ────────────────────────────────────────────

export interface PlantaConsumo { nombre: string; monto: string; pct: number; alto: number; color: string; cantidad: number; icono: LucideIcon }

/** Cinco plantas: la más alta es donde más se fue la plata. */
export function JardinConsumos({ plantas }: { plantas: PlantaConsumo[] }) {
  const quieto = useReducedMotion()
  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl">
        <PaisajeSuave />
        <div className="relative flex h-[178px] items-end px-1 pb-3">
          {plantas.map((p, i) => (
            <div key={p.nombre} className="flex min-w-0 flex-1 flex-col items-center">
              <motion.div className="relative z-10" style={{ width: 50 + p.alto * 18, height: 45 + p.alto * 16 }} initial={quieto ? false : { scale: 0 }} animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 220, damping: 15, delay: 0.25 + i * 0.08 }}>
                <svg viewBox="-41 -39 82 72" className="absolute inset-0 h-full w-full" aria-hidden="true">
                  {([[-18, 6, 0.86], [18, 6, 0.86], [0, -14, 0.96], [0, 10, 0.9]] as const).map(([x, y, s], j) => <g key={j} transform={`translate(${x} ${y}) scale(${s})`}><Ramo /></g>)}
                </svg>
                <span className="absolute left-1/2 top-[54%] flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white/80 text-white shadow-md" style={{ backgroundColor: p.color }}>
                  <p.icono className="h-3.5 w-3.5" />
                </span>
              </motion.div>
              <motion.div className="-mt-3.5 w-3 bg-gradient-to-r from-[#A9744A] to-[#6E4529] [clip-path:polygon(22%_0,78%_0,78%_70%,100%_100%,0_100%,22%_70%)]" initial={quieto ? false : { height: 0 }} animate={{ height: 24 + p.alto * 72 }}
                transition={{ duration: 0.7, delay: 0.1 + i * 0.08, ease: [0.22, 1, 0.36, 1] }} />
              <span className="-mt-0.5 h-2 w-11 rounded-full bg-[#7A4E2D]/80" />
            </div>
          ))}
          {/* Que no se estiren si son menos de cinco */}
          {Array.from({ length: 5 - plantas.length }, (_, i) => <span key={i} className="flex-1" />)}
        </div>
      </div>
      <ol className="mt-2.5 flex px-1">
        {plantas.map(p => (
          <li key={p.nombre} className="min-w-0 flex-1 px-0.5 text-center" title={`${p.nombre} · ${p.monto}`}>
            <p className="whitespace-nowrap text-[11px] font-black tabular-nums sm:text-sm">{p.monto}</p>
            <p className="line-clamp-2 hyphens-auto text-[10px] font-medium leading-tight [overflow-wrap:anywhere] sm:text-xs">{p.nombre}{p.cantidad > 1 && <span className="text-muted-foreground"> ×{p.cantidad}</span>}</p>
            <p className="mt-0.5 text-[10px] font-bold" style={{ color: p.color }}>{p.pct}%</p>
          </li>
        ))}
        {Array.from({ length: 5 - plantas.length }, (_, i) => <li key={i} className="flex-1" aria-hidden="true" />)}
      </ol>
    </div>
  )
}
