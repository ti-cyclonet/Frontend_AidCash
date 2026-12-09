"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { MoneyInput } from "@/components/ui/money-input"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  Plus, RefreshCw, Wallet, Zap,
  Lock, CheckCircle2,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { OdometerAmount } from "@/components/ui/odometer-amount"
import { useAppContext } from "@/lib/app-context"
import { useFinanceData, avisarCupo } from "@/hooks/use-finance-data"
import { TarjetaOpcion } from "@/components/obligaciones/TarjetaOpcion"
import { userApi, WalletState } from "@/lib/api-client"
import { usePeriodBudget } from "@/hooks/use-period-budget"
import { getCurrentQuincena, getPeriodRangeLabel, getNextPeriodLabel } from "@/lib/period-filter"
import { getIncomeQuincenaLabel } from "@/hooks/use-smart-alerts"
import { useSocket, SOCKET_EVENTS } from "@/lib/socket-context"
import { RecommendationModal, RecommendationType } from "./RecommendationModal"
import { ConfigIngresoDialog } from "./ConfigIngresoDialog"
import { PlanSemanalCard } from "./PlanSemanalCard"
import { BilleteraPaneles } from "./BilleteraPaneles"
import { diasDeQuincenas, ingresoDeQuincena, quincenasDistintas } from "@/lib/ingresos"
import { calcularDistribucionReal, getDisplayAmount } from "@/lib/distribucion-billetera"
import { tr } from "@/lib/i18n"
import { toast } from "@/hooks/use-toast"

// ─── Animated Amount ──────────────────────────────────────────────────────────

function AnimatedAmount({ value, formatAmount, className }: { value: number; formatAmount: (n: number) => string; className?: string }) {
  const prevRef = useRef(value)
  const [flash, setFlash] = useState<"up" | "down" | null>(null)
  useEffect(() => {
    if (value !== prevRef.current) {
      setFlash(value > prevRef.current ? "up" : "down")
      prevRef.current = value
      const timer = setTimeout(() => setFlash(null), 800)
      return () => clearTimeout(timer)
    }
  }, [value])
  return (
    <span className={cn("transition-all duration-500 inline-block",
      flash === "up" && "animate-pulse text-emerald-400 drop-shadow-[0_0_8px_rgba(16,185,129,0.6)]",
      flash === "down" && "animate-pulse text-red-400 drop-shadow-[0_0_8px_rgba(239,68,68,0.6)]",
      className)}>{formatAmount(value)}</span>
  )
}

// ─── Balance Aura (delta flotante) ─────────────────────────────────────────────
// Envuelve el número real (OdometerAmount, sin tocarlo) y reacciona a cambios
// reales del saldo — nada de botones "simular", la animación se dispara sola
// cuando `total` cambia de verdad (registrar ingreso, pagar obligación, etc.).

function BalanceAura({ total, formatAmount, children }: {
  total: number; formatAmount: (n: number) => string; children: React.ReactNode
}) {
  const prevRef = useRef(total)
  const idRef = useRef(0)
  const pulseTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [pulse, setPulse] = useState<"up" | "down" | null>(null)
  const [delta, setDelta] = useState<{ amount: number; id: number } | null>(null)
  // La billetera arranca en 0 mientras carga y recién después salta al saldo
  // real — sin este guard, ESE salto disparaba el aura + el globito flotante
  // cada vez que se entraba o refrescaba la página, como si el usuario
  // acabara de recibir/gastar esa plata. Se absorbe en silencio el primero.
  const skipNextRef = useRef(true)

  useEffect(() => {
    const prev = prevRef.current
    if (total === prev) return
    const amount = total - prev
    prevRef.current = total

    if (skipNextRef.current) {
      skipNextRef.current = false
      return
    }

    const direction: "up" | "down" = amount > 0 ? "up" : "down"
    setPulse(direction)
    clearTimeout(pulseTimeout.current)
    pulseTimeout.current = setTimeout(() => setPulse(null), 900)

    const deltaId = idRef.current++
    setDelta({ amount, id: deltaId })
    setTimeout(() => setDelta(d => (d?.id === deltaId ? null : d)), 1600)
  }, [total])

  const glowOpacity = pulse === "up" ? 0.35 : pulse === "down" ? 0.22 : 0.12

  return (
    <div className="relative">
      {/* Aura de fondo — pulsa con el cambio, siempre blanca (la tarjeta ya es verde) */}
      <div
        className="absolute -top-8 left-1/2 -translate-x-1/2 w-64 h-32 rounded-full pointer-events-none transition-opacity duration-500"
        style={{ background: `radial-gradient(circle, rgba(255,255,255,${glowOpacity}) 0%, transparent 70%)` }}
      />

      <div className="relative inline-block">
        {children}

        {delta && (
          <span
            key={delta.id}
            className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap bg-white/20 text-white text-[11px] font-bold rounded-full px-2.5 py-1 pointer-events-none"
            style={{ animation: "kiriFloatUp 1.6s ease-out forwards" }}
          >
            {delta.amount > 0 ? "+" : ""}{formatAmount(delta.amount)}
          </span>
        )}
      </div>
    </div>
  )
}

/**
 * Calcula el monto a mostrar de una obligación en la lista del periodo.
 *
 * Deudas (`cuotaPeriodo`) y gastos fijos (`monto`) NO se tratan igual: `cuotaPeriodo`
 * ya es el monto que se cobra POR QUINCENA (el backend la carga completa cada vez,
 * no es un total mensual a repartir), mientras que `monto` de un gasto fijo SÍ es
 * el total mensual y se divide entre las 2 quincenas. Mostrar `cuotaPeriodo/2`
 * subestimaba a la mitad lo que realmente se cobra en una deuda quincenal.
 */
// ─── Pocket config ────────────────────────────────────────────────────────────

const POCKETS = [
  { key: "ahorro" as const, allocKey: "savingsPct" as const, title: tr("Ahorro"), emoji: "💚",
    bg: "bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-950/20",
    ringStroke: "stroke-emerald-400", ringBg: "stroke-emerald-100 dark:stroke-emerald-900/40",
    badgeBg: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300", illustration: "🐷" },
  { key: "obligaciones" as const, allocKey: "obligationsPct" as const, title: tr("Obligaciones"), emoji: "🔒",
    bg: "bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/20",
    ringStroke: "stroke-amber-400", ringBg: "stroke-amber-100 dark:stroke-amber-900/40",
    badgeBg: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300", illustration: "📋" },
  { key: "libre" as const, allocKey: "dailyFreePct" as const, title: tr("Gasto libre"), emoji: "😎",
    bg: "bg-gradient-to-br from-blue-50 to-cyan-50 dark:from-blue-950/30 dark:to-cyan-950/20",
    ringStroke: "stroke-blue-400", ringBg: "stroke-blue-100 dark:stroke-blue-900/40",
    badgeBg: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300", illustration: "🎮" },
  { key: "endeudamiento" as const, allocKey: "debtCapacityPct" as const, title: tr("Capacidad de endeudamiento"), emoji: "💪",
    bg: "bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-950/30 dark:to-violet-950/20",
    ringStroke: "stroke-purple-400", ringBg: "stroke-purple-100 dark:stroke-purple-900/40",
    badgeBg: "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300", illustration: "💳" },
] as const

// ─── Main Component ───────────────────────────────────────────────────────────

export function BilleteraTab() {
  const { formatAmount, income, incomeFrequency, diasCobro, ingresoPeriodo, tipoIngreso, perfilIngreso, ingresoEstimado, ingresoPromedio } = useAppContext()
  const variable = tipoIngreso === "variable"
  const distintas = quincenasDistintas(perfilIngreso)
  // Monto sugerido al registrar el sueldo: lo de ESTA quincena (o el mes). Con ingresos variables no hay sugerido.
  const sugeridoSueldo = variable ? 0 : ingresoPeriodo
  const { debts, fixedExpenses, extraIncomes, markPaid, markFixedPaid, refetch } = useFinanceData()
  const [wallet, setWallet] = useState<WalletState>({ cashBalance: 0, ahorro: 0, obligaciones: 0, libre: 0, endeudamiento: 0 })
  const [incomeOpen, setIncomeOpen] = useState(false)
  const [editIncomeOpen, setEditIncomeOpen] = useState(false)
  const [monto, setMonto] = useState("")
  const [tipo, setTipo] = useState<"salario" | "extra">("salario")
  const [extraSubMode, setExtraSubMode] = useState<"variado" | "sueldo_extra" | "avance">("variado")
  // Avance de tarjeta de crédito: el monto entra a la billetera; a la tarjeta
  // va monto + comisión, dividido en las cuotas elegidas.
  const [avanceTC, setAvanceTC] = useState<string | null>(null)
  const [avanceCuotas, setAvanceCuotas] = useState("1")
  const [avanceComision, setAvanceComision] = useState("")
  const [selectedExtras, setSelectedExtras] = useState<string[]>([])
  const [extraDesc, setExtraDesc] = useState("")
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [recommendationType, setRecommendationType] = useState<RecommendationType>(null)
  const [recommendationOpen, setRecommendationOpen] = useState(false)

  // Lo ahorrado en el periodo solo lo trae GET /users/wallet (las otras respuestas
  // traen la billetera sin ese dato), así que se guarda aparte.
  const [ahorradoPeriodo, setAhorradoPeriodo] = useState(0)
  const [metaAhorroIngresos, setMetaAhorroIngresos] = useState(0)
  const cargarWallet = () => userApi.getWallet().then(({ data }) => {
    if (!data) return
    setWallet(data.wallet)
    setAhorradoPeriodo(data.wallet.ahorradoPeriodo ?? 0)
    setMetaAhorroIngresos(data.wallet.metaAhorroIngresos ?? 0)
  })
  useEffect(() => { cargarWallet() }, [])

  // Refrescar wallet cuando el coach u otro componente registra un ingreso/pago
  useEffect(() => {
    const refresh = () => { cargarWallet() }
    window.addEventListener("kiri:wallet-updated", refresh)
    return () => window.removeEventListener("kiri:wallet-updated", refresh)
  }, [])

  const { allocation, periodData, pendingObligations } = usePeriodBudget()
  const { periodDebts, periodFixed } = periodData
  const { addNotification } = useSocket()

  const periodNum = incomeFrequency === "mensual" ? 1 : getCurrentQuincena(diasCobro)
  const [diaA, diaB] = diasDeQuincenas(diasCobro)
  const descripcionIngreso = variable
    ? (ingresoEstimado > 0 ? tr("Estimado al mes{0}", [ingresoPromedio > 0 ? tr(" · promedio real {0}", [formatAmount(ingresoPromedio)]) : ""]) : ingresoPromedio > 0 ? tr("Tu promedio real al mes") : tr("Registra lo que te entre y Kiri calcula tu promedio"))
    : distintas
      ? tr("Te pagan {0} el {1} y {2} el {3}", [formatAmount(ingresoDeQuincena(perfilIngreso, 1)), diaA, formatAmount(ingresoDeQuincena(perfilIngreso, 2)), diaB])
      : incomeFrequency === "quincenal" ? tr("Quincenal (De {0} al mes)", [formatAmount(income)]) : tr("Mensual")
  const periodRange = getPeriodRangeLabel(incomeFrequency, diasCobro)
  const nextPeriodLabel = getNextPeriodLabel(incomeFrequency, diasCobro)

  // Todo lo que vence en el periodo (cuota completa, por fecha real), lo vencido
  // sin pagar y los préstamos de Social que vencen — ver lib/obligaciones-pendientes.ts
  const displayObligationsTotal = periodData.totalObligations

  const nextPeriodObligations = useMemo(() => {
    const currentIds = new Set([...periodDebts.map(d => d.id), ...periodFixed.map(f => f.id)])
    const nextDebts = debts.filter(d => d.estado !== 'saldada' && !currentIds.has(d.id))
    const nextFixed = fixedExpenses.filter(f => !currentIds.has(f.id))
    return { total: nextDebts.reduce((a, d) => a + d.cuotaPeriodo, 0) + nextFixed.reduce((a, f) => a + f.monto, 0) }
  }, [debts, fixedExpenses, periodDebts, periodFixed])

  // Solo tarjetas de crédito: un crédito de compras no da avances en efectivo
  const tarjetasAvance = useMemo(() => debts.filter(d => d.tipoDeuda === "TARJETA_CREDITO" && d.estado !== "saldada"), [debts])
  const esAvance = tipo === "extra" && extraSubMode === "avance"
  const avanceDeuda = (Number(monto) || 0) + (Number(avanceComision) || 0)
  const avanceNumCuotas = Math.min(48, Math.max(1, Math.round(Number(avanceCuotas) || 1)))

  const resetAvance = () => { setAvanceTC(null); setAvanceCuotas("1"); setAvanceComision("") }

  const handleRegisterAvance = async () => {
    if (!avanceTC || !monto || Number(monto) <= 0) return
    setSaving(true)
    const { data, error } = await userApi.walletAvanceTarjeta({
      tarjetaId: avanceTC, monto: Number(monto), cuotas: avanceNumCuotas, comision: Number(avanceComision) || 0, descripcion: extraDesc,
    })
    setSaving(false)
    if (error || !data) {
      toast({ title: tr("No se pudo registrar el avance"), description: error ?? tr("Intenta de nuevo."), variant: "destructive" })
      return
    }
    setWallet(data.wallet)
    if (data.avisoCupo) avisarCupo(data.avisoCupo, tarjetasAvance.find(t => t.id === avanceTC)?.nombre ?? "")
    // La tarjeta subió su saldo (y su cuota desde el próximo extracto)
    refetch()
    window.dispatchEvent(new Event("kiri:wallet-updated"))
    setIncomeOpen(false); setMonto(""); setExtraDesc(""); resetAvance()
  }

  // Handlers
  const handleRegisterIncome = async () => {
    if (esAvance) return handleRegisterAvance()
    if (!monto || Number(monto) <= 0) return
    setSaving(true)
    // Lo que escribió en "¿Qué es?" o los ingresos extra que eligió: así Balance
    // muestra "Freelance" en vez de solo "Ingreso extra"
    const descripcion = tipo !== 'extra' ? undefined
      : extraSubMode === 'variado' ? extraDesc
      : extraIncomes.filter(x => selectedExtras.includes(x.id)).map(x => x.nombre).join(', ')
    const { data } = await userApi.walletIncome(Number(monto), tipo, descripcion, { obligaciones: displayObligationsTotal })
    if (data) {
      setWallet(data.wallet)
      // Cada ingreso pide su parte de ahorro: la meta sube aunque ya hubiera ahorrado
      if (data.wallet.ahorradoPeriodo != null) setAhorradoPeriodo(data.wallet.ahorradoPeriodo)
      if (data.wallet.metaAhorroIngresos != null) setMetaAhorroIngresos(data.wallet.metaAhorroIngresos)
      if (tipo === 'salario') {
        const label = getIncomeQuincenaLabel(incomeFrequency, diasCobro)
        if (label) addNotification(SOCKET_EVENTS.ALERT_PERIOD_ASSIGNED, { message: label, action: "info" })

        // ═══ AUTOPAGO: Ejecutar pagos automáticos al registrar sueldo base ═══
        await executeAutoPays()
      }
      if (pendingObligations === 0) { setRecommendationType("no_obligations"); setRecommendationOpen(true) }
      else if (income > 0 && data.wallet.cashBalance > income) { setRecommendationType("extra_income"); setRecommendationOpen(true) }
    }
    setSaving(false); setIncomeOpen(false); setMonto(""); setExtraDesc("")
  }

  // ═══ Lógica de pagos automáticos ═══
  const executeAutoPays = async () => {
    // 1. Deudas con pagoAutomatico activo y pendientes de pago
    const autoDebts = debts.filter(d => d.pagoAutomatico && !d.pagadoEstePeriodo && d.estado === 'activa')
    for (const debt of autoDebts) {
      try {
        await markPaid(debt.id)
        console.log(`[AutoPago] Deuda "${debt.nombre}" pagada automáticamente`)
      } catch (err) { console.error(`[AutoPago] Error pagando deuda "${debt.nombre}":`, err) }
    }

    // 2. Gastos fijos con pagoAutomatico activo y pendientes de pago
    const autoFixed = fixedExpenses.filter(f => f.pagoAutomatico && !f.pagadoEstePeriodo)
    for (const fe of autoFixed) {
      try {
        await markFixedPaid(fe.id)
        console.log(`[AutoPago] Gasto fijo "${fe.nombre}" pagado automáticamente`)
      } catch (err) { console.error(`[AutoPago] Error pagando gasto fijo "${fe.nombre}":`, err) }
    }

    // 3. Bolsillos de ahorro con pagoAutomatico activo — leían de una clave de
    // localStorage ("kiri_saving_pockets") que la página de Ahorro dejó de
    // escribir hace tiempo (ver comentario en ahorro/page.tsx): para cualquier
    // usuario con bolsillos reales (del backend) esto siempre estaba vacío, así
    // que el aporte automático nunca se ejecutaba de verdad. Ahora usa los
    // bolsillos reales y el endpoint de depósito, que ya valida el cashBalance
    // real y descuenta la billetera atómicamente — no hace falta un walletDeduct aparte.
    try {
      const { savingsPocketsApi } = await import("@/lib/api-client")
      const { data: pocketsRes } = await savingsPocketsApi.list()
      const pockets = pocketsRes?.pockets ?? []
      const autoPockets = pockets.filter(p => p.pagoAutomatico && p.meta > 0 && p.montoActual < p.meta)
      if (autoPockets.length > 0) {
        // Distribución equitativa del ahorro sugerido del periodo entre los
        // bolsillos con auto-aporte activo.
        const savingsAmount = allocation?.savingsAmount ?? 0
        const perPocket = savingsAmount > 0 ? Math.round(savingsAmount / autoPockets.length) : 0
        if (perPocket > 0) {
          for (const pocket of autoPockets) {
            const toAdd = Math.min(perPocket, pocket.meta - pocket.montoActual)
            if (toAdd <= 0) continue
            try {
              const { error } = await savingsPocketsApi.deposit(pocket.id, toAdd)
              if (error) { console.error(`[AutoPago] No se pudo aportar a bolsillo "${pocket.nombre}":`, error); continue }
              console.log(`[AutoPago] Bolsillo "${pocket.nombre}" recibió $${toAdd} automáticamente`)
            } catch (err) { console.error(`[AutoPago] Error aportando a bolsillo "${pocket.nombre}":`, err) }
          }
        }
      }
    } catch {}

    // Refrescar wallet y datos después de los autopagos
    const { data: freshWallet } = await userApi.getWallet()
    if (freshWallet) setWallet(freshWallet.wallet)
    await refetch()
    // Notificar a otros componentes que el wallet y las obligaciones cambiaron
    window.dispatchEvent(new Event("kiri:wallet-updated"))
  }

  const abrirRegistroSueldo = () => { setTipo("salario"); setMonto(sugeridoSueldo > 0 ? String(sugeridoSueldo) : ""); setSelectedExtras([]); setIncomeOpen(true) }

  const handleReset = async () => {
    setResetConfirmOpen(false)
    setResetting(true)
    const { data } = await userApi.walletReset()
    if (data) setWallet(data.wallet)
    setResetting(false)
  }

  const total = wallet.cashBalance

  // ═══ DISTRIBUCIÓN INTELIGENTE BASADA EN SUELDO REAL ═══
  // Si cashBalance es 0, NO hay dinero para distribuir.
  // Solo se muestra el monto de obligaciones pendientes (lo que debes).
  const realIncome = total
  const realObligations = displayObligationsTotal

  // Calcular distribución real basada en lo que HAY disponible
  // Mismo cálculo que usan "Me deben" y Presupuesto (ver lib/distribucion-billetera.ts).
  const realAllocation = useMemo(() => calcularDistribucionReal(realIncome, realObligations, ahorradoPeriodo, metaAhorroIngresos), [realIncome, realObligations, ahorradoPeriodo, metaAhorroIngresos])

  const pocketValues: Record<string, number> = {
    ahorro: Math.round(realAllocation.savingsAmount),
    obligaciones: Math.round(realAllocation.obligationsAmount),
    // Gasto libre = libre + endeudamiento (todo lo que el usuario puede gastar)
    libre: Math.round(realAllocation.freeAmount + realAllocation.debtCapAmount),
    // Endeudamiento mantiene su valor como "capacidad máxima de endeudamiento"
    endeudamiento: Math.round(realAllocation.debtCapAmount),
  }
  const pocketPcts: Record<string, number> = {
    ahorro: Math.round(realAllocation.savingsPct),
    obligaciones: Math.min(100, Math.round(realAllocation.obligationsPct)),
    libre: Math.round(realAllocation.freePct + realAllocation.debtCapPct),
    endeudamiento: Math.round(realAllocation.debtCapPct),
  }

  return (
    <div className="space-y-5">
      {/* ═══ SUELDO REAL (centro, grande) ═══ */}
      <Card className="border-none bg-gradient-to-br from-emerald-600 to-kiri-emerald rounded-2xl overflow-hidden shadow-lg">
        <CardContent className="p-6 text-center space-y-2">
          <p className="text-white/70 text-[10px] font-bold uppercase tracking-widest">{tr("Sueldo Real (disponible)")}</p>
          <BalanceAura total={total > 0 ? total : 0} formatAmount={formatAmount}>
            <OdometerAmount value={total > 0 ? total : 0} formatAmount={formatAmount} className="text-4xl font-black text-white" />
          </BalanceAura>
          <p className="text-white/50 text-[9px]">{tr("Se actualiza conforme pagues tus obligaciones")}</p>
          <div className="flex items-center justify-center gap-3 pt-3">
            <Button onClick={abrirRegistroSueldo} size="sm"
              className="bg-white text-kiri-emerald hover:bg-white/90 font-bold rounded-xl gap-1.5 h-10 px-5 text-sm shadow-lg shadow-black/10">
              <Plus className="h-4 w-4" />{" "}{tr("Registrar Ingreso")}</Button>
            <Button variant="ghost" size="sm" onClick={() => setResetConfirmOpen(true)} disabled={resetting || total === 0}
              className="text-white/40 hover:text-white/70 hover:bg-white/10 rounded-xl h-10 px-3 text-xs gap-1">
              <RefreshCw className={cn("h-3 w-3", resetting && "animate-spin")} />{" "}{tr("Reiniciar")}</Button>
          </div>
        </CardContent>
      </Card>

      {/* ═══ Confirmación: reiniciar billetera (borra el saldo, irreversible) ═══ */}
      <Dialog open={resetConfirmOpen} onOpenChange={setResetConfirmOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{tr("¿Reiniciar tu billetera?")}</DialogTitle>
            <DialogDescription>{tr("Esto pondrá tu saldo disponible en $0. No se puede deshacer.")}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setResetConfirmOpen(false)} className="rounded-xl">{tr("Cancelar")}</Button>
            <Button variant="destructive" onClick={handleReset} className="rounded-xl">{tr("Sí, reiniciar")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══ SUELDO BASE + BALANCE OBLIGACIONES (tarjetas que abren su panel) ═══ */}
      <BilleteraPaneles
        variable={variable}
        sueldoPeriodo={variable ? income : ingresoPeriodo}
        descripcionIngreso={descripcionIngreso}
        saldo={total}
        obligacionesTotal={displayObligationsTotal}
        periodRange={periodRange}
        periodData={periodData}
        formatAmount={formatAmount}
        onEditarIngreso={() => setEditIncomeOpen(true)}
        onRegistrarSueldo={abrirRegistroSueldo}
        onRegistrarExtra={(ids, valor) => {
          setTipo("extra"); setExtraSubMode("sueldo_extra"); setSelectedExtras(ids); setMonto(String(valor)); setIncomeOpen(true)
        }}
      />

      {/* ═══ PRÓXIMO PERIODO (congelado): una línea, no una tarjeta entera ═══ */}
      {incomeFrequency === "quincenal" && nextPeriodLabel && (
        <div className="flex items-center gap-2 rounded-full bg-muted/40 px-4 py-2 text-[11px] text-muted-foreground" title={tr("Congeladas hasta el inicio del periodo")}>
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{tr("Próximo período ({0})", [nextPeriodLabel])}</span>
          {nextPeriodObligations.total > 0 && <strong className="ml-auto shrink-0 tabular-nums">{formatAmount(nextPeriodObligations.total)}</strong>}
        </div>
      )}

      {/* ═══ BOLSILLOS PRESUPUESTO ═══ */}
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold flex items-center gap-2">{tr("Gestión inteligente 💰")}</h2>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {POCKETS.map(pocket => <PocketCard key={pocket.key} pocket={pocket} amount={pocketValues[pocket.key]} pct={pocketPcts[pocket.key]} formatAmount={formatAmount} />)}
      </div>

      {/* ── Análisis inteligente del presupuesto ── */}
      <Card className={cn("border-none rounded-2xl",
        realAllocation.isOverloaded ? "bg-red-50 dark:bg-red-950/20"
          : realAllocation.isTight ? "bg-amber-50 dark:bg-amber-950/20"
          : total <= 0 && displayObligationsTotal > 0 ? "bg-amber-50 dark:bg-amber-950/20"
          : "bg-emerald-50 dark:bg-emerald-950/20"
      )}>
        <CardContent className="p-4 space-y-2">
          <div className="flex items-start gap-3">
            <span className="text-2xl shrink-0">
              {realAllocation.isOverloaded ? "🚨" : realAllocation.isTight ? "⚠️" : total <= 0 && displayObligationsTotal > 0 ? "💡" : "🌱"}
            </span>
            <div className="flex-1">
              <p className={cn("font-bold text-sm",
                realAllocation.isOverloaded ? "text-red-700 dark:text-red-300"
                  : realAllocation.isTight ? "text-amber-700 dark:text-amber-300"
                  : "text-emerald-700 dark:text-emerald-300"
              )}>
                {realAllocation.isOverloaded
                  ? tr("Tus obligaciones superan tu saldo disponible")
                  : realAllocation.isTight
                    ? tr("Tu presupuesto está ajustado")
                    : total <= 0 && displayObligationsTotal > 0
                      ? tr("Registra tu ingreso para distribuir tu presupuesto")
                      : total > 0 && displayObligationsTotal === 0
                        ? tr("¡Todas tus obligaciones están al día! 🎉")
                        : tr("¡Tu presupuesto está equilibrado!")
                }
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {realAllocation.isOverloaded
                  ? tr("Tienes {0} en obligaciones pero solo {1} disponibles. Considera usar la estrategia Bola de Nieve o renegociar tus deudas.", [formatAmount(displayObligationsTotal), formatAmount(total)])
                  : realAllocation.isTight
                    ? tr("El {0}% de tu saldo va a obligaciones. Intenta reducir gastos fijos o generar un ingreso extra para tener más margen.", [Math.round(realAllocation.obligationsPct)])
                    : total <= 0 && displayObligationsTotal > 0
                      ? tr("Tienes {0} en obligaciones pendientes. Registra tu ingreso para ver cómo se distribuye tu dinero.", [formatAmount(displayObligationsTotal)])
                      : total > 0 && realAllocation.savingsAmount <= 0 && ahorradoPeriodo > 0
                        ? tr("Ya apartaste {0} para tu ahorro este periodo. Te quedan {1} para gastos libres.", [formatAmount(ahorradoPeriodo), formatAmount(pocketValues.libre)])
                      : total > 0 && realAllocation.savingsAmount > 0
                        ? tr("Puedes destinar {0} al ahorro ({1}%) y {2} a gastos libres este periodo.", [formatAmount(Math.round(realAllocation.savingsAmount)), Math.round(realAllocation.savingsPct), formatAmount(pocketValues.libre)]) /* el mismo "Gasto libre" de la tarjeta de arriba (antes solo la parte libre: $251.985 vs $945.020 en la misma pantalla) */
                        : tr("Estás distribuyendo tu dinero de forma inteligente.")
                }
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ═══ PLAN SEMANAL: cuánto gastar cada semana hasta el próximo cobro ═══ */}
      <PlanSemanalCard obligaciones={displayObligationsTotal} saldo={total} formatAmount={formatAmount} />

      {/* ═══ MODAL REGISTRAR INGRESO ═══ */}
      <Dialog open={incomeOpen} onOpenChange={v => { setIncomeOpen(v); if (!v) resetAvance() }}>
        <DialogContent className="sm:max-w-lg lg:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Wallet className="h-5 w-5 text-kiri-emerald" />{" "}{tr("Registrar Ingreso")}</DialogTitle>
            <DialogDescription>{tr("Se distribuirá en tus 4 bolsillos según tu distribución inteligente.")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* Tipo */}
            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr("Tipo")}</Label>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => { setTipo("salario"); setMonto(sugeridoSueldo > 0 ? String(sugeridoSueldo) : ""); setSelectedExtras([]) }} className={cn("flex items-center justify-center gap-2 h-11 rounded-xl border-2 font-bold text-sm transition-colors",
                  tipo === "salario" ? "border-kiri-emerald bg-kiri-emerald/5 text-kiri-emerald" : "border-muted text-muted-foreground")}>
                  <Wallet className="h-4 w-4" /> {variable ? tr("De mi trabajo") : tr("Sueldo")}
                </button>
                <button onClick={() => { setTipo("extra"); setMonto(""); setSelectedExtras([]) }} className={cn("flex items-center justify-center gap-2 h-11 rounded-xl border-2 font-bold text-sm transition-colors",
                  tipo === "extra" ? "border-kiri-emerald bg-kiri-emerald/5 text-kiri-emerald" : "border-muted text-muted-foreground")}>
                  <Zap className="h-4 w-4" />{" "}{tr("Extra")}</button>
              </div>
            </div>

            {/* Modo Sueldo */}
            {tipo === "salario" && (
              <>
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr("Monto recibido")}</Label>
                  <MoneyInput value={monto} onChange={setMonto} className="h-14 text-2xl font-bold bg-muted/30 border-none rounded-2xl" placeholder="0" autoFocus />
                  <p className="text-[10px] text-muted-foreground">
                    {variable
                      ? tr("Escribe lo que te entró (una venta, un trabajo, tus comisiones). Kiri aprende tu promedio con cada registro.")
                      : <>{tr("Sugerido: {0} ({1})", [formatAmount(sugeridoSueldo), distintas ? tr("lo que te pagan en esta quincena; la otra es de {0}", [formatAmount(ingresoDeQuincena(perfilIngreso, periodNum === 1 ? 2 : 1))]) : tr("sueldo base del periodo")])}</>}
                  </p>
                </div>
                {incomeFrequency === "quincenal" && !variable && (
                  <div className="flex items-center gap-2 bg-kiri-mint/30 dark:bg-kiri-emerald/20 rounded-xl px-3 py-2">
                    <CheckCircle2 className="h-4 w-4 text-kiri-emerald dark:text-kiri-mint shrink-0" />
                    <p className="text-xs text-kiri-forest dark:text-kiri-mint font-medium">{tr("Ingreso asignado a")}{" "}<span className="font-bold">{tr("Quincena {0}", [periodNum])}</span> ({periodRange})
                    </p>
                  </div>
                )}
              </>
            )}

            {/* Modo Extra — 2 sub-opciones */}
            {tipo === "extra" && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <button onClick={() => setExtraSubMode("variado")} className={cn("h-10 rounded-xl border-2 text-xs font-bold transition-colors",
                    extraSubMode === "variado" ? "border-cyclon-lavender bg-cyclon-lavender/5 text-cyclon-lavender" : "border-muted text-muted-foreground")}>{tr("Ingreso variado")}</button>
                  <button onClick={() => setExtraSubMode("sueldo_extra")} className={cn("h-10 rounded-xl border-2 text-xs font-bold transition-colors",
                    extraSubMode === "sueldo_extra" ? "border-cyclon-lavender bg-cyclon-lavender/5 text-cyclon-lavender" : "border-muted text-muted-foreground")}>{tr("Sueldo extra")}</button>
                  <button onClick={() => { setExtraSubMode("avance"); setMonto(""); setSelectedExtras([]) }} className={cn("h-10 rounded-xl border-2 text-xs font-bold transition-colors",
                    extraSubMode === "avance" ? "border-amber-500 bg-amber-500/5 text-amber-600" : "border-muted text-muted-foreground")}>{tr("Avance TC")}</button>
                </div>

                {extraSubMode === "avance" && (
                  <div className="space-y-3">
                    {tarjetasAvance.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-3">{tr("No tienes tarjetas de crédito registradas. Agrégala en Obligaciones para registrar un avance.")}</p>
                    ) : (
                      <>
                        <div className="space-y-2">
                          <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr("Monto del avance")}</Label>
                          <MoneyInput value={monto} onChange={setMonto} className="h-14 text-2xl font-bold bg-muted/30 border-none rounded-2xl" placeholder="0" />
                          <p className="text-[10px] text-muted-foreground">{tr("Lo que te entregaron en efectivo: esto se suma a tu billetera.")}</p>
                        </div>
                        <div className="space-y-2">
                          <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr("¿Con qué tarjeta?")}</Label>
                          {tarjetasAvance.map(tc => (
                            <TarjetaOpcion key={tc.id} tc={tc} selected={avanceTC === tc.id}
                              onSelect={() => setAvanceTC(avanceTC === tc.id ? null : tc.id)}
                              formatAmount={formatAmount} monto={avanceDeuda} />
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-2">
                            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr("¿A cuántas cuotas?")}</Label>
                            <Input type="number" min="1" max="48" value={avanceCuotas} onChange={e => setAvanceCuotas(e.target.value)} className="h-11 rounded-xl text-center font-bold" />
                          </div>
                          <div className="space-y-2">
                            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr("Comisión del banco")}</Label>
                            <MoneyInput value={avanceComision} onChange={setAvanceComision} className="h-11 rounded-xl font-bold" placeholder="0" />
                          </div>
                        </div>
                        <p className="text-[10px] text-muted-foreground -mt-1">{tr("¿Cuánto te cobró la tarjeta por hacer el avance? Se suma a la deuda, no a tu billetera.")}</p>
                        <div className="space-y-2">
                          <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr("¿Para qué? (opcional)")}</Label>
                          <Input value={extraDesc} onChange={e => setExtraDesc(e.target.value)} placeholder={tr("Ej: Arreglo del carro, matrícula...")} className="rounded-xl" />
                        </div>
                        {Number(monto) > 0 && avanceTC && (
                          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2.5 space-y-1">
                            <p className="text-xs font-medium">{tr("Entran {0} a tu billetera.", [formatAmount(Number(monto))])}</p>
                            <p className="text-xs font-medium">{tr("A la tarjeta se suman {0}", [formatAmount(avanceDeuda)])}{Number(avanceComision) > 0 && <span className="text-muted-foreground">{" "}{tr("(incluye {0} de comisión)", [formatAmount(Number(avanceComision))])}</span>}</p>
                            <p className="text-[10px] text-muted-foreground">{tr("Su cuota sube {0}/mes desde el próximo extracto, durante {1} {2}.", [formatAmount(Math.round(avanceDeuda / avanceNumCuotas)), avanceNumCuotas, avanceNumCuotas === 1 ? tr("mes") : tr("meses")])}</p>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {extraSubMode === "variado" && (
                  <div className="space-y-3">
                    <div className="space-y-2">
                      <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr("Monto recibido")}</Label>
                      <MoneyInput value={monto} onChange={setMonto} className="h-14 text-2xl font-bold bg-muted/30 border-none rounded-2xl" placeholder="0" />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr("¿Qué es?")}</Label>
                      <Input value={extraDesc} onChange={e => setExtraDesc(e.target.value)} placeholder={tr("Ej: Freelance, venta, regalo...")} className="rounded-xl" />
                    </div>
                  </div>
                )}

                {extraSubMode === "sueldo_extra" && (
                  <div className="space-y-3">
                    <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr("Selecciona tus ingresos extra")}</Label>
                    {extraIncomes.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-3">{tr("No tienes ingresos extra guardados. Agrégalos tocando tu Sueldo base en la Billetera.")}</p>
                    ) : (
                      <div className="space-y-2">
                        {extraIncomes.map(e => {
                          const isSelected = selectedExtras.includes(e.id)
                          return (
                            <button
                              key={e.id}
                              onClick={() => {
                                const next = isSelected ? selectedExtras.filter(id => id !== e.id) : [...selectedExtras, e.id]
                                setSelectedExtras(next)
                                const total = extraIncomes.filter(x => next.includes(x.id)).reduce((a, x) => a + x.monto, 0)
                                setMonto(String(total))
                              }}
                              className={cn(
                                "w-full flex items-center justify-between p-3 rounded-xl border-2 transition-colors text-left",
                                isSelected ? "border-kiri-emerald bg-kiri-emerald/5" : "border-muted hover:border-kiri-emerald/30"
                              )}
                            >
                              <div>
                                <p className="text-sm font-bold">{e.nombre}</p>
                                <p className="text-[9px] text-muted-foreground">
                                  {e.temporalidad === "una_vez" ? tr("Una vez") : e.temporalidad === "definido" ? `${e.mesesRestantes} periodos` : tr("Siempre")}
                                </p>
                              </div>
                              <span className={cn("text-sm font-bold", isSelected ? "text-kiri-emerald" : "text-muted-foreground")}>
                                {formatAmount(e.monto)}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                    <div className="space-y-2 pt-2 border-t border-border/50">
                      <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr("Monto total a registrar")}</Label>
                      <MoneyInput value={monto} onChange={setMonto} className="h-12 text-xl font-bold bg-muted/30 border-none rounded-2xl" placeholder="0" />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => { setIncomeOpen(false); setMonto(""); setExtraDesc(""); setSelectedExtras([]); resetAvance() }}>{tr("Cancelar")}</Button>
            <Button onClick={handleRegisterIncome} disabled={saving || !monto || Number(monto) <= 0 || (esAvance && !avanceTC)}
              className={cn("font-bold rounded-xl px-6", tipo === "salario" ? "bg-kiri-emerald text-white" : esAvance ? "bg-amber-500 text-white" : "bg-cyclon-lavender text-white")}>
              {saving ? tr("Distribuyendo...") : tipo === "salario" ? (variable ? tr("Registrar ingreso") : tr("Sí, registrar mi Sueldo Base")) : esAvance ? tr("Registrar avance") : tr("Registrar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══ CÓMO RECIBO MI PLATA (sueldo fijo, quincenas distintas o ingresos variables) ═══ */}
      <ConfigIngresoDialog open={editIncomeOpen} onOpenChange={setEditIncomeOpen} />

      <RecommendationModal type={recommendationType} open={recommendationOpen} onClose={() => { setRecommendationOpen(false); setRecommendationType(null) }} formatAmount={formatAmount} />
    </div>
  )
}

// ─── Subcomponents ────────────────────────────────────────────────────────────

function PocketCard({ pocket, amount, pct, formatAmount }: { pocket: typeof POCKETS[number]; amount: number; pct: number; formatAmount: (n: number) => string }) {
  const radius = 22; const circ = 2 * Math.PI * radius; const offset = circ - (pct / 100) * circ
  return (
    <Card className={cn("border-none rounded-2xl overflow-hidden shadow-sm", pocket.bg)}>
      <CardContent className="p-3.5 space-y-1.5 relative min-h-[130px]">
        <div className="absolute top-2 right-2 text-xl opacity-70 pointer-events-none">{pocket.illustration}</div>
        <h3 className="font-bold text-xs">{pocket.title} {pocket.emoji}</h3>
        <AnimatedAmount value={amount} formatAmount={formatAmount} className="text-lg font-black block" />
        <div className="flex items-center justify-between">
          <span className={cn("text-[9px] font-bold px-1.5 py-0.5 rounded-full", pocket.badgeBg)}>{pct}%</span>
          <div className="relative h-10 w-10">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 52 52">
              <circle cx="26" cy="26" r={radius} fill="none" strokeWidth="4" className={pocket.ringBg} />
              <circle cx="26" cy="26" r={radius} fill="none" strokeWidth="4" className={pocket.ringStroke} strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round" />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center"><span className="text-[8px] font-black">{pct}%</span></div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
