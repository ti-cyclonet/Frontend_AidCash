"use client"

/**
 * Encabezado del inicio: saludo según la hora, el plan como una medalla que
 * cabe en una línea y el saldo total en una tarjeta viva (hojitas que flotan,
 * brillo suave, número que rueda y ojo para ocultarlo).
 */
import { useEffect, useState } from "react"
import Link from "next/link"
import { motion } from "framer-motion"
import { Crown, Eye, EyeOff, Sparkles, Sprout, Sun, Moon, Sunrise, ChevronRight } from "lucide-react"
import { OdometerAmount } from "@/components/ui/odometer-amount"
import { usePlan } from "@/lib/plan-context"
import { cn } from "@/lib/utils"
import { tr } from "@/lib/i18n"

const LLAVE_OCULTO = "kiri_saldo_oculto"

function saludo(): { texto: string; Icono: typeof Sun } {
  const h = new Date().getHours()
  if (h >= 5 && h < 12) return { texto: tr("Buenos días"), Icono: Sunrise }
  if (h < 5) return { texto: tr("Buenas noches"), Icono: Moon }
  if (h < 19) return { texto: tr("Buenas tardes"), Icono: Sun }
  return { texto: tr("Buenas noches"), Icono: Moon }
}

/** Hojita decorativa que flota dentro de la tarjeta */
function Hoja({ x, y, d, s, r }: { x: string; y: string; d: number; s: number; r: number }) {
  return (
    <motion.svg viewBox="0 0 20 20" aria-hidden className="pointer-events-none absolute" style={{ left: x, top: y, width: s, height: s }}
      animate={{ y: [0, -8, 0], rotate: [r, r + 18, r] }} transition={{ duration: d, repeat: Infinity, ease: "easeInOut" }}>
      <path d="M10 1 C17 4 18 12 10 19 C2 12 3 4 10 1 Z" fill="currentColor" />
      <path d="M10 4 L10 17" stroke="rgba(0,0,0,.18)" strokeWidth="1" />
    </motion.svg>
  )
}

export function EncabezadoInicio({ nombre, saldo, formatAmount }: {
  nombre: string
  saldo: number
  formatAmount: (n: number) => string
}) {
  const { plan, tier, limitado } = usePlan()
  const [oculto, setOculto] = useState(false)
  const [s, setS] = useState<ReturnType<typeof saludo> | null>(null)
  useEffect(() => {
    setOculto(localStorage.getItem(LLAVE_OCULTO) === "1")
    setS(saludo())
  }, [])
  const alternar = () => setOculto(v => { localStorage.setItem(LLAVE_OCULTO, v ? "0" : "1"); return !v })

  // "KIRI PRO (Test)" → "KIRI PRO": lo de los paréntesis no cabe y no le dice nada al usuario
  const nombrePlan = limitado ? tr("Versión limitada") : (plan?.planName || tr("KIRI BÁSICO")).replace(/\s*\(.*?\)\s*/g, " ").trim()
  const enPrueba = plan?.acceso === "prueba" || plan?.fuente === "prueba"
  const IconoPlan = tier === "PRO" ? Crown : tier === "PLUS" ? Sparkles : Sprout
  const colorPlan = limitado ? "from-stone-200 to-stone-300 text-stone-700 shadow-stone-500/20" : tier === "PRO"
    ? "from-amber-300 to-amber-500 text-amber-950 shadow-amber-500/30"
    : tier === "PLUS" ? "from-sky-300 to-indigo-400 text-indigo-950 shadow-indigo-500/25"
    : "from-emerald-300 to-emerald-500 text-emerald-950 shadow-emerald-500/25"

  return (
    <header className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: s ? 1 : 0, y: 0 }}
            className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
            {s && <s.Icono className="h-3.5 w-3.5 text-amber-500" />}{s?.texto ?? " "}
          </motion.p>
          <motion.h1 initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 }}
            className="truncate text-2xl font-black text-foreground sm:text-3xl">
            {tr("¡Hola, {0}!", [nombre])}
          </motion.h1>
        </div>
        {/* El plan: una medalla de una sola línea */}
        <motion.div initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.15, type: "spring", stiffness: 380, damping: 18 }} className="shrink-0">
          <Link href="/mi-plan"
            className={cn("flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-br py-1.5 pl-1.5 pr-3 text-[11px] font-black shadow-md transition-transform hover:scale-105 active:scale-95", colorPlan)}>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/40"><IconoPlan className="h-3.5 w-3.5" /></span>
            <span className="flex flex-col leading-none">
              {nombrePlan}
              {enPrueba && <span className="mt-0.5 text-[8px] font-extrabold uppercase tracking-wider opacity-70">{tr("Prueba")}</span>}
            </span>
          </Link>
        </motion.div>
      </div>

      {/* Saldo total */}
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, type: "spring", stiffness: 260, damping: 24 }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-kiri-sage via-kiri-emerald to-kiri-forest p-5 text-white shadow-lg shadow-kiri-emerald/25">
        {/* Brillo y hojitas */}
        <motion.div aria-hidden className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-kiri-spring/40 blur-3xl"
          animate={{ scale: [1, 1.15, 1], opacity: [0.6, 0.9, 0.6] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }} />
        <div aria-hidden className="text-kiri-mint/25">
          <Hoja x="78%" y="18%" d={5} s={26} r={-20} />
          <Hoja x="88%" y="56%" d={6.5} s={18} r={30} />
          <Hoja x="66%" y="62%" d={7.5} s={14} r={-50} />
        </div>
        <div className="relative">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/70">{tr("Saldo total")}</span>
            <button type="button" onClick={alternar} aria-label={oculto ? tr("Mostrar saldo") : tr("Ocultar saldo")}
              className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-white/80 transition-colors hover:bg-white/20">
              {oculto ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
          <div className="mt-1 min-h-[2.75rem]">
            {oculto ? (
              <motion.p key="oculto" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-4xl font-black tracking-widest">••••••</motion.p>
            ) : (
              <OdometerAmount value={saldo} formatAmount={formatAmount}
                className={cn("text-4xl font-black tracking-tight", saldo < 0 && "text-amber-200")} />
            )}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-white/70">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-kiri-mint opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-kiri-mint" />
              </span>
              {tr("Actualizado hoy")}
            </span>
            <Link href="/balance" className="flex items-center gap-0.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/90 transition-colors hover:bg-white/20">
              {tr("Movimientos")}<ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </motion.div>
    </header>
  )
}
