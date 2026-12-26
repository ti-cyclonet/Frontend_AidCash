"use client"

import { useState, useEffect, useRef, type ReactNode } from "react"
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion"
import { cn } from "@/lib/utils"
import {
  Utensils, Car, Home, Wrench, Gift, Heart, ShoppingBag, MoreHorizontal,
  Pencil, GraduationCap, PawPrint, Dumbbell, Plane, Gamepad2, Wifi, Baby, ReceiptText, ChevronLeft, ChevronRight, Leaf, List, Percent, Pointer, Sprout, X,
} from "lucide-react"
import { RegistrarGastoDialog } from "@/components/gastos/RegistrarGastoDialog"
import { useAppContext } from "@/lib/app-context"
import { getCategoryInsight } from "@/lib/budget-insights"
import { tr } from "@/lib/i18n"
import { iconoDeGasto } from "@/components/iconos/IconoKiri"
import { ArbolPresupuesto, ConsejoMascota, Enredadera, FILA, Hojita, PaisajeSuave, SUPERFICIE } from "./jardinPresupuesto"

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * BudgetRadialChart — Gráfico radial interactivo de presupuesto
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * La "Distribución actual": una rueda oscura donde cada categoría sale del
 * centro como un rayo de luz (más largo = más gastado de su límite).
 * - Tocar el centro o un rayo: zoom a la vista expandida. Arriba, la cúpula
 *   con la categoría en grande; abajo, media rueda que gira para dejarla
 *   apuntando arriba. Se desliza a los lados (o flechas/puntos) para pasar de
 *   categoría, y debajo de la tarjeta queda su detalle de siempre.
 * - El botón de lista muestra todas las categorías debajo de la rueda.
 * - La X, el centro asomado o la flecha de atrás vuelven a la rueda.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface RadialCategory {
  id: string
  name: string
  spent: number
  limit: number
  color: string
  icon: string
  items: { emoji: string; name: string; amount: number }[]
  /** mensual: límite para todo el mes | quincenal: por quincena */
  frecuencia?: 'mensual' | 'quincenal'
  /** Rango donde se suma su gasto */
  periodo?: { inicio: string; fin: string }
}

interface Props {
  categories: RadialCategory[]
  onEdit: (catId: string) => void
  incomeFrequency: 'mensual' | 'quincenal'
  /** Callback cuando se selecciona una categoría o el centro. null = nada seleccionado */
  onSelectionChange?: (selection: SeleccionRadial | null) => void
  /** Lo que se ve arriba al acercarse a un planeta (detalle) o al sol (todas las categorías) */
  renderDetalle?: (selection: SeleccionRadial, abrirCategoria: (index: number) => void) => ReactNode
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const cop = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`

function statusFor(ratio: number) {
  if (ratio >= 1) return { label: tr("Límite superado"), color: '#f97362' }
  if (ratio >= 0.85) return { label: tr("Cerca del límite"), color: '#fbbf24' }
  return { label: tr("Dentro del presupuesto"), color: '#22c55e' }
}

function insightFor(cat: RadialCategory, frequency: 'mensual' | 'quincenal', diasCobro: string) {
  const insight = getCategoryInsight(cat.name, cat.limit, cat.spent, frequency, diasCobro, cat.periodo)
  return insight.message
}

// Icon resolver — mismas claves e íconos que ICONS en PresupuestoTab.tsx.
// (Antes "gift"→Film, "tools"→Zap y "baby"→Film no coincidían con el ícono
// real de la categoría — se veía distinto acá que en el formulario/lista.)
const ICON_MAP: Record<string, React.ComponentType<{ size?: number; color?: string; className?: string }>> = {
  utensils: Utensils, car: Car, home: Home, wifi: Wifi, gamepad: Gamepad2,
  heart: Heart, shopping: ShoppingBag, education: GraduationCap,
  paw: PawPrint, dumbbell: Dumbbell, plane: Plane, more: MoreHorizontal,
  tools: Wrench, gift: Gift, baby: Baby,
}

function resolveIcon(iconKey: string) {
  return ICON_MAP[iconKey] || MoreHorizontal
}



// ─── Sub-components ───────────────────────────────────────────────────────────

export function CategoryDetail({ cat, onEdit, frequency }: { cat: RadialCategory & { ratio: number }; onEdit: () => void; frequency: 'mensual' | 'quincenal' }) {
  const { diasCobro } = useAppContext()
  // Categoría sin límite: no hay de qué pasarse, se invita a ponerle uno
  const sinLimite = cat.limit <= 0
  const status = sinLimite ? { label: tr("Sin límite"), color: '#94a3b8' } : statusFor(cat.ratio)
  const totalItems = cat.items.reduce((s, it) => s + it.amount, 0) || 1
  const IconComp = resolveIcon(cat.icon)
  const pasado = !sinLimite && cat.spent > cat.limit
  const pct = Math.round(cat.ratio * 100)
  const colorBarra = cat.ratio >= 1 ? '#ef4444' : cat.color

  // "Registrar gasto" abre aquí mismo el modal completo (el de Gestión >
  // Gastos) con la categoría ya elegida, sin salir del presupuesto.
  const [registrando, setRegistrando] = useState(false)

  return (
    <div className="md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <RegistrarGastoDialog open={registrando} onOpenChange={setRegistrando} categoriaInicial={cat.name} />

      {/* El árbol de la categoría: cada ramo es el 10 % del límite */}
      <div className="relative h-[232px] md:h-auto md:min-h-[340px]">
        <PaisajeSuave seco={cat.ratio >= 1} sol="left-[7%] top-[4.75rem] h-10 w-10" />
        <div className="relative z-10 flex items-start gap-2 p-4">
          <div className="min-w-0 flex-1">
            <p className="break-words text-lg font-black leading-tight text-[#143528] dark:text-white">{cat.name}</p>
            <p className="text-[11px] font-semibold text-[#143528]/70 dark:text-white/70">{cat.frecuencia === 'quincenal' ? tr("Presupuesto por quincena") : tr("Presupuesto mensual")}</p>
          </div>
          <button onClick={onEdit} aria-label={tr("Editar categoría")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/85 text-kiri-emerald shadow-md transition-transform hover:scale-105 active:scale-95 dark:bg-white/15 dark:text-white">
            <Pencil size={15} />
          </button>
        </div>
        <ArbolPresupuesto ratio={cat.ratio} color={cat.color} icono={IconComp} className="absolute inset-x-0 bottom-1 mx-auto h-[178px] w-[208px] md:bottom-3 md:h-auto md:max-h-[78%] md:w-[94%]" />
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {/* Lo que queda, en grande */}
        <div>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground">{sinLimite ? tr("Has gastado") : pasado ? tr("Te pasaste por") : tr("Te quedan")}</p>
              <p className={cn("text-3xl font-black leading-none tracking-tight tabular-nums", pasado ? "text-red-500" : "text-kiri-emerald dark:text-emerald-400")}>{cop(sinLimite ? cat.spent : Math.abs(cat.limit - cat.spent))}</p>
            </div>
            <span className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold" style={{ color: `color-mix(in srgb, ${status.color} 72%, hsl(var(--foreground)))`, background: `${status.color}26` }}>{status.label}</span>
          </div>
          {!sinLimite && <Enredadera pct={pct} color={colorBarra} className="mt-5 h-3" />}
          {!sinLimite && <p className="mt-2 text-[11px] text-muted-foreground">{tr("Cada ramo del árbol es el 10% de tu límite: lo que gastas cae como hoja seca.")}</p>}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {([
            [Sprout, tr("Asignado"), sinLimite ? tr("Sin límite") : cop(cat.limit), '#2D6A4F'],
            [Leaf, tr("Gastado"), cop(cat.spent), '#C8752D'],
            [Percent, tr("Usado"), sinLimite ? '—' : `${pct}%`, cat.ratio >= 1 ? '#ef4444' : cat.color],
          ] as const).map(([Icono, titulo, valor, color]) => (
            <div key={titulo} className={cn(FILA, "min-w-0 px-2.5 py-2.5")}>
              <span className="mb-1.5 flex h-7 w-7 items-center justify-center rounded-full text-white shadow-sm" style={{ backgroundColor: color }}><Icono size={14} /></span>
              <p className="text-[10px] text-muted-foreground">{titulo}</p>
              <p className="truncate text-[13px] font-black tabular-nums">{valor}</p>
            </div>
          ))}
        </div>

        <ConsejoMascota estado={cat.ratio >= 0.85 ? 'piensa' : 'quieto'} tono={cat.ratio >= 1 ? 'rojo' : cat.ratio >= 0.85 ? 'ambar' : 'verde'}>
          {sinLimite ? tr("Esta categoría no tiene límite. Ponle uno con el lápiz y te aviso antes de que te pases.") : insightFor(cat, frequency, diasCobro)}
        </ConsejoMascota>

        {/* Desglose: cada gasto brota de la misma rama */}
        {cat.items.length > 0 && (
          <div>
            <p className="mb-2.5 text-sm font-black">{tr("Desglose de gastos")}</p>
            <div className="relative max-h-[260px] space-y-2 overflow-y-auto pb-1 pr-1">
              {cat.items.map((it, idx) => {
                const parte = Math.round((it.amount / totalItems) * 100)
                const I = iconoDeGasto(it.name)
                return (
                  <motion.div key={it.name} className="relative flex items-center gap-2.5" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.12 + Math.min(idx, 8) * 0.05 }}>
                    {cat.items.length > 1 && <span className={cn("absolute left-[17px] w-[3px] bg-gradient-to-r from-[#A9744A] to-[#6E4529]", idx === 0 ? "top-1/2" : "-top-2", idx === cat.items.length - 1 ? "bottom-1/2" : "bottom-0")} aria-hidden="true" />}
                    <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-white text-white shadow-md dark:border-white/20" style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${cat.color} 70%, white), ${cat.color})` }}>
                      <I className="h-4 w-4" />
                      <Hojita className="absolute -right-1 -top-2 h-3.5 w-3 rotate-[35deg]" />
                    </span>
                    <div className={cn(FILA, "min-w-0 flex-1 px-3 py-2")}>
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="min-w-0 truncate text-xs font-bold">{it.name}</p>
                        <p className="shrink-0 text-xs font-black tabular-nums">{cop(it.amount)}</p>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2.5">
                        <Enredadera pct={parte} color={cat.color} className="h-1.5 flex-1" />
                        <span className="w-8 shrink-0 text-right text-[10px] font-bold text-muted-foreground">{parte}%</span>
                      </div>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          </div>
        )}

        {/* Registrar un gasto en esta categoría */}
        <button onClick={() => setRegistrando(true)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#40916C] to-[#2D6A4F] text-sm font-bold text-white shadow-[0_12px_24px_-12px_rgba(20,70,48,0.9),inset_0_1px_0_rgba(255,255,255,0.25)] transition-transform hover:brightness-105 active:scale-[0.98]">
          <ReceiptText size={17} />{tr("Registrar gasto")}
        </button>
      </div>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

/** Qué se ve en primer plano: una categoría o la lista de todas. */
export type SeleccionRadial = { type: 'category'; index: number } | { type: 'all' }

/** Vista: la rueda completa, una categoría en grande, o la rueda con la lista debajo. */
type Vista = 'rueda' | 'lista' | number

// Geometría de la rueda (en unidades del viewBox)
const LADO = 420
const C = LADO / 2
const HUB = 58
const BASE = HUB + 12
const LARGO_MIN = 26
const LARGO_MAX = 98

/** Ángulo (grados, 0 = derecha, sentido horario) de cada rayo: abanico como en la referencia. */
function angulos(n: number) {
  // Abanico de unos 200°: pocas categorías se abren más, muchas se juntan
  const paso = n >= 11 ? 360 / n : n === 1 ? 0 : Math.min(360 / n, Math.max(30, 200 / (n - 1)))
  const inicio = n >= 11 ? -90 : 15 - (paso * (n - 1)) / 2
  return Array.from({ length: n }, (_, i) => inicio + paso * i)
}

/** Lucecitas que flotan en el fondo (posiciones fijas para que no salten al re-render). */
const PARTICULAS = [
  [8, 22, 2], [18, 70, 3], [30, 12, 2], [44, 88, 2], [62, 8, 3], [76, 30, 2],
  [90, 64, 3], [84, 86, 2], [12, 48, 2], [56, 52, 2], [70, 76, 2], [36, 40, 2],
] as const

function Particulas({ color = '#4ade80' }: { color?: string }) {
  const reducir = useReducedMotion()
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {PARTICULAS.map(([x, y, r], i) => (
        <motion.span key={i} className="absolute rounded-full"
          style={{ left: `${x}%`, top: `${y}%`, width: r * 2, height: r * 2, background: color, boxShadow: `0 0 8px ${color}` }}
          animate={reducir ? { opacity: 0.35 } : { opacity: [0.15, 0.7, 0.15], y: [0, -10, 0] }}
          transition={{ duration: 4 + (i % 4), repeat: Infinity, ease: 'easeInOut', delay: i * 0.35 }} />
      ))}
    </div>
  )
}

type Rayo = RadialCategory & { ratio: number; angulo: number; x1: number; y1: number; x2: number; y2: number; bx: number; by: number }

function calcularRayos(categories: RadialCategory[]): Rayo[] {
  const angs = angulos(categories.length)
  return categories.map((c, i) => {
    const ratio = c.limit > 0 ? c.spent / c.limit : 0
    const largo = LARGO_MIN + Math.min(ratio, 1) * (LARGO_MAX - LARGO_MIN)
    const rad = (angs[i] * Math.PI) / 180
    const cos = Math.cos(rad), sin = Math.sin(rad)
    return {
      ...c, ratio, angulo: angs[i],
      x1: C + cos * BASE, y1: C + sin * BASE,
      x2: C + cos * (BASE + largo), y2: C + sin * (BASE + largo),
      bx: C + cos * (BASE + largo + 24), by: C + sin * (BASE + largo + 24),
    }
  })
}

/** Los rayos de colores que salen del centro. `activo` resalta uno y apaga los demás. */
function Rayos({ rayos, activo, iconos, onPick, onHover }: {
  rayos: Rayo[]
  activo: number | null
  iconos: boolean
  onPick?: (i: number) => void
  onHover?: (i: number | null) => void
}) {
  return (
    <>
      {/* Anillos guía */}
      {[BASE + LARGO_MIN, BASE + (LARGO_MIN + LARGO_MAX) / 2, BASE + LARGO_MAX + 24].map((r, i) => (
        <circle key={i} cx={C} cy={C} r={r} fill="none" stroke="#ffffff" strokeOpacity={0.06} strokeWidth={1} />
      ))}
      {rayos.map((s, i) => {
        const apagado = activo !== null && activo !== i
        const Icon = resolveIcon(s.icon)
        return (
          <g key={s.id}
            role={onPick ? 'button' : undefined} tabIndex={onPick ? 0 : -1}
            aria-label={onPick ? tr("{0}, {1}% de {2}", [s.name, Math.round(s.ratio * 100), cop(s.limit)]) : undefined}
            style={{ cursor: onPick ? 'pointer' : 'default', outline: 'none' }}
            onClick={() => onPick?.(i)}
            onKeyDown={(e) => { if (onPick && (e.key === 'Enter' || e.key === ' ')) onPick(i) }}
            onMouseEnter={() => onHover?.(i)} onMouseLeave={() => onHover?.(null)}>
            {/* Zona de toque más gruesa que el rayo */}
            <line x1={s.x1} y1={s.y1} x2={s.bx} y2={s.by} stroke="transparent" strokeWidth={30} />
            <motion.line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2}
              stroke={s.ratio >= 1 ? '#f97362' : s.color} strokeLinecap="round"
              style={{ filter: `drop-shadow(0 0 6px ${s.ratio >= 1 ? '#f97362' : s.color})` }}
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: apagado ? 0.28 : 1, strokeWidth: activo === i ? 13 : 10 }}
              transition={{ pathLength: { duration: 0.75, delay: 0.1 + i * 0.06, ease: [0.22, 1, 0.36, 1] }, opacity: { duration: 0.3 }, strokeWidth: { duration: 0.25 } }} />
            {iconos && (
              <motion.g initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: apagado ? 0.35 : 1, scale: 1 }}
                transition={{ delay: 0.45 + i * 0.06, type: 'spring', stiffness: 260, damping: 18 }}
                style={{ transformOrigin: `${s.bx}px ${s.by}px` }}>
                <circle cx={s.bx} cy={s.by} r={activo === i ? 19 : 16} fill="#0f2a20" stroke={s.color} strokeOpacity={0.7} strokeWidth={1.5} />
                <foreignObject x={s.bx - 10} y={s.by - 10} width={20} height={20} style={{ pointerEvents: 'none' }}>
                  <div className="flex h-full w-full items-center justify-center"><Icon size={13} color={s.color} /></div>
                </foreignObject>
              </motion.g>
            )}
          </g>
        )
      })}
    </>
  )
}

/** Diferencia más corta entre dos ángulos (para que la rueda no dé la vuelta entera). */
const giroCorto = (desde: number, hasta: number) => desde + ((((hasta - desde) % 360) + 540) % 360) - 180

export function BudgetRadialChart({ categories, onEdit, incomeFrequency, onSelectionChange, renderDetalle }: Props) {
  void onEdit
  const reducir = useReducedMotion()
  const [hovered, setHovered] = useState<number | null>(null)
  const [vista, setVista] = useState<Vista>('rueda')
  // Hacia dónde se deslizó (para que el contenido entre por el lado correcto)
  const [dir, setDir] = useState(1)
  const cardRef = useRef<HTMLDivElement>(null)
  const n = categories.length
  const rayos = calcularRayos(categories)

  // Rueda de la vista expandida: gira para dejar la categoría elegida apuntando arriba
  const giroBase = useMotionValue(0)
  const giroDedo = useMotionValue(0)
  const giro = useTransform(() => giroBase.get() + giroDedo.get())
  const sel = typeof vista === 'number' ? vista : null
  useEffect(() => {
    if (sel === null || !rayos[sel]) return
    const destino = giroCorto(giroBase.get(), -90 - rayos[sel].angulo)
    const ctl = animate(giroBase, destino, reducir ? { duration: 0 } : { type: 'spring', stiffness: 120, damping: 18 })
    return () => ctl.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, n])

  // Si se borra o se agrega una categoría, los índices cambian: se vuelve a la rueda
  const nAntes = useRef(n)
  useEffect(() => {
    if (nAntes.current === n) return
    nAntes.current = n
    if (typeof vista === 'number') { setVista('rueda'); onSelectionChange?.(null) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n])

  // Flechas del teclado para pasar de categoría
  useEffect(() => {
    if (sel === null) return
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      if (e.key === 'ArrowRight') ir(sel + 1)
      if (e.key === 'ArrowLeft') ir(sel - 1)
      if (e.key === 'Escape') cambiar('rueda')
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })

  if (n === 0) return null

  const total = categories.reduce((s, c) => s + c.spent, 0)
  const totalLimit = categories.reduce((s, c) => s + c.limit, 0)
  const pct = totalLimit ? Math.round((total / totalLimit) * 100) : 0
  const shown = hovered !== null ? rayos[hovered] : null

  /** Deja la tarjeta arriba en la pantalla para que se vea la vista completa */
  const asomarTarjeta = () => {
    window.setTimeout(() => {
      const top = cardRef.current?.getBoundingClientRect().top
      const destino = window.innerWidth >= 1024 ? 24 : 76
      if (top !== undefined && Math.abs(top - destino) > 24) window.scrollBy({ top: top - destino, behavior: 'smooth' })
    }, 320)
  }

  const cambiar = (nueva: Vista) => {
    if (typeof nueva === 'number' && typeof vista === 'number') setDir(nueva > vista ? 1 : -1)
    else setDir(1)
    setHovered(null)
    setVista(nueva)
    onSelectionChange?.(nueva === 'rueda' ? null : nueva === 'lista' ? { type: 'all' } : { type: 'category', index: nueva })
    if (typeof nueva === 'number' && typeof vista !== 'number') asomarTarjeta()
  }
  const ir = (i: number) => { if (i >= 0 && i < n && i !== vista) cambiar(i) }

  const foco = sel !== null ? rayos[sel] : null
  const FocoIcon = foco ? resolveIcon(foco.icon) : null
  const subtitulo = incomeFrequency === 'quincenal' ? tr("Tu presupuesto esta quincena") : tr("Tu presupuesto este mes")
  const deslizar = {
    entra: (d: number) => ({ x: d * 70, opacity: 0 }),
    queda: { x: 0, opacity: 1 },
    sale: (d: number) => ({ x: d * -70, opacity: 0 }),
  }

  return (
    <div className="space-y-3">
      {/* Tarjeta oscura: la rueda */}
      <div ref={cardRef}
        className="relative overflow-hidden rounded-[2rem] text-white shadow-[0_30px_60px_-30px_rgba(10,40,28,0.8)] scroll-mt-24"
        style={{ background: `radial-gradient(360px 260px at 50% 30%, ${foco ? `${foco.color}26` : 'rgba(74,222,128,0.12)'}, transparent 70%), linear-gradient(170deg, #173d2e, #0c2118 70%)`, transition: 'background 0.5s ease' }}>
        <Particulas color={foco?.color ?? '#4ade80'} />

        {/* Encabezado */}
        <div className="relative z-10 flex items-start gap-2 px-5 pt-5">
          {vista !== 'rueda' && (
            <button type="button" onClick={() => cambiar('rueda')} aria-label={tr("Volver a todas las categorías")}
              className="-ml-1 mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-white/10 transition-colors">
              <ChevronLeft size={18} />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold leading-tight">{tr("Distribución actual")}</h3>
            <p className="text-[11px] text-white/60">{subtitulo}</p>
          </div>
          {sel === null && (
            <button type="button" onClick={() => cambiar(vista === 'lista' ? 'rueda' : 'lista')}
              aria-label={tr("Ver la lista de categorías")} aria-pressed={vista === 'lista'}
              className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors", vista === 'lista' ? "bg-white/20" : "hover:bg-white/10 text-white/70")}>
              <List size={16} />
            </button>
          )}
        </div>

        {/* Flechas: lo mismo que deslizar, para computador o para quien prefiere tocar.
            Van fuera de la zona que se arrastra y de la cúpula (que las recortaba). */}
        {sel !== null && n > 1 && ([
          [-1, ChevronLeft, tr("Categoría anterior"), "left-[max(0.625rem,calc(50%-15.5rem))]"],
          [1, ChevronRight, tr("Categoría siguiente"), "right-[max(0.625rem,calc(50%-15.5rem))]"],
        ] as const).map(([paso, Icono, etiqueta, lado]) => (
          <motion.button key={paso} type="button" onClick={() => ir(sel + paso)} disabled={paso < 0 ? sel === 0 : sel === n - 1} aria-label={etiqueta}
            whileTap={{ scale: 0.85, x: paso * 4 }}
            className={cn("absolute top-[172px] z-20 -mt-[22px] flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white shadow-lg backdrop-blur-sm transition-[background-color,opacity] hover:bg-white/30 disabled:pointer-events-none disabled:opacity-25", lado)}>
            <Icono size={22} strokeWidth={2.5} />
          </motion.button>
        ))}

        <AnimatePresence mode="wait" initial={false}>
          {sel === null ? (
            /* ── La rueda completa ── */
            <motion.div key="rueda" className="relative z-10 pb-5"
              initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } }}
              exit={{ opacity: 0, scale: 1.5, filter: 'blur(6px)', transition: { duration: 0.32, ease: [0.55, 0, 0.75, 0.2] } }}>
              <div className="relative mx-auto aspect-square w-full max-w-[360px]">
                <svg width="100%" height="100%" viewBox={`0 0 ${LADO} ${LADO}`} className="overflow-visible">
                  <defs>
                    <radialGradient id="kiriHub" cx="50%" cy="40%" r="65%">
                      <stop offset="0%" stopColor="#24563f" />
                      <stop offset="100%" stopColor="#0e271d" />
                    </radialGradient>
                  </defs>
                  <Rayos rayos={rayos} activo={hovered} iconos onPick={(i) => cambiar(i)} onHover={setHovered} />
                  {/* El centro: tocarlo abre las categorías */}
                  <g role="button" tabIndex={0} aria-label={tr("Explorar tus categorías")} style={{ cursor: 'pointer', outline: 'none' }}
                    onClick={() => cambiar(0)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') cambiar(0) }}>
                    {!reducir && (
                      <motion.circle cx={C} cy={C} r={HUB + 6} fill="none" stroke="#4ade80" strokeWidth={2}
                        animate={{ r: [HUB + 4, HUB + 14], opacity: [0.5, 0] }}
                        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeOut' }} />
                    )}
                    <circle cx={C} cy={C} r={HUB} fill="url(#kiriHub)" stroke="#4ade80" strokeOpacity={0.55} strokeWidth={2}
                      style={{ filter: 'drop-shadow(0 0 14px rgba(74,222,128,0.35))' }} />
                  </g>
                </svg>
                {/* Texto del centro */}
                <div className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center" style={{ width: 118 }}>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={shown ? shown.id : 'total'} className="flex flex-col items-center"
                      initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }}>
                      <span className="max-w-full truncate text-[10px] text-white/60">{shown ? shown.name : tr("Total gastado")}</span>
                      <span className="text-[15px] font-black leading-tight">{cop(shown ? shown.spent : total)}</span>
                      <span className="text-[11px] font-bold" style={{ color: shown ? shown.color : '#4ade80' }}>
                        {shown ? tr("{0}% del límite", [Math.round(shown.ratio * 100)]) : tr("{0}% usado", [pct])}
                      </span>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
              <p className="flex items-center justify-center gap-2 px-6 text-center text-[11px] text-white/60">
                {tr("Toca el círculo central o una categoría para explorar")}
                <motion.span animate={reducir ? undefined : { y: [0, -3, 0] }} transition={{ duration: 1.4, repeat: Infinity }}>
                  <Pointer size={16} className="text-[#4ade80]" />
                </motion.span>
              </p>
            </motion.div>
          ) : (
            /* ── Una categoría en grande: media rueda abajo, se desliza entre categorías ── */
            <motion.div key="expandida" className="relative z-10 touch-pan-y select-none"
              initial={{ opacity: 0, scale: 1.15 }} animate={{ opacity: 1, scale: 1, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] } }}
              exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.28 } }}
              drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.18} dragMomentum={false}
              onDrag={(_, info) => giroDedo.set(info.offset.x * 0.12)}
              onDragEnd={(_, info) => {
                animate(giroDedo, 0, { type: 'spring', stiffness: 200, damping: 22 })
                if (info.offset.x < -50 || info.velocity.x < -450) ir(sel + 1)
                else if (info.offset.x > 50 || info.velocity.x > 450) ir(sel - 1)
              }}>
              {/* La cúpula: la categoría en grande */}
              <div className="relative mx-auto mt-3 h-[178px] w-[calc(100%-2rem)] max-w-[380px] overflow-hidden rounded-t-[999px]"
                style={{ background: `radial-gradient(circle at 50% 0%, ${foco!.color}30, ${foco!.color}0d 65%, transparent 80%)`, borderTop: `1px solid ${foco!.color}55` }}>
                <AnimatePresence mode="popLayout" initial={false} custom={dir}>
                  <motion.div key={foco!.id} custom={dir} variants={deslizar} initial="entra" animate="queda" exit="sale"
                    transition={{ type: 'spring', stiffness: 260, damping: 26 }}
                    className="absolute inset-x-0 top-6 flex flex-col items-center px-12 text-center">
                    <motion.div className="flex h-14 w-14 items-center justify-center rounded-full"
                      style={{ background: `${foco!.color}26`, boxShadow: `0 0 26px ${foco!.color}55` }}
                      initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 15, delay: 0.05 }}>
                      {FocoIcon && <FocoIcon size={24} color={foco!.color} />}
                    </motion.div>
                    <p className="mt-2 max-w-full truncate text-base font-bold">{foco!.name}</p>
                    <p className="text-2xl font-black leading-tight">{cop(foco!.spent)}</p>
                    <p className="text-[12px] text-white/70">
                      {foco!.limit > 0 ? <><strong style={{ color: foco!.ratio >= 1 ? '#f97362' : foco!.color }}>{Math.round(foco!.ratio * 100)}%</strong>{" "}{tr("de {0}", [cop(foco!.limit)])}</> : tr("Sin límite")}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Puntos: en cuál vas */}
              <div className="relative flex items-center justify-center gap-1.5 py-2">
                {rayos.map((s, i) => (
                  <button key={s.id} type="button" onClick={() => ir(i)} aria-label={s.name}
                    className="flex h-4 items-center justify-center px-0.5">
                    <motion.span className="block h-1.5 rounded-full"
                      animate={{ width: i === sel ? 16 : 6, backgroundColor: i === sel ? s.color : 'rgba(255,255,255,0.3)' }}
                      transition={{ type: 'spring', stiffness: 400, damping: 30 }} />
                  </button>
                ))}
              </div>

              {/* Media rueda: gira con el dedo y deja arriba la categoría elegida */}
              <div className="relative h-[170px] overflow-hidden">
                <motion.div className="absolute left-1/2 top-[6px] h-[340px] w-[340px]" style={{ x: '-50%', rotate: giro }}>
                  <svg width="100%" height="100%" viewBox={`0 0 ${LADO} ${LADO}`} className="overflow-visible">
                    <Rayos rayos={rayos} activo={sel} iconos={false} />
                  </svg>
                </motion.div>
                {/* El centro asomado: tocarlo vuelve a la rueda */}
                <button type="button" onClick={() => cambiar('rueda')} aria-label={tr("Volver a todas las categorías")}
                  className="absolute bottom-[-46px] left-1/2 flex h-[94px] w-[94px] -translate-x-1/2 flex-col items-center rounded-full border-2 border-white/15 pt-3"
                  style={{ background: 'radial-gradient(circle at 50% 30%, #24563f, #0e271d)' }}>
                  <span className="text-[9px] text-white/50">{tr("Total gastado")}</span>
                  <span className="text-xs font-black text-white/90">{cop(total)}</span>
                </button>
              </div>

              <div className="relative flex flex-col items-center gap-1 pb-4 pt-3">
                <button type="button" onClick={() => cambiar('rueda')} aria-label={tr("Volver a todas las categorías")}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/5 hover:bg-white/15 transition-colors">
                  <X size={18} />
                </button>
                <span className="text-[10px] text-white/50">{n > 1 ? tr("Desliza o usa las flechas para ver otra") : tr("Toca para volver")}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Debajo: el detalle de la categoría (lo mismo de antes) o la lista de todas */}
      <AnimatePresence mode="popLayout" initial={false} custom={dir}>
        {vista !== 'rueda' && renderDetalle && (
          <motion.div key={sel === null ? 'lista' : `cat-${categories[sel]?.id}`} custom={dir}
            variants={sel === null ? undefined : deslizar}
            initial={sel === null ? { opacity: 0, y: 16 } : "entra"}
            animate={sel === null ? { opacity: 1, y: 0 } : "queda"}
            exit={sel === null ? { opacity: 0, y: 10 } : "sale"}
            transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            className={SUPERFICIE}>
            {renderDetalle(sel === null ? { type: 'all' } : { type: 'category', index: sel }, (i) => cambiar(i))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
