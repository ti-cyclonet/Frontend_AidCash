"use client"

/**
 * Cómo se reparte tu plata (la distribución inteligente de Billetera) y el
 * momento justo después de registrar un ingreso: primero cuánto puedes gastar
 * esta semana y luego, debajo, cómo quedó repartido. Al entrar plata el árbol
 * recibe sol (motas doradas que suben del suelo), igual que en el jardín.
 */
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { AlertTriangle, CalendarRange, CreditCard, Lock, PiggyBank, ShoppingBag, Sprout, Sun } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { OdometerAmount } from "@/components/ui/odometer-amount"
import { planSemanalApi, type PlanSemanal } from "@/lib/api-client"
import { cn } from "@/lib/utils"
import { tr, localeFecha } from "@/lib/i18n"

type Fmt = (n: number) => string
export interface Reparto { ahorro: number; obligaciones: number; libre: number; endeudamiento: number }
export interface AvisoReparto { tono: "bien" | "ajustado" | "mal" | "info"; titulo: string; texto: string }

const PARTES = [
  { k: "obligaciones" as const, t: tr("Obligaciones"), d: tr("Lo que te toca pagar"), icono: Lock, color: "#F59E0B", suave: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  { k: "ahorro" as const, t: tr("Ahorro"), d: tr("Riega tu árbol"), icono: PiggyBank, color: "#10B981", suave: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
  { k: "libre" as const, t: tr("Gasto libre"), d: tr("Para tu día a día"), icono: ShoppingBag, color: "#38BDF8", suave: "bg-sky-500/15 text-sky-600 dark:text-sky-400" },
]

// ─── Barra repartida ──────────────────────────────────────────────────────────
function BarraReparto({ valores, total, activo, onActivo, retraso = 0 }: { valores: Reparto; total: number; activo: string | null; onActivo?: (k: string | null) => void; retraso?: number }) {
  return (
    <div className="flex h-4 w-full gap-1 overflow-hidden rounded-full bg-muted/60 p-0.5">
      {PARTES.map((p, i) => {
        const pct = total > 0 ? (Math.max(0, valores[p.k]) / total) * 100 : 0
        if (pct <= 0) return null
        return (
          <motion.button key={p.k} type="button" aria-label={p.t} onClick={() => onActivo?.(activo === p.k ? null : p.k)}
            className="h-full rounded-full" style={{ background: p.color }}
            initial={{ width: 0 }} animate={{ width: `${pct}%`, opacity: activo && activo !== p.k ? 0.35 : 1 }}
            transition={{ width: { type: "spring", stiffness: 120, damping: 20, delay: retraso + i * 0.12 }, opacity: { duration: 0.2 } }} />
        )
      })}
    </div>
  )
}

// ─── Tarjeta de Billetera: así se reparte tu plata ────────────────────────────
export function RepartoPlata({ saldo, valores, pcts, aviso, formatAmount }: {
  saldo: number
  valores: Reparto
  pcts: Reparto
  aviso: AvisoReparto
  formatAmount: Fmt
}) {
  const [activo, setActivo] = useState<string | null>(null)
  const total = valores.ahorro + valores.obligaciones + valores.libre
  const vacio = saldo <= 0
  const AvisoIcono = aviso.tono === "bien" ? Sprout : aviso.tono === "info" ? Sun : AlertTriangle
  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl bg-card shadow-sm p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-black text-[15px]">{tr("Así se reparte tu plata")}</h2>
          <p className="text-[11px] text-muted-foreground">{vacio ? tr("Registra tu ingreso y Kiri lo reparte solo.") : tr("De {0} que tienes hoy. Toca una parte para verla.", [formatAmount(saldo)])}</p>
        </div>
      </div>

      {vacio ? (
        <div className="flex h-4 w-full gap-1 rounded-full bg-muted/60 p-0.5">
          {[38, 22, 40].map((w, i) => (
            <motion.span key={i} className="h-full rounded-full bg-muted-foreground/15" style={{ width: `${w}%` }}
              animate={{ opacity: [0.4, 0.9, 0.4] }} transition={{ duration: 1.6, delay: i * 0.2, repeat: Infinity }} />
          ))}
        </div>
      ) : (
        <BarraReparto valores={valores} total={total} activo={activo} onActivo={setActivo} />
      )}

      <div className="space-y-1.5">
        {PARTES.map((p, i) => (
          <motion.button key={p.k} type="button" onClick={() => setActivo(activo === p.k ? null : p.k)}
            initial={{ opacity: 0, x: -8 }} animate={{ opacity: activo && activo !== p.k ? 0.5 : 1, x: 0 }} transition={{ delay: 0.05 * i }}
            className={cn("w-full flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors", activo === p.k ? "bg-muted/70" : "hover:bg-muted/40")}>
            <span className={cn("h-9 w-9 shrink-0 rounded-xl flex items-center justify-center", p.suave)}><p.icono className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-bold leading-tight">{p.t}</span>
              <span className="block text-[10.5px] text-muted-foreground leading-tight">
                {p.k === "libre" && valores.endeudamiento > 0 && !vacio
                  ? tr("De eso, hasta {0} en cuotas", [formatAmount(valores.endeudamiento)])
                  : p.d}
              </span>
            </span>
            <span className="text-right shrink-0">
              <span className="block text-[14px] font-black tabular-nums">{vacio ? "—" : formatAmount(valores[p.k])}</span>
              {!vacio && <span className="block text-[10px] font-bold tabular-nums" style={{ color: p.color }}>{pcts[p.k]}%</span>}
            </span>
          </motion.button>
        ))}
      </div>

      <div className={cn("flex items-start gap-2.5 rounded-2xl px-3 py-2.5",
        aviso.tono === "mal" ? "bg-red-500/10" : aviso.tono === "ajustado" ? "bg-amber-500/10" : aviso.tono === "info" ? "bg-sky-500/10" : "bg-emerald-500/10")}>
        <AvisoIcono className={cn("h-4 w-4 mt-0.5 shrink-0",
          aviso.tono === "mal" ? "text-red-500" : aviso.tono === "ajustado" ? "text-amber-500" : aviso.tono === "info" ? "text-sky-500" : "text-emerald-500")} />
        <div className="min-w-0">
          <p className="text-[12px] font-bold leading-snug">{aviso.titulo}</p>
          <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">{aviso.texto}</p>
        </div>
      </div>
    </motion.section>
  )
}

// ─── Sol que entra al árbol ───────────────────────────────────────────────────
function SolAlArbol() {
  const reducir = useReducedMotion()
  const motas = useMemo(() => Array.from({ length: 9 }, (_, i) => ({ x: 46 + ((i * 23) % 70), d: 1.6 + (i % 3) * 0.4, delay: (i * 0.27) % 1.8 })), [])
  return (
    <svg viewBox="0 0 160 96" className="w-full h-auto" aria-hidden>
      <motion.g transform="translate(128 20)" animate={reducir ? undefined : { rotate: 360 }} transition={{ duration: 20, repeat: Infinity, ease: "linear" }}>
        {Array.from({ length: 10 }, (_, i) => <rect key={i} x="-1.5" y="-20" width="3" height="7" rx="1.5" fill="#FDE68A" transform={`rotate(${i * 36})`} />)}
      </motion.g>
      <circle cx="128" cy="20" r="10" fill="#FCD34D" />
      {/* rayos de luz hacia el árbol */}
      <motion.path d="M120 28 L70 70 L86 74 Z" fill="#FEF3C7" initial={{ opacity: 0 }} animate={{ opacity: [0, 0.35, 0.15] }} transition={{ duration: 1.6 }} />
      <ellipse cx="72" cy="88" rx="50" ry="7" fill="rgba(255,255,255,.15)" />
      <ellipse cx="72" cy="86" rx="34" ry="4.5" fill="#2D6A4F" />
      <path d="M69 86 L70 62 Q72 57 74 62 L75 86 Z" fill="#7F5539" />
      <motion.g style={{ originX: "72px", originY: "86px" }} animate={reducir ? undefined : { scale: [0.94, 1.04, 1] }} transition={{ duration: 1.4, delay: 0.6 }}>
        <circle cx="61" cy="54" r="13" fill="#40916C" />
        <circle cx="83" cy="52" r="14" fill="#40916C" />
        <circle cx="72" cy="43" r="17" fill="#52B788" />
      </motion.g>
      {!reducir && motas.map((m, i) => (
        <motion.circle key={i} cx={m.x} r="1.8" fill="#FCD34D"
          initial={{ cy: 90, opacity: 0 }} animate={{ cy: [90, 46], opacity: [0, 1, 0] }} transition={{ duration: m.d, delay: m.delay, repeat: Infinity, ease: "easeOut" }} />
      ))}
    </svg>
  )
}

// ─── Justo después de registrar el ingreso ────────────────────────────────────
/**
 * Primero, grande, cuánto puedes gastar esta semana (del plan semanal del
 * servidor). Un momento después aparece cómo quedó repartida la plata.
 */
export function ResultadoIngreso({ open, onClose, monto, obligaciones, valores, formatAmount }: {
  open: boolean
  onClose: () => void
  monto: number
  obligaciones: number
  valores: Reparto
  formatAmount: Fmt
}) {
  const [plan, setPlan] = useState<PlanSemanal | null>(null)
  const [verReparto, setVerReparto] = useState(false)
  useEffect(() => {
    if (!open) { setPlan(null); setVerReparto(false); return }
    let vivo = true
    planSemanalApi.get(obligaciones).then(({ data }) => { if (vivo && data) setPlan(data) })
    const t = window.setTimeout(() => setVerReparto(true), 1700)
    return () => { vivo = false; window.clearTimeout(t) }
  }, [open, obligaciones])

  const actual = plan?.semanas.find(s => s.estado === "actual") ?? null
  const semana = actual ? Math.max(0, actual.meta - actual.gastado) : 0
  const faltante = plan && plan.obligaciones > plan.saldo ? plan.obligaciones - plan.saldo : 0
  const finSemana = actual ? (() => { const [y, m, d] = actual.fin.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString(localeFecha(), { weekday: "long", day: "numeric" }) })() : ""
  const total = valores.ahorro + valores.obligaciones + valores.libre

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose() }}>
      <DialogContent className="sm:max-w-md p-0 overflow-hidden">
        <div className="relative text-white" style={{ background: "linear-gradient(160deg, #F4A261 0%, #40916C 55%, #1B4332 100%)" }}>
          <div className="grid grid-cols-[1fr_auto] items-end gap-1 p-5 pb-2">
            <DialogHeader className="text-left space-y-1">
              <DialogTitle className="text-white text-[15px] font-black">{tr("Entraron {0}", [formatAmount(monto)])}</DialogTitle>
              <DialogDescription className="text-white/80 text-[12px]">{tr("Tu árbol recibió sol. Esto es lo que significa para tu semana:")}</DialogDescription>
            </DialogHeader>
            <div className="w-28 -mr-2"><SolAlArbol /></div>
          </div>
          <div className="px-5 pb-5">
            {faltante > 0 ? (
              <div className="rounded-2xl bg-white/15 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-white/75">{tr("Aún te faltan para tus obligaciones")}</p>
                <OdometerAmount value={faltante} formatAmount={formatAmount} className="text-[30px] leading-none font-black" />
                <p className="text-[11px] text-white/75 mt-1">{tr("Por ahora no queda plata libre para gastar esta semana.")}</p>
              </div>
            ) : (
              <div className="rounded-2xl bg-white/15 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-white/75 flex items-center gap-1.5"><CalendarRange className="h-3.5 w-3.5" />{tr("Esta semana puedes gastar")}</p>
                {plan ? (
                  <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 18 }} className="origin-left">
                    <OdometerAmount value={semana} formatAmount={formatAmount} className="text-[34px] leading-none font-black" />
                  </motion.div>
                ) : <div className="h-9 w-40 rounded-lg bg-white/20 animate-pulse mt-1" />}
                {plan && actual && (
                  <p className="text-[11.5px] text-white/85 mt-1.5">
                    {tr("Hasta el {0} · hoy hasta {1}", [finSemana, formatAmount(plan.hoyPuedes)])}
                  </p>
                )}
                {plan && plan.semanas.length > 1 && (
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {plan.semanas.filter(s => s.estado === "proxima").map(s => (
                      <span key={s.indice} className="rounded-full bg-white/15 px-2.5 py-1 text-[10.5px] font-semibold">{tr("Semana {0}: {1}", [s.indice, formatAmount(s.meta)])}</span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="p-5 pt-4 space-y-3 min-h-[150px]">
          <AnimatePresence>
            {verReparto && (
              <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
                <p className="text-[12px] font-black">{tr("Y así quedó repartida tu plata")}</p>
                <BarraReparto valores={valores} total={total} activo={null} />
                <div className="grid grid-cols-3 gap-2">
                  {PARTES.map((p, i) => (
                    <motion.div key={p.k} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.1 }}
                      className="rounded-2xl bg-muted/50 p-2.5 min-w-0">
                      <span className={cn("h-7 w-7 rounded-lg flex items-center justify-center mb-1", p.suave)}><p.icono className="h-3.5 w-3.5" /></span>
                      <p className="text-[10.5px] text-muted-foreground leading-tight">{p.t}</p>
                      <p className="text-[13px] font-black tabular-nums truncate">{formatAmount(valores[p.k])}</p>
                    </motion.div>
                  ))}
                </div>
                {valores.endeudamiento > 0 && (
                  <p className="text-[10.5px] text-muted-foreground flex items-center gap-1.5"><CreditCard className="h-3 w-3 shrink-0" />{tr("De tu gasto libre, hasta {0} podrías comprometer en cuotas.", [formatAmount(valores.endeudamiento)])}</p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Link href="/jardin" onClick={onClose} className="h-11 rounded-2xl bg-muted text-[13px] font-bold flex items-center justify-center gap-1.5">
              <Sprout className="h-4 w-4 text-emerald-600" />{tr("Ver mi árbol")}
            </Link>
            <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={onClose}
              className="h-11 rounded-2xl bg-kiri-emerald text-white text-[13px] font-black">{tr("Listo")}</motion.button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
