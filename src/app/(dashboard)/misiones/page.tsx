"use client"

import { useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Check, Gift, ChevronLeft, ChevronRight, Sparkles, Sprout, CalendarDays, Sun, Loader2, Coins } from "lucide-react"
import Link from "next/link"
import { cn } from "@/lib/utils"
import { useAppContext } from "@/lib/app-context"
import { useStreaks } from "@/hooks/use-streaks"
import { useMissions } from "@/hooks/use-missions"
import { calculateGardenXP } from "@/lib/garden-xp"
import { RachaChip } from "@/components/racha/RachaSheet"
import type { Mission, RewardResult } from "@/lib/types"
import { tr } from "@/lib/i18n"
import { IconoEmoji } from "@/components/iconos/IconoKiri"
import { PremioKiri } from "@/components/iconos/PremioKiri"

/** Recompensa fija de las misiones de la semana (SEMANAL_CATALOG en el backend). */
const XP_SEMANAL: Record<string, number> = { racha_semanal: 60, regalar_cofre: 40, nueva_conexion: 40 }

export default function MisionesPage() {
  const { incomeFrequency } = useAppContext()
  const { streakActual, badgesDesbloqueados, xpFromMissions, xpFromWatering, xpFromJardin, xpFromRacha, loading: streakLoading, refetch: refetchStreaks } = useStreaks(incomeFrequency)
  const { daily, semanales, onboarding, loading: missionsLoading, claim } = useMissions()
  const [claiming, setClaiming] = useState<string | null>(null)
  const [reward, setReward] = useState<{ missionKey: string; result: RewardResult } | null>(null)

  const loading = streakLoading || missionsLoading
  const currentXP = calculateGardenXP(xpFromRacha, badgesDesbloqueados.length, xpFromMissions, xpFromWatering, xpFromJardin)
  const pasosHechos = onboarding.filter(m => m.claimed).length
  const pasosPendientes = onboarding.filter(m => !m.claimed)
  const hechasHoy = daily.filter(m => m.progress >= m.target).length

  const handleClaim = async (missionKey: string) => {
    setClaiming(missionKey)
    const result = await claim(missionKey)
    setClaiming(null)
    if (result) {
      setReward({ missionKey, result })
      refetchStreaks()
    }
  }

  return (
    <div className="space-y-5 pb-8">
      {/* ═══ HEADER ═══ */}
      <header className="space-y-3">
        <Link href="/jardin" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-3.5 w-3.5" />{tr("Volver al jardín")}
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-black text-foreground">{tr("Misiones")}</h1>
            <p className="text-muted-foreground text-xs">{tr("Cumple, gana monedas y haz crecer tu árbol.")}</p>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            <RachaChip dias={streakActual} />
            <div className="flex items-center justify-between sm:justify-start gap-2 bg-card border border-border rounded-2xl px-3 py-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <div className="text-right">
                <p className="text-[8px] text-muted-foreground">{tr("XP total")}</p>
                <motion.p key={currentXP} initial={{ scale: 1.3 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 12 }}
                  className="text-sm font-black text-amber-600 dark:text-amber-400">{currentXP}</motion.p>
              </div>
            </div>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map(i => <div key={i} className="h-28 rounded-3xl bg-muted/40 animate-pulse" />)}
        </div>
      ) : (
        <>
          {/* ═══ PRIMEROS PASOS ═══ */}
          {pasosPendientes.length > 0 && (
            <Seccion delay={0}>
              <div className="rounded-3xl p-5 text-white relative overflow-hidden" style={{ background: "linear-gradient(160deg,#2d6a4f,#1b4332)" }}>
                <div className="flex items-center gap-4">
                  <Anillo hechas={pasosHechos} total={onboarding.length} />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 flex items-center gap-1"><Sprout className="h-3.5 w-3.5" />{tr("Primeros pasos")}</p>
                    <p className="text-lg font-black leading-tight">{tr("Arranca con todo")}</p>
                    <p className="text-xs text-white/70">{tr("Cada paso te da +25 XP y monedas. Se hacen una sola vez.")}</p>
                  </div>
                </div>
                <div className="mt-4 space-y-2">
                  {pasosPendientes.map((m, i) => (
                    <FilaMision key={m.key} m={m} i={i} oscuro claiming={claiming} onClaim={handleClaim} />
                  ))}
                </div>
              </div>
            </Seccion>
          )}

          {/* ═══ MISIONES DE HOY ═══ */}
          <Seccion delay={0.05}>
            <div className="rounded-3xl bg-card shadow-sm p-5">
              <div className="flex items-center justify-between gap-2 mb-1">
                <p className="text-base font-black flex items-center gap-2"><Sun className="h-4 w-4 text-amber-500" />{tr("Misiones de hoy")}</p>
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{tr("{0} de {1}", [hechasHoy, daily.length])}</span>
              </div>
              <p className="text-[11px] text-muted-foreground mb-3">{tr("Cambian cada día a medianoche. Reclámalas todas y gana monedas extra.")}</p>
              <div className="flex gap-1 mb-4">
                {daily.map((m, i) => (
                  <motion.span key={m.key} className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                    <motion.span className="block h-full bg-emerald-500" initial={{ width: 0 }}
                      animate={{ width: m.progress >= m.target ? "100%" : `${(m.progress / m.target) * 100}%` }} transition={{ delay: 0.2 + i * 0.1, duration: 0.6 }} />
                  </motion.span>
                ))}
              </div>
              <div className="space-y-2">
                {daily.map((m, i) => <FilaMision key={m.key} m={m} i={i} claiming={claiming} onClaim={handleClaim} />)}
              </div>
            </div>
          </Seccion>

          {/* ═══ MISIONES DE LA SEMANA ═══ */}
          {semanales.length > 0 && (
            <Seccion delay={0.1}>
              <div className="rounded-3xl border border-amber-500/30 bg-amber-500/5 p-5">
                <p className="text-base font-black flex items-center gap-2"><CalendarDays className="h-4 w-4 text-amber-500" />{tr("Misiones de la semana")}</p>
                <p className="text-[11px] text-muted-foreground mb-3">{tr("Recompensa mayor y fija. Se renuevan el lunes.")}</p>
                <div className="space-y-2">
                  {semanales.map((m, i) => (
                    <FilaMision key={m.key} m={m} i={i} tono="ambar" xp={XP_SEMANAL[m.key]} unidad={m.key === "racha_semanal" ? tr("días") : undefined}
                      claiming={claiming} onClaim={handleClaim} />
                  ))}
                </div>
              </div>
            </Seccion>
          )}
        </>
      )}

      {/* ═══ COFRE SORPRESA ═══ */}
      <Dialog open={!!reward} onOpenChange={(open) => { if (!open) setReward(null) }}>
        <DialogContent className="text-center">
          <DialogTitle className="sr-only">{tr("Recompensa reclamada")}</DialogTitle>
          {reward && (
            <>
              <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", damping: 10, stiffness: 200 }}
                className="mb-3 flex justify-center"><PremioKiri icono={reward.result.icon} className="h-24 w-24 drop-shadow-lg" /></motion.div>
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                <p className="text-lg font-black">{reward.result.label}</p>
                {!!reward.result.monedas && (
                  <motion.p initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.35, type: "spring", stiffness: 320, damping: 14 }}
                    className="mx-auto my-2 flex w-fit items-center gap-1.5 rounded-full bg-amber-400/20 px-3.5 py-1.5 text-base font-black text-amber-700 dark:text-amber-300">
                    <Coins className="h-5 w-5" />{tr("+{0} monedas", [reward.result.monedas])}
                  </motion.p>
                )}
                <p className="text-xs text-muted-foreground mb-5">{reward.result.bonoDia ? tr("¡Hiciste todas las de hoy! Van +{0} de extra.", [reward.result.bonoDia]) : tr("¡Misión completada!")}</p>
                <button onClick={() => setReward(null)} className="w-full h-11 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl">{tr("Genial")}</button>
              </motion.div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Seccion({ children, delay }: { children: React.ReactNode; delay: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.section>
  )
}

/** Anillo de progreso de los primeros pasos. */
function Anillo({ hechas, total }: { hechas: number; total: number }) {
  const r = 26, c = 2 * Math.PI * r
  return (
    <div className="relative h-16 w-16 shrink-0">
      <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-white/15" />
        <motion.circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" strokeLinecap="round" className="stroke-emerald-300"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c - (hechas / Math.max(1, total)) * c }}
          transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-black">{hechas}/{total}</span>
    </div>
  )
}

/** Una misión: ícono, progreso y, según cómo vaya, "Ir", "Reclamar" o hecha. */
function FilaMision({ m, i, oscuro, tono = "verde", xp, unidad, claiming, onClaim }: {
  m: Mission; i: number; oscuro?: boolean; tono?: "verde" | "ambar"; xp?: number; unidad?: string
  claiming: string | null; onClaim: (k: string) => void
}) {
  const lista = m.progress >= m.target
  const ambar = tono === "ambar"
  return (
    <motion.div layout initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 + i * 0.06 }}
      className={cn("flex items-center gap-2.5 rounded-2xl p-2.5 sm:p-3 transition-colors",
        oscuro ? "bg-white/10" : m.claimed ? "bg-muted/30" : lista ? (ambar ? "bg-amber-500/15" : "bg-emerald-500/10") : "bg-muted/50")}>
      <div className={cn("relative h-10 w-10 sm:h-11 sm:w-11 shrink-0 rounded-2xl flex items-center justify-center text-xl",
        oscuro ? "bg-white/15" : "bg-background shadow-sm", m.claimed && "opacity-60")}>
        {m.claimed ? <Check className={cn("h-5 w-5", oscuro ? "text-emerald-300" : "text-emerald-500")} /> : <IconoEmoji e={m.icon} className={cn("h-5 w-5", oscuro && "text-white")} sinColor={oscuro} />}
      </div>
      <div className="flex-1 min-w-0">
        <p className={cn("text-sm font-bold leading-tight", m.claimed && "line-through opacity-60")}>{m.title}</p>
        <p className={cn("text-[11px] leading-snug", oscuro ? "text-white/65" : "text-muted-foreground")}>{m.desc}</p>
        {!!m.monedas && !m.claimed && (
          <p className={cn("mt-1 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold", oscuro ? "bg-amber-300/20 text-amber-200" : "bg-amber-400/20 text-amber-700 dark:text-amber-300")}>
            <Coins className="h-3 w-3" />+{m.monedas}{xp ? ` · +${xp} XP` : ""}
          </p>
        )}
        {m.target > 1 && !m.claimed && (
          <div className="mt-1.5 flex items-center gap-2">
            <div className={cn("h-1.5 flex-1 rounded-full overflow-hidden", oscuro ? "bg-white/15" : "bg-background")}>
              <motion.div className={cn("h-full rounded-full", ambar ? "bg-amber-500" : "bg-emerald-500")}
                initial={{ width: 0 }} animate={{ width: `${(m.progress / m.target) * 100}%` }} transition={{ duration: 0.8, delay: 0.2 }} />
            </div>
            <span className="text-[10px] font-bold text-muted-foreground">{m.progress}/{m.target}{unidad ? ` ${unidad}` : ""}</span>
          </div>
        )}
      </div>
      <div className="shrink-0">
        <AnimatePresence mode="wait" initial={false}>
          {m.claimed ? (
            <motion.span key="hecha" initial={{ scale: 0 }} animate={{ scale: 1 }} className={cn("text-[11px] font-bold", oscuro ? "text-white/60" : "text-muted-foreground")}>{tr("Hecha")}</motion.span>
          ) : lista ? (
            <motion.button key="reclamar" initial={{ scale: 0.8 }} animate={{ scale: [1, 1.06, 1] }} transition={{ duration: 1.2, repeat: Infinity }}
              onClick={() => onClaim(m.key)} disabled={claiming === m.key}
              className={cn("h-8 px-2.5 rounded-xl text-white text-[11px] font-bold flex items-center gap-1 shadow-md",
                ambar ? "bg-amber-500 shadow-amber-500/30" : "bg-emerald-500 shadow-emerald-500/30")}>
              {claiming === m.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Gift className="h-3.5 w-3.5" />}{tr("Reclamar")}
            </motion.button>
          ) : m.href ? (
            <Link href={m.href} className={cn("h-8 px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-0.5 whitespace-nowrap",
              oscuro ? "bg-white text-kiri-forest" : "bg-background border border-border hover:border-emerald-500")}>
              {tr("Ir")}<ChevronRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <span className="text-[11px] text-muted-foreground">{m.progress}/{m.target}</span>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}
