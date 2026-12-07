"use client"

import { guiaVista, marcarGuiaVista } from "@/lib/guias"
import { useMemo, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts"
import {
  Wallet, ChevronRight,
  TrendingUp, Sparkles, Eye, Flame,
  TreePine, CalendarDays,
} from "lucide-react"
import Link from "next/link"
import { cn } from "@/lib/utils"
import { OdometerAmount } from "@/components/ui/odometer-amount"
import { useAppContext } from "@/lib/app-context"
import { usePlan } from "@/lib/plan-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import { useStreaks } from "@/hooks/use-streaks"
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
import { tr, localeFecha } from "@/lib/i18n"

export default function DashboardPage() {
  const { formatAmount, incomeFrequency, diasCobro, onboardingDone, user } = useAppContext()
  const { plan } = usePlan()
  const { debts } = useFinanceData()
  const { streakActual } = useStreaks(incomeFrequency)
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

  // Nivel del árbol (basado en streak)
  const treeLevel = streakActual >= 12 ? 4 : streakActual >= 6 ? 3 : streakActual >= 3 ? 2 : 1
  const treeLevelPct = Math.min(100, Math.round((streakActual / (treeLevel === 4 ? 12 : treeLevel === 3 ? 12 : treeLevel === 2 ? 6 : 3)) * 100))

  return (
    <div className="space-y-6 pb-8 max-w-5xl mx-auto">
      {/* ═══ WELCOME ONBOARDING — solo la primera vez que el usuario llega al dashboard ═══ */}
      {showWelcome && onboardingDone && (
        <WelcomeOnboarding onComplete={handleWelcomeComplete} />
      )}

      {/* ═══ HEADER ═══ */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-foreground">{tr("¡Hola, {0}! 👋", [user.nombre?.split(" ")[0] || tr("Usuario")])}</h1>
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

      {/* ═══ PERIODO ACTUAL ═══ */}
      <PeriodCard frequency={incomeFrequency} diasCobro={diasCobro} />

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

        {/* ── COLUMNA IZQUIERDA: Árbol + Obligaciones (3/5) ── */}
        <div className="lg:col-span-3 space-y-5">

          {/* Árbol Kiri */}
          <Link href="/jardin" className="block">
          <Card className="border-none bg-card shadow-sm rounded-3xl overflow-hidden hover:shadow-md transition-shadow cursor-pointer">
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-sm flex items-center gap-2">
                  <TreePine className="h-4 w-4 text-emerald-600" />{tr("Tu árbol Kiri")}</h2>
                <span className="text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 rounded-full">{tr("Nivel {0}", [treeLevel])}</span>
              </div>

              <div className="grid grid-cols-2 gap-4 items-center">
                <div className="h-40 bg-gradient-to-b from-sky-100 to-green-50 dark:from-sky-950/30 dark:to-green-950/20 rounded-2xl flex items-end justify-center relative overflow-hidden">
                  <div className="absolute bottom-0 inset-x-0 h-1/4 bg-gradient-to-t from-emerald-200/60 to-transparent dark:from-emerald-900/30" />
                  <div className="text-6xl mb-4 select-none" style={{ filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.1))" }}>
                    {treeLevel >= 4 ? "🌳" : treeLevel >= 3 ? "🌲" : treeLevel >= 2 ? "🌿" : "🌱"}
                  </div>
                </div>
                <div className="space-y-3">
                  <div>
                    <p className="font-bold text-sm">
                      {treeLevel >= 4 ? tr("¡Tu árbol está en plena floración!") :
                       treeLevel >= 3 ? tr("¡Tu árbol está creciendo!") :
                       treeLevel >= 2 ? tr("Sigue manteniendo buenos hábitos.") :
                       tr("Riega tu árbol cumpliendo tus metas.")}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-1">{tr("Sigue manteniendo buenos hábitos y verás grandes resultados.")}</p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[10px] font-bold">
                      <span>{tr("Siguiente nivel")}</span>
                      <span>{treeLevelPct}%</span>
                    </div>
                    <Progress value={treeLevelPct} className="h-2" indicatorClassName="bg-emerald-500" />
                  </div>
                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4 text-orange-500" />
                    <span className="text-xs font-bold">{tr("Racha: {0} {1} 🔥", [streakActual, incomeFrequency === "quincenal" ? tr("quincenas") : tr("meses")])}</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          </Link>

          {/* Distribución de presupuesto (Donut) — debajo del árbol */}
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
                <span className="text-lg shrink-0">{estadoDist === "no-alcanza" || (estadoDist === "sin-saldo" && pendientePeriodo > 0) ? "🚨" : estadoDist === "justo" ? "⚠️" : estadoDist === "sin-saldo" ? "💸" : "🌱"}</span>
                <div>
                  <p className={cn("text-[11px] font-bold",
                    estadoDist === "no-alcanza" || (estadoDist === "sin-saldo" && pendientePeriodo > 0) ? "text-red-700 dark:text-red-300" :
                    estadoDist === "justo" ? "text-amber-700 dark:text-amber-300" :
                    estadoDist === "sin-saldo" ? "text-foreground" : "text-emerald-700 dark:text-emerald-300"
                  )}>
                    {estadoDist === "sin-saldo" ? tr("No tienes saldo registrado") :
                     estadoDist === "no-alcanza" ? tr("Tu saldo no alcanza para tus obligaciones") :
                     estadoDist === "justo" ? tr("Navegando con poco margen") :
                     estadoDist === "al-dia" ? tr("¡Obligaciones al día! 🌿") : tr("¡Vas por buen camino! 🌿")}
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

          {/* Estadísticas rápidas de gasto — al lado del árbol */}
          <SpendingStatsGrid />

          {/* Estrategias para salir de deudas */}
          {recommendations?.strategies && debts.length > 0 && (
            <div className="space-y-3">
              {estadoDist === "no-alcanza" && recommendations.strategies && (
                <Card className="border border-red-200 dark:border-red-900/40 bg-red-50/50 dark:bg-red-950/10 rounded-2xl">
                  <CardContent className="p-4 space-y-2">
                    <p className="text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">{tr("🎯 Estrategia sugerida: {0}", [recommendations.strategies.avalancheWins ? tr("Avalancha") : tr("Bola de Nieve")])}</p>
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

// ─── Period Card ──────────────────────────────────────────────────────────────

function PeriodCard({ frequency, diasCobro }: { frequency: string; diasCobro: string }) {
  const now = new Date()
  const currentDay = now.getDate()
  const currentMonth = now.getMonth()
  const currentYear = now.getFullYear()

  // Parse payment days (e.g., "1,16" or "15,30")
  const days = diasCobro.split(",").map(d => parseInt(d.trim())).filter(d => !isNaN(d)).sort((a, b) => a - b)

  // El periodo va del último día de pago (hoy incluido) al día antes del
  // siguiente, con fechas reales. Antes la quincena 2 salía "día 30 - 30" (en
  // realidad termina el 14 del mes siguiente) y entre el 1 y el 14 decía
  // "Quincena 1 (día 15 - 29)" con el cobro el 30, cuando seguía la quincena 2.
  // Un día de pago que no existe en el mes (30 en febrero) cae en el último.
  const quincenal = frequency === "quincenal" && days.length >= 2
  const diasUsados = quincenal ? days.slice(0, 2) : [days[0] || 1]
  const fechaReal = (m: number, d: number) => new Date(currentYear, m, Math.min(d, new Date(currentYear, m + 1, 0).getDate()))
  const fechas = [-1, 0, 1].flatMap(k => diasUsados.map((d, i) => ({ fecha: fechaReal(currentMonth + k, d), i })))
    .sort((a, b) => a.fecha.getTime() - b.fecha.getTime())
  const hoy = new Date(currentYear, currentMonth, currentDay)
  const inicio = [...fechas].reverse().find(f => f.fecha <= hoy) ?? fechas[0]
  const nextPayDate = (fechas.find(f => f.fecha > hoy) ?? fechas[fechas.length - 1]).fecha
  const fin = new Date(nextPayDate.getFullYear(), nextPayDate.getMonth(), nextPayDate.getDate() - 1)
  const fmtDia = (d: Date) => d.toLocaleDateString(localeFecha(), { day: "numeric", month: "short" })
  const periodLabel = quincenal
    ? tr("Quincena {0} ({1} – {2})", [inicio.i + 1, fmtDia(inicio.fecha), fmtDia(fin)])
    : tr("Periodo mensual ({0} – {1})", [fmtDia(inicio.fecha), fmtDia(fin)])

  // Calculate days left
  const diffMs = nextPayDate.getTime() - now.getTime()
  const daysLeft = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)))

  const nextPayLabel = nextPayDate.toLocaleDateString(localeFecha(), { day: "numeric", month: "short" })

  return (
    <Card className="border-none bg-card shadow-sm rounded-2xl">
      <CardContent className="px-5 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-cyclon-sky/10 flex items-center justify-center text-cyclon-sky">
            <CalendarDays className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold">{periodLabel}</p>
            <p className="text-[10px] text-muted-foreground">{tr("Próximo cobro: {0}", [nextPayLabel])}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-lg font-black text-foreground">{daysLeft}</p>
          <p className="text-[9px] text-muted-foreground">{tr("días restantes")}</p>
        </div>
      </CardContent>
    </Card>
  )
}
