"use client"

import { guiaVista, marcarGuiaVista } from "@/lib/guias"
import { useMemo, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts"
import {
  Wallet, ChevronRight,
  TrendingUp, Sparkles, Eye,
} from "lucide-react"
import Link from "next/link"
import { cn } from "@/lib/utils"
import { OdometerAmount } from "@/components/ui/odometer-amount"
import { useAppContext } from "@/lib/app-context"
import { usePlan } from "@/lib/plan-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import { SemanaHero, ArbolMini, MisionesMini } from "@/components/inicio/InicioVivo"
import { ResumenCoachCard } from "@/components/inicio/ResumenCoachCard"
import { useRouter } from "next/navigation"
import { usePeriodBudget } from "@/hooks/use-period-budget"
import { analyzeFinances } from "@/lib/recommendations"
import { DebtStrategyPanel } from "@/components/recommendations/debt-strategy-panel"
import { getUserId } from "@/lib/api-client"
import { useGastoLibre } from "@/hooks/use-gasto-libre"
import { WelcomeOnboarding } from "@/components/gestion/WelcomeOnboarding"
import { SpendingStatsGrid } from "@/components/gestion/SpendingStatsGrid"
import { TopConsumosSection } from "@/components/gestion/TopConsumosSection"
import { CategoryDistributionCard } from "@/components/gestion/CategoryDistributionCard"
import { tr } from "@/lib/i18n"
import { AvisoMovimientos } from "@/components/movimientos/AvisoMovimientos"
import { IconoEmoji } from "@/components/iconos/IconoKiri"

export default function DashboardPage() {
  const { formatAmount, incomeFrequency, diasCobro, onboardingDone, user } = useAppContext()
  const { plan } = usePlan()
  const { debts, loading: cargandoFinanzas } = useFinanceData()
  const router = useRouter()

  // ── Welcome onboarding: se muestra una sola vez después del primer onboarding ──
  // La llave incluye el userId (mismo criterio que el tour de módulos en
  // TutorialSlider.tsx) — antes era un solo flag global en localStorage, así
  // que en cualquier dispositivo donde YA se hubiera completado el onboarding
  // con OTRA cuenta, una cuenta nueva registrada ahí jamás veía la bienvenida.
  const welcomeSeenKey = () => {
    const userId = getUserId()
    return userId ? `kiri_welcome_seen_${userId}` : null
  }
  // Bienvenida: solo la primera vez que se registra (lib/guias.ts la
  // recuerda en el servidor, no solo en este navegador).
  const [showWelcome, setShowWelcome] = useState(() => {
    if (typeof window === 'undefined') return false
    return welcomeSeenKey() ? !guiaVista('welcome') : false
  })

  const handleWelcomeComplete = () => {
    setShowWelcome(false)
    marcarGuiaVista('welcome')
  }

  // ═══ Periodo actual: obligaciones pendientes y estrategias de deuda ═══
  // usePeriodBudget() filtra las obligaciones del periodo (quincena/mes) que
  // aún no se han pagado; con eso salen las recomendaciones de deuda.
  const { allocation, periodData } = usePeriodBudget()

  // Para recomendaciones y listados de pendientes
  const { periodDebts } = periodData

  // Recomendaciones y estrategias de deuda
  const recommendations = useMemo(
    () => allocation ? analyzeFinances(allocation, periodDebts, incomeFrequency) : null,
    [allocation, periodDebts, incomeFrequency]
  )

  // ═══ Distribución de tu presupuesto: con el dinero que REALMENTE tienes ═══
  // Antes se repartía el ingreso declarado del periodo: si ya habías pagado tus
  // obligaciones (o gastado), el gráfico seguía mostrando el sueldo completo
  // repartido, con montos que no existían. Ahora sale del saldo real de la
  // billetera con el mismo cálculo de las tarjetas de Billetera (useGastoLibre →
  // calcularDistribucionReal): primero lo que falta pagar del periodo, luego el
  // ahorro que falta y el resto es gasto libre. Se actualiza con cada movimiento.
  const billetera = useGastoLibre()
  const saldoTotal = billetera.total
  const saldo = Math.max(0, saldoTotal)
  const dist = billetera.distribucion
  const pendientePeriodo = periodData.totalObligations
  const obligacionesCubiertas = Math.min(pendientePeriodo, saldo)
  const faltaParaObligaciones = Math.max(0, pendientePeriodo - saldo)
  const pctDe = (monto: number) => saldo > 0 ? Math.round((monto / saldo) * 100) : 0
  const pieData = [
    { name: tr("Ahorro"), color: "#B9FBC0", amount: Math.round(dist.savingsAmount) },
    { name: tr("Obligaciones"), color: "#8096E6", amount: Math.round(obligacionesCubiertas) },
    { name: tr("Gasto libre"), color: "#A2D2FF", amount: Math.round(dist.freeAmount + dist.debtCapAmount) },
  ].map(p => ({ ...p, value: pctDe(p.amount) }))
  const estadoDist: "sin-saldo" | "no-alcanza" | "justo" | "al-dia" | "bien" =
    !billetera.loaded ? "bien"
    : saldo <= 0 ? "sin-saldo"
    : faltaParaObligaciones > 0 ? "no-alcanza"
    : dist.isTight ? "justo"
    : pendientePeriodo <= 0 ? "al-dia"
    : "bien"


  return (
    <div className="space-y-6 pb-8 max-w-5xl mx-auto">
      {/* ═══ WELCOME ONBOARDING — solo la primera vez que el usuario llega al dashboard ═══ */}
      {showWelcome && onboardingDone && (
        <WelcomeOnboarding onComplete={handleWelcomeComplete} />
      )}

      {/* ═══ HEADER ═══ */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-foreground">{tr("¡Hola, {0}!", [user.nombre?.split(" ")[0] || tr("Usuario")])}</h1>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-muted-foreground text-sm">{tr("Estás construyendo tu mejor futuro financiero.")}</p>
            <Link href="/mi-plan" className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-kiri-emerald/10 text-kiri-emerald hover:bg-kiri-emerald/20 transition-colors">
              {plan?.planName || "FREE"}
            </Link>
          </div>
        </div>
        {/* Saldo total pill */}
        <Card className="border-none bg-card shadow-sm rounded-2xl shrink-0">
          <CardContent className="px-5 py-3 flex items-center gap-3">
            <div className="flex flex-col items-end">
              <span className="text-[10px] font-bold text-muted-foreground flex items-center gap-1">{tr("Saldo total")}{" "}<Eye className="h-3 w-3" />
              </span>
              <OdometerAmount value={saldoTotal} formatAmount={formatAmount} className="text-xl sm:text-2xl font-black text-foreground" />
              <span className="text-[9px] text-muted-foreground">{tr("Actualizado hoy")}</span>
            </div>
          </CardContent>
        </Card>
      </header>

      {/* Movimientos del banco que llegaron por correo y esperan confirmación */}
      <AvisoMovimientos />

      {/* ═══ PERIODO + CUÁNTO PUEDES GASTAR ESTA SEMANA ═══ */}
      <SemanaHero listo={!cargandoFinanzas} obligaciones={pendientePeriodo} saldo={saldoTotal} frequency={incomeFrequency} diasCobro={diasCobro} formatAmount={formatAmount} />

      {/* ═══ KIRI COACH TE ESCRIBE (resumen de la semana, PLUS y PRO) ═══ */}
      <ResumenCoachCard />

      {/* ═══ TU ÁRBOL + MISIONES DE HOY ═══ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <ArbolMini incomeFrequency={incomeFrequency} />
        <MisionesMini />
      </div>

      {/* Onboarding CTA */}
      {!onboardingDone && (
        <button onClick={() => router.push("/onboarding")} className="w-full text-left">
          <Card className="border-none bg-cyclon-lavender rounded-3xl shadow-lg shadow-cyclon-lavender/30">
            <CardContent className="p-5 flex items-center gap-4">
              <div className="h-12 w-12 bg-white/20 rounded-2xl flex items-center justify-center shrink-0">
                <Sparkles className="h-6 w-6 text-white" />
              </div>
              <div className="flex-1">
                <p className="font-bold text-white text-sm">{tr("Completa tu perfil financiero")}</p>
                <p className="text-white/70 text-xs mt-0.5">{tr("Configura ingresos, deudas y gastos en 2 min.")}</p>
              </div>
              <ChevronRight className="h-5 w-5 text-white/70 shrink-0" />
            </CardContent>
          </Card>
        </button>
      )}

      {/* ═══ TWO COLUMN LAYOUT ═══ */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">

        {/* ── COLUMNA IZQUIERDA: distribución del presupuesto (3/5) ── */}
        <div className="lg:col-span-3 space-y-5">

          {/* Distribución de presupuesto (Donut) */}
          <Card className="border-none bg-card shadow-sm rounded-3xl overflow-hidden">
            <CardContent className="p-5">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="font-bold text-sm flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-cyclon-lavender" />{tr("Distribución de tu presupuesto")}</h2>
                <Link href="/gestion" className="text-[10px] font-bold text-kiri-emerald hover:underline shrink-0">{tr("Ver billetera")}</Link>
              </div>
              <div className="grid grid-cols-2 gap-4 items-center">
                {/* Sin tooltip: al tocarlo en el celular quedaba un recuadro blanco encima del total */}
                <div className="h-44 w-full relative [&_*]:outline-none" aria-hidden>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart accessibilityLayer={false}>
                      {saldo > 0 ? (
                        <Pie data={pieData.filter(p => p.amount > 0)} innerRadius="72%" outerRadius="98%" paddingAngle={pieData.filter(p => p.amount > 0).length > 1 ? 4 : 0} dataKey="amount" stroke="none" isAnimationActive={false}>
                          {pieData.filter(p => p.amount > 0).map(entry => (
                            <Cell key={entry.name} fill={entry.color} stroke="none" />
                          ))}
                        </Pie>
                      ) : (
                        <Pie data={[{ amount: 1 }]} innerRadius="72%" outerRadius="98%" dataKey="amount" stroke="none" isAnimationActive={false}>
                          <Cell fill="hsl(var(--muted))" stroke="none" />
                        </Pie>
                      )}
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    {/* Lo que se reparte es tu saldo real (lo mismo que "Saldo total") */}
                    <span className="text-[9px] text-muted-foreground font-medium">{tr("Tu saldo")}</span>
                    <OdometerAmount value={saldo} formatAmount={formatAmount} className="text-sm font-black" />
                  </div>
                </div>
                <div className="space-y-3">
                  {pieData.map(item => (
                    <div key={item.name} className="flex items-center gap-2">
                      <div className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-muted-foreground truncate">{item.name}</span>
                          <span className="text-[9px] font-black bg-muted/50 px-1.5 py-0.5 rounded-full">{item.value}%</span>
                        </div>
                        <p className="text-xs font-black">{formatAmount(item.amount)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className={cn(
                "mt-4 rounded-2xl p-3 flex items-start gap-2",
                estadoDist === "no-alcanza" || (estadoDist === "sin-saldo" && pendientePeriodo > 0) ? "bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40" :
                estadoDist === "justo" ? "bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40" :
                estadoDist === "sin-saldo" ? "bg-muted/50" :
                "bg-emerald-50 dark:bg-emerald-950/20"
              )}>
                <IconoEmoji e={estadoDist === "no-alcanza" || (estadoDist === "sin-saldo" && pendientePeriodo > 0) ? "🚨" : estadoDist === "justo" ? "⚠️" : estadoDist === "sin-saldo" ? "💸" : "🌱"} className="h-5 w-5 mt-0.5" />
                <div>
                  <p className={cn("text-[11px] font-bold",
                    estadoDist === "no-alcanza" || (estadoDist === "sin-saldo" && pendientePeriodo > 0) ? "text-red-700 dark:text-red-300" :
                    estadoDist === "justo" ? "text-amber-700 dark:text-amber-300" :
                    estadoDist === "sin-saldo" ? "text-foreground" : "text-emerald-700 dark:text-emerald-300"
                  )}>
                    {estadoDist === "sin-saldo" ? tr("No tienes saldo registrado") :
                     estadoDist === "no-alcanza" ? tr("Tu saldo no alcanza para tus obligaciones") :
                     estadoDist === "justo" ? tr("Navegando con poco margen") :
                     estadoDist === "al-dia" ? tr("¡Obligaciones al día!") : tr("¡Vas por buen camino!")}
                  </p>
                  <p className={cn("text-[10px] mt-0.5", estadoDist === "no-alcanza" ? "text-red-600/80" : "text-muted-foreground")}>
                    {estadoDist === "sin-saldo" ? (pendientePeriodo > 0
                        ? tr("Tienes {0} por pagar este periodo. Registra tu ingreso en Billetera para ver cómo se reparte.", [formatAmount(pendientePeriodo)])
                        : tr("Registra tu ingreso en Billetera para ver cómo se reparte tu dinero."))
                     : estadoDist === "no-alcanza" ? tr("Te faltan {0} para cubrir los {1} que tienes por pagar este periodo.", [formatAmount(faltaParaObligaciones), formatAmount(pendientePeriodo)])
                     : estadoDist === "justo" ? tr("El {0}% de tu saldo va a obligaciones.", [Math.round(dist.obligationsPct)])
                     : estadoDist === "al-dia" ? tr("Te quedan {0} para gastos libres.", [formatAmount(pieData[2].amount)])
                     : tr("Distribución inteligente activa.")}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

        </div>

        {/* ── COLUMNA DERECHA: Estadísticas de gasto + Estrategia (2/5) ── */}
        <div className="lg:col-span-2 space-y-5">

          {/* Estadísticas rápidas de gasto */}
          <SpendingStatsGrid />

          {/* Estrategias para salir de deudas */}
          {recommendations?.strategies && debts.length > 0 && (
            <div className="space-y-3">
              {estadoDist === "no-alcanza" && recommendations.strategies && (
                <Card className="border border-red-200 dark:border-red-900/40 bg-red-50/50 dark:bg-red-950/10 rounded-2xl">
                  <CardContent className="p-4 space-y-2">
                    <p className="text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">{tr("Estrategia sugerida: {0}", [recommendations.strategies.avalancheWins ? tr("Avalancha") : tr("Bola de Nieve")])}</p>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      {recommendations.strategies.avalancheWins
                        ? tr("Ataca primero \"{0}\".", [recommendations.strategies.avalanche.pasos[0]?.nombre ?? tr("tu deuda más pesada")])
                        : tr("Empieza por \"{0}\".", [recommendations.strategies.snowball.pasos[0]?.nombre ?? tr("tu deuda más pequeña")])}
                    </p>
                  </CardContent>
                </Card>
              )}
              <DebtStrategyPanel
                snowball={recommendations.strategies.snowball}
                avalanche={recommendations.strategies.avalanche}
                avalancheWins={recommendations.strategies.avalancheWins}
              />
            </div>
          )}

        </div>
      </div>

      {/* ═══ DISTRIBUCIÓN POR CATEGORÍA — misma gráfica de Balance ═══ */}
      <CategoryDistributionCard verMas={{ href: "/balance", label: tr("Ver en Balance") }} />

      {/* ═══ TOP MAYORES CONSUMOS ═══ */}
      <TopConsumosSection />

      {/* Botón flotante de acción principal (mobile) */}
      <Link href="/gestion" className="lg:hidden block">
        <Button className="w-full h-14 rounded-2xl bg-cyclon-lavender hover:bg-cyclon-lavender/90 text-white font-bold text-base shadow-xl shadow-cyclon-lavender/30 gap-2">
          <Wallet className="h-5 w-5" />{" "}{tr("Registrar Ingreso")}</Button>
      </Link>
    </div>
  )
}
