"use client"

/**
 * "Próximo período" en Billetera: una línea que, al tocarla, muestra la lista
 * de lo que toca pagar en la quincena (o el mes) que sigue — deudas, gastos
 * fijos, préstamos de Social y la parte de obligaciones compartidas — y si el
 * sueldo de ese periodo alcanza. Cálculo en lib/proximo-periodo.ts.
 *
 * Es también una calculadora: manteniendo presionado un pago se escoge (y
 * luego con toques se escogen más) para ver cuánto sería pagar solo eso; se
 * pueden simular abonos extra a una deuda y ajustar lo que se espera recibir.
 * Nada de esto cambia la app: es solo para planear.
 */
import { useMemo, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { CalendarClock, Check, ChevronRight, HandCoins, Landmark, Pencil, PiggyBank, Plus, Receipt, Users, X } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { MoneyInput } from "@/components/ui/money-input"
import { useAppContext } from "@/lib/app-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import { obligacionesProximoPeriodo, planDelPeriodo, type AbonoSimulado, type TipoItemProximo } from "@/lib/proximo-periodo"
import { getPeriodRangeLabel } from "@/lib/period-filter"
import { ingresoDelPeriodo, type PerfilIngreso } from "@/lib/ingresos"
import { vibrar } from "@/lib/nativo"
import { localeFecha, tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { Loan } from "@/lib/types"

const TIPOS: Record<TipoItemProximo, { icono: typeof Landmark; etiqueta: () => string; clase: string }> = {
  deuda: { icono: Landmark, etiqueta: () => tr("Deuda"), clase: "bg-rose-500/10 text-rose-600 dark:text-rose-400" },
  fijo: { icono: Receipt, etiqueta: () => tr("Gasto fijo"), clase: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
  prestamo: { icono: HandCoins, etiqueta: () => tr("Préstamo en Social"), clase: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  compartida: { icono: Users, etiqueta: () => tr("Tu parte compartida"), clase: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
}

const PRESION_MS = 450

/** Mantener presionado para escoger; tocar alterna cuando ya hay algo escogido */
function usePresionLarga(alPresionar: (clave: string) => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inicio = useRef<{ x: number; y: number } | null>(null)
  const disparo = useRef(false)
  const cancelar = () => { if (timer.current) clearTimeout(timer.current); timer.current = null }
  return (clave: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      disparo.current = false
      inicio.current = { x: e.clientX, y: e.clientY }
      cancelar()
      timer.current = setTimeout(() => { disparo.current = true; vibrar("toque"); alPresionar(clave) }, PRESION_MS)
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (inicio.current && Math.hypot(e.clientX - inicio.current.x, e.clientY - inicio.current.y) > 8) cancelar()
    },
    onPointerUp: cancelar,
    onPointerLeave: cancelar,
    onPointerCancel: cancelar,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    /** true si este toque fue el final de una presión larga (para no alternar dos veces) */
    fueLarga: () => { const f = disparo.current; disparo.current = false; return f },
  })
}

export function ProximoPeriodo({ formatAmount }: { formatAmount: (n: number) => string }) {
  const { incomeFrequency, diasCobro, perfilIngreso } = useAppContext()
  const { debts, fixedExpenses, prestamosQueDebo, compartidasQueDebo } = useFinanceData()
  const [abierto, setAbierto] = useState(false)

  // Simulación (se borra al cerrar)
  const [escogidas, setEscogidas] = useState<Set<string>>(new Set())
  const [abonos, setAbonos] = useState<AbonoSimulado[]>([])
  const [ingresoManual, setIngresoManual] = useState<string | null>(null)
  const [editandoIngreso, setEditandoIngreso] = useState(false)
  const [abonando, setAbonando] = useState(false)
  const [abonoDeuda, setAbonoDeuda] = useState<string | null>(null)
  const [abonoMonto, setAbonoMonto] = useState("")

  const proximo = useMemo(() => obligacionesProximoPeriodo({
    debts, fixedExpenses, prestamos: prestamosQueDebo as Loan[], compartidas: compartidasQueDebo, frequency: incomeFrequency, diasCobro,
  }), [debts, fixedExpenses, prestamosQueDebo, compartidasQueDebo, incomeFrequency, diasCobro])

  const etiqueta = getPeriodRangeLabel(incomeFrequency, diasCobro, proximo.rango.start)
  const ingresoPerfil = perfilIngreso ? ingresoDelPeriodo(perfilIngreso as PerfilIngreso, proximo.rango.start) : 0
  const ingreso = ingresoManual !== null ? Number(ingresoManual) || 0 : ingresoPerfil
  const plan = planDelPeriodo({ items: proximo.items, escogidas, abonos, ingreso })
  const escogiendo = escogidas.size > 0
  const fecha = (f: Date) => f.toLocaleDateString(localeFecha(), { weekday: "short", day: "numeric", month: "short" })

  // Deudas a las que se les puede abonar (con saldo)
  const deudasAbonables = useMemo(() => debts.filter(d => d.estado !== "saldada" && d.saldoRestante > 0), [debts])
  const deudaElegida = deudasAbonables.find(d => d.id === abonoDeuda) ?? null
  const yaAbonado = (id: string) => abonos.filter(a => a.deudaId === id).reduce((s, a) => s + a.monto, 0)
  const topeAbono = deudaElegida ? Math.max(0, deudaElegida.saldoRestante - yaAbonado(deudaElegida.id)) : 0
  const montoAbono = Math.min(Number(abonoMonto) || 0, topeAbono)

  const alternar = (clave: string) => setEscogidas(prev => {
    const s = new Set(prev)
    if (s.has(clave)) s.delete(clave); else s.add(clave)
    return s
  })
  const presion = usePresionLarga(clave => setEscogidas(prev => prev.has(clave) ? prev : new Set(prev).add(clave)))

  const cerrar = (v: boolean) => {
    setAbierto(v)
    if (!v) {
      setEscogidas(new Set()); setAbonos([]); setIngresoManual(null); setEditandoIngreso(false)
      setAbonando(false); setAbonoDeuda(null); setAbonoMonto("")
    }
  }

  const agregarAbono = () => {
    if (!deudaElegida || montoAbono <= 0) return
    setAbonos(a => [...a, { deudaId: deudaElegida.id, nombre: deudaElegida.nombre, monto: montoAbono }])
    vibrar("toque")
    setAbonando(false); setAbonoDeuda(null); setAbonoMonto("")
  }

  return (
    <>
      <button type="button" onClick={() => setAbierto(true)}
        className="w-full flex items-center gap-2 rounded-full bg-muted/40 hover:bg-muted/70 active:scale-[0.99] transition px-4 py-2 text-[11px] text-muted-foreground text-left">
        <CalendarClock className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{tr("Próximo período ({0})", [etiqueta])}</span>
        <strong className="ml-auto shrink-0 tabular-nums text-foreground/80">{proximo.total > 0 ? formatAmount(proximo.total) : tr("Sin pagos")}</strong>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" />
      </button>

      <Dialog open={abierto} onOpenChange={cerrar}>
        <DialogContent className="max-w-md max-h-[88dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{tr("Próximo período")}</DialogTitle>
            <DialogDescription className="first-letter:uppercase">{etiqueta}</DialogDescription>
          </DialogHeader>

          {/* Resumen: lo que pagarías (todo o lo escogido, más abonos) y si alcanza */}
          <div className="rounded-2xl bg-muted/40 p-4 space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {escogiendo || abonos.length > 0 ? tr("Pagarías") : tr("Te toca pagar")}
              </p>
              <motion.p key={plan.total} initial={{ opacity: 0.4, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}
                className="text-2xl font-black tabular-nums">{formatAmount(plan.total)}</motion.p>
            </div>

            {(escogiendo || abonos.length > 0) && (
              <div className="space-y-1 text-[12px]">
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">{escogiendo
                    ? tr("{0} de {1} pagos escogidos", [plan.nEscogidas, proximo.items.length])
                    : tr("Todos los pagos")}</span>
                  <span className="tabular-nums">{formatAmount(plan.pagos)}</span>
                </div>
                {plan.abonos > 0 && (
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">{tr("Abonos extra")}</span>
                    <span className="tabular-nums">+ {formatAmount(plan.abonos)}</span>
                  </div>
                )}
                {plan.paraDespues > 0 && (
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">{tr("Lo dejas para después")}</span>
                    <span className="tabular-nums text-muted-foreground">{formatAmount(plan.paraDespues)}</span>
                  </div>
                )}
              </div>
            )}

            {/* Lo que espera recibir: sale de su perfil y se puede ajustar para este cálculo */}
            <div className="flex items-center justify-between gap-3 text-sm pt-1">
              <p className="text-muted-foreground">{tr("Esperas recibir")}</p>
              {editandoIngreso ? (
                <div className="flex items-center gap-1.5">
                  <MoneyInput value={ingresoManual ?? String(ingresoPerfil || "")} onChange={setIngresoManual}
                    className="h-8 w-36 text-right text-sm font-semibold" placeholder="0" />
                  <button type="button" onClick={() => setEditandoIngreso(false)} aria-label={tr("Listo")}
                    className="h-8 w-8 rounded-lg bg-kiri-emerald text-white flex items-center justify-center"><Check className="h-4 w-4" /></button>
                </div>
              ) : (
                <button type="button" onClick={() => setEditandoIngreso(true)} className="flex items-center gap-1.5 font-semibold tabular-nums">
                  {ingreso > 0 ? formatAmount(ingreso) : <span className="text-kiri-emerald">{tr("Escríbelo")}</span>}
                  <Pencil className="h-3 w-3 text-muted-foreground" />
                </button>
              )}
            </div>

            {ingreso > 0 && plan.total > 0 && (
              <>
                <div className={cn("rounded-xl px-3 py-2 text-sm font-semibold flex items-baseline justify-between gap-3",
                  plan.queda >= 0 ? "bg-kiri-emerald/10 text-kiri-emerald" : "bg-rose-500/10 text-rose-600 dark:text-rose-400")}>
                  <p>{plan.queda >= 0 ? tr("Te quedarían después de pagar") : tr("Te faltarían")}</p>
                  <p className="tabular-nums">{formatAmount(Math.abs(plan.queda))}</p>
                </div>
                <p className="text-[11px] text-muted-foreground">{plan.queda >= 0
                  ? tr("Las obligaciones se llevan el {0}% de lo que esperas recibir.", [Math.round((plan.total / ingreso) * 100)])
                  : escogiendo
                    ? tr("Ni con lo escogido alcanza: deja algo más para después o quita un abono.")
                    : tr("No alcanza para todo: mantén presionado un pago para escoger los que sí vas a pagar.")}</p>
              </>
            )}
            {ingreso === 0 && plan.total > 0 && (
              <p className="text-[11px] text-muted-foreground">{tr("Escribe cuánto esperas recibir en ese periodo para saber si te alcanza y cuánto podrías abonar.")}</p>
            )}
          </div>

          {proximo.items.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">{tr("No tienes pagos en ese periodo.")}</p>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 min-h-[1.5rem]">
                <p className="text-[11px] text-muted-foreground">{escogiendo
                  ? tr("Toca para escoger o quitar. Esto no cambia nada, es solo para hacer cuentas.")
                  : tr("Mantén presionado un pago para escoger solo los que sí vas a pagar.")}</p>
                {escogiendo && (
                  <button type="button" onClick={() => setEscogidas(new Set())}
                    className="shrink-0 text-[11px] font-semibold text-kiri-emerald px-2 py-1 rounded-lg hover:bg-kiri-emerald/10">{tr("Quitar todo")}</button>
                )}
              </div>
              <ul className="space-y-2">
                {proximo.items.map(i => {
                  const t = TIPOS[i.tipo]
                  const Icono = t.icono
                  const conQuien = i.conQuien && i.conQuien.trim().toLowerCase() !== i.nombre.trim().toLowerCase() ? i.conQuien : null
                  const escogida = escogidas.has(i.clave)
                  const { fueLarga, ...p } = presion(i.clave)
                  return (
                    <motion.li key={i.clave} layout="position"
                      {...p}
                      onClick={() => { if (fueLarga()) return; if (escogiendo) { vibrar("toque"); alternar(i.clave) } }}
                      animate={{ scale: escogida ? 0.985 : 1 }}
                      className={cn("flex items-center gap-3 rounded-2xl border px-3 py-2.5 select-none touch-manipulation transition-colors [-webkit-touch-callout:none]",
                        escogiendo && "cursor-pointer",
                        escogida ? "border-kiri-emerald bg-kiri-emerald/[0.07]" : escogiendo ? "border-border opacity-60" : "border-border")}>
                      <div className={cn("h-9 w-9 rounded-xl flex items-center justify-center shrink-0 transition-colors", escogida ? "bg-kiri-emerald text-white" : t.clase)}>
                        <AnimatePresence mode="wait" initial={false}>
                          {escogida ? (
                            <motion.span key="si" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}>
                              <Check className="h-4 w-4" strokeWidth={3} />
                            </motion.span>
                          ) : (
                            <motion.span key="no" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                              <Icono className="h-4 w-4" />
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold truncate">{i.nombre}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {t.etiqueta()}{conQuien ? ` · ${conQuien}` : ""}{i.fecha ? ` · ${fecha(i.fecha)}` : ""}
                        </p>
                      </div>
                      <p className="text-sm font-bold tabular-nums shrink-0">{formatAmount(i.monto)}</p>
                    </motion.li>
                  )
                })}
              </ul>
            </div>
          )}

          {/* Abonos extra simulados */}
          {deudasAbonables.length > 0 && (
            <div className="rounded-2xl border border-dashed border-border p-3 space-y-2">
              <div className="flex items-center gap-2">
                <PiggyBank className="h-4 w-4 text-kiri-emerald shrink-0" />
                <p className="text-sm font-semibold flex-1">{tr("¿Y si abonas a una deuda?")}</p>
                {!abonando && (
                  <button type="button" onClick={() => setAbonando(true)}
                    className="flex items-center gap-1 text-[12px] font-semibold text-kiri-emerald px-2 py-1 rounded-lg hover:bg-kiri-emerald/10">
                    <Plus className="h-3.5 w-3.5" />{tr("Simular abono")}
                  </button>
                )}
              </div>
              {ingreso > 0 && (
                <p className="text-[11px] text-muted-foreground">{plan.puedesAbonar > 0
                  ? abonos.length > 0
                    ? tr("Todavía te sobrarían {0}: podrías abonar hasta ahí sin quedarte corto.", [formatAmount(plan.puedesAbonar)])
                    : tr("Después de esos pagos te sobrarían {0}: hasta ahí podrías abonar sin quedarte corto.", [formatAmount(plan.puedesAbonar)])
                  : tr("Con esos pagos no te sobra para abonar. Deja algo para después si quieres hacerlo.")}</p>
              )}

              {abonos.length > 0 && (
                <ul className="space-y-1.5">
                  {abonos.map((a, idx) => (
                    <li key={idx} className="flex items-center gap-2 rounded-xl bg-kiri-emerald/[0.07] px-3 py-2 text-sm">
                      <span className="flex-1 truncate">{tr("Abono a {0}", [a.nombre])}</span>
                      <span className="font-bold tabular-nums">{formatAmount(a.monto)}</span>
                      <button type="button" aria-label={tr("Quitar")} onClick={() => setAbonos(l => l.filter((_, j) => j !== idx))}
                        className="h-6 w-6 rounded-md text-muted-foreground hover:bg-muted flex items-center justify-center"><X className="h-3.5 w-3.5" /></button>
                    </li>
                  ))}
                </ul>
              )}

              <AnimatePresence initial={false}>
                {abonando && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="space-y-2 pt-1">
                      <p className="text-[11px] text-muted-foreground">{tr("¿A cuál deuda?")}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {deudasAbonables.map(d => (
                          <button key={d.id} type="button" onClick={() => setAbonoDeuda(d.id)}
                            className={cn("rounded-full border px-3 py-1 text-[12px] font-medium transition-colors",
                              abonoDeuda === d.id ? "border-kiri-emerald bg-kiri-emerald text-white" : "border-border hover:bg-muted")}>
                            {d.nombre}
                          </button>
                        ))}
                      </div>
                      {deudaElegida && (
                        <>
                          <MoneyInput value={abonoMonto} onChange={setAbonoMonto} className="h-11 text-lg font-bold rounded-xl" placeholder="0" />
                          <p className="text-[11px] text-muted-foreground">{tr("Saldo de {0}: {1}", [deudaElegida.nombre, formatAmount(topeAbono)])}
                            {Number(abonoMonto) > topeAbono ? ` · ${tr("Se toma máximo el saldo.")}` : ""}</p>
                        </>
                      )}
                      <div className="flex gap-2">
                        <button type="button" onClick={() => { setAbonando(false); setAbonoDeuda(null); setAbonoMonto("") }}
                          className="flex-1 h-10 rounded-xl border border-border text-sm font-medium">{tr("Cancelar")}</button>
                        <button type="button" onClick={agregarAbono} disabled={!deudaElegida || montoAbono <= 0}
                          className="flex-1 h-10 rounded-xl bg-kiri-emerald text-white text-sm font-semibold disabled:opacity-40">{tr("Sumar al total")}</button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <p className="text-[10px] text-muted-foreground">{tr("Es solo una cuenta: no cambia tus deudas. Cuando lo pagues, regístralo como abono en Obligaciones.")}</p>
            </div>
          )}

          {proximo.items.length > 0 && !escogiendo && (
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {(Object.keys(TIPOS) as TipoItemProximo[]).filter(k => proximo.porTipo[k] > 0).map(k => (
                <div key={k} className="rounded-xl bg-muted/40 px-3 py-2">
                  <p className="text-muted-foreground">{TIPOS[k].etiqueta()}</p>
                  <p className="font-bold tabular-nums text-sm">{formatAmount(proximo.porTipo[k])}</p>
                </div>
              ))}
            </div>
          )}

          <p className="text-[11px] text-muted-foreground">{tr("Calculado con tus cuotas de hoy. Lo que adelantes antes baja de aquí; lo vencido y lo de este periodo está en Balance obligaciones.")}</p>
        </DialogContent>
      </Dialog>
    </>
  )
}
