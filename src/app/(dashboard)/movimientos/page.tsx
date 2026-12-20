"use client"

/**
 * Movimientos automáticos (KIRI PRO): el usuario reenvía las alertas de su
 * banco a su dirección de Kiri y aquí le llegan por confirmar. Con un toque
 * quedan como gasto (con la categoría que Kiri aprendió) o como ingreso.
 *
 * Arriba un encabezado animado que muestra la idea (banco → correo → Kiri),
 * luego lo que espera una acción y la guía en pasos cortos, que se hace una
 * sola vez; ya funcionando, la guía queda plegada.
 */
import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import {
  ArrowDownLeft, BellRing, Check, ChevronDown, CreditCard, Landmark, Loader2, Lock, Mail,
  RefreshCw, ShieldCheck, ShoppingBag, Sparkles, Sprout, Timer, Wallet, X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { usePlan } from "@/lib/plan-context"
import { useAppContext } from "@/lib/app-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import { useToast } from "@/hooks/use-toast"
import { budgetCategoriesApi, movimientosBancoApi, userApi, type BudgetCategory, type EstadoMovimientosBanco, type MovimientoBanco } from "@/lib/api-client"
import { isCreditCard } from "@/lib/debt-utils"
import { vibrar } from "@/lib/nativo"
import { localeFecha, tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { GuiaReenvio } from "@/components/movimientos/GuiaReenvio"

/** Ejemplos que pasan por el encabezado y por el filtro de muestra */
const EJEMPLOS = [
  { comercio: "Éxito", monto: 45000, dominio: "bancolombia.com.co" },
  { comercio: "Tostao", monto: 12500, dominio: "davivienda.com" },
  { comercio: "Rappi", monto: 32900, dominio: "nequi.com.co" },
]

export default function MovimientosPage() {
  const router = useRouter()
  const { toast } = useToast()
  const { hasFeature, loading: cargandoPlan } = usePlan()
  const { formatAmount } = useAppContext()
  const { debts, addImpulseExpense } = useFinanceData()
  const esPro = hasFeature("openBanking")

  const [estado, setEstado] = useState<EstadoMovimientosBanco | null>(null)
  const [movs, setMovs] = useState<MovimientoBanco[] | null>(null)
  const [categorias, setCategorias] = useState<BudgetCategory[]>([])
  const [verGuia, setVerGuia] = useState(false)
  const [registrandoTodos, setRegistrandoTodos] = useState(false)

  const cargar = useCallback(async () => {
    const [e, l, c] = await Promise.all([movimientosBancoApi.estado(), movimientosBancoApi.lista(), budgetCategoriesApi.list("gasto")])
    if (e.data) setEstado(e.data)
    setMovs(l.data?.movimientos ?? [])
    setCategorias(c.data?.categories ?? [])
  }, [])

  useEffect(() => { if (!cargandoPlan && esPro) cargar() }, [cargandoPlan, esPro, cargar])

  // Mientras lo configura, revisa cada 6 s si ya llegó el código de Gmail o la primera alerta
  const configurando = !!estado && estado.disponible !== false && (!estado.activo || !!estado.reenvioGmailUrl)
  useEffect(() => {
    if (!configurando) return
    const t = window.setInterval(async () => {
      if (document.hidden) return
      const { data } = await movimientosBancoApi.estado()
      if (data) setEstado(data)
    }, 6000)
    return () => window.clearInterval(t)
  }, [configurando])

  const tarjetas = useMemo(() => debts.filter(d => d.estado !== "saldada" && isCreditCard(d)), [debts])

  const cambiarDireccion = async () => {
    if (!window.confirm(tr("¿Cambiar tu dirección? La anterior deja de recibir y tendrás que actualizar el reenvío en tu correo."))) return
    const { data } = await movimientosBancoApi.nuevaDireccion()
    if (data) { setEstado(e => e ? { ...e, direccion: data.direccion, activo: false, reenvioGmailUrl: null } : e); setVerGuia(true) }
  }

  const aprobarGmail = async () => {
    if (!estado?.reenvioGmailUrl) return
    window.open(estado.reenvioGmailUrl, "_blank", "noopener")
    await movimientosBancoApi.gmailListo()
    setEstado(e => e ? { ...e, reenvioGmailUrl: null } : e)
  }

  const quitar = (id: string) => setMovs(l => (l ?? []).filter(m => m.id !== id))

  /** Crea el gasto o el ingreso y lo marca como registrado. true si quedó. */
  const registrar = async (m: MovimientoBanco, opc: { categoriaId: string | null; tarjetaId: string | null; tipoIngreso: "salario" | "extra" }): Promise<boolean> => {
    if (m.tipo === "gasto") {
      const gasto = await addImpulseExpense({ nombre: m.comercio, monto: m.monto, categoria: "otro", budgetCategoryId: opc.categoriaId, tarjetaId: opc.tarjetaId ?? undefined, cuotas: opc.tarjetaId ? 1 : undefined })
      if (!gasto) return false
      await movimientosBancoApi.registrado(m.id, { gastoId: gasto.id })
    } else {
      const { data, error } = await userApi.walletIncome(m.monto, opc.tipoIngreso, m.comercio)
      const id = data?.record?.id
      if (error || typeof id !== "string") { toast({ title: tr("No se pudo registrar el ingreso"), variant: "destructive" }); return false }
      await movimientosBancoApi.registrado(m.id, { ingresoId: id })
      window.dispatchEvent(new Event("kiri:wallet-updated"))
    }
    quitar(m.id)
    return true
  }

  const descartar = async (m: MovimientoBanco) => {
    await movimientosBancoApi.descartar(m.id)
    quitar(m.id)
  }

  // Todos con lo que Kiri sugiere (categoría aprendida; tarjeta si hay una sola)
  const registrarTodos = async () => {
    if (!movs?.length) return
    setRegistrandoTodos(true)
    let n = 0
    for (const m of movs) {
      const tarjeta = m.medio === "tarjeta_credito" && tarjetas.length === 1 ? tarjetas[0].id : null
      if (await registrar(m, { categoriaId: m.budgetCategoryId, tarjetaId: tarjeta, tipoIngreso: "extra" })) n++
    }
    setRegistrandoTodos(false)
    if (n) { vibrar("logro"); toast({ title: tr("Listo: {0} movimientos registrados", [n]) }) }
  }

  if (!cargandoPlan && !esPro) {
    return (
      <div className="max-w-lg mx-auto px-4 py-6 space-y-4">
        <Hero estado="pro" formatAmount={formatAmount} />
        <div className="rounded-3xl border border-amber-300/50 bg-amber-50/60 dark:bg-amber-500/5 p-4 space-y-3">
          <p className="text-sm font-bold flex items-center gap-2 text-amber-700 dark:text-amber-300"><Lock className="h-4 w-4" />{tr("Es parte de KIRI PRO")}</p>
          <Button className="w-full rounded-xl" onClick={() => router.push("/mi-plan")}>{tr("Ver KIRI PRO")}</Button>
        </div>
      </div>
    )
  }

  const cargando = !estado || movs === null
  const funcionando = !!estado?.activo
  const mostrarGuia = !!estado && (!funcionando || verGuia)

  return (
    <div className="max-w-lg mx-auto px-4 py-6 space-y-4 pb-28">
      <Hero estado={cargando ? "cargando" : estado.disponible === false ? "pronto" : funcionando ? "activo" : "esperando"}
        desde={estado?.desde ?? null} formatAmount={formatAmount} />

      {cargando ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : estado.disponible === false ? (
        <div className="rounded-3xl border border-border bg-card p-4 flex items-center gap-3">
          <Sparkles className="h-5 w-5 text-kiri-emerald shrink-0" />
          <p className="text-sm">{tr("Estamos terminando de prepararlo. Te avisamos apenas puedas activarlo.")}</p>
        </div>
      ) : (
        <>
          {/* Gmail pide aprobar el reenvío */}
          <AnimatePresence>
            {estado.reenvioGmailUrl && (
              <motion.button key="gmail" type="button" onClick={aprobarGmail}
                initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, height: 0 }}
                whileTap={{ scale: 0.98 }}
                className="w-full flex items-center gap-3 rounded-3xl bg-amber-400/15 border border-amber-400/40 p-4 text-left">
                <motion.span className="h-10 w-10 rounded-2xl bg-amber-400 text-white flex items-center justify-center shrink-0"
                  animate={{ rotate: [0, -12, 10, -6, 0] }} transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 1.5 }}>
                  <BellRing className="h-5 w-5" />
                </motion.span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-black">{tr("Gmail pide tu permiso")}</span>
                  <span className="block text-[12px] text-muted-foreground">{tr("Un toque para aprobar y listo.")}</span>
                </span>
                <span className="shrink-0 rounded-full bg-amber-500 text-white text-[12px] font-bold px-3 py-1.5">{tr("Aprobar")}</span>
              </motion.button>
            )}
          </AnimatePresence>

          {/* Por confirmar */}
          {movs.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold">{tr("Por confirmar ({0})", [movs.length])}</h2>
                {movs.length > 1 && (
                  <button type="button" onClick={registrarTodos} disabled={registrandoTodos}
                    className="text-[12px] font-semibold text-kiri-emerald px-2 py-1 rounded-lg hover:bg-kiri-emerald/10 disabled:opacity-50 flex items-center gap-1">
                    {registrandoTodos ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}{tr("Registrar todos")}
                  </button>
                )}
              </div>
              <ul className="space-y-2.5">
                <AnimatePresence initial={false}>
                  {movs.map(m => (
                    <TarjetaMovimiento key={m.id} m={m} categorias={categorias} tarjetas={tarjetas} formatAmount={formatAmount}
                      onRegistrar={registrar} onDescartar={descartar} />
                  ))}
                </AnimatePresence>
              </ul>
            </section>
          )}

          {movs.length === 0 && funcionando && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              className="rounded-3xl bg-kiri-emerald/[0.07] p-4 flex items-center gap-3">
              <Check className="h-5 w-5 text-kiri-emerald shrink-0" />
              <p className="text-sm">{tr("Todo al día. Cuando compres, aparece aquí.")}</p>
            </motion.div>
          )}

          {/* Guía: una sola vez */}
          <AnimatePresence initial={false}>
            {mostrarGuia ? (
              <motion.div key="guia" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <GuiaReenvio direccion={estado.direccion} bancos={estado.bancosDetalle ?? estado.bancos.map(n => ({ id: n, nombre: n, dominios: [] }))}
                  correoCuenta={estado.correoCuenta ?? null} gmailPorAprobar={!!estado.reenvioGmailUrl} onAprobarGmail={aprobarGmail} activo={funcionando} />
              </motion.div>
            ) : (
              <motion.button key="ver" type="button" onClick={() => setVerGuia(true)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="w-full flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-3 text-left">
                <span className="flex items-center gap-2 text-[13px] font-semibold"><Mail className="h-4 w-4 text-kiri-emerald" />{tr("Tu dirección y los pasos")}</span>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </motion.button>
            )}
          </AnimatePresence>

          <BancosQueLee bancos={estado.bancos} />

          <div className="flex items-center justify-between gap-3 px-1">
            <p className="text-[11px] text-muted-foreground flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-kiri-emerald shrink-0" />{tr("Solo correos firmados por tu banco. Nunca tu clave.")}</p>
            <button type="button" onClick={cambiarDireccion} className="shrink-0 text-[11px] text-muted-foreground flex items-center gap-1 hover:text-foreground">
              <RefreshCw className="h-3 w-3" />{tr("Cambiar dirección")}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

// ─── Encabezado animado: banco → correo → Kiri ────────────────────────────────

function Hero({ estado, desde, formatAmount }: { estado: "cargando" | "pro" | "pronto" | "activo" | "esperando"; desde?: string | null; formatAmount: (n: number) => string }) {
  const reducir = useReducedMotion()
  const [i, setI] = useState(0)
  useEffect(() => {
    if (reducir) return
    const t = window.setInterval(() => setI(n => (n + 1) % EJEMPLOS.length), 4200)
    return () => window.clearInterval(t)
  }, [reducir])
  const ej = EJEMPLOS[i]

  const pastilla = estado === "activo"
    ? { texto: desde ? tr("Funcionando desde el {0}", [new Date(desde).toLocaleDateString(localeFecha(), { day: "numeric", month: "short" })]) : tr("Funcionando"), clase: "bg-emerald-400/25 text-emerald-100", punto: "bg-emerald-300" }
    : estado === "esperando" ? { texto: tr("Esperando tu primer correo"), clase: "bg-white/10 text-white/80", punto: "bg-amber-300" }
    : estado === "pronto" ? { texto: tr("Muy pronto"), clase: "bg-white/10 text-white/80", punto: "bg-white/60" }
    : null

  return (
    <div className="relative overflow-hidden rounded-3xl px-5 pt-5 pb-4 text-white" style={{ background: "linear-gradient(160deg,#065f46,#022c22)" }}>
      {[0, 1, 2, 3, 4].map(k => (
        <motion.span key={k} aria-hidden className="absolute bottom-0 h-1 w-1 rounded-full bg-emerald-200/70" style={{ left: `${12 + k * 19}%` }}
          animate={reducir ? undefined : { y: [0, -140], opacity: [0, 0.8, 0] }}
          transition={{ duration: 3 + (k % 3) * 0.6, repeat: Infinity, delay: k * 0.7, ease: "easeOut" }} />
      ))}

      <div className="relative">
        <h1 className="text-2xl font-black leading-tight">{tr("Tus gastos se anotan solos")}</h1>
        <p className="mt-1 text-[13px] text-white/75 flex items-center gap-1.5"><Timer className="h-3.5 w-3.5" />{tr("Una sola vez · 2 minutos")}</p>
        {pastilla && (
          <span className={cn("mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold", pastilla.clase)}>
            <motion.span className={cn("h-1.5 w-1.5 rounded-full", pastilla.punto)} animate={reducir ? undefined : { opacity: [1, 0.3, 1] }} transition={{ duration: 1.4, repeat: Infinity }} />
            {pastilla.texto}
          </span>
        )}
      </div>

      {/* El viaje de una alerta */}
      <div className="relative mt-5 flex items-center justify-between">
        <Nodo icono={<Landmark className="h-5 w-5" />} texto={tr("Tu banco")} />
        <div className="relative flex-1 mx-2 h-10 -mt-4">
          <div className="absolute top-1/2 left-0 right-0 border-t-2 border-dashed border-white/25" />
          <motion.span key={`sobre-${i}`} className="absolute top-1/2 -mt-3.5 h-7 w-7 rounded-lg bg-white text-emerald-700 flex items-center justify-center shadow-lg"
            initial={{ left: "0%", opacity: 0, scale: 0.6 }}
            animate={reducir ? { left: "45%", opacity: 1, scale: 1 } : { left: ["0%", "45%", "85%"], opacity: [0, 1, 0], scale: [0.6, 1, 0.7] }}
            transition={{ duration: 1.6, ease: "easeInOut" }}>
            <Mail className="h-3.5 w-3.5" />
          </motion.span>
          <span className="absolute left-1/2 -translate-x-1/2 -bottom-3 text-[9px] font-bold uppercase tracking-wider text-white/55 whitespace-nowrap">{tr("Tu correo")}</span>
        </div>
        <motion.div key={`kiri-${i}`} animate={reducir ? undefined : { scale: [1, 1, 1.18, 1] }} transition={{ duration: 1.9, times: [0, 0.75, 0.88, 1] }}>
          <Nodo icono={<Sprout className="h-5 w-5" />} texto="Kiri" brillo />
        </motion.div>
      </div>

      {/* Lo que te llega */}
      <div className="relative mt-4 h-12">
        <AnimatePresence initial={false}>
          <motion.div key={i} initial={{ opacity: 0, y: 12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.25 } }}
            transition={{ delay: reducir ? 0 : 1.3, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 flex items-center gap-2.5 rounded-2xl bg-white/95 text-slate-900 px-3 shadow-xl">
            <span className="h-7 w-7 rounded-lg bg-kiri-emerald text-white flex items-center justify-center shrink-0"><Sprout className="h-3.5 w-3.5" /></span>
            <span className="min-w-0 flex-1 text-[12px] leading-tight">
              <span className="block font-black truncate">{tr("¿Anoto {0} en {1}?", [formatAmount(ej.monto), ej.comercio])}</span>
              <span className="block text-slate-500">{tr("Toca para confirmar")}</span>
            </span>
            <span className="h-6 w-6 rounded-full bg-kiri-emerald text-white flex items-center justify-center shrink-0"><Check className="h-3.5 w-3.5" /></span>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

function Nodo({ icono, texto, brillo }: { icono: React.ReactNode; texto: string; brillo?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1 shrink-0">
      <span className={cn("h-11 w-11 rounded-2xl flex items-center justify-center", brillo ? "bg-emerald-400 text-emerald-950 shadow-[0_0_18px_rgba(52,211,153,0.6)]" : "bg-white/10")}>{icono}</span>
      <span className="text-[10px] font-bold text-white/70">{texto}</span>
    </div>
  )
}

// ─── Bancos que Kiri lee (cinta que corre) ────────────────────────────────────

function BancosQueLee({ bancos }: { bancos: string[] }) {
  const reducir = useReducedMotion()
  if (!bancos.length) return null
  const fila = [...bancos, ...bancos]
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-1">{tr("Kiri lee {0} bancos", [bancos.length])}</p>
      <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]">
        <motion.div className={cn("flex gap-1.5 w-max", reducir && "flex-wrap w-auto")}
          animate={reducir ? undefined : { x: ["0%", "-50%"] }} transition={{ duration: bancos.length * 2.2, repeat: Infinity, ease: "linear" }}>
          {(reducir ? bancos : fila).map((b, k) => (
            <span key={k} className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium flex items-center gap-1">
              <Landmark className="h-3 w-3 text-kiri-emerald" />{b}
            </span>
          ))}
        </motion.div>
      </div>
    </div>
  )
}

function TarjetaMovimiento({ m, categorias, tarjetas, formatAmount, onRegistrar, onDescartar }: {
  m: MovimientoBanco
  categorias: BudgetCategory[]
  tarjetas: { id: string; nombre: string }[]
  formatAmount: (n: number) => string
  onRegistrar: (m: MovimientoBanco, opc: { categoriaId: string | null; tarjetaId: string | null; tipoIngreso: "salario" | "extra" }) => Promise<boolean>
  onDescartar: (m: MovimientoBanco) => Promise<void>
}) {
  const [categoriaId, setCategoriaId] = useState<string | null>(m.budgetCategoryId)
  const conTarjeta = m.tipo === "gasto" && m.medio === "tarjeta_credito" && tarjetas.length > 0
  const [tarjetaId, setTarjetaId] = useState<string | null>(conTarjeta && tarjetas.length === 1 ? tarjetas[0].id : null)
  const [tipoIngreso, setTipoIngreso] = useState<"salario" | "extra">("extra")
  const [ocupado, setOcupado] = useState<"si" | "no" | null>(null)
  const esGasto = m.tipo === "gasto"
  const fecha = new Date(m.fecha).toLocaleDateString(localeFecha(), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })

  const chip = (activo: boolean) => cn("shrink-0 rounded-full border px-3 py-1 text-[12px] font-medium transition-colors",
    activo ? "border-kiri-emerald bg-kiri-emerald text-white" : "border-border hover:bg-muted")

  return (
    <motion.li layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40, height: 0, marginTop: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className="rounded-3xl border border-border bg-card p-4 space-y-3 overflow-hidden">
      <div className="flex items-center gap-3">
        <div className={cn("h-10 w-10 rounded-2xl flex items-center justify-center shrink-0",
          esGasto ? "bg-rose-500/10 text-rose-600 dark:text-rose-400" : "bg-kiri-emerald/10 text-kiri-emerald")}>
          {esGasto ? <ShoppingBag className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold truncate">{m.comercio}</p>
          <p className="text-[11px] text-muted-foreground truncate">{m.banco} · {fecha}{m.ultimos4 ? ` · *${m.ultimos4}` : ""}</p>
        </div>
        <p className={cn("text-base font-black tabular-nums shrink-0", !esGasto && "text-kiri-emerald")}>{esGasto ? "-" : "+"}{formatAmount(m.monto)}</p>
      </div>

      {esGasto && categorias.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-0.5 [scrollbar-width:none]">
          {categorias.map(c => (
            <button key={c.id} type="button" onClick={() => setCategoriaId(id => id === c.id ? null : c.id)} className={chip(categoriaId === c.id)}>{c.nombre}</button>
          ))}
        </div>
      )}

      {conTarjeta && (
        <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 [scrollbar-width:none]">
          {tarjetas.map(t => (
            <button key={t.id} type="button" onClick={() => setTarjetaId(t.id)} className={cn(chip(tarjetaId === t.id), "flex items-center gap-1")}><CreditCard className="h-3 w-3" />{t.nombre}</button>
          ))}
          <button type="button" onClick={() => setTarjetaId(null)} className={cn(chip(tarjetaId === null), "flex items-center gap-1")}><Wallet className="h-3 w-3" />{tr("De mi plata")}</button>
        </div>
      )}

      {!esGasto && (
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setTipoIngreso("salario")} className={chip(tipoIngreso === "salario")}>{tr("Sueldo")}</button>
          <button type="button" onClick={() => setTipoIngreso("extra")} className={chip(tipoIngreso === "extra")}>{tr("Ingreso extra")}</button>
        </div>
      )}

      <div className="flex gap-2">
        <button type="button" disabled={!!ocupado} onClick={async () => { setOcupado("no"); await onDescartar(m); setOcupado(null) }}
          className="h-10 px-3 rounded-xl border border-border text-[13px] font-medium whitespace-nowrap flex items-center gap-1.5 disabled:opacity-50">
          {ocupado === "no" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}{tr("No lo anotes")}
        </button>
        <button type="button" disabled={!!ocupado}
          onClick={async () => { setOcupado("si"); vibrar("toque"); const ok = await onRegistrar(m, { categoriaId, tarjetaId, tipoIngreso }); if (!ok) setOcupado(null) }}
          className="flex-1 min-w-0 h-10 rounded-xl bg-kiri-emerald text-white text-[13px] font-semibold whitespace-nowrap flex items-center justify-center gap-1.5 disabled:opacity-60">
          {ocupado === "si" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{tr("Registrar")}
        </button>
      </div>
    </motion.li>
  )
}
