"use client"

/**
 * Piezas de formulario de Kiri: hacen que llenar un gasto, una deuda, una
 * categoría o un ahorro sea de toques y no de escribir.
 *
 * - Segmentado: opciones con la píldora que se desliza.
 * - SelectorDia: tira de días del mes para tocar (en vez de escribir "15").
 * - DiasPago: uno (mensual) o dos (quincenal) selectores de día.
 * - ChipsMonto: montos rápidos.
 * - TiraFlechas: fila que se desliza; en computador sale con flechas a los lados.
 * - Atajos: chips con ícono que llenan el formulario de un toque.
 * - MasOpciones: lo opcional se guarda plegado.
 * - MontoGrande: el monto como protagonista, centrado y grande.
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { ChevronDown, ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { tr } from "@/lib/i18n"
import { MoneyInput } from "@/components/ui/money-input"

// ─── Segmentado ───────────────────────────────────────────────────────────────
export function Segmentado<T extends string>({ opciones, valor, onChange, className, color = "bg-kiri-emerald" }: {
  opciones: { v: T; t: string; d?: string; icono?: LucideIcon }[]
  valor: T
  onChange: (v: T) => void
  className?: string
  /** Clase de fondo de la píldora */
  color?: string
}) {
  const id = useId()
  return (
    <div role="radiogroup" className={cn("relative grid gap-1 rounded-2xl bg-muted/50 p-1", className)}
      style={{ gridTemplateColumns: `repeat(${opciones.length}, minmax(0, 1fr))` }}>
      {opciones.map(o => {
        const activo = o.v === valor
        const Icono = o.icono
        return (
          <button key={o.v} type="button" role="radio" aria-checked={activo} onClick={() => onChange(o.v)}
            className={cn("relative z-10 flex min-h-10 flex-col items-center justify-center rounded-xl px-2 py-1.5 text-xs font-bold transition-colors",
              activo ? "text-white" : "text-muted-foreground hover:text-foreground")}>
            {activo && (
              <motion.span layoutId={`seg-${id}`} className={cn("absolute inset-0 -z-10 rounded-xl shadow-md", color)}
                transition={{ type: "spring", stiffness: 420, damping: 32 }} />
            )}
            <span className="flex items-center gap-1.5">{Icono && <Icono className="h-3.5 w-3.5" />}{o.t}</span>
            {o.d && <span className={cn("text-[9px] font-medium leading-tight", activo ? "text-white/80" : "text-muted-foreground/80")}>{o.d}</span>}
          </button>
        )
      })}
    </div>
  )
}

// ─── Selector de día ──────────────────────────────────────────────────────────
export function SelectorDia({ valor, onChange, min = 1, max = 31, color = "bg-kiri-emerald" }: {
  valor: number | null
  onChange: (d: number) => void
  min?: number
  max?: number
  color?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const dias = Array.from({ length: max - min + 1 }, (_, i) => min + i)
  // Centra el día elegido (moviendo solo la tira, nunca la página)
  useEffect(() => {
    const cont = ref.current
    const el = cont?.querySelector<HTMLElement>(`[data-dia="${valor}"]`)
    if (!cont || !el) return
    cont.scrollTo({ left: el.offsetLeft - cont.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" })
  }, [valor])
  return (
    <div ref={ref} className="no-scrollbar -mx-1 flex snap-x gap-1.5 overflow-x-auto px-1 py-1.5">
      {dias.map(d => {
        const activo = d === valor
        return (
          <motion.button key={d} type="button" data-dia={d} onClick={() => onChange(d)}
            whileTap={{ scale: 0.88 }}
            animate={activo ? { scale: 1.12 } : { scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 22 }}
            className={cn("flex h-10 w-10 shrink-0 snap-center items-center justify-center rounded-xl text-sm font-extrabold tabular-nums transition-colors",
              activo ? cn(color, "text-white shadow-md") : "bg-muted/50 text-muted-foreground hover:bg-muted")}>
            {d}
          </motion.button>
        )
      })}
    </div>
  )
}

/** Días de pago "15" o "15,30" con uno o dos selectores. */
export function DiasPago({ frecuencia, valor, onChange, color }: {
  frecuencia: "mensual" | "quincenal"
  valor: string
  onChange: (v: string) => void
  color?: string
}) {
  const [a, b] = valor.split(",").map(x => Number(x) || null)
  if (frecuencia === "quincenal") {
    return (
      <div className="space-y-2">
        <div>
          <p className="text-[10px] font-bold text-muted-foreground">{tr("Primera quincena")}</p>
          <SelectorDia valor={a} min={1} max={15} color={color} onChange={d => onChange(`${d},${b ?? 30}`)} />
        </div>
        <div>
          <p className="text-[10px] font-bold text-muted-foreground">{tr("Segunda quincena")}</p>
          <SelectorDia valor={b} min={16} max={31} color={color} onChange={d => onChange(`${a ?? 15},${d}`)} />
        </div>
      </div>
    )
  }
  return <SelectorDia valor={a} color={color} onChange={d => onChange(String(d))} />
}

// ─── Montos rápidos ───────────────────────────────────────────────────────────
function montoCorto(v: number): string {
  if (v >= 1_000_000) return tr("{0} M", [String(+(v / 1_000_000).toFixed(1)).replace(".", ",")])
  if (v >= 1000) return tr("{0} mil", [Math.round(v / 1000)])
  return String(v)
}

export function ChipsMonto({ montos, valor, onPick, className, etiqueta = montoCorto }: {
  montos: number[]
  valor?: string
  onPick: (v: string) => void
  className?: string
  /** Texto de cada chip (por defecto "5 mil") */
  etiqueta?: (v: number) => string
}) {
  return (
    <div className={cn("no-scrollbar flex gap-1.5 overflow-x-auto py-0.5", className)}>
      {montos.map((m, i) => {
        const activo = Number(valor) === m
        return (
          <motion.button key={m} type="button" onClick={() => onPick(String(m))}
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.04 }}
            whileTap={{ scale: 0.9 }}
            className={cn("shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-extrabold tabular-nums transition-colors",
              activo ? "border-kiri-emerald bg-kiri-emerald text-white" : "border-border bg-muted/30 text-foreground/80 hover:border-kiri-emerald/50")}>
            {etiqueta(m)}
          </motion.button>
        )
      })}
    </div>
  )
}

// ─── Fila que se desliza, con flechas ─────────────────────────────────────────
/**
 * En el celular se desliza con el dedo. Con mouse no hay cómo, así que salen
 * dos flechas (solo si de verdad hay más de lo que cabe) que se apagan al
 * llegar a cada punta.
 */
export function TiraFlechas({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [hay, setHay] = useState({ antes: false, despues: false })
  const medir = useCallback(() => {
    const el = ref.current
    if (!el) return
    const antes = el.scrollLeft > 4, despues = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
    setHay(h => h.antes === antes && h.despues === despues ? h : { antes, despues })
  }, [])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [medir])
  // Cambió lo que hay adentro (se eligió otro, llegó la lista…)
  useEffect(medir, [children, medir])
  const mover = (hacia: 1 | -1) => ref.current?.scrollBy({ left: hacia * ref.current.clientWidth * 0.75, behavior: "smooth" })
  const conFlechas = hay.antes || hay.despues
  const flecha = (hacia: 1 | -1, activa: boolean) => {
    const Icono = hacia < 0 ? ChevronLeft : ChevronRight
    return (
      <motion.button type="button" onClick={() => mover(hacia)} disabled={!activa} aria-label={hacia < 0 ? tr("Ver los anteriores") : tr("Ver más")}
        whileTap={{ scale: 0.85, x: hacia * 3 }}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-kiri-emerald/30 bg-kiri-emerald/10 text-kiri-emerald transition-[background-color,opacity] hover:bg-kiri-emerald/20 disabled:pointer-events-none disabled:opacity-30 [@media(pointer:coarse)]:hidden">
        <Icono className="h-4 w-4" strokeWidth={2.5} />
      </motion.button>
    )
  }
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      {conFlechas && flecha(-1, hay.antes)}
      <div ref={ref} onScroll={medir} className={cn("no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-0.5", className)}>{children}</div>
      {conFlechas && flecha(1, hay.despues)}
    </div>
  )
}

// ─── Atajos con ícono ─────────────────────────────────────────────────────────
export interface Atajo { t: string; icono: LucideIcon; color?: string }

export function Atajos({ items, activo, onPick, className }: {
  items: Atajo[]
  activo?: string
  onPick: (a: Atajo) => void
  className?: string
}) {
  return (
    <div className={cn("no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1", className)}>
      {items.map((a, i) => {
        const sel = activo?.toLowerCase() === a.t.toLowerCase()
        return (
          <motion.button key={a.t} type="button" onClick={() => onPick(a)}
            initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 + i * 0.035, type: "spring", stiffness: 400, damping: 22 }}
            whileTap={{ scale: 0.9 }}
            className={cn("flex shrink-0 flex-col items-center gap-1 rounded-2xl border px-2.5 py-2 text-[10px] font-bold transition-colors w-[4.5rem]",
              sel ? "border-kiri-emerald bg-kiri-emerald/10 text-kiri-emerald" : "border-border/70 bg-muted/20 text-muted-foreground hover:border-kiri-emerald/40")}>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl text-white shadow-sm" style={{ backgroundColor: a.color ?? "#2D6A4F" }}>
              <a.icono className="h-4 w-4" />
            </span>
            <span className="w-full truncate text-center">{a.t}</span>
          </motion.button>
        )
      })}
    </div>
  )
}

// ─── Más opciones (plegable) ──────────────────────────────────────────────────
export function MasOpciones({ titulo = tr("Más opciones"), resumen, children, abiertoInicial = false }: {
  titulo?: string
  /** Lo que ya está elegido adentro, para verlo sin abrir */
  resumen?: string | null
  children: ReactNode
  abiertoInicial?: boolean
}) {
  const [abierto, setAbierto] = useState(abiertoInicial)
  return (
    <div className="rounded-2xl border border-border/60 bg-muted/15">
      <button type="button" onClick={() => setAbierto(v => !v)} className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left">
        <span className="min-w-0">
          <span className="block text-xs font-bold">{titulo}</span>
          {resumen && !abierto && <span className="block truncate text-[10px] text-muted-foreground">{resumen}</span>}
        </span>
        <motion.span animate={{ rotate: abierto ? 180 : 0 }} className="text-muted-foreground"><ChevronDown className="h-4 w-4" /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {abierto && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }} className="overflow-hidden">
            <div className="space-y-4 px-3.5 pb-3.5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Caracteres que ocupa el monto con sus puntos de mil */
const anchoMonto = (v: string) => { const n = v.replace(/\D/g, "").length; return n + Math.max(0, Math.floor((n - 1) / 3)) }

// ─── Monto grande ─────────────────────────────────────────────────────────────
export function MontoGrande({ valor, onChange, etiqueta, montos, autoFocus, color = "text-foreground" }: {
  valor: string
  onChange: (v: string) => void
  etiqueta?: string
  montos?: number[]
  autoFocus?: boolean
  color?: string
}) {
  return (
    <div className="space-y-2 rounded-3xl bg-gradient-to-b from-kiri-emerald/10 to-transparent px-3 pb-2 pt-3">
      {etiqueta && <p className="text-center text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{etiqueta}</p>}
      {/* El $ va pegado al número y el campo crece con lo que se escribe */}
      <div className="flex items-center justify-center">
        <span className={cn("text-3xl font-black opacity-50", color)}>$</span>
        <div style={{ width: `${Math.max(1, anchoMonto(valor)) + 0.6}ch` }} className="min-w-[2ch] max-w-[85%] text-4xl font-black tabular-nums transition-[width] duration-150">
          <MoneyInput value={valor} onChange={onChange} autoFocus={autoFocus} placeholder="0" showCurrency={false}
            className={cn("h-16 w-full border-none bg-transparent px-0 text-center text-4xl font-black tabular-nums shadow-none focus-visible:ring-0 focus-visible:border-transparent", color)} />
        </div>
      </div>
      {montos && montos.length > 0 && <ChipsMonto montos={montos} valor={valor} onPick={onChange} className="justify-center" />}
    </div>
  )
}

/** Título de campo con número de paso, para que el formulario se lea como una guía */
export function Paso({ n, titulo, extra, children }: { n?: number; titulo: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {n != null && <span className="flex h-5 w-5 items-center justify-center rounded-full bg-kiri-emerald/15 text-[10px] font-black text-kiri-emerald">{n}</span>}
        <span className="text-xs font-bold">{titulo}</span>
        {extra && <span className="ml-auto">{extra}</span>}
      </div>
      {children}
    </div>
  )
}
