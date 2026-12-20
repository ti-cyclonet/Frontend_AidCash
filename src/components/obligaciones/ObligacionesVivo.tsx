"use client"

/**
 * Obligaciones con el árbol: en el jardín el cielo depende de tus pagos
 * (vencidas → tormenta, próximas → nublado con lluvia, al día → sol). Aquí se
 * ve igual: una escena con el árbol y su cielo, un anillo de días alrededor del
 * ícono de cada obligación y un menú con nombre para las acciones (antes eran
 * 4 iconos sueltos sin texto).
 */
import { useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Eye, EyeOff, MoreHorizontal, Pencil, Trash2, X, Zap } from "lucide-react"
import { cn } from "@/lib/utils"
import { tr } from "@/lib/i18n"

export type Clima = "sol" | "nublado" | "tormenta"

/** El clima del árbol según las obligaciones, igual que en el jardín. */
export function climaDe(vencidas: number, proximas: number): Clima {
  return vencidas > 0 ? "tormenta" : proximas > 0 ? "nublado" : "sol"
}

/** Fondo del cielo para la tarjeta grande */
export const CIELO: Record<Clima, string> = {
  sol: "linear-gradient(160deg, #3FA7D6 0%, #2D8A6E 55%, #1B4332 100%)",
  nublado: "linear-gradient(160deg, #6B7FA3 0%, #44608A 50%, #243B55 100%)",
  tormenta: "linear-gradient(160deg, #3B3F5C 0%, #2A2D45 50%, #15172A 100%)",
}

// ─── Escena: el árbol bajo su cielo ───────────────────────────────────────────
export function CieloArbol({ clima, todoPagado, className }: { clima: Clima; todoPagado?: boolean; className?: string }) {
  const reducir = useReducedMotion()
  const [rayo, setRayo] = useState(false)
  useEffect(() => {
    if (clima !== "tormenta" || reducir) return
    let fin: number | undefined
    const t = window.setInterval(() => { setRayo(true); fin = window.setTimeout(() => setRayo(false), 260) }, 3200)
    return () => { window.clearInterval(t); window.clearTimeout(fin) }
  }, [clima, reducir])

  const gotas = useMemo(() => Array.from({ length: clima === "tormenta" ? 12 : 7 }, (_, i) => ({
    x: 30 + ((i * 37) % 100), d: 0.7 + (i % 4) * 0.12, delay: (i * 0.17) % 1.2,
  })), [clima])
  const copa = clima === "tormenta" ? "#3F7D5C" : "#52B788"
  const copa2 = clima === "tormenta" ? "#2F6B4C" : "#40916C"

  return (
    <svg viewBox="0 0 160 110" className={cn("w-full h-auto overflow-visible", className)} aria-hidden>
      {/* destello del rayo */}
      {clima === "tormenta" && (
        <motion.rect x="-20" y="-20" width="200" height="150" fill="#fff" initial={false} animate={{ opacity: rayo ? 0.18 : 0 }} transition={{ duration: 0.08 }} />
      )}

      {/* sol */}
      {clima === "sol" && (
        <g transform="translate(122 24)">
          <motion.g animate={reducir ? undefined : { rotate: 360 }} transition={{ duration: 18, repeat: Infinity, ease: "linear" }}>
            {Array.from({ length: 8 }, (_, i) => (
              <rect key={i} x="-1.5" y="-21" width="3" height="7" rx="1.5" fill="#FDE68A" transform={`rotate(${i * 45})`} />
            ))}
          </motion.g>
          <motion.circle r="11" fill="#FCD34D" animate={reducir ? undefined : { scale: [1, 1.06, 1] }} transition={{ duration: 3, repeat: Infinity }} />
        </g>
      )}

      {/* nubes */}
      {clima !== "sol" && (
        <>
          <motion.g animate={reducir ? undefined : { x: [0, 8, 0] }} transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}>
            <Nube x={52} y={18} color={clima === "tormenta" ? "#4B5070" : "#E2E8F0"} />
          </motion.g>
          <motion.g animate={reducir ? undefined : { x: [0, -10, 0] }} transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}>
            <Nube x={100} y={12} s={0.8} color={clima === "tormenta" ? "#3A3E5A" : "#CBD5E1"} />
          </motion.g>
        </>
      )}

      {/* rayo */}
      {clima === "tormenta" && (
        <motion.path d="M104 26 L96 44 L103 44 L95 62" stroke="#FDE047" strokeWidth="3" fill="none" strokeLinejoin="round" strokeLinecap="round"
          initial={false} animate={{ opacity: rayo ? 1 : 0 }} transition={{ duration: 0.06 }} />
      )}

      {/* lluvia */}
      {clima !== "sol" && !reducir && gotas.map((g, i) => (
        <motion.line key={i} x1={g.x} x2={g.x - 2} y1={30} y2={36} stroke={clima === "tormenta" ? "#93C5FD" : "#BFDBFE"} strokeWidth="1.6" strokeLinecap="round"
          initial={{ y: 0, opacity: 0 }} animate={{ y: [0, 55], opacity: [0, 1, 0] }} transition={{ duration: g.d, delay: g.delay, repeat: Infinity, ease: "easeIn" }} />
      ))}

      {/* suelo */}
      <ellipse cx="72" cy="101" rx="56" ry="8" fill="rgba(255,255,255,.14)" />
      <ellipse cx="72" cy="99" rx="40" ry="5" fill="#2D6A4F" />

      {/* árbol: se mece más con viento de tormenta */}
      <motion.g style={{ originX: "72px", originY: "99px" }}
        animate={reducir ? undefined : { rotate: clima === "tormenta" ? [-3, 3, -3] : clima === "nublado" ? [-1.2, 1.2, -1.2] : [-0.6, 0.6, -0.6] }}
        transition={{ duration: clima === "tormenta" ? 1.6 : 4, repeat: Infinity, ease: "easeInOut" }}>
        <path d="M69 99 L70 70 Q72 64 74 70 L75 99 Z" fill="#7F5539" />
        <path d="M72 80 Q62 74 58 68" stroke="#7F5539" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="60" cy="62" r="15" fill={copa2} />
        <circle cx="84" cy="60" r="16" fill={copa2} />
        <circle cx="72" cy="50" r="19" fill={copa} />
        <circle cx="64" cy="46" r="6" fill="rgba(255,255,255,.14)" />
        {/* frutos cuando todo está pagado */}
        <AnimatePresence>
          {todoPagado && [[62, 60], [80, 52], [74, 66], [88, 64]].map(([cx, cy], i) => (
            <motion.circle key={i} cx={cx} cy={cy} r="3.4" fill="#E63946"
              initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 400, damping: 12, delay: 0.2 + i * 0.1 }} />
          ))}
        </AnimatePresence>
      </motion.g>

      {/* brillos de sol */}
      {clima === "sol" && !reducir && [[40, 40], [100, 58], [50, 78]].map(([x, y], i) => (
        <motion.path key={i} d={`M${x} ${y - 4} L${x + 1} ${y - 1} L${x + 4} ${y} L${x + 1} ${y + 1} L${x} ${y + 4} L${x - 1} ${y + 1} L${x - 4} ${y} L${x - 1} ${y - 1} Z`} fill="#FEF3C7"
          animate={{ opacity: [0, 1, 0], scale: [0.6, 1, 0.6] }} transition={{ duration: 2.4, delay: i * 0.8, repeat: Infinity }} />
      ))}
    </svg>
  )
}

function Nube({ x, y, s = 1, color }: { x: number; y: number; s?: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="6" rx="22" ry="8" fill={color} />
      <circle cx="-8" cy="2" r="9" fill={color} />
      <circle cx="6" cy="-1" r="11" fill={color} />
    </g>
  )
}

// ─── Anillo de días alrededor del ícono ──────────────────────────────────────
/**
 * Se va cerrando a medida que se acerca el día de pago (30 días → vacío,
 * hoy → lleno). Pagada: lleno y verde. Vencida: rojo y late.
 */
export function AnilloDias({ dias, estado, children, className }: {
  dias: number
  estado: "pagado" | "proximo" | "pendiente" | "vencido"
  children: React.ReactNode
  className?: string
}) {
  const reducir = useReducedMotion()
  const r = 22
  const c = 2 * Math.PI * r
  const lleno = estado === "pagado" || estado === "vencido" ? 1 : Math.max(0.06, Math.min(1, 1 - (Number.isFinite(dias) ? dias : 30) / 30))
  const color = estado === "pagado" ? "#10B981" : estado === "vencido" ? "#EF4444" : estado === "proximo" ? "#F59E0B" : "#8B9CF7"
  return (
    <div className={cn("relative h-12 w-12 shrink-0", className)}>
      <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="24" cy="24" r={r} fill="none" stroke="currentColor" strokeWidth="2.5" className="text-muted/60" />
        <motion.circle cx="24" cy="24" r={r} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - lleno) }}
          transition={{ duration: 0.9, ease: "easeOut" }} />
      </svg>
      <motion.div className="absolute inset-[5px] rounded-full overflow-hidden flex items-center justify-center"
        animate={estado === "vencido" && !reducir ? { scale: [1, 1.07, 1] } : undefined} transition={{ duration: 1.4, repeat: Infinity }}>
        {children}
      </motion.div>
    </div>
  )
}

// ─── Menú de acciones con nombre ─────────────────────────────────────────────
/**
 * Un solo botón "más" que abre las acciones con su nombre (pago automático,
 * ocultar, editar, eliminar). Se cierra al elegir, al tocar fuera o con Esc.
 */
export function MenuAcciones({ auto, oculto, onAuto, onOcultar, onEditar, onEliminar, autoTexto }: {
  /** undefined = la obligación no admite pago automático (quincenal) */
  auto?: boolean
  oculto: boolean
  onAuto?: () => void
  onOcultar: () => void
  onEditar: () => void
  onEliminar: () => void
  autoTexto?: string
}) {
  const [abierto, setAbierto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(false) }
    document.addEventListener("pointerdown", fuera)
    document.addEventListener("keydown", esc)
    return () => { document.removeEventListener("pointerdown", fuera); document.removeEventListener("keydown", esc) }
  }, [abierto])
  const elegir = (fn?: () => void) => () => { setAbierto(false); fn?.() }

  const acciones = [
    ...(onAuto && auto !== undefined ? [{ k: "auto", icono: Zap, t: auto ? tr("Auto: activo") : tr("Pago automático"), fn: onAuto, clase: auto ? "bg-amber-500/15 text-amber-600 dark:text-amber-400" : "bg-muted/70 text-foreground", titulo: autoTexto }] : []),
    { k: "ocultar", icono: oculto ? Eye : EyeOff, t: oculto ? tr("Mostrar") : tr("Ocultar"), fn: onOcultar, clase: "bg-muted/70 text-foreground" },
    { k: "editar", icono: Pencil, t: tr("Editar"), fn: onEditar, clase: "bg-muted/70 text-foreground" },
    { k: "eliminar", icono: Trash2, t: tr("Eliminar"), fn: onEliminar, clase: "bg-destructive/10 text-destructive" },
  ]

  return (
    <div ref={ref} className="relative shrink-0">
      <motion.button type="button" whileTap={{ scale: 0.88 }} onClick={() => setAbierto(v => !v)}
        aria-label={abierto ? tr("Cerrar opciones") : tr("Más opciones")} aria-expanded={abierto}
        className={cn("h-8 w-8 rounded-xl flex items-center justify-center transition-colors",
          abierto ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={abierto ? "x" : "m"} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.15 }}>
            {abierto ? <X className="h-4 w-4" /> : <MoreHorizontal className="h-4 w-4" />}
          </motion.span>
        </AnimatePresence>
      </motion.button>
      <AnimatePresence>
        {abierto && (
          <motion.div role="menu" initial={{ opacity: 0, scale: 0.9, y: -6 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: -6 }}
            transition={{ type: "spring", stiffness: 500, damping: 32 }} style={{ originX: 1, originY: 0 }}
            className="absolute right-0 top-10 z-30 w-48 rounded-2xl border bg-popover p-1.5 shadow-xl space-y-1">
            {acciones.map((a, i) => (
              <motion.button key={a.k} type="button" role="menuitem" title={a.titulo} onClick={elegir(a.fn)}
                initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i }}
                className={cn("w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold text-left hover:brightness-95 active:scale-[.98] transition", a.clase)}>
                <a.icono className="h-4 w-4 shrink-0" />{a.t}
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Hoja que salta al quedar pagada ──────────────────────────────────────────
/** Cuando una obligación pasa a pagada se ve un brote que sube y se desvanece. */
export function BrotePagado({ pagado }: { pagado: boolean }) {
  const antes = useRef(pagado)
  const [ver, setVer] = useState(false)
  useEffect(() => {
    if (pagado && !antes.current) { setVer(true); const t = window.setTimeout(() => setVer(false), 1400); antes.current = pagado; return () => window.clearTimeout(t) }
    antes.current = pagado
  }, [pagado])
  return (
    <AnimatePresence>
      {ver && (
        <motion.div aria-hidden className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
          initial={{ opacity: 1 }} exit={{ opacity: 0 }}>
          {[0, 1, 2, 3, 4].map(i => (
            <motion.svg key={i} viewBox="0 0 20 20" className="absolute h-5 w-5"
              initial={{ y: 10, x: 0, opacity: 0, rotate: 0 }}
              animate={{ y: -50 - i * 6, x: (i - 2) * 26, opacity: [0, 1, 0], rotate: (i - 2) * 30 }}
              transition={{ duration: 1.2, delay: i * 0.05, ease: "easeOut" }}>
              <path d="M10 18 C4 14 3 7 10 2 C17 7 16 14 10 18 Z" fill="#40916C" />
              <path d="M10 18 L10 6" stroke="#B7E4C7" strokeWidth="1.2" />
            </motion.svg>
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
