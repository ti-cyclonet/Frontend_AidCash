"use client"

/**
 * Movimientos automáticos (KIRI PRO): el usuario reenvía las alertas de su
 * banco a su dirección de Kiri y aquí le llegan por confirmar. Con un toque
 * quedan como gasto (con la categoría que Kiri aprendió) o como ingreso.
 *
 * Arriba lo que espera una acción (aprobar el reenvío en Gmail, movimientos
 * por confirmar); abajo la dirección y la guía corta para activarlo.
 */
import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion } from "framer-motion"
import {
  ArrowDownLeft, BellRing, Check, CheckCircle2, ChevronDown, Copy, CreditCard, Landmark, Loader2, Lock, Mail,
  RefreshCw, ShieldCheck, ShoppingBag, Sparkles, Wallet, X,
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

type Correo = "gmail" | "outlook"

const PASOS: Record<Correo, () => string[]> = {
  gmail: () => [
    tr("En la app de tu banco, activa las alertas por correo de compras, pagos y transferencias."),
    tr("En Gmail (desde el computador): Configuración, Reenvío y correo POP/IMAP, Agregar una dirección de reenvío, y pega tu dirección de Kiri. Kiri te avisa aquí para que apruebes el permiso."),
    tr("Crea un filtro: en «De» escribe el correo de tu banco (por ejemplo bancolombia.com.co), Crear filtro, y marca «Reenviarlo a» tu dirección de Kiri."),
  ],
  outlook: () => [
    tr("En la app de tu banco, activa las alertas por correo de compras, pagos y transferencias."),
    tr("En Outlook.com: Configuración, Correo, Reglas, Agregar nueva regla."),
    tr("Condición: «De», el correo de tu banco. Acción: «Reenviar a» tu dirección de Kiri. Guarda y listo."),
  ],
}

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
  const [correo, setCorreo] = useState<Correo>("gmail")
  const [verBancos, setVerBancos] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [registrandoTodos, setRegistrandoTodos] = useState(false)

  const cargar = useCallback(async () => {
    const [e, l, c] = await Promise.all([movimientosBancoApi.estado(), movimientosBancoApi.lista(), budgetCategoriesApi.list("gasto")])
    if (e.data) setEstado(e.data)
    setMovs(l.data?.movimientos ?? [])
    setCategorias(c.data?.categories ?? [])
  }, [])

  useEffect(() => { if (!cargandoPlan && esPro) cargar() }, [cargandoPlan, esPro, cargar])

  const tarjetas = useMemo(() => debts.filter(d => d.estado !== "saldada" && isCreditCard(d)), [debts])

  const copiar = async () => {
    if (!estado) return
    try { await navigator.clipboard.writeText(estado.direccion) } catch { /* sin permiso: queda visible para copiar a mano */ }
    setCopiado(true); vibrar("toque")
    window.setTimeout(() => setCopiado(false), 1800)
  }

  const cambiarDireccion = async () => {
    if (!window.confirm(tr("¿Cambiar tu dirección? La anterior deja de recibir y tendrás que actualizar el reenvío en tu correo."))) return
    const { data } = await movimientosBancoApi.nuevaDireccion()
    if (data) setEstado(e => e ? { ...e, direccion: data.direccion, activo: false, reenvioGmailUrl: null } : e)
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
      <div className="max-w-lg mx-auto px-4 py-6 space-y-5">
        <Encabezado />
        <div className="rounded-3xl border border-amber-300/50 bg-amber-50/60 dark:bg-amber-500/5 p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300"><Lock className="h-4 w-4" /><p className="text-sm font-bold">{tr("Es parte de KIRI PRO")}</p></div>
          <p className="text-sm text-muted-foreground">{tr("Reenvía las alertas de tu banco a Kiri y tus gastos se anotan solos: solo confirmas con un toque.")}</p>
          <Button className="w-full rounded-xl" onClick={() => router.push("/mi-plan")}>{tr("Ver KIRI PRO")}</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-6 space-y-5 pb-28">
      <Encabezado />

      {!estado || movs === null ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : estado.disponible === false ? (
        <div className="rounded-3xl border border-border bg-card p-5 space-y-2">
          <p className="text-sm font-bold flex items-center gap-2"><Sparkles className="h-4 w-4 text-kiri-emerald" />{tr("Muy pronto")}</p>
          <p className="text-[13px] text-muted-foreground">{tr("Estamos terminando de prepararlo. Te avisamos apenas puedas activarlo.")}</p>
        </div>
      ) : (
        <>
          {/* Gmail pide aprobar el reenvío */}
          {estado.reenvioGmailUrl && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className="rounded-3xl border border-amber-300/60 bg-amber-50 dark:bg-amber-500/10 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-xl bg-amber-400/25 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0"><BellRing className="h-4 w-4" /></div>
                <div>
                  <p className="text-sm font-bold">{tr("Gmail pide tu permiso")}</p>
                  <p className="text-[12px] text-muted-foreground">{tr("Para que las alertas lleguen a Kiri, aprueba el reenvío. Es un solo toque.")}</p>
                </div>
              </div>
              <Button className="w-full rounded-xl" onClick={aprobarGmail}>{tr("Aprobar en Gmail")}</Button>
            </motion.div>
          )}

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

          {movs.length === 0 && estado.activo && (
            <div className="rounded-3xl bg-kiri-emerald/[0.07] p-4 flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-kiri-emerald shrink-0" />
              <p className="text-sm">{tr("Todo al día. Cuando tu banco te mande una alerta, aparece aquí y te avisamos.")}</p>
            </div>
          )}

          {/* Tu dirección */}
          <section className="rounded-3xl border border-border bg-card p-4 space-y-3">
            <div className="space-y-1">
              <p className="text-sm font-bold flex items-center gap-2"><Mail className="h-4 w-4 text-kiri-emerald" />{tr("Tu dirección de Kiri")}</p>
              <span className={cn("inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full",
                estado.activo ? "bg-kiri-emerald/10 text-kiri-emerald" : "bg-muted text-muted-foreground")}>
                {estado.activo && estado.desde
                  ? tr("Funcionando desde el {0}", [new Date(estado.desde).toLocaleDateString(localeFecha(), { day: "numeric", month: "short" })])
                  : tr("Esperando el primer correo")}
              </span>
            </div>
            <button type="button" onClick={copiar}
              className="w-full flex items-center gap-2 rounded-2xl bg-muted/50 hover:bg-muted px-3 py-3 text-left transition-colors">
              <span className="flex-1 min-w-0 font-mono text-[13px] font-semibold break-all">{estado.direccion}</span>
              <span className={cn("shrink-0 flex items-center gap-1 text-[11px] font-semibold", copiado ? "text-kiri-emerald" : "text-muted-foreground")}>
                {copiado ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copiado ? tr("Copiada") : tr("Copiar")}
              </span>
            </button>
            <p className="text-[11px] text-muted-foreground flex items-start gap-1.5"><ShieldCheck className="h-3.5 w-3.5 shrink-0 mt-0.5 text-kiri-emerald" />
              {tr("Kiri solo acepta correos firmados por tu banco, así que nadie puede meterte movimientos. Nunca te pedimos la clave del banco.")}</p>
          </section>

          {/* Cómo activarlo */}
          <section className="rounded-3xl border border-border bg-card p-4 space-y-3">
            <p className="text-sm font-bold">{tr("Actívalo en 3 pasos")}</p>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted/60 p-1">
              {(["gmail", "outlook"] as Correo[]).map(c => (
                <button key={c} type="button" onClick={() => setCorreo(c)}
                  className={cn("rounded-lg py-1.5 text-[12px] font-semibold transition-colors", correo === c ? "bg-background shadow-sm" : "text-muted-foreground")}>
                  {c === "gmail" ? "Gmail" : "Outlook / Hotmail"}
                </button>
              ))}
            </div>
            <ol className="space-y-2.5">
              {PASOS[correo]().map((p, i) => (
                <li key={i} className="flex gap-3">
                  <span className="h-6 w-6 rounded-full bg-kiri-emerald text-white text-[11px] font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                  <p className="text-[13px] leading-snug">{p}</p>
                </li>
              ))}
            </ol>
            {correo === "gmail" && (
              <p className="text-[11px] text-muted-foreground">{tr("La app de Gmail del celular no deja crear filtros: hazlo una sola vez desde un computador o desde el navegador en modo escritorio.")}</p>
            )}
            <p className="text-[11px] text-muted-foreground">{tr("¿Quieres probar ya? Reenvíale a tu dirección de Kiri una alerta de tu banco desde tu correo de Kiri.")}</p>

            <button type="button" onClick={() => setVerBancos(v => !v)} className="w-full flex items-center justify-between text-[12px] font-semibold text-muted-foreground pt-1">
              <span className="flex items-center gap-1.5"><Landmark className="h-3.5 w-3.5" />{tr("Bancos que Kiri lee ({0})", [estado.bancos.length])}</span>
              <ChevronDown className={cn("h-4 w-4 transition-transform", verBancos && "rotate-180")} />
            </button>
            <AnimatePresence initial={false}>
              {verBancos && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {estado.bancos.map(b => <span key={b} className="rounded-full bg-muted px-2.5 py-1 text-[11px]">{b}</span>)}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          <button type="button" onClick={cambiarDireccion} className="w-full flex items-center justify-center gap-1.5 text-[12px] text-muted-foreground py-2">
            <RefreshCw className="h-3.5 w-3.5" />{tr("Cambiar mi dirección")}
          </button>
        </>
      )}
    </div>
  )
}

function Encabezado() {
  return (
    <div className="flex items-start gap-3">
      <div className="h-11 w-11 rounded-2xl bg-kiri-emerald/10 text-kiri-emerald flex items-center justify-center shrink-0"><Sparkles className="h-5 w-5" /></div>
      <div>
        <h1 className="text-xl font-black">{tr("Movimientos automáticos")}</h1>
        <p className="text-[13px] text-muted-foreground">{tr("Reenvía las alertas de tu banco a Kiri y tus gastos se anotan solos. Tú solo confirmas.")}</p>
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
