"use client"

/**
 * Todo lo de la racha en un solo lugar: se abre al tocar la racha (arriba en
 * el Jardín, Misiones o el inicio). Racha actual y mejor, los últimos 7 días,
 * la próxima insignia y todas las insignias de racha (las que ya tienes y las
 * que faltan) y los capullos del árbol que la salvan si un día no entras.
 */

import { useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Check, Flame, Lock, Sparkles, Trophy, X } from "lucide-react"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { BADGES } from "@/hooks/use-streaks"
import type { EstadoCapullos } from "@/lib/api-client"
import { CapulloIcono } from "./CapulloIcono"
import { tr, localeFecha } from "@/lib/i18n"

/** XP que suma cada día de racha al árbol (XP_POR_DIA_RACHA en el backend). */
const XP_POR_DIA = 40

const INSIGNIAS_RACHA = BADGES.filter(b => b.minStreak > 0).sort((a, b) => a.minStreak - b.minStreak)

function claveDia(d: Date): string {
  const dos = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}

// ─── Botón de la racha (abre la hoja) ─────────────────────────────────────────

export function RachaChip({ dias, onClick, className }: { dias: number; onClick: () => void; className?: string }) {
  const reducir = useReducedMotion()
  return (
    <motion.button type="button" onClick={onClick} whileTap={{ scale: 0.95 }} whileHover={{ y: -1 }}
      aria-label={tr("Ver tu racha")}
      className={cn("flex items-center justify-between sm:justify-start gap-2 bg-card border border-border rounded-2xl px-3 py-2 text-left hover:border-orange-400/60 transition-colors", className)}>
      <motion.span className="relative flex shrink-0"
        animate={dias > 0 && !reducir ? { scale: [1, 1.15, 1], rotate: [0, -6, 4, 0] } : undefined}
        transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}>
        <Flame className={cn("h-4 w-4", dias > 0 ? "text-orange-500 fill-orange-400/40" : "text-muted-foreground")} />
      </motion.span>
      <div className="text-right min-w-0">
        <p className="text-[8px] text-muted-foreground whitespace-nowrap">{tr("Racha actual")}</p>
        <p className="text-sm font-black text-orange-600 dark:text-orange-400 whitespace-nowrap">{dias === 1 ? tr("1 día") : tr("{0} días", [dias])}</p>
      </div>
    </motion.button>
  )
}

// ─── Hoja de la racha ─────────────────────────────────────────────────────────

export function RachaSheet({ open, onOpenChange, dias, mejor, ultimoCheck, desbloqueadas, capullos }: {
  open: boolean; onOpenChange: (v: boolean) => void
  dias: number; mejor: number; ultimoCheck: string | null; desbloqueadas: string[]
  capullos?: EstadoCapullos
}) {
  const reducir = useReducedMotion()
  const [abierta, setAbierta] = useState<string | null>(null)
  const hoy = new Date()
  const hoyClave = claveDia(hoy)
  const ultimo = ultimoCheck ? ultimoCheck.slice(0, 10) : null
  const hoyCuenta = ultimo === hoyClave

  // Últimos 7 días: encendidos los que caen dentro de la racha
  const finRacha = ultimo ? new Date(`${ultimo}T12:00:00`) : null
  const semana = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - (6 - i), 12)
    const atras = finRacha ? Math.round((finRacha.getTime() - d.getTime()) / 86400000) : -1
    return { d, encendido: dias > 0 && atras >= 0 && atras < dias, esHoy: i === 6 }
  })

  const siguiente = INSIGNIAS_RACHA.find(b => !desbloqueadas.includes(b.id) && b.minStreak > dias) ?? INSIGNIAS_RACHA.find(b => b.minStreak > dias)
  const pct = siguiente ? Math.min(100, (dias / siguiente.minStreak) * 100) : 100
  const ganadas = INSIGNIAS_RACHA.filter(b => desbloqueadas.includes(b.id) || dias >= b.minStreak).length

  return (
    <Dialog open={open} onOpenChange={v => { onOpenChange(v); if (!v) setAbierta(null) }}>
      <DialogContent className="sm:max-w-md p-0 lg:p-0 gap-0 overflow-hidden max-h-[90vh] overflow-y-auto [&>button:last-child]:hidden">
        {/* Encabezado con la llama */}
        <div className="relative overflow-hidden px-6 pt-6 pb-5 text-white" style={{ background: "linear-gradient(160deg,#9a3412,#431407)" }}>
          <button onClick={() => onOpenChange(false)} aria-label={tr("Cerrar")}
            className="absolute right-3 top-3 z-10 h-8 w-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20">
            <X className="h-4 w-4" />
          </button>
          {[0, 1, 2, 3, 4, 5].map(i => (
            <motion.span key={i} aria-hidden className="absolute bottom-0 h-1.5 w-1.5 rounded-full bg-amber-300"
              style={{ left: `${10 + i * 15}%` }}
              animate={reducir ? undefined : { y: [0, -120], opacity: [0, 0.9, 0] }}
              transition={{ duration: 2.4 + (i % 3) * 0.5, repeat: Infinity, delay: i * 0.4, ease: "easeOut" }} />
          ))}
          <div className="relative flex items-center gap-4">
            <motion.div className="relative h-20 w-20 shrink-0 rounded-3xl bg-white/10 flex items-center justify-center"
              initial={{ scale: 0.5, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 12 }}>
              <motion.div className="absolute inset-2 rounded-full blur-xl bg-orange-400/60"
                animate={reducir ? undefined : { scale: [1, 1.25, 1], opacity: [0.6, 1, 0.6] }} transition={{ duration: 1.8, repeat: Infinity }} />
              <motion.span className="relative" animate={reducir || dias === 0 ? undefined : { scale: [1, 1.12, 1], rotate: [0, -5, 4, 0] }} transition={{ duration: 1.4, repeat: Infinity }}>
                <Flame className={cn("h-11 w-11", dias > 0 ? "text-amber-300 fill-orange-400" : "text-white/50")} />
              </motion.span>
            </motion.div>
            <div className="min-w-0">
              <DialogTitle className="text-4xl font-black leading-none text-white">
                <motion.span key={dias} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="inline-block">{dias}</motion.span>
                <span className="ml-2 text-lg font-bold text-white/80">{dias === 1 ? tr("día") : tr("días")}</span>
              </DialogTitle>
              <DialogDescription className="mt-1 text-sm text-white/75">
                {dias === 0 ? tr("Entra hoy y arranca una racha nueva") : hoyCuenta ? tr("Hoy ya cuenta. ¡Vuelve mañana!") : tr("Entra hoy para no perderla")}
              </DialogDescription>
              <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold">
                <Trophy className="h-3 w-3 text-amber-300" />{tr("Tu mejor racha: {0}", [mejor === 1 ? tr("1 día") : tr("{0} días", [mejor])])}
              </p>
            </div>
          </div>

          {/* Últimos 7 días */}
          <div className="relative mt-5 grid grid-cols-7 gap-1.5">
            {semana.map(({ d, encendido, esHoy }, i) => (
              <div key={i} className="flex flex-col items-center gap-1">
                <span className={cn("text-[10px] font-bold uppercase", esHoy ? "text-amber-200" : "text-white/55")}>
                  {d.toLocaleDateString(localeFecha(), { weekday: "narrow" })}
                </span>
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.1 + i * 0.05, type: "spring", stiffness: 400, damping: 15 }}
                  className={cn("h-9 w-9 rounded-full flex items-center justify-center",
                    encendido ? "bg-gradient-to-b from-amber-300 to-orange-500 shadow-[0_0_12px_rgba(251,146,60,0.6)]" : "bg-white/10",
                    esHoy && !encendido && "ring-2 ring-dashed ring-amber-200/70")}>
                  {encendido ? <Flame className="h-4 w-4 text-white fill-white/40" /> : <span className="text-[11px] text-white/60">{d.getDate()}</span>}
                </motion.span>
              </div>
            ))}
          </div>
        </div>

        <div className="px-5 py-5 space-y-5">
          {capullos && <SeccionCapullos c={capullos} cerrar={() => onOpenChange(false)} />}

          {/* Próxima insignia */}
          {siguiente && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
              className="rounded-2xl bg-orange-500/10 p-4">
              <div className="flex items-center gap-3">
                <span className="h-12 w-12 shrink-0 rounded-2xl bg-background/70 flex items-center justify-center text-2xl grayscale-[40%]">{siguiente.icono}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-orange-700 dark:text-orange-300">{tr("Próxima insignia")}</p>
                  <p className="text-sm font-black truncate">{siguiente.nombre}</p>
                  <p className="text-xs text-muted-foreground">
                    {siguiente.minStreak - dias === 1 ? tr("Te falta 1 día") : tr("Te faltan {0} días", [siguiente.minStreak - dias])}
                  </p>
                </div>
              </div>
              <div className="mt-3 h-2.5 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden">
                <motion.div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                  initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1, delay: 0.3, ease: [0.22, 1, 0.36, 1] }} />
              </div>
            </motion.div>
          )}

          {/* Todas las insignias de racha */}
          <div>
            <div className="flex items-baseline justify-between mb-2.5">
              <p className="text-sm font-bold">{tr("Insignias de racha")}</p>
              <p className="text-xs font-bold text-orange-600 dark:text-orange-400">{tr("{0} de {1}", [ganadas, INSIGNIAS_RACHA.length])}</p>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {INSIGNIAS_RACHA.map((b, i) => {
                const tiene = desbloqueadas.includes(b.id) || dias >= b.minStreak
                return (
                  <motion.button key={b.id} type="button" onClick={() => setAbierta(abierta === b.id ? null : b.id)}
                    initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.15 + i * 0.03, type: "spring", stiffness: 320, damping: 18 }}
                    whileTap={{ scale: 0.92 }}
                    className={cn("relative flex flex-col items-center gap-1 rounded-2xl p-2 pt-2.5 transition-colors",
                      abierta === b.id ? "ring-2 ring-orange-400" : "",
                      tiene ? "bg-gradient-to-b from-amber-100 to-orange-100 dark:from-amber-500/20 dark:to-orange-500/10" : "bg-muted/50")}>
                    <span className={cn("text-2xl leading-none", !tiene && "grayscale opacity-40")}>{b.icono}</span>
                    <span className={cn("text-[10px] font-black", tiene ? "text-orange-700 dark:text-orange-300" : "text-muted-foreground")}>{tr("{0} d", [b.minStreak])}</span>
                    <span className={cn("absolute -top-1 -right-1 h-4 w-4 rounded-full flex items-center justify-center",
                      tiene ? "bg-emerald-500 text-white" : "bg-muted text-muted-foreground")}>
                      {tiene ? <Check className="h-2.5 w-2.5" /> : <Lock className="h-2.5 w-2.5" />}
                    </span>
                  </motion.button>
                )
              })}
            </div>
            <AnimatePresence initial={false}>
              {abierta && (() => {
                const b = INSIGNIAS_RACHA.find(x => x.id === abierta)!
                const tiene = desbloqueadas.includes(b.id) || dias >= b.minStreak
                return (
                  <motion.div key={abierta} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                    <div className="mt-2.5 flex items-center gap-3 rounded-2xl bg-muted/50 p-3">
                      <span className="text-3xl">{b.icono}</span>
                      <div className="min-w-0">
                        <p className="text-sm font-black">{b.nombre}</p>
                        <p className="text-xs text-muted-foreground">{b.getDescripcion("mensual")}</p>
                        <p className={cn("text-[11px] font-bold mt-0.5", tiene ? "text-emerald-600 dark:text-emerald-400" : "text-orange-600 dark:text-orange-400")}>
                          {tiene ? tr("¡Ya es tuya! +50 XP para tu árbol") : tr("Se gana con {0} días seguidos", [b.minStreak])}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )
              })()}
            </AnimatePresence>
          </div>

          {/* Cómo funciona */}
          <div className="rounded-2xl border border-border p-4 space-y-2">
            <p className="text-sm font-bold flex items-center gap-1.5"><Sparkles className="h-4 w-4 text-amber-500" />{tr("Cómo funciona")}</p>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              <li className="flex gap-2"><Flame className="h-3.5 w-3.5 mt-0.5 shrink-0 text-orange-500" />{tr("Cada día que entras a Kiri suma un día a tu racha y +{0} XP a tu árbol.", [XP_POR_DIA])}</li>
              <li className="flex gap-2"><Trophy className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-500" />{tr("Cada insignia de racha le da +50 XP a tu árbol.")}</li>
              <li className="flex gap-2"><Check className="h-3.5 w-3.5 mt-0.5 shrink-0 text-emerald-500" />{tr("Si un día no entras y no te quedan capullos, la racha vuelve a empezar, pero el XP y las insignias que ganaste se quedan.")}</li>
            </ul>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ─── Capullos del árbol ───────────────────────────────────────────────────────

function SeccionCapullos({ c, cerrar }: { c: EstadoCapullos; cerrar: () => void }) {
  const reducir = useReducedMotion()
  const usadosSemana = Math.max(0, c.porSemana - c.semana)
  // Fichas: los de esta semana (disponibles y ya abiertos) y los ganados invitando amigos
  const fichas = [
    ...Array.from({ length: c.semana }, () => "semana" as const),
    ...Array.from({ length: Math.min(c.ganados, 6) }, () => "ganado" as const),
    ...Array.from({ length: usadosSemana }, () => "abierto" as const),
  ]
  const hace = c.ultimoUso ? Math.round((Date.now() - new Date(`${c.ultimoUso}T12:00:00`).getTime()) / 86400000) : null
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
      className="rounded-2xl bg-gradient-to-br from-emerald-500/10 to-teal-500/5 border border-emerald-500/20 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">{tr("Capullos de tu árbol")}</p>
          <p className="text-sm font-black mt-0.5">
            {c.total === 0 ? tr("No tienes capullos") : c.total === 1 ? tr("1 capullo cuida tu racha") : tr("{0} capullos cuidan tu racha", [c.total])}
          </p>
        </div>
        <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">{c.total}</span>
      </div>

      {fichas.length > 0 && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          {fichas.map((f, i) => (
            <motion.span key={i} title={f === "semana" ? tr("De tu plan esta semana") : f === "ganado" ? tr("Ganado invitando amigos") : tr("Ya se abrió esta semana")}
              initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 + i * 0.06, type: "spring", stiffness: 300, damping: 14 }}
              className="origin-top">
              <motion.span className="block origin-top" animate={reducir || f === "abierto" ? undefined : { rotate: [-5, 5, -5] }} transition={{ duration: 2.6 + (i % 3) * 0.4, repeat: Infinity, ease: "easeInOut" }}>
                <CapulloIcono lleno={f !== "abierto"} className={cn("h-9 w-7",
                  f === "semana" ? "text-emerald-600 dark:text-emerald-400" : f === "ganado" ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground/40")} />
              </motion.span>
            </motion.span>
          ))}
        </div>
      )}

      <p className="mt-3 text-xs text-muted-foreground">{tr("Cuelgan de las ramas de tu árbol. Si un día no entras, un capullo se abre, sale una mariposa y tu racha sigue.")}</p>
      <ul className="mt-2 space-y-1 text-xs">
        {c.porSemana > 0 && (
          <li className="flex gap-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
            {c.porSemana === 1 ? tr("Tu plan te da 1 capullo cada semana (vuelve el lunes).") : tr("Tu plan te da {0} capullos cada semana (vuelven el lunes).", [c.porSemana])}</li>
        )}
        {c.ganados > 0 && (
          <li className="flex gap-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-500" />
            {c.ganados === 1 ? tr("1 ganado invitando amigos (se guarda hasta que lo uses).") : tr("{0} ganados invitando amigos (se guardan hasta que los uses).", [c.ganados])}</li>
        )}
        {hace !== null && hace <= 7 && (
          <li className="flex gap-2 font-bold text-emerald-700 dark:text-emerald-300"><Sparkles className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            {hace === 0 ? tr("Hoy un capullo salvó tu racha.") : hace === 1 ? tr("Ayer un capullo salvó tu racha.") : tr("Hace {0} días un capullo salvó tu racha.", [hace])}</li>
        )}
      </ul>
      {c.porSemana === 0 && (
        <p className="mt-3 text-xs">
          {tr("Con KIRI PLUS tienes 1 capullo cada semana y con KIRI PRO 2. También ganas uno por cada amigo que invites.")}{" "}
          <Link href="/mi-plan" onClick={cerrar} className="font-bold text-emerald-700 dark:text-emerald-300 underline underline-offset-2">{tr("Ver planes")}</Link>
        </p>
      )}
    </motion.div>
  )
}
