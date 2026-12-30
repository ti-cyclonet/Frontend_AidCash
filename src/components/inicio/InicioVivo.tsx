"use client"

/**
 * Lo vivo del Inicio: cuánto puedes gastar esta semana (con el periodo en el
 * que vas), tu árbol con su nivel y racha, y las misiones de hoy. Cada tarjeta
 * lleva a su pantalla; los datos salen de los mismos hooks del resto de la app.
 */

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { motion, useReducedMotion } from "framer-motion"
import { CalendarDays, ChevronRight, Gift, Check, ShoppingBag, Sparkles, Target, Wallet, Flag, Lock, Sprout } from "lucide-react"
import { cn } from "@/lib/utils"
import { usePlan } from "@/lib/plan-context"
import { planSemanalApi, type PlanSemanal } from "@/lib/api-client"
import { useStreaks } from "@/hooks/use-streaks"
import { useMissions } from "@/hooks/use-missions"
import { calculateGardenXP, nivelDelArbol } from "@/lib/garden-xp"
import { RachaChip } from "@/components/racha/RachaSheet"
import { tr, localeFecha } from "@/lib/i18n"
import type { IncomeFrequency } from "@/lib/types"
import { IconoEmoji } from "@/components/iconos/IconoKiri"

type Fmt = (n: number) => string
const ease = [0.22, 1, 0.36, 1] as const

// ─── Periodo actual (mismo cálculo que tenía la tarjeta del Inicio) ────────────

export function periodoActual(frequency: string, diasCobro: string) {
  const now = new Date()
  const y = now.getFullYear(), m = now.getMonth()
  const days = diasCobro.split(",").map(d => parseInt(d.trim())).filter(d => !isNaN(d)).sort((a, b) => a - b)
  // Va del último día de pago (hoy incluido) al día antes del siguiente, con
  // fechas reales. Un día de pago que no existe en el mes (30 en febrero) cae en el último.
  const quincenal = frequency === "quincenal" && days.length >= 2
  const diasUsados = quincenal ? days.slice(0, 2) : [days[0] || 1]
  const fechaReal = (mes: number, d: number) => new Date(y, mes, Math.min(d, new Date(y, mes + 1, 0).getDate()))
  const fechas = [-1, 0, 1].flatMap(k => diasUsados.map((d, i) => ({ fecha: fechaReal(m + k, d), i })))
    .sort((a, b) => a.fecha.getTime() - b.fecha.getTime())
  const hoy = new Date(y, m, now.getDate())
  const inicio = [...fechas].reverse().find(f => f.fecha <= hoy) ?? fechas[0]
  const cobro = (fechas.find(f => f.fecha > hoy) ?? fechas[fechas.length - 1]).fecha
  const fin = new Date(cobro.getFullYear(), cobro.getMonth(), cobro.getDate() - 1)
  const fmt = (d: Date) => d.toLocaleDateString(localeFecha(), { day: "numeric", month: "short" })
  const totalDias = Math.max(1, Math.round((cobro.getTime() - inicio.fecha.getTime()) / 86400000))
  const pasados = Math.round((hoy.getTime() - inicio.fecha.getTime()) / 86400000)
  return {
    etiqueta: quincenal
      ? tr("Quincena {0} ({1} – {2})", [inicio.i + 1, fmt(inicio.fecha), fmt(fin)])
      : tr("Periodo mensual ({0} – {1})", [fmt(inicio.fecha), fmt(fin)]),
    cobro: fmt(cobro),
    diasRestantes: Math.max(0, Math.ceil((cobro.getTime() - now.getTime()) / 86400000)),
    avance: Math.min(1, Math.max(0, (pasados + 0.5) / totalDias)),
  }
}

// ─── Esta semana puedes gastar ────────────────────────────────────────────────

export function SemanaHero({ obligaciones, saldo, frequency, diasCobro, formatAmount, listo = true }: {
  obligaciones: number; saldo: number; frequency: IncomeFrequency | string; diasCobro: string; formatAmount: Fmt
  /** Ya cargaron las obligaciones (antes llegan en 0 y el plan saldría inflado) */
  listo?: boolean
}) {
  const reducir = useReducedMotion()
  const [plan, setPlan] = useState<PlanSemanal | null>(null)
  const [cargado, setCargado] = useState(false)
  const periodo = periodoActual(frequency, diasCobro)
  // Versión limitada: sin plan semanal (y sin pedirlo, que abriría el aviso de límite)
  const { plan: miPlan, limitado } = usePlan()
  const puedePedir = listo && !!miPlan && !limitado

  const cargar = useCallback(async () => {
    if (!puedePedir) return
    const { data } = await planSemanalApi.get(obligaciones)
    setCargado(true)
    if (data) setPlan(data)
  }, [obligaciones, puedePedir])

  useEffect(() => { const t = setTimeout(cargar, 250); return () => clearTimeout(t) }, [cargar, saldo])
  useEffect(() => {
    const refrescar = () => { cargar() }
    window.addEventListener("kiri:wallet-updated", refrescar)
    return () => window.removeEventListener("kiri:wallet-updated", refrescar)
  }, [cargar])

  const semana = plan?.semanas.find(s => s.estado === "actual") ?? null
  const sinPlan = cargado && (!plan || plan.saldo <= 0 || !semana || semana.meta <= 0)
  const queda = semana ? semana.meta - semana.gastado : 0
  const pasado = queda < 0
  const pct = semana && semana.meta > 0 ? Math.max(0, Math.min(1, queda / semana.meta)) : 0
  const r = 34, c = 2 * Math.PI * r

  return (
    <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }}
      className="relative overflow-hidden rounded-3xl p-5 text-white shadow-lg shadow-kiri-forest/20"
      style={{ background: "linear-gradient(150deg,#2d6a4f 0%,#1b4332 60%,#14342a 100%)" }}>
      {/* Brillos de fondo */}
      <motion.div aria-hidden className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-kiri-spring/25 blur-3xl"
        animate={reducir ? undefined : { scale: [1, 1.15, 1], opacity: [0.6, 0.9, 0.6] }} transition={{ duration: 6, repeat: Infinity }} />
      <motion.div aria-hidden className="absolute -left-10 bottom-0 h-32 w-32 rounded-full bg-amber-300/10 blur-2xl"
        animate={reducir ? undefined : { x: [0, 20, 0] }} transition={{ duration: 8, repeat: Infinity }} />

      {/* Periodo */}
      <div className="relative flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-8 w-8 shrink-0 rounded-xl bg-white/15 flex items-center justify-center"><CalendarDays className="h-4 w-4" /></span>
          <div className="min-w-0">
            <p className="text-xs font-bold leading-tight">{periodo.etiqueta}</p>
            <p className="text-[10px] text-white/65">{tr("Próximo cobro: {0}", [periodo.cobro])}</p>
          </div>
        </div>
        <div className="text-right shrink-0">
          <p className="text-xl font-black leading-none">{periodo.diasRestantes}</p>
          <p className="text-[9px] text-white/65">{tr("días restantes")}</p>
        </div>
      </div>
      {/* Línea del periodo: dónde vas hasta el cobro */}
      <div className="relative mt-3 mr-2.5 h-2 rounded-full bg-white/10">
        <motion.div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-kiri-mint/60 to-kiri-spring"
          initial={{ width: 0 }} animate={{ width: `${periodo.avance * 100}%` }} transition={{ duration: 1.1, ease, delay: 0.15 }} />
        <motion.span className="absolute top-1/2 h-4 w-4 rounded-full bg-white shadow-[0_0_0_4px_rgba(255,255,255,0.18)]"
          style={{ y: "-50%", x: "-50%" }}
          initial={{ left: "0%" }} animate={{ left: `${periodo.avance * 100}%` }} transition={{ duration: 1.1, ease, delay: 0.15 }} />
        <span className="absolute right-0 top-1/2 h-5 w-5 rounded-full bg-amber-300 text-kiri-forest flex items-center justify-center shadow" style={{ transform: "translate(50%,-50%)" }}>
          <Flag className="h-3 w-3" />
        </span>
      </div>

      {/* Semana */}
      <div className="relative mt-5 flex items-center gap-4">
        <div className="flex-1 min-w-0">
          {limitado ? (
            <>
              <p className="flex items-center gap-1.5 text-sm font-black"><Lock className="h-3.5 w-3.5 text-kiri-mint" />{tr("Tu plan de cada semana está en pausa")}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-white/70">{tr("Con un plan, Kiri te dice cuánto puedes gastar cada semana hasta tu próximo cobro.")}</p>
              <Link href="/mi-plan?origen=limitada_inicio#planes" className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-black text-kiri-forest">
                <Sprout className="h-3.5 w-3.5" />{tr("Ver planes")}
              </Link>
            </>
          ) : !cargado ? (
            <div className="space-y-2"><div className="h-3 w-32 rounded bg-white/15 animate-pulse" /><div className="h-8 w-40 rounded bg-white/15 animate-pulse" /></div>
          ) : sinPlan ? (
            <>
              <p className="text-sm font-black">{plan && plan.saldo > 0 ? tr("Esta semana no queda plata libre") : tr("Arma tu semana")}</p>
              <p className="text-[11px] text-white/70 mt-0.5">
                {plan && plan.saldo > 0 ? tr("Cubre primero tus obligaciones y Kiri te dice cuánto gastar.") : tr("Registra tu ingreso y Kiri te dice cuánto puedes gastar cada semana.")}
              </p>
              <Link href="/gestion" className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white text-kiri-forest px-3.5 py-2 text-xs font-black">
                <Wallet className="h-3.5 w-3.5" />{tr("Ir a la Billetera")}
              </Link>
            </>
          ) : semana && plan && (
            <>
              <p className="text-[11px] font-bold uppercase tracking-wider text-kiri-mint">
                {pasado ? tr("Esta semana te pasaste por") : tr("Esta semana puedes gastar")}
              </p>
              <motion.p key={queda} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
                className={cn("text-3xl font-black leading-tight", pasado && "text-orange-200")}>
                {formatAmount(Math.abs(queda))}
              </motion.p>
              <p className="text-[10px] text-white/60">{tr("Semana {0} · de {1} · gastado {2}", [semana.indice, formatAmount(semana.meta), formatAmount(semana.gastado)])}</p>
              {!pasado && plan.hoyPuedes > 0 && (
                <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold text-kiri-mint">
                  <ShoppingBag className="h-3 w-3" />
                  {plan.diasQuedanSemana > 1
                    ? tr("Hoy puedes gastar {0} · quedan {1} días", [formatAmount(plan.hoyPuedes), plan.diasQuedanSemana])
                    : tr("Último día: puedes gastar {0}", [formatAmount(plan.hoyPuedes)])}
                </p>
              )}
            </>
          )}
        </div>
        {cargado && !sinPlan && !limitado && (
          <Link href="/gestion" aria-label={tr("Ver tu plan de la semana")} className="relative h-24 w-24 shrink-0">
            <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
              <circle cx="40" cy="40" r={r} fill="none" strokeWidth="8" className="stroke-white/10" />
              <motion.circle cx="40" cy="40" r={r} fill="none" strokeWidth="8" strokeLinecap="round"
                className={pasado ? "stroke-orange-300" : pct < 0.25 ? "stroke-amber-300" : "stroke-kiri-spring"}
                strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c - pct * c }} transition={{ duration: 1.2, ease, delay: 0.3 }} />
            </svg>
            <span className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-black leading-none">{Math.round(pct * 100)}%</span>
              <span className="text-[8px] text-white/60">{tr("te queda")}</span>
            </span>
          </Link>
        )}
      </div>
    </motion.section>
  )
}

// ─── Tu árbol ─────────────────────────────────────────────────────────────────

export function ArbolMini({ incomeFrequency }: { incomeFrequency: IncomeFrequency }) {
  const router = useRouter()
  const reducir = useReducedMotion()
  const { streakActual, badgesDesbloqueados, xpFromMissions, xpFromWatering, xpFromJardin, xpFromRacha, loading } = useStreaks(incomeFrequency)
  const xp = calculateGardenXP(xpFromRacha, badgesDesbloqueados.length, xpFromMissions, xpFromWatering, xpFromJardin)
  const nivel = nivelDelArbol(xp)

  return (
    <>
      <motion.div role="link" tabIndex={0} onClick={() => router.push("/jardin")} onKeyDown={e => { if (e.key === "Enter") router.push("/jardin") }}
        initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease, delay: 0.08 }}
        whileHover={{ y: -2 }} whileTap={{ scale: 0.99 }}
        className="relative overflow-hidden rounded-3xl bg-card shadow-sm cursor-pointer">
        <div className="relative h-36 bg-gradient-to-b from-sky-100 via-emerald-50 to-emerald-100 dark:from-sky-950/40 dark:via-emerald-950/30 dark:to-emerald-900/30 overflow-hidden">
          {/* sol y nubecitas */}
          <motion.span aria-hidden className="absolute right-5 top-4 h-8 w-8 rounded-full bg-amber-200 dark:bg-amber-300/30 blur-[1px]"
            animate={reducir ? undefined : { scale: [1, 1.08, 1] }} transition={{ duration: 4, repeat: Infinity }} />
          <motion.span aria-hidden className="absolute left-4 top-6 h-3 w-12 rounded-full bg-white/80 dark:bg-white/10"
            animate={reducir ? undefined : { x: [0, 18, 0] }} transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }} />
          <span aria-hidden className="absolute -bottom-6 left-1/2 h-12 w-56 -translate-x-1/2 rounded-[50%] bg-emerald-300/50 dark:bg-emerald-800/40" />
          {!loading && (
            <motion.img src={nivel.imagen} alt="" draggable={false}
              className="absolute bottom-1 left-1/2 h-[88%] w-auto select-none"
              style={{ x: "-50%", originY: 1 }}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={reducir ? { scale: 1, opacity: 1 } : { scale: 1, opacity: 1, rotate: [0, 1.5, 0, -1.5, 0] }}
              transition={{ scale: { type: "spring", stiffness: 180, damping: 14 }, opacity: { duration: 0.3 }, rotate: { duration: 5, repeat: Infinity, ease: "easeInOut" } }} />
          )}
          <span className="absolute left-3 top-3 rounded-full bg-white/85 dark:bg-black/40 px-2.5 py-1 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
            {tr("Nivel {0}", [nivel.nivel])}
          </span>
        </div>
        <div className="p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{tr("Tu árbol Kiri")}</p>
              <p className="text-sm font-black truncate">{tr(nivel.nombre)}</p>
            </div>
            <span onClick={e => e.stopPropagation()}>
              <RachaChip dias={streakActual} className="py-1.5" />
            </span>
          </div>
          <div>
            <div className="h-2 rounded-full bg-muted overflow-hidden">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-kiri-emerald"
                initial={{ width: 0 }} animate={{ width: `${nivel.progreso.pct}%` }} transition={{ duration: 1, ease, delay: 0.3 }} />
            </div>
            <p className="mt-1 text-[10px] text-muted-foreground">
              {nivel.siguiente ? tr("Te faltan {0} XP para el nivel {1}", [nivel.progreso.faltan.toLocaleString(localeFecha()), nivel.siguiente.nivel]) : tr("¡Llegaste al nivel máximo!")}
            </p>
          </div>
        </div>
      </motion.div>
    </>
  )
}

// ─── Misiones de hoy ──────────────────────────────────────────────────────────

export function MisionesMini() {
  const { daily, semanales, loading } = useMissions()
  const hechas = daily.filter(m => m.progress >= m.target).length
  const porReclamar = [...daily, ...semanales].filter(m => m.progress >= m.target && !m.claimed).length
  const pendiente = daily.find(m => m.progress < m.target)

  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease, delay: 0.14 }} whileHover={{ y: -2 }}>
      <Link href="/misiones" className="block h-full rounded-3xl bg-card shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-black flex items-center gap-1.5"><Target className="h-4 w-4 text-amber-500" />{tr("Misiones de hoy")}</p>
          {porReclamar > 0 ? (
            <motion.span animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 1.2, repeat: Infinity }}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-500 text-white px-2 py-0.5 text-[10px] font-black">
              <Gift className="h-3 w-3" />{porReclamar === 1 ? tr("1 cofre") : tr("{0} cofres", [porReclamar])}
            </motion.span>
          ) : (
            <span className="text-[11px] font-bold text-muted-foreground">{tr("{0} de {1}", [hechas, daily.length])}</span>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-4 gap-2">{[0, 1, 2, 3].map(i => <div key={i} className="aspect-square rounded-2xl bg-muted/50 animate-pulse" />)}</div>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {daily.map((m, i) => {
              const lista = m.progress >= m.target
              return (
                <motion.div key={m.key} title={m.title}
                  initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.2 + i * 0.07, type: "spring", stiffness: 300, damping: 16 }}
                  className={cn("relative aspect-square rounded-2xl flex items-center justify-center text-2xl",
                    m.claimed ? "bg-emerald-500/15" : lista ? "bg-amber-400/20 ring-2 ring-amber-400" : "bg-muted/60")}>
                  <IconoEmoji e={m.icon} className={cn("h-6 w-6", !lista && "opacity-70")} />
                  {(m.claimed || lista) && (
                    <span className={cn("absolute -right-1 -top-1 h-4 w-4 rounded-full flex items-center justify-center text-white", m.claimed ? "bg-emerald-500" : "bg-amber-500")}>
                      {m.claimed ? <Check className="h-2.5 w-2.5" /> : <Gift className="h-2.5 w-2.5" />}
                    </span>
                  )}
                </motion.div>
              )
            })}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 rounded-2xl bg-muted/40 px-3 py-2">
          <p className="text-[11px] min-w-0 truncate">
            {porReclamar > 0 ? <><Sparkles className="inline h-3 w-3 text-amber-500 mr-1" />{tr("Tienes premios por abrir")}</>
              : pendiente ? <><span className="text-muted-foreground">{tr("Sigue:")} </span><span className="font-bold">{pendiente.title}</span></>
              : tr("¡Hiciste todas las de hoy!")}
          </p>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </div>
      </Link>
    </motion.div>
  )
}
