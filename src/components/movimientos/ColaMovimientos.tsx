"use client"

/**
 * Lo que llegó del banco, de a uno: arriba la tarjeta que toca resolver y
 * debajo las que siguen, en filas cortas (se toca una para pasarla adelante).
 * Al registrar sale el sello de "Anotado" y entra la siguiente sola.
 */
import { useEffect, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ArrowLeftRight, Check, ChevronRight, Leaf, Loader2, type LucideIcon } from "lucide-react"
import type { BudgetCategory, Deudor, MovimientoBanco, TraspasoBanco } from "@/lib/api-client"
import { tr } from "@/lib/i18n"
import { vibrar } from "@/lib/nativo"
import { cn } from "@/lib/utils"
import type { Fuentes } from "./PagoDeObligacion"
import { TarjetaMovimiento, caraDe, haceCuanto, loQueFalta, type Borrador } from "./TarjetaMovimiento"
import { TarjetaTraspaso } from "./TarjetaTraspaso"

/** Cuántas filas se ven antes de "Ver los demás" */
const FILAS = 5

interface Item { id: string; ids: string[]; monto: number; signo: string; banco: string; fecha: string; icono: LucideIcon; color: string; titulo: string; falta: boolean; tarjeta: ReactNode }

export function ColaMovimientos({ movs, traspasos, borrador, onCambio, categorias, fuentes, deudores, formatAmount, abrirId, onRegistrar, onDescartar, onCrearCredito, onEntreMisCuentas, onConfirmarTraspaso, onSepararTraspaso, onTodos, registrandoTodos }: {
  movs: MovimientoBanco[]
  traspasos: TraspasoBanco[]
  borrador: (m: MovimientoBanco) => Borrador
  onCambio: (id: string, c: Partial<Borrador>) => void
  categorias: BudgetCategory[]
  fuentes: Fuentes
  deudores: Deudor[]
  formatAmount: (n: number) => string
  /** El de la notificación que tocó: va de primero */
  abrirId: string | null
  onRegistrar: (m: MovimientoBanco) => Promise<boolean>
  onDescartar: (m: MovimientoBanco) => Promise<void>
  onCrearCredito: (m: MovimientoBanco) => Promise<void>
  onEntreMisCuentas: (m: MovimientoBanco) => Promise<void>
  onConfirmarTraspaso: (t: TraspasoBanco) => Promise<boolean>
  onSepararTraspaso: (t: TraspasoBanco) => Promise<void>
  onTodos: () => void
  registrandoTodos: boolean
}) {
  const reducir = useReducedMotion()
  const ref = useRef<HTMLElement>(null)
  const [elegido, setElegido] = useState<string | null>(abrirId)
  const [todas, setTodas] = useState(false)
  const [sello, setSello] = useState<{ n: number; texto: string } | null>(null)
  useEffect(() => { if (abrirId) setElegido(abrirId) }, [abrirId])
  useEffect(() => {
    if (!sello) return
    const t = window.setTimeout(() => setSello(null), reducir ? 700 : 1150)
    return () => window.clearTimeout(t)
  }, [sello, reducir])

  const anotado = (texto: string) => { vibrar("logro"); setSello(s => ({ n: (s?.n ?? 0) + 1, texto })) }

  const items: Item[] = [
    ...traspasos.map((t): Item => ({
      id: t.salida.id, ids: [t.salida.id, t.entrada.id], monto: t.monto, signo: "", banco: `${t.salida.banco} → ${t.entrada.banco}`, fecha: t.salida.fecha,
      icono: ArrowLeftRight, color: "#0ea5e9", titulo: tr("Entre tus cuentas"), falta: !!t.yaRegistrado, // deshace algo ya anotado: que lo confirme él
      tarjeta: <TarjetaTraspaso t={t} formatAmount={formatAmount} onSeparar={onSepararTraspaso}
        onConfirmar={async x => { const ok = await onConfirmarTraspaso(x); if (ok) anotado(tr("No cuenta como gasto ni como ingreso.")); return ok }} />,
    })),
    ...movs.map((m): Item => {
      const b = borrador(m), cara = caraDe(m, b, categorias, deudores, fuentes)
      return {
        id: m.id, ids: [m.id], monto: m.monto, signo: m.tipo === "ingreso" ? "+" : "", banco: m.banco, fecha: b.fecha, ...cara, falta: !!loQueFalta(m, b),
        tarjeta: <TarjetaMovimiento m={m} b={b} onCambio={c => onCambio(m.id, c)} categorias={categorias} fuentes={fuentes} deudores={deudores} formatAmount={formatAmount}
          onRegistrar={async x => { const ok = await onRegistrar(x); if (ok) anotado(`${formatAmount(m.monto)} · ${cara.titulo}`); return ok }}
          onDescartar={onDescartar} onCrearCredito={onCrearCredito} onEntreMisCuentas={onEntreMisCuentas} />,
      }
    }),
  ]

  // Cuántos lleva de los que había (crece si llegan más)
  const maximo = useRef(0)
  maximo.current = Math.max(maximo.current, items.length)
  const hechos = maximo.current - items.length

  const actual = items.find(i => elegido && i.ids.includes(elegido)) ?? items[0]
  const siguen = items.filter(i => i !== actual)
  const listos = items.filter(i => !i.falta).length

  const pasarAdelante = (id: string) => {
    vibrar("toque")
    setElegido(id)
    ref.current?.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "start" })
  }

  if (!actual && !sello) return null
  return (
    <section ref={ref} className="scroll-mt-20 space-y-3">
      <div className="flex items-center gap-3">
        <h2 className="shrink-0 text-base font-black">{items.length === 1 ? tr("Te queda 1") : tr("Te quedan {0}", [items.length])}</h2>
        <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={maximo.current} aria-valuenow={hechos} aria-label={tr("Movimientos registrados")}>
          <motion.div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-kiri-emerald" initial={false}
            animate={{ width: `${Math.max(6, (hechos / Math.max(1, maximo.current)) * 100)}%` }} transition={{ type: "spring", stiffness: 160, damping: 22 }} />
        </div>
      </div>

      <div className={cn("grid gap-3 lg:gap-5", siguen.length > 0 && "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start")}>
        {/* La que toca */}
        <div className="relative min-w-0">
          {/* Las que esperan se asoman por debajo */}
          {siguen.length > 1 && <span aria-hidden className="absolute inset-x-7 -bottom-2.5 h-10 rounded-[1.75rem] border border-border bg-card opacity-40" />}
          {siguen.length > 0 && <span aria-hidden className="absolute inset-x-3.5 -bottom-1.5 h-10 rounded-[1.75rem] border border-border bg-card opacity-70" />}
          <AnimatePresence mode="popLayout" initial={false}>
            {actual && (
              <motion.div key={actual.id} className="relative"
                initial={{ opacity: 0, y: 26, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: reducir ? 0 : 90, rotate: reducir ? 0 : 5, transition: { duration: 0.22 } }}
                transition={{ type: "spring", stiffness: 300, damping: 26 }}>
                {actual.tarjeta}
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence>{sello && <Sello key={sello.n} texto={sello.texto} solo={!actual} onCerrar={() => setSello(null)} />}</AnimatePresence>
        </div>

        {/* Las que siguen */}
        {siguen.length > 0 && (
          <div className="min-w-0 pt-2 lg:pt-0">
            <div className="flex items-center justify-between gap-2 px-1 pb-1.5">
              <p className="text-[13px] font-bold text-muted-foreground">{tr("Siguen")}</p>
              {listos > 1 && (
                <button type="button" onClick={onTodos} disabled={registrandoTodos}
                  className="flex items-center gap-1.5 rounded-full bg-kiri-emerald/10 px-3 py-1.5 text-[12px] font-bold text-kiri-emerald dark:text-emerald-400 transition-colors hover:bg-kiri-emerald/20 disabled:opacity-50">
                  {registrandoTodos ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" strokeWidth={3} />}{tr("Registrar los {0} listos", [listos])}
                </button>
              )}
            </div>
            <ul className="space-y-1.5">
              <AnimatePresence initial={false}>
                {(todas ? siguen : siguen.slice(0, FILAS)).map(i => (
                  <motion.li key={i.id} layout={reducir ? false : "position"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ type: "spring", stiffness: 400, damping: 32 }}>
                    <button type="button" onClick={() => pasarAdelante(i.id)}
                      className="group flex w-full items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2.5 text-left transition-[border-color,transform] hover:border-kiri-emerald/40 active:scale-[0.98]">
                      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `color-mix(in srgb, ${i.color} 16%, transparent)`, color: i.color }}>
                        <i.icono className="h-5 w-5" />
                        <span className={cn("absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-black text-white ring-2 ring-card", i.falta ? "bg-amber-500" : "bg-kiri-emerald")}>
                          {i.falta ? "?" : <Check className="h-2.5 w-2.5" strokeWidth={4} />}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-bold">{i.titulo}</span>
                        <span className="block truncate text-[11px] text-muted-foreground"><span className="inline-block first-letter:uppercase">{haceCuanto(new Date(i.fecha))}</span> · {i.banco}</span>
                      </span>
                      <span className={cn("shrink-0 text-[13.5px] font-black tabular-nums", i.signo && "text-kiri-emerald dark:text-emerald-400")}>{i.signo}{formatAmount(i.monto)}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
            {siguen.length > FILAS && (
              <button type="button" onClick={() => setTodas(v => !v)} className="mt-1.5 w-full rounded-xl py-2 text-[12.5px] font-bold text-kiri-emerald hover:bg-kiri-emerald/10">
                {todas ? tr("Ver menos") : tr("Ver los demás ({0})", [siguen.length - FILAS])}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

/** "¡Anotado!" con hojitas, encima de la tarjeta que entra */
function Sello({ texto, solo, onCerrar }: { texto: string; solo: boolean; onCerrar: () => void }) {
  const reducir = useReducedMotion()
  return (
    <motion.button type="button" onClick={onCerrar} aria-live="polite"
      initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, y: -36, scale: 0.92, transition: { duration: 0.28 } }}
      transition={{ type: "spring", stiffness: 380, damping: 24 }}
      className={cn("z-10 flex w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-[1.75rem] p-5 text-center text-white", solo ? "relative min-h-64" : "absolute inset-0")}
      style={{ background: "linear-gradient(160deg,#10b981,#065f46)" }}>
      <span className="relative flex h-20 w-20 items-center justify-center">
        {!reducir && Array.from({ length: 10 }, (_, i) => {
          const g = (i / 10) * Math.PI * 2
          return (
            <motion.span key={i} aria-hidden className="absolute text-emerald-200" initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
              animate={{ x: Math.cos(g) * 92, y: Math.sin(g) * 74, scale: [0, 1.2, 0.7], opacity: [1, 1, 0], rotate: 160 }} transition={{ duration: 0.95, delay: 0.12, ease: "easeOut" }}>
              <Leaf className="h-4 w-4 fill-current" />
            </motion.span>
          )
        })}
        <motion.span className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-emerald-600 shadow-xl"
          initial={{ scale: 0, rotate: -80 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 420, damping: 15, delay: 0.05 }}>
          <Check className="h-10 w-10" strokeWidth={3.5} />
        </motion.span>
      </span>
      <span className="text-xl font-black">{tr("¡Anotado!")}</span>
      <span className="line-clamp-2 text-[13px] font-semibold text-white/85">{texto}</span>
    </motion.button>
  )
}
