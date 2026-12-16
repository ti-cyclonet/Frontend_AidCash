"use client"

/**
 * La racha tiene su propia pantalla (/racha): se llega tocando la racha arriba
 * en el Jardín, Misiones o el inicio, y al cerrarla vuelve a donde estaba.
 * Racha actual y mejor, los últimos 7 días, los capullos que la salvan, la
 * próxima insignia, todas las insignias (al tocar una se ve en grande) y las
 * 3 que se muestran en la tarjeta de Social.
 */

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { createPortal } from "react-dom"
import { Check, Flame, IdCard, Lock, Plus, Sparkles, Trophy, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { BADGES, type BadgeDefinition } from "@/hooks/use-streaks"
import type { EstadoCapullos } from "@/lib/api-client"
import { InsigniaKiri } from "@/components/iconos/InsigniaKiri"
import { useToast } from "@/hooks/use-toast"
import { vibrar } from "@/lib/nativo"
import { CapulloIcono } from "./CapulloIcono"
import { tr, localeFecha } from "@/lib/i18n"

/** XP que suma cada día de racha al árbol (XP_POR_DIA_RACHA en el backend). */
const XP_POR_DIA = 40
const MAX_TARJETA = 3

const INSIGNIAS_RACHA = BADGES.filter(b => b.minStreak > 0).sort((a, b) => a.minStreak - b.minStreak)
const OTRAS_INSIGNIAS = BADGES.filter(b => b.minStreak === 0)

function claveDia(d: Date): string {
  const dos = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}

// ─── Botón de la racha (abre la pantalla de la racha) ─────────────────────────

export function RachaChip({ dias, className }: { dias: number; className?: string }) {
  const reducir = useReducedMotion()
  const router = useRouter()
  const ruta = usePathname()
  return (
    <motion.button type="button" onClick={() => router.push(`/racha?volver=${encodeURIComponent(ruta ?? "/jardin")}`)}
      whileTap={{ scale: 0.95 }} whileHover={{ y: -1 }}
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

// ─── Pantalla de la racha ─────────────────────────────────────────────────────

export function RachaPantalla({ dias, mejor, ultimoCheck, desbloqueadas, capullos, enTarjeta, fechas, onTarjeta, onCerrar }: {
  dias: number; mejor: number; ultimoCheck: string | null; desbloqueadas: string[]
  capullos?: EstadoCapullos
  enTarjeta: string[]; fechas: Record<string, string>
  onTarjeta: (ids: string[]) => Promise<string | null>
  onCerrar: () => void
}) {
  const reducir = useReducedMotion()
  const { toast } = useToast()
  const [grande, setGrande] = useState<string | null>(null)
  const [montado, setMontado] = useState(false)
  useEffect(() => setMontado(true), [])
  const hoy = new Date()
  const hoyClave = claveDia(hoy)
  const ultimo = ultimoCheck ? ultimoCheck.slice(0, 10) : null
  const hoyCuenta = ultimo === hoyClave
  const tope = Math.max(dias, mejor)

  // Últimos 7 días: encendidos los que caen dentro de la racha
  const finRacha = ultimo ? new Date(`${ultimo}T12:00:00`) : null
  const semana = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - (6 - i), 12)
    const atras = finRacha ? Math.round((finRacha.getTime() - d.getTime()) / 86400000) : -1
    return { d, encendido: dias > 0 && atras >= 0 && atras < dias, esHoy: i === 6 }
  })

  const tiene = (b: BadgeDefinition) => desbloqueadas.includes(b.id) || (b.minStreak > 0 && tope >= b.minStreak)
  const siguiente = INSIGNIAS_RACHA.find(b => !tiene(b) && b.minStreak > dias) ?? INSIGNIAS_RACHA.find(b => b.minStreak > dias)
  const pct = siguiente ? Math.min(100, (dias / siguiente.minStreak) * 100) : 100
  const ganadasRacha = INSIGNIAS_RACHA.filter(tiene).length
  const ganadasOtras = OTRAS_INSIGNIAS.filter(tiene).length

  const guardar = async (ids: string[], aviso: string) => {
    const error = await onTarjeta(ids)
    if (error) toast({ title: error, variant: "destructive" })
    else { vibrar("toque"); toast({ title: aviso }) }
  }
  const ponerEnTarjeta = (id: string, quitar?: string) => {
    if (enTarjeta.includes(id)) return guardar(enTarjeta.filter(x => x !== id), tr("Ya no se muestra en tu tarjeta"))
    const lista = quitar ? enTarjeta.map(x => (x === quitar ? id : x)) : [...enTarjeta, id]
    return guardar(lista.slice(0, MAX_TARJETA), tr("Lista: tus amigos la ven en tu tarjeta"))
  }

  // Función (no componente) para que la grilla no se vuelva a montar en cada cambio
  const ficha = (b: BadgeDefinition, i: number, etiqueta: string) => {
    const ok = tiene(b)
    return (
      <motion.button key={b.id} type="button" onClick={() => setGrande(b.id)}
        initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 + i * 0.03, type: "spring", stiffness: 320, damping: 18 }}
        whileTap={{ scale: 0.92 }} aria-label={b.nombre}
        className={cn("relative flex flex-col items-center gap-1 rounded-2xl p-2 pt-2.5",
          ok ? "bg-gradient-to-b from-amber-50 to-orange-50 dark:from-amber-500/10 dark:to-orange-500/5" : "bg-muted/50")}>
        <InsigniaKiri id={b.id} bloqueada={!ok} className="h-14 w-14" />
        <span className={cn("text-[10px] font-black leading-tight text-center", ok ? "text-orange-700 dark:text-orange-300" : "text-muted-foreground")}>{etiqueta}</span>
        {enTarjeta.includes(b.id) && (
          <span className="absolute -top-1 -left-1 h-4 w-4 rounded-full bg-sky-500 text-white flex items-center justify-center" title={tr("En tu tarjeta")}><IdCard className="h-2.5 w-2.5" /></span>
        )}
        <span className={cn("absolute -top-1 -right-1 h-4 w-4 rounded-full flex items-center justify-center",
          ok ? "bg-emerald-500 text-white" : "bg-muted text-muted-foreground")}>
          {ok ? <Check className="h-2.5 w-2.5" /> : <Lock className="h-2.5 w-2.5" />}
        </span>
      </motion.button>
    )
  }

  const b = grande ? BADGES.find(x => x.id === grande) ?? null : null

  return (
    <>
      <div className="mx-auto w-full max-w-xl pb-10">
        {/* Encabezado con la llama */}
        <div className="relative overflow-hidden rounded-b-[32px] sm:rounded-[32px] px-6 pt-6 pb-5 text-white -mx-4 sm:mx-0" style={{ background: "linear-gradient(160deg,#9a3412,#431407)" }}>
          <button onClick={onCerrar} aria-label={tr("Cerrar")}
            className="absolute right-3 top-3 z-10 h-9 w-9 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20">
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
              <h1 className="text-4xl font-black leading-none text-white">
                <motion.span key={dias} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="inline-block">{dias}</motion.span>
                <span className="ml-2 text-lg font-bold text-white/80">{dias === 1 ? tr("día") : tr("días")}</span>
              </h1>
              <p className="mt-1 text-sm text-white/75">
                {dias === 0 ? tr("Entra hoy y arranca una racha nueva") : hoyCuenta ? tr("Hoy ya cuenta. ¡Vuelve mañana!") : tr("Entra hoy para no perderla")}
              </p>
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

        <div className="py-5 space-y-5">
          {capullos && <SeccionCapullos c={capullos} cerrar={onCerrar} />}

          {/* Próxima insignia */}
          {siguiente && (
            <motion.button type="button" onClick={() => setGrande(siguiente.id)} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
              className="w-full text-left rounded-2xl bg-orange-500/10 p-4">
              <div className="flex items-center gap-3">
                <InsigniaKiri id={siguiente.id} bloqueada className="h-14 w-14 shrink-0" />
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
            </motion.button>
          )}

          {/* Las 3 de la tarjeta de Social */}
          <div className="rounded-2xl border border-sky-500/25 bg-sky-500/5 p-4">
            <p className="text-sm font-bold flex items-center gap-1.5"><IdCard className="h-4 w-4 text-sky-600 dark:text-sky-400" />{tr("Tu tarjeta en Social")}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{tr("Elige hasta 3 insignias para que tus amigos las vean. Toca una insignia ganada para ponerla o cambiarla.")}</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {Array.from({ length: MAX_TARJETA }, (_, i) => {
                const id = enTarjeta[i]
                const def = id ? BADGES.find(x => x.id === id) : undefined
                return def ? (
                  <button key={id} type="button" onClick={() => setGrande(id)} className="flex flex-col items-center gap-1 rounded-2xl bg-background/70 p-2">
                    <InsigniaKiri id={id} className="h-14 w-14" />
                    <span className="text-[10px] font-bold text-center leading-tight line-clamp-2">{def.nombre}</span>
                  </button>
                ) : (
                  <div key={`vacio-${i}`} className="flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-sky-500/25 p-2 min-h-[92px] text-sky-600/60 dark:text-sky-400/60">
                    <Plus className="h-5 w-5" /><span className="text-[10px] font-bold">{tr("Libre")}</span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Insignias de racha */}
          <div>
            <div className="flex items-baseline justify-between mb-2.5">
              <p className="text-sm font-bold">{tr("Insignias de racha")}</p>
              <p className="text-xs font-bold text-orange-600 dark:text-orange-400">{tr("{0} de {1}", [ganadasRacha, INSIGNIAS_RACHA.length])}</p>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {INSIGNIAS_RACHA.map((x, i) => ficha(x, i, tr("{0} d", [x.minStreak])))}
            </div>
          </div>

          {/* Otras insignias: logros, PRO e invitar amigos */}
          <div>
            <div className="flex items-baseline justify-between mb-2.5">
              <p className="text-sm font-bold">{tr("Más insignias")}</p>
              <p className="text-xs font-bold text-orange-600 dark:text-orange-400">{tr("{0} de {1}", [ganadasOtras, OTRAS_INSIGNIAS.length])}</p>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {OTRAS_INSIGNIAS.map((x, i) => ficha(x, i, x.pro ? "PRO" : x.nombre))}
            </div>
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
      </div>

      {/* Insignia en grande */}
      {montado && createPortal(<AnimatePresence>
        {b && (() => {
          const ok = tiene(b)
          const puesta = enTarjeta.includes(b.id)
          const llena = enTarjeta.length >= MAX_TARJETA
          const fecha = fechas[b.id]
          return (
            <motion.div key="grande" className="fixed inset-0 z-[80] flex flex-col items-center justify-center overflow-hidden bg-black/75 px-6"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setGrande(null)}>
              {ok && !reducir && (
                <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
                <motion.div className="absolute left-1/2 top-[38%] h-[120vmax] w-[120vmax] -translate-x-1/2 -translate-y-1/2"
                  style={{ background: "repeating-conic-gradient(from 0deg, rgba(253,224,140,0.22) 0deg 8deg, transparent 8deg 22deg)", maskImage: "radial-gradient(circle, black 0%, transparent 40%)", WebkitMaskImage: "radial-gradient(circle, black 0%, transparent 40%)" }}
                  initial={{ opacity: 0 }} animate={{ opacity: 1, rotate: 360 }} transition={{ opacity: { duration: 0.5 }, rotate: { duration: 40, repeat: Infinity, ease: "linear" } }} />
                </div>
              )}
              <button onClick={() => setGrande(null)} aria-label={tr("Cerrar")} className="absolute right-4 top-4 h-10 w-10 rounded-full bg-white/10 text-white flex items-center justify-center"><X className="h-5 w-5" /></button>
              <motion.div className="relative" onClick={e => e.stopPropagation()}
                initial={{ scale: 0.3, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }}
                transition={{ type: "spring", stiffness: 220, damping: 16 }}>
                <motion.div animate={ok && !reducir ? { y: [0, -8, 0] } : undefined} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}>
                  <InsigniaKiri id={b.id} bloqueada={!ok} animada className="h-60 w-60 drop-shadow-2xl" />
                </motion.div>
              </motion.div>
              <motion.div className="relative mt-4 w-full max-w-sm text-center text-white" onClick={e => e.stopPropagation()}
                initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: 0.15 }}>
                <p className="text-2xl font-black">{b.nombre}</p>
                <p className="mt-1 text-sm text-white/75">{b.getDescripcion("mensual")}</p>
                <p className={cn("mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold", ok ? "bg-emerald-500/20 text-emerald-200" : "bg-white/10 text-white/80")}>
                  {ok ? <Check className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  {ok
                    ? (fecha ? tr("Ganada el {0}", [new Date(fecha).toLocaleDateString(localeFecha(), { day: "numeric", month: "long", year: "numeric" })]) : tr("Ya es tuya"))
                    : b.getCondicion("mensual")}
                </p>
                {ok && (
                  <div className="mt-5 space-y-2">
                    {(puesta || !llena) ? (
                      <button onClick={() => ponerEnTarjeta(b.id)}
                        className={cn("w-full rounded-2xl px-4 py-3 text-sm font-black flex items-center justify-center gap-2",
                          puesta ? "bg-white/10 text-white" : "bg-sky-500 text-white")}>
                        <IdCard className="h-4 w-4" />{puesta ? tr("Quitar de mi tarjeta") : tr("Mostrar en mi tarjeta de Social")}
                      </button>
                    ) : (
                      <>
                        <p className="text-[12px] text-white/70">{tr("Tu tarjeta ya tiene 3. Toca cuál quieres cambiar por esta:")}</p>
                        <div className="grid grid-cols-3 gap-2">
                          {enTarjeta.map(id => (
                            <button key={id} onClick={() => ponerEnTarjeta(b.id, id)} className="flex flex-col items-center gap-1 rounded-2xl bg-white/10 p-2 hover:bg-white/20">
                              <InsigniaKiri id={id} className="h-12 w-12" />
                              <span className="text-[10px] font-bold leading-tight line-clamp-2">{BADGES.find(x => x.id === id)?.nombre}</span>
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}
                {!ok && b.pro && <Link href="/mi-plan" className="mt-4 inline-block text-sm font-bold text-amber-300 underline underline-offset-2">{tr("Ver KIRI PRO")}</Link>}
              </motion.div>
            </motion.div>
          )
        })()}
      </AnimatePresence>, document.body)}
    </>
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
