"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { AnimatePresence, motion } from "framer-motion"
import { BarChart3, Leaf, Lightbulb, Mic, PiggyBank, Plus, ScanLine, Trash2, Undo2 } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Slider } from "@/components/ui/slider"
import { cn } from "@/lib/utils"
import { useAppContext } from "@/lib/app-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import { useGastoLibre } from "@/hooks/use-gasto-libre"
import { usePeriodBudget } from "@/hooks/use-period-budget"
import { savingsPocketsApi } from "@/lib/api-client"
import { nombreBaseGasto } from "@/lib/hormiga"
import { DebtSimulator } from "@/components/recommendations/debt-simulator"
import { RegistrarGastoDialog } from "@/components/gastos/RegistrarGastoDialog"
import { HormigaArcilla, IconoHormiga } from "@/components/gastos/HormigaArcilla"
import { HormigueroHero, iconoDeGasto } from "@/components/gastos/HormigueroHero"
import { tr, localeFecha } from "@/lib/i18n"

/** Entra suave al aparecer en pantalla (una sola vez). */
function Seccion({ children, retraso = 0, className }: { children: ReactNode; retraso?: number; className?: string }) {
  return (
    <motion.section
      className={className}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.45, delay: retraso, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.section>
  )
}

const capitalizar = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * Gestión > Gastos: todo lo de los gastos del día a día en un solo lugar —
 * el hormiguero (gastos hormiga del periodo), en qué se va la plata, el
 * simulador de reducir, registrar un gasto (antes en Obligaciones), la lista
 * para corregir qué es hormiga y el simulador de escenarios de compras.
 */
export function GastosTab() {
  const { formatAmount, incomeFrequency } = useAppContext()
  const { impulseExpenses, totalImpulseThisPeriod, removeImpulseExpense, setImpulseHormiga, loading } = useFinanceData()
  const { gastoLibre } = useGastoLibre()
  const { allocation } = usePeriodBudget()
  const router = useRouter()
  const searchParams = useSearchParams()

  // ── Registrar gasto ─────────────────────────────────────────────────────
  const [registro, setRegistro] = useState<{ categoria?: string | null; nombre?: string | null } | null>(null)
  // Enlaces viejos y notificaciones: ?tab=gastos&registrarGasto=1&categoria=...
  useEffect(() => {
    if (searchParams.get("registrarGasto") !== "1") return
    setRegistro({ categoria: searchParams.get("categoria") })
    router.replace("/gestion?tab=gastos", { scroll: false })
  }, [searchParams, router])

  // ── Números del periodo ─────────────────────────────────────────────────
  const porAno = incomeFrequency === "quincenal" ? 24 : 12
  const hormiga = useMemo(() => impulseExpenses.filter(e => e.esHormiga)
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)), [impulseExpenses])
  const otros = useMemo(() => impulseExpenses.filter(e => !e.esHormiga)
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)), [impulseExpenses])
  const totalHormiga = hormiga.reduce((a, e) => a + e.monto, 0)
  // Los de tarjeta no salen del libre (no tocan la billetera al registrarse)
  const hormigaEfectivo = hormiga.reduce((a, e) => a + (e.tarjetaId ? 0 : e.monto), 0)
  const pctDelLibre = gastoLibre > 0 ? Math.min(100, Math.round((hormigaEfectivo / gastoLibre) * 100)) : 0

  // ── ¿En qué se te va la plata? ─────────────────────────────────────────
  const [verTodos, setVerTodos] = useState(false)
  const grupos = useMemo(() => {
    const base = verTodos ? impulseExpenses : hormiga
    const m = new Map<string, { nombre: string; total: number; veces: number }>()
    for (const e of base) {
      const nombre = nombreBaseGasto(e.nombre) || tr("Otro")
      const k = nombre.toLowerCase()
      const g = m.get(k) ?? { nombre: capitalizar(nombre), total: 0, veces: 0 }
      g.total += e.monto; g.veces += 1
      m.set(k, g)
    }
    const orden = [...m.values()].sort((a, b) => b.total - a.total)
    if (orden.length <= 5) return orden
    const resto = orden.slice(4)
    return [...orden.slice(0, 4), { nombre: tr("Otros"), total: resto.reduce((a, g) => a + g.total, 0), veces: resto.reduce((a, g) => a + g.veces, 0) }]
  }, [verTodos, impulseExpenses, hormiga])
  const maxGrupo = Math.max(1, ...grupos.map(g => g.total))

  // ── Atajos: lo que más registra ─────────────────────────────────────────
  const frecuentes = useMemo(() => {
    const m = new Map<string, number>()
    for (const e of impulseExpenses) {
      const n = capitalizar(nombreBaseGasto(e.nombre))
      if (n) m.set(n, (m.get(n) ?? 0) + 1)
    }
    const top = [...m.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n).slice(0, 4)
    return top.length > 0 ? top : [tr("Tinto"), tr("Almuerzo"), tr("Uber"), tr("Domicilio")]
  }, [impulseExpenses])

  // ── Lista para corregir ─────────────────────────────────────────────────
  const [lista, setLista] = useState<"hormiga" | "otros">("hormiga")
  const visibles = lista === "hormiga" ? hormiga : otros

  // Consejo de abajo: lo que más se lleva el hormiguero, en un año
  const mayor = useMemo(() => {
    const m = new Map<string, { nombre: string; total: number }>()
    for (const e of hormiga) {
      const n = nombreBaseGasto(e.nombre); const k = n.toLowerCase()
      const g = m.get(k) ?? { nombre: n, total: 0 }; g.total += e.monto; m.set(k, g)
    }
    return [...m.values()].sort((a, b) => b.total - a.total)[0] ?? null
  }, [hormiga])

  return (
    <div className="space-y-4 pb-4">
      <HormigueroHero
        gastos={hormiga.map(e => ({ id: e.id, nombre: e.nombre, monto: e.monto, createdAt: e.createdAt }))}
        listo={!loading}
        total={totalHormiga}
        cantidad={hormiga.length}
        proyeccionAnual={totalHormiga * porAno}
        formatAmount={formatAmount}
      />

      {/* Tres números rápidos */}
      <Seccion className="grid grid-cols-3 gap-2">
        {[
          { label: tr("Gastado en total"), valor: formatAmount(totalImpulseThisPeriod), sub: tr("{0} gastos", [impulseExpenses.length]), color: "" },
          { label: tr("Hormiga del libre"), valor: gastoLibre > 0 ? `${pctDelLibre}%` : "—", sub: gastoLibre > 0 ? tr("de {0}", [formatAmount(gastoLibre)]) : tr("sin disponible"), color: pctDelLibre >= 50 ? "text-red-500" : pctDelLibre >= 30 ? "text-amber-500" : "text-kiri-emerald" },
          { label: tr("Al año"), valor: formatAmount(totalHormiga * porAno), sub: tr("si sigues así"), color: "text-red-500" },
        ].map((d, i) => (
          <motion.div key={d.label} whileTap={{ scale: 0.96 }} className="rounded-2xl bg-card shadow-sm px-2.5 py-2.5 text-center"
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 + i * 0.07, type: "spring", stiffness: 260, damping: 20 }}>
            <p className="text-[9.5px] text-muted-foreground leading-tight">{d.label}</p>
            <p className={cn("text-sm font-black mt-0.5 truncate", d.color)}>{d.valor}</p>
            <p className="text-[9px] text-muted-foreground truncate">{d.sub}</p>
          </motion.div>
        ))}
      </Seccion>

      {/* Registrar gasto */}
      <Seccion>
        <Card className="border-none bg-card shadow-sm rounded-3xl overflow-hidden">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center gap-3">
              <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={() => setRegistro({})}
                className="flex-1 flex items-center justify-center gap-2 h-12 rounded-2xl bg-gradient-to-r from-[#2d6a4f] to-kiri-emerald text-white font-bold text-sm shadow-lg shadow-kiri-emerald/25">
                <Plus className="h-4 w-4" />{tr("Registrar gasto")}
              </motion.button>
              <motion.button type="button" whileTap={{ scale: 0.9 }} onClick={() => window.dispatchEvent(new CustomEvent("kiri:open-voice"))}
                aria-label={tr("Dictar a Kiri")} className="h-12 w-12 shrink-0 rounded-2xl bg-kiri-emerald/10 text-kiri-emerald flex flex-col items-center justify-center">
                <Mic className="h-4 w-4" /><span className="text-[8px] font-bold mt-0.5">{tr("Dictar")}</span>
              </motion.button>
              <motion.button type="button" whileTap={{ scale: 0.9 }} onClick={() => window.dispatchEvent(new CustomEvent("kiri:open-scanner"))}
                aria-label={tr("Escanear recibo")} className="h-12 w-12 shrink-0 rounded-2xl bg-cyclon-periwinkle/10 text-cyclon-periwinkle flex flex-col items-center justify-center">
                <ScanLine className="h-4 w-4" /><span className="text-[8px] font-bold mt-0.5">{tr("Recibo")}</span>
              </motion.button>
            </div>
            <div className="flex gap-1.5 overflow-x-auto scrollbar-none -mx-1 px-1">
              {frecuentes.map(n => {
                const Icono = iconoDeGasto(n)
                return (
                  <motion.button key={n} type="button" whileTap={{ scale: 0.92 }} onClick={() => setRegistro({ nombre: n })}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/30 px-3 py-1.5 text-[11px] font-bold hover:bg-muted/60 transition-colors">
                    <Icono className="h-3.5 w-3.5 text-muted-foreground" />{n}
                  </motion.button>
                )
              })}
            </div>
          </CardContent>
        </Card>
      </Seccion>

      {/* ¿En qué se te va la plata? */}
      <Seccion>
        <Card className="border-none bg-card shadow-sm rounded-3xl">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold flex items-center gap-2"><BarChart3 className="h-4 w-4 text-kiri-emerald" />{tr("¿En qué se te va la plata?")}</h3>
              <div className="relative grid grid-cols-2 rounded-full bg-muted/60 p-0.5 text-[10px] font-bold">
                {[false, true].map(v => (
                  <button key={String(v)} type="button" onClick={() => setVerTodos(v)}
                    className={cn("relative z-10 px-2.5 py-1 rounded-full transition-colors", verTodos === v ? "text-foreground" : "text-muted-foreground")}>
                    {verTodos === v && <motion.span layoutId="gastosVerTodos" className="absolute inset-0 -z-10 rounded-full bg-card shadow-sm" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
                    {v ? tr("Todos") : tr("Hormiga")}
                  </button>
                ))}
              </div>
            </div>
            {grupos.length === 0 ? (
              <div className="flex items-center gap-3 rounded-2xl bg-kiri-emerald/5 px-3 py-4">
                <HormigaArcilla size={40} caminando={false} />
                <p className="text-xs text-muted-foreground">{verTodos ? tr("Todavía no registras gastos este periodo.") : tr("Sin gastos hormiga este periodo. Tu árbol te lo agradece.")}</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <AnimatePresence initial={false} mode="popLayout">
                  {grupos.map((g, i) => {
                    const Icono = iconoDeGasto(g.nombre)
                    return (
                      <motion.div key={`${verTodos}-${g.nombre}`} layout initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
                        transition={{ delay: i * 0.05 }} className="flex items-center gap-2.5">
                        <span className="h-8 w-8 shrink-0 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400 flex items-center justify-center"><Icono className="h-4 w-4" /></span>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-xs font-bold truncate">{g.nombre} <span className="font-normal text-muted-foreground">×{g.veces}</span></p>
                            <p className="text-xs font-black shrink-0">{formatAmount(g.total)}</p>
                          </div>
                          <div className="h-2 rounded-full bg-muted overflow-hidden">
                            <motion.div className="h-full rounded-full bg-gradient-to-r from-kiri-emerald to-[#95d5b2]"
                              initial={{ width: 0 }} animate={{ width: `${(g.total / maxGrupo) * 100}%` }}
                              transition={{ duration: 0.8, delay: 0.1 + i * 0.07, ease: [0.22, 1, 0.36, 1] }} />
                          </div>
                        </div>
                      </motion.div>
                    )
                  })}
                </AnimatePresence>
              </div>
            )}
          </CardContent>
        </Card>
      </Seccion>

      {/* Simula un cambio */}
      {totalHormiga > 0 && (
        <Seccion>
          <SimuladorHormiga totalHormiga={totalHormiga} porAno={porAno} formatAmount={formatAmount} />
        </Seccion>
      )}

      {/* Simulador de escenarios (antes en Obligaciones): va encima de la lista de gastos */}
      {allocation && (
        <Seccion>
          <DebtSimulator debtCapacity={Math.max(0, allocation.debtCapacityAmount)} incomeFrequency={incomeFrequency} />
        </Seccion>
      )}

      {/* Tus gastos del periodo: corregir qué es hormiga */}
      <Seccion>
        <Card className="border-none bg-card shadow-sm rounded-3xl">
          <CardContent className="p-4 space-y-3">
            <div className="relative grid grid-cols-2 rounded-2xl bg-muted/50 p-1 text-[11px] font-bold">
              {(["hormiga", "otros"] as const).map(t => (
                <button key={t} type="button" onClick={() => setLista(t)}
                  className={cn("relative z-10 h-8 rounded-xl flex items-center justify-center gap-1.5 transition-colors", lista === t ? "text-foreground" : "text-muted-foreground")}>
                  {lista === t && <motion.span layoutId="gastosLista" className="absolute inset-0 -z-10 rounded-xl bg-card shadow-sm" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
                  {t === "hormiga" ? <><IconoHormiga className="h-3.5 w-3.5" />{tr("Hormiga ({0})", [hormiga.length])}</> : tr("Otros gastos ({0})", [otros.length])}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-muted-foreground">{lista === "hormiga" ? tr("Kiri los marcó como hormiga. Si alguno no lo es, quítale la marca.") : tr("¿Alguno es un gasto hormiga? Márcalo y sale en tu hormiguero.")}</p>
            {visibles.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground py-4">{lista === "hormiga" ? tr("Sin gastos hormiga este periodo.") : tr("Sin otros gastos este periodo.")}</p>
            ) : (
              <ul className="space-y-1.5">
                <AnimatePresence initial={false}>
                  {visibles.slice(0, 30).map(e => {
                    const Icono = iconoDeGasto(e.nombre)
                    return (
                      <motion.li key={e.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0, x: lista === "hormiga" ? 40 : -40 }}
                        transition={{ duration: 0.25 }} className="overflow-hidden">
                        <div className="flex items-center gap-2.5 rounded-2xl bg-muted/30 px-3 py-2">
                          <Icono className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold truncate">{nombreBaseGasto(e.nombre)}</p>
                            <p className="text-[10px] text-muted-foreground">
                              {new Date(e.createdAt).toLocaleDateString(localeFecha(), { day: "numeric", month: "short" })}
                              {e.tarjetaId ? ` · ${tr("con tarjeta")}` : ""}
                            </p>
                          </div>
                          <span className="text-xs font-black shrink-0">{formatAmount(e.monto)}</span>
                          {lista === "hormiga" ? (
                            <button type="button" onClick={() => setImpulseHormiga(e.id, false)} title={tr("No es gasto hormiga")}
                              className="h-7 w-7 shrink-0 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
                              <Undo2 className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <button type="button" onClick={() => setImpulseHormiga(e.id, true)} title={tr("Marcar como hormiga")}
                              className="h-7 px-2 shrink-0 rounded-lg flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 transition-colors">
                              <IconoHormiga className="h-3.5 w-3.5" />{tr("Hormiga")}
                            </button>
                          )}
                          <button type="button" onClick={() => removeImpulseExpense(e.id)} aria-label={tr("Eliminar")}
                            className="h-7 w-7 shrink-0 rounded-lg flex items-center justify-center text-muted-foreground/50 hover:text-red-500 hover:bg-red-500/10 transition-colors">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ul>
            )}
          </CardContent>
        </Card>
      </Seccion>

      {/* Consejo */}
      {mayor && (
        <Seccion>
          <div className="flex items-center gap-3 rounded-2xl bg-amber-500/10 px-4 py-3">
            <Lightbulb className="h-5 w-5 shrink-0 text-amber-600" />
            <p className="text-[11px] leading-snug">
              {tr("Con {0} en {1} cada periodo, al año se van {2}.", [formatAmount(mayor.total), mayor.nombre.toLowerCase(), formatAmount(mayor.total * porAno)])}
            </p>
          </div>
        </Seccion>
      )}

      <RegistrarGastoDialog
        open={!!registro}
        onOpenChange={v => { if (!v) setRegistro(null) }}
        categoriaInicial={registro?.categoria ?? null}
        nombreInicial={registro?.nombre ?? null}
      />
    </div>
  )
}

/**
 * ¿Qué pasaría si reduces tus gastos hormiga? Con el deslizador, las
 * hormigas de la fila se vuelven hojas: es la plata que se queda en tu árbol.
 */
function SimuladorHormiga({ totalHormiga, porAno, formatAmount }: { totalHormiga: number; porAno: number; formatAmount: (n: number) => string }) {
  const [pct, setPct] = useState(30)
  const ahorroPeriodo = Math.round((totalHormiga * pct) / 100)
  const ahorroAno = ahorroPeriodo * porAno
  const hojas = Math.round(pct / 10)

  // La meta de ahorro más cercana, para decir a dónde podría ir esa plata
  const [meta, setMeta] = useState<{ nombre: string; meta: number; acumulado: number } | null>(null)
  useEffect(() => {
    savingsPocketsApi.list().then(({ data }) => {
      const conMeta = (data?.pockets ?? []).filter(p => p.meta > 0 && p.montoActual < p.meta)
      if (conMeta.length > 0) setMeta({ nombre: conMeta[0].nombre, meta: Number(conMeta[0].meta), acumulado: Number(conMeta[0].montoActual) })
    })
  }, [])
  const periodosParaMeta = meta && ahorroPeriodo > 0 ? Math.ceil((meta.meta - meta.acumulado) / ahorroPeriodo) : null

  return (
    <Card className="border-none shadow-sm rounded-3xl overflow-hidden bg-gradient-to-br from-emerald-50 to-lime-50/60 dark:from-emerald-950/30 dark:to-emerald-900/10">
      <CardContent className="p-4 space-y-4">
        <div>
          <h3 className="text-sm font-bold">{tr("Simula un cambio")}</h3>
          <p className="text-[10px] text-muted-foreground">{tr("¿Qué pasaría si reduces tus gastos hormiga?")}</p>
        </div>

        {/* Fila de hormigas que se vuelven hojas */}
        <div className="grid grid-cols-10 gap-0.5 items-end h-9">
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="flex items-end justify-center h-full">
              <AnimatePresence mode="popLayout" initial={false}>
                {i < hojas ? (
                  <motion.span key="hoja" initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }}
                    transition={{ type: "spring", stiffness: 420, damping: 16 }}>
                    <Leaf className="h-5 w-5 text-kiri-emerald fill-kiri-emerald/30" />
                  </motion.span>
                ) : (
                  <motion.span key="hormiga" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0, y: -6 }} transition={{ duration: 0.18 }}>
                    <HormigaArcilla size={26} simple caminando={false} sombra="#a3b18a" />
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span>{tr("Reducir")}</span>
            <motion.span key={pct} initial={{ scale: 1.3 }} animate={{ scale: 1 }} className="rounded-full bg-kiri-emerald px-2 py-0.5 text-white text-[11px]">{pct}%</motion.span>
          </div>
          <Slider value={[pct]} min={0} max={100} step={5} onValueChange={v => setPct(v[0] ?? 0)}
            className="[&_[role=slider]]:h-6 [&_[role=slider]]:w-6 [&_[role=slider]]:border-kiri-emerald [&_[role=slider]]:shadow-md [&>span:first-child]:h-2.5 [&>span:first-child>span]:bg-kiri-emerald" />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-background/80 px-3 py-2.5">
            <p className="text-[10px] text-muted-foreground">{tr("Liberas por periodo")}</p>
            <p className="text-lg font-black text-kiri-emerald">{formatAmount(ahorroPeriodo)}</p>
            <p className="text-[9px] text-muted-foreground">{tr("Pasas de {0} a {1}", [formatAmount(totalHormiga), formatAmount(totalHormiga - ahorroPeriodo)])}</p>
          </div>
          <div className="rounded-2xl bg-kiri-emerald text-white px-3 py-2.5">
            <p className="text-[10px] text-white/80">{tr("En un año")}</p>
            <p className="text-lg font-black">{formatAmount(ahorroAno)}</p>
            <p className="text-[9px] text-white/80">{tr("que se quedan en tu árbol")}</p>
          </div>
        </div>

        {meta ? (
          <div className="flex items-start gap-3 rounded-2xl bg-background/70 p-3">
            <PiggyBank className="h-4 w-4 text-kiri-emerald shrink-0 mt-0.5" />
            <p className="text-[11px] leading-snug">
              {periodosParaMeta
                ? tr("Con eso llegas a tu meta “{0}” en {1} {2}.", [meta.nombre, periodosParaMeta, porAno === 24 ? (periodosParaMeta === 1 ? tr("quincena") : tr("quincenas")) : (periodosParaMeta === 1 ? tr("mes") : tr("meses"))])
                : tr("Mueve el deslizador para ver cuándo llegas a tu meta “{0}”.", [meta.nombre])}
            </p>
          </div>
        ) : (
          <Link href="/ahorro" className="flex items-center gap-3 rounded-2xl bg-background/70 p-3 hover:bg-background transition-colors">
            <PiggyBank className="h-4 w-4 text-kiri-emerald shrink-0" />
            <div className="flex-1">
              <p className="text-[11px] font-bold">{tr("Convierte este ahorro en una meta")}</p>
              <p className="text-[10px] text-muted-foreground">{tr("Crea una meta de ahorro y descubre qué impacto tendría este dinero.")}</p>
            </div>
          </Link>
        )}
      </CardContent>
    </Card>
  )
}
