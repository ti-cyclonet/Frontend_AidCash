"use client"

import { useState, useEffect, useRef, type ReactNode } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { cn } from "@/lib/utils"
import {
  Utensils, Car, Home, Wrench, Gift, Heart, ShoppingBag, MoreHorizontal,
  Pencil, GraduationCap, PawPrint, Dumbbell, Plane, Gamepad2, Wifi, Baby, ReceiptText, ChevronLeft,
} from "lucide-react"
import { RegistrarGastoDialog } from "@/components/gastos/RegistrarGastoDialog"
import { useAppContext } from "@/lib/app-context"
import { getCategoryInsight } from "@/lib/budget-insights"
import { tr } from "@/lib/i18n"

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * BudgetRadialChart — Gráfico radial interactivo de presupuesto
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Reemplaza la donut + tabla de categorías + vista detalle.
 * Una galaxia: el sol (centro) es el total y cada planeta una categoría.
 * - Hover: muestra vistazo rápido en el centro (nombre, gastado, %)
 * - Tocar un planeta: la galaxia hace zoom hacia él; abajo queda el planeta
 *   como media bolita (nombre, gastado, %) y arriba su detalle — todo dentro
 *   de la misma tarjeta, sin mandar la página hacia abajo
 * - Tocar el sol: igual, con la lista de todas las categorías
 * - La media bolita o "Todas las categorías" vuelven a la galaxia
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

// Emoji por nombre de gasto
function getItemEmoji(nombre: string): string {
  const l = nombre.toLowerCase()
  if (l.includes("pizza") || l.includes("hamburguesa")) return "🍕"
  if (l.includes("mercado") || l.includes("éxito") || l.includes("d1")) return "🛒"
  if (l.includes("café") || l.includes("cafe")) return "☕"
  if (l.includes("uber") || l.includes("taxi")) return "🚕"
  if (l.includes("gas") || l.includes("gasolina")) return "⛽"
  if (l.includes("netflix") || l.includes("cine")) return "🎬"
  if (l.includes("rappi") || l.includes("domicilio")) return "🛵"
  if (l.includes("cerveza") || l.includes("bar")) return "🍺"
  if (l.includes("arriendo")) return "🏠"
  if (l.includes("internet") || l.includes("claro")) return "📶"
  if (l.includes("energia") || l.includes("epm")) return "💡"
  return "💸"
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function RingProgress({ ratio, color, size = 130 }: { ratio: number; color: string; size?: number }) {
  const r = size / 2 - 8
  const c = 2 * Math.PI * r
  const offset = c * (1 - Math.min(ratio, 1))
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="hsl(var(--muted))" strokeWidth={9} strokeOpacity={0.3} />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={9}
        strokeLinecap="round" strokeDasharray={c} strokeDashoffset={offset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: 'stroke-dashoffset .6s ease' }}
      />
    </svg>
  )
}

export function CategoryDetail({ cat, onEdit, frequency }: { cat: RadialCategory & { ratio: number }; onEdit: () => void; frequency: 'mensual' | 'quincenal' }) {
  const { diasCobro } = useAppContext()
  const status = statusFor(cat.ratio)
  const totalItems = cat.items.reduce((s, it) => s + it.amount, 0) || 1
  const IconComp = resolveIcon(cat.icon)

  // "Registrar gasto" abre aquí mismo el modal completo (el de Gestión >
  // Gastos) con la categoría ya elegida, sin salir del presupuesto.
  const [registrando, setRegistrando] = useState(false)
  const goRegisterExpense = () => setRegistrando(true)

  return (
    <div className="space-y-4">
      <RegistrarGastoDialog open={registrando} onOpenChange={setRegistrando} categoriaInicial={cat.name} />
      {/* Header: el nombre completo (antes se cortaba "Alimentaci…" por los dos
          botones grandes) y solo un ícono de editar, como en Obligaciones. */}
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${cat.color}22` }}>
          <IconComp size={18} color={cat.color} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-foreground text-base font-bold leading-tight break-words">{cat.name}</p>
          <p className="text-muted-foreground text-xs">{cat.frecuencia === 'quincenal' ? tr("Presupuesto por quincena") : tr("Presupuesto mensual")}</p>
        </div>
        <button
          onClick={onEdit}
          aria-label={tr("Editar categoría")}
          className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground/60 hover:text-cyclon-lavender hover:bg-cyclon-lavender/10 transition-colors shrink-0"
        >
          <Pencil size={14} />
        </button>
      </div>

      {/* Ring + Stats */}
      <div className="flex gap-5 items-center">
        <div className="relative shrink-0">
          <RingProgress ratio={cat.ratio} color={cat.color} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-foreground text-lg font-bold">{Math.round(cat.ratio * 100)}%</span>
            <span className="text-[9px] font-semibold leading-tight text-center" style={{ color: status.color }}>{status.label}</span>
          </div>
        </div>
        <div className="flex-1 space-y-2">
          <div className="flex justify-between"><span className="text-muted-foreground text-xs">{tr("Presupuesto asignado")}</span><span className="text-foreground text-sm font-bold">{cop(cat.limit)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground text-xs">{tr("Gastado")}</span><span className="text-foreground text-sm font-bold">{cop(cat.spent)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground text-xs">{tr("Disponible")}</span><span className="text-kiri-emerald text-sm font-bold">{cop(Math.max(cat.limit - cat.spent, 0))}</span></div>
        </div>
      </div>

      {/* Consejo Kiri */}
      <div className="p-3 rounded-xl bg-muted/20 text-muted-foreground text-xs leading-relaxed">
        📍 <strong className="text-foreground">{tr("Consejo Kiri:")}</strong> {insightFor(cat, frequency, diasCobro)}
      </div>

      {/* Desglose */}
      {cat.items.length > 0 && (
        <div>
          <p className="text-foreground text-sm font-bold mb-2">{tr("Desglose de gastos")}</p>
          <div className="space-y-2.5 max-h-[190px] overflow-y-auto pr-1">
            {cat.items.map((it, idx) => {
              const pct = Math.round((it.amount / totalItems) * 100)
              return (
                <div key={idx} className="flex items-center gap-2.5">
                  <span className="text-base">{it.emoji || getItemEmoji(it.name)}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-foreground mb-1">{it.name}</p>
                    <div className="h-1 rounded-full bg-muted/30 overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: cat.color }} />
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-semibold text-foreground">{cop(it.amount)}</p>
                    <p className="text-[10px] text-muted-foreground">{pct}%</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Registrar un gasto en esta categoría — abajo, como las acciones de Obligaciones */}
      <button
        onClick={goRegisterExpense}
        className="w-full flex items-center justify-center gap-1.5 h-10 rounded-xl bg-kiri-emerald/10 text-kiri-emerald hover:bg-kiri-emerald/20 text-sm font-bold transition-colors"
      >
        <ReceiptText size={15} />{" "}{tr("Gasto")}</button>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

/** Qué se ve en primer plano: una categoría (planeta) o todas (el sol del centro). */
export type SeleccionRadial = { type: 'category'; index: number } | { type: 'all' }

/** Desde dónde se hace el zoom (en % del gráfico) */
type Origen = { x: number; y: number }

// La galaxia se acerca al planeta tocado y se desvanece; al volver, se aleja desde él.
const galaxia = {
  visible: { scale: 1, opacity: 1, filter: 'blur(0px)', transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } },
  zoom: { scale: 2.6, opacity: 0, filter: 'blur(6px)', transition: { duration: 0.4, ease: [0.55, 0, 0.75, 0.2] } },
}

export function BudgetRadialChart({ categories, onEdit, incomeFrequency, onSelectionChange, renderDetalle }: Props) {
  const [hovered, setHovered] = useState<number | null>(null)
  const [view, setView] = useState<null | 'all' | number>(null)
  const [origen, setOrigen] = useState<Origen>({ x: 50, y: 50 })
  const [mounted, setMounted] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 80)
    return () => clearTimeout(t)
  }, [])

  // Chart dimensions — responsive via viewBox
  const size = 380
  const center = 190
  const hubR = 64
  const minLen = 76
  const maxLen = 140
  const n = categories.length

  // Si se borra o se agrega una categoría, los índices cambian: se vuelve a la galaxia
  const nAntes = useRef(n)
  useEffect(() => {
    if (nAntes.current === n) return
    nAntes.current = n
    if (typeof view === 'number') { setView(null); onSelectionChange?.(null) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n])

  if (n === 0) return null

  const startAngle = -90
  const total = categories.reduce((s, c) => s + c.spent, 0)
  const totalLimit = categories.reduce((s, c) => s + c.limit, 0)
  const pct = totalLimit ? Math.round((total / totalLimit) * 100) : 0

  const spokes = categories.map((c, i) => {
    const angle = startAngle + (360 / n) * i
    const rad = (angle * Math.PI) / 180
    const ratio = Math.min(c.spent / (c.limit || 1), 1)
    const len = minLen + ratio * (maxLen - minLen)
    const x2 = center + Math.cos(rad) * len
    const y2 = center + Math.sin(rad) * len
    const ix = center + Math.cos(rad) * (len + 22)
    const iy = center + Math.sin(rad) * (len + 22)
    const lineLen = Math.hypot(x2 - center, y2 - center)
    return { ...c, ratio, x2, y2, ix, iy, lineLen }
  })

  const shown = hovered !== null ? spokes[hovered] : null

  /** Deja la tarjeta justo debajo de la barra de arriba (sin saltar hasta abajo):
   *  así el detalle queda arriba y la media bolita del planeta abajo en la pantalla */
  const asomarTarjeta = () => {
    window.setTimeout(() => {
      const top = cardRef.current?.getBoundingClientRect().top
      const destino = window.innerWidth >= 1024 ? 24 : 84
      if (top !== undefined && Math.abs(top - destino) > 24) window.scrollBy({ top: top - destino, behavior: 'smooth' })
    }, 380)
  }

  const enfocar = (nuevo: null | 'all' | number) => {
    if (nuevo === null) {
      setView(null)
      onSelectionChange?.(null)
      return
    }
    setOrigen(nuevo === 'all' ? { x: 50, y: 50 } : { x: (spokes[nuevo].ix / size) * 100, y: (spokes[nuevo].iy / size) * 100 })
    setHovered(null)
    setView(nuevo)
    onSelectionChange?.(nuevo === 'all' ? { type: 'all' } : { type: 'category', index: nuevo })
    asomarTarjeta()
  }

  const handlePick = (i: number) => enfocar(view === i ? null : i)
  const handleCenter = () => enfocar(view === 'all' ? null : 'all')

  const foco = typeof view === 'number' ? spokes[view] : null
  const FocoIcon = foco ? resolveIcon(foco.icon) : null

  return (
    <div className="space-y-0">
      {/* Card principal */}
      <div ref={cardRef} className="bg-card border border-border rounded-2xl p-5 pb-0 relative overflow-hidden scroll-mt-24">
        {/* Glow */}
        <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full bg-kiri-emerald/5 blur-3xl pointer-events-none" />

        <div className="relative flex items-center justify-between gap-2 min-h-[28px]">
          {view === null ? (
            <h3 className="text-foreground text-lg font-bold">{tr("Distribución actual")}</h3>
          ) : (
            <button type="button" onClick={() => enfocar(null)}
              className="flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-foreground transition-colors">
              <ChevronLeft size={16} />{tr("Todas las categorías")}
            </button>
          )}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {view === null ? (
            <motion.div key="galaxia" variants={galaxia} initial="zoom" animate="visible" exit="zoom"
              style={{ transformOrigin: `${origen.x}% ${origen.y}%` }} className="pb-5">
              {/* SVG Chart */}
              <div className="relative w-full max-w-[380px] mx-auto aspect-square mt-1">
                <svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
                  {/* Guide circles */}
                  {[minLen, (minLen + maxLen) / 2, maxLen].map((r, i) => (
                    <circle key={i} cx={center} cy={center} r={r} fill="none" stroke="hsl(var(--border))" strokeWidth={1} strokeOpacity={0.3} />
                  ))}

                  {/* Spokes */}
                  {spokes.map((s, i) => {
                    const isHovered = hovered === i
                    const dim = hovered !== null && !isHovered
                    const IconComp = resolveIcon(s.icon)

                    return (
                      <g
                        key={s.id}
                        role="button"
                        tabIndex={0}
                        aria-label={tr("{0}, {1}% de {2}", [s.name, Math.round(s.ratio * 100), cop(s.limit)])}
                        style={{ cursor: 'pointer', outline: 'none' }}
                        onMouseEnter={() => setHovered(i)}
                        onMouseLeave={() => setHovered(null)}
                        onClick={() => handlePick(i)}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handlePick(i) }}
                      >
                        <line
                          x1={center} y1={center} x2={s.x2} y2={s.y2}
                          stroke={s.color}
                          strokeWidth={isHovered ? 7 : 5}
                          strokeLinecap="round"
                          opacity={dim ? 0.28 : 1}
                          strokeDasharray={s.lineLen}
                          strokeDashoffset={mounted ? 0 : s.lineLen}
                          style={{ transition: `stroke-dashoffset .8s cubic-bezier(.22,1,.36,1) ${i * 55}ms, stroke-width .25s ease, opacity .3s ease` }}
                        />
                        <circle
                          cx={s.ix} cy={s.iy} r={isHovered ? 18 : 15}
                          fill="hsl(var(--card))" stroke={s.color} strokeWidth={2}
                          opacity={mounted ? (dim ? 0.28 : 1) : 0}
                          style={{ transition: `opacity .4s ease ${i * 55 + 300}ms` }}
                        />
                        <foreignObject
                          x={s.ix - 10} y={s.iy - 10} width={20} height={20}
                          style={{ pointerEvents: 'none', opacity: mounted ? (dim ? 0.28 : 1) : 0, transition: `opacity .4s ease ${i * 55 + 300}ms` }}
                        >
                          <div className="flex items-center justify-center w-full h-full">
                            <IconComp size={12} color={s.color} />
                          </div>
                        </foreignObject>
                      </g>
                    )
                  })}

                  {/* Hub */}
                  <circle
                    cx={center} cy={center} r={hubR}
                    fill="hsl(var(--card))" stroke="#22c55e" strokeWidth={2}
                    style={{ cursor: 'pointer' }}
                    onClick={handleCenter}
                    role="button"
                    tabIndex={0}
                    aria-label={tr("Ver todas las categorías")}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleCenter() }}
                  />
                </svg>

                {/* Center text overlay */}
                <div
                  onClick={handleCenter}
                  className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center cursor-pointer flex flex-col items-center justify-center gap-0.5"
                  style={{ width: hubR * 1.6 }}
                >
                  {!shown ? (
                    <>
                      <span className="text-muted-foreground text-[10px]">{tr("Total gastado")}</span>
                      <span className="text-foreground text-base font-bold">{cop(total)}</span>
                      <span className="text-kiri-emerald text-xs font-semibold">{tr("{0}% usado", [pct])}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-muted-foreground text-[10px] truncate max-w-full">{shown.name}</span>
                      <span className="text-foreground text-sm font-bold">{cop(shown.spent)}</span>
                      <span className="text-xs font-semibold" style={{ color: shown.color }}>{tr("{0}% del límite", [Math.round(shown.ratio * 100)])}</span>
                    </>
                  )}
                </div>
              </div>

              <p className="text-center text-muted-foreground text-xs mt-2">{tr("Toca una categoría o el centro para ver el detalle")}</p>
            </motion.div>
          ) : (
            <motion.div key={`foco-${view}`} className="relative"
              initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.25 } }}
              exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.22 } }}>
              {/* Arriba: el detalle */}
              <motion.div className="pt-3"
                initial={{ y: -18, opacity: 0 }} animate={{ y: 0, opacity: 1, transition: { delay: 0.12, duration: 0.4, ease: [0.22, 1, 0.36, 1] } }}>
                {renderDetalle?.(view === 'all' ? { type: 'all' } : { type: 'category', index: view }, i => enfocar(i))}
              </motion.div>

              {/* Los otros planetas, para saltar de uno a otro sin volver */}
              <motion.div className="flex items-center justify-center gap-2 flex-wrap pt-5 pb-3"
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.3 } }}>
                {spokes.map((s, i) => {
                  const Icon = resolveIcon(s.icon)
                  const activo = view === i
                  return (
                    <button key={s.id} type="button" onClick={() => enfocar(i)} aria-label={s.name} title={s.name}
                      className={cn("h-8 w-8 rounded-full flex items-center justify-center border-2 transition-all",
                        activo ? "scale-110 shadow-md" : "opacity-60 hover:opacity-100")}
                      style={{ borderColor: s.color, background: activo ? `${s.color}22` : 'hsl(var(--card))' }}>
                      <Icon size={13} color={s.color} />
                    </button>
                  )
                })}
              </motion.div>

              {/* Abajo: media bolita con el planeta (o el sol) en primer plano; tocarla vuelve a la galaxia */}
              <motion.button type="button" onClick={() => enfocar(null)} aria-label={tr("Volver a todas las categorías")}
                className="relative mx-auto block w-[230px] h-[115px] rounded-t-full overflow-hidden"
                style={{
                  background: foco ? `radial-gradient(circle at 50% 100%, ${foco.color}33, ${foco.color}10 60%, transparent 75%)` : 'radial-gradient(circle at 50% 100%, #22c55e33, #22c55e10 60%, transparent 75%)',
                  borderTop: `3px solid ${foco ? foco.color : '#22c55e'}`, borderLeft: `3px solid ${foco ? foco.color : '#22c55e'}`, borderRight: `3px solid ${foco ? foco.color : '#22c55e'}`,
                }}
                initial={{ y: 120, scale: 0.6 }} animate={{ y: 0, scale: 1, transition: { type: 'spring', stiffness: 170, damping: 20, delay: 0.05 } }}>
                <span className="absolute inset-x-0 top-5 flex flex-col items-center gap-0.5 text-center px-6">
                  {foco && FocoIcon ? (
                    <>
                      <FocoIcon size={18} color={foco.color} />
                      <span className="text-xs font-bold text-foreground truncate max-w-full">{foco.name}</span>
                      <span className="text-base font-black text-foreground leading-tight">{cop(foco.spent)}</span>
                      <span className="text-[11px] font-semibold" style={{ color: foco.color }}>{tr("{0}% del límite", [Math.round(foco.ratio * 100)])}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-[10px] text-muted-foreground mt-1">{tr("Total gastado")}</span>
                      <span className="text-base font-black text-foreground leading-tight">{cop(total)}</span>
                      <span className="text-[11px] font-semibold text-kiri-emerald">{tr("{0}% usado", [pct])}</span>
                    </>
                  )}
                </span>
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
