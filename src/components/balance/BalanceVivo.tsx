"use client"

/**
 * Balance con el árbol: lo que entra es sol y lo que sale son hojas. Si en el
 * periodo te queda plata, el árbol está frondoso; si gastaste más de lo que
 * entró, se le caen las hojas. Arriba, en grande, cuánto te quedó y una
 * balanza de entró / salió fácil de leer.
 */
import { useMemo } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { ArrowDownRight, ArrowUpRight } from "lucide-react"
import { OdometerAmount } from "@/components/ui/odometer-amount"
import { cn } from "@/lib/utils"
import { tr } from "@/lib/i18n"

type Fmt = (n: number) => string

/** 0 = gastó todo o más, 1 = no gastó nada */
function ArbolBalance({ salud }: { salud: number }) {
  const reducir = useReducedMotion()
  const s = Math.max(0, Math.min(1, salud))
  const cae = s < 0.15
  const copa = s > 0.5 ? "#52B788" : s > 0.15 ? "#95B85A" : "#C9A15B"
  const copa2 = s > 0.5 ? "#40916C" : s > 0.15 ? "#7A9A47" : "#A9844A"
  const tam = 0.75 + s * 0.35
  const hojas = useMemo(() => Array.from({ length: 6 }, (_, i) => ({ x: 56 + i * 7, d: 2.4 + (i % 3) * 0.5, delay: i * 0.45 })), [])
  return (
    <svg viewBox="0 0 150 110" className="w-full h-auto overflow-visible" aria-hidden>
      {s > 0.5 && (
        <g transform="translate(122 20)">
          <motion.circle r="10" fill="#FCD34D" animate={reducir ? undefined : { scale: [1, 1.08, 1] }} transition={{ duration: 3, repeat: Infinity }} />
        </g>
      )}
      <ellipse cx="70" cy="100" rx="52" ry="7" fill="rgba(255,255,255,.14)" />
      <ellipse cx="70" cy="98" rx="36" ry="4.5" fill="#2D6A4F" />
      <path d="M67 98 L68 66 Q70 60 72 66 L73 98 Z" fill="#7F5539" />
      <motion.g style={{ originX: "70px", originY: "98px" }} initial={{ scale: 0.6 }} animate={{ scale: tam }} transition={{ type: "spring", stiffness: 120, damping: 14 }}>
        <motion.g animate={reducir ? undefined : { rotate: [-0.8, 0.8, -0.8] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }} style={{ originX: "70px", originY: "98px" }}>
          <circle cx="58" cy="58" r="14" fill={copa2} />
          <circle cx="82" cy="56" r="15" fill={copa2} />
          <circle cx="70" cy="46" r="18" fill={copa} />
          <circle cx="62" cy="42" r="5" fill="rgba(255,255,255,.15)" />
        </motion.g>
      </motion.g>
      {/* hojas que caen cuando sale más de lo que entra */}
      {cae && !reducir && hojas.map((h, i) => (
        <motion.path key={i} d="M0 0 C-4 3 -4 8 0 10 C4 8 4 3 0 0 Z" fill="#C9A15B"
          initial={{ x: h.x, y: 50, opacity: 0, rotate: 0 }}
          animate={{ x: [h.x, h.x + 8, h.x - 4], y: [50, 75, 96], opacity: [0, 1, 0], rotate: [0, 120, 240] }}
          transition={{ duration: h.d, delay: h.delay, repeat: Infinity, ease: "easeIn" }} />
      ))}
    </svg>
  )
}

/**
 * Lo que te quedó en el periodo elegido, con la balanza de lo que entró y lo
 * que salió y "de cada $100 que entraron te quedaron $X".
 */
export function HeroBalance({ ingresos, egresos, etiqueta, saldo, formatAmount }: {
  ingresos: number
  egresos: number
  etiqueta: string
  saldo: number
  formatAmount: Fmt
}) {
  const neto = ingresos - egresos
  const max = Math.max(ingresos, egresos, 1)
  const salud = ingresos > 0 ? Math.max(0, neto) / ingresos : egresos > 0 ? 0 : 0.6
  const deCien = ingresos > 0 ? Math.round((Math.max(0, neto) / ingresos) * 100) : 0
  const positivo = neto >= 0
  const mensaje = ingresos <= 0 && egresos <= 0
    ? tr("Aún no hay movimientos en este periodo.")
    : ingresos <= 0
      ? tr("En este periodo solo salió plata: registra tus ingresos para ver tu balance real.")
      : positivo
        ? tr("De cada $100 que entraron, te quedaron ${0}.", [deCien])
        : tr("Salió más de lo que entró: tu árbol está perdiendo hojas.")
  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-[28px] text-white shadow-xl shadow-emerald-900/20"
      style={{ background: positivo ? "linear-gradient(160deg, #40916C 0%, #2D6A4F 45%, #1B4332 100%)" : "linear-gradient(160deg, #B5654A 0%, #7A4A3A 50%, #3B2A26 100%)" }}>
      <div aria-hidden className="absolute -top-16 -right-10 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
      <div className="relative grid grid-cols-[1fr_auto] items-end gap-2 p-5 pb-3">
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-white/70">{positivo ? tr("Te quedó {0}", [etiqueta]) : tr("Te pasaste {0}", [etiqueta])}</p>
          <OdometerAmount value={Math.abs(neto)} formatAmount={formatAmount} className="text-[32px] leading-none font-black" />
          <p className="text-[11px] text-white/70">{tr("Hoy tienes {0} disponibles", [formatAmount(saldo)])}</p>
        </div>
        <div className="w-32 -mr-2 -mb-1"><ArbolBalance salud={salud} /></div>
      </div>
      <div className="relative px-5 pb-5 space-y-2.5">
        <p className="text-[12.5px] font-semibold leading-snug">{mensaje}</p>
        {[
          { t: tr("Entró"), v: ingresos, icono: ArrowUpRight, color: "bg-amber-300", texto: "text-amber-100" },
          { t: tr("Salió"), v: egresos, icono: ArrowDownRight, color: "bg-white/80", texto: "text-white/80" },
        ].map((f, i) => (
          <div key={f.t} className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className={cn("flex items-center gap-1 font-bold", f.texto)}><f.icono className="h-3.5 w-3.5" />{f.t}</span>
              <span className="font-black tabular-nums">{formatAmount(f.v)}</span>
            </div>
            <div className="h-2 rounded-full bg-white/15 overflow-hidden">
              <motion.div className={cn("h-full rounded-full", f.color)} initial={{ width: 0 }} animate={{ width: `${(f.v / max) * 100}%` }}
                transition={{ type: "spring", stiffness: 90, damping: 18, delay: 0.15 + i * 0.12 }} />
            </div>
          </div>
        ))}
      </div>
    </motion.section>
  )
}
