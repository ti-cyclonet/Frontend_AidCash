"use client"

import { useState, useEffect, useRef } from "react"
import Link from "next/link"
import { motion, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"
import { ChevronRight, Eye, EyeOff, Wallet } from "lucide-react"
import { OdometerAmount } from "@/components/ui/odometer-amount"
import { tr } from "@/lib/i18n"

interface AnimatedBalanceProps {
  value: number
  formatAmount: (n: number) => string
  label?: string
  showToggle?: boolean
  className?: string
}

const CLAVE_OCULTO = "kiri_saldo_oculto"

/**
 * AnimatedBalance — el cuadrito de saldo de arriba (Ahorro, Obligaciones).
 * Siempre dice "Saldo disponible" (tu Sueldo Real de la Billetera) y al tocarlo
 * lleva a Gestión → Billetera. Tiene vida propia:
 * - El monto rueda dígito por dígito (OdometerAmount) al cambiar
 * - La billetera late suave y un brillo cruza la tarjeta de vez en cuando
 * - Brilla verde cuando sube y rojo cuando baja, con la diferencia (+$50.000)
 * - El ojito oculta el monto en todos los cuadritos a la vez
 */
export function AnimatedBalance({ value, formatAmount, label = tr("Saldo disponible"), showToggle = true, className }: AnimatedBalanceProps) {
  const reducir = useReducedMotion()
  const [hidden, setHidden] = useState(false)
  const [flash, setFlash] = useState<"up" | "down" | null>(null)
  const [diff, setDiff] = useState<number | null>(null)
  const prevValue = useRef(value)
  // El saldo arranca en 0 mientras carga y recién después salta al valor
  // real — sin este guard, ESE salto disparaba el brillo + el globito de
  // diferencia cada vez que se entraba o refrescaba la página, como si
  // fuera un movimiento real. Se absorbe en silencio el primer cambio.
  const skipNextRef = useRef(true)

  useEffect(() => {
    try { setHidden(localStorage.getItem(CLAVE_OCULTO) === "1") } catch { /* sin almacenamiento */ }
  }, [])

  const alternarOculto = () => setHidden(v => {
    try { localStorage.setItem(CLAVE_OCULTO, v ? "0" : "1") } catch { /* sin almacenamiento */ }
    return !v
  })

  useEffect(() => {
    const prev = prevValue.current
    if (prev === value) return
    prevValue.current = value

    if (skipNextRef.current) {
      skipNextRef.current = false
      return
    }

    const direction = value > prev ? "up" : "down"
    setFlash(direction)
    setDiff(value - prev)

    const flashTimeout = setTimeout(() => setFlash(null), 1500)
    const diffTimeout = setTimeout(() => setDiff(null), 2000)

    return () => {
      clearTimeout(flashTimeout)
      clearTimeout(diffTimeout)
    }
  }, [value])

  const negativo = value < 0

  return (
    <div className={cn("relative shrink-0", className)}>
      <Link href="/gestion?tab=billetera" aria-label={tr("{0}: ver mi Billetera", [label])}
        className={cn(
          "group relative flex items-center gap-2 overflow-hidden rounded-2xl border pl-2 pr-2.5 sm:pr-2 py-1.5 sm:py-2 shadow-sm transition-all duration-300 active:scale-[0.97]",
          "bg-gradient-to-br from-kiri-emerald/15 via-card to-card",
          flash === "up" && "border-emerald-400 shadow-emerald-500/25 shadow-md",
          flash === "down" && "border-red-400 shadow-red-500/25 shadow-md",
          !flash && "border-kiri-emerald/25 hover:border-kiri-emerald/50",
        )}>
        {/* Brillo que cruza la tarjeta cada tanto */}
        {!reducir && (
          <motion.span aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/15 to-transparent"
            animate={{ x: ["0%", "400%"] }} transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 5, ease: "easeInOut" }} />
        )}

        {/* Billetera que late */}
        <motion.span
          animate={reducir ? undefined : flash ? { scale: [1, 1.25, 1], rotate: [0, -10, 0] } : { scale: [1, 1.06, 1] }}
          transition={flash ? { duration: 0.5 } : { duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          className={cn("flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl",
            flash === "down" || negativo ? "bg-red-500/15 text-red-500" : "bg-kiri-emerald/20 text-kiri-emerald dark:text-kiri-spring")}>
          <Wallet className="h-4 w-4" />
        </motion.span>

        <span className="min-w-0 text-left">
          <span className={cn(
            "flex items-center gap-1 whitespace-nowrap text-[10px] font-semibold transition-colors duration-300",
            flash === "up" ? "text-emerald-600 dark:text-emerald-400" : flash === "down" ? "text-red-600 dark:text-red-400" : "text-muted-foreground"
          )}>{label}{showToggle && <span className="w-3.5" aria-hidden />}</span>
          {hidden ? (
            <span className="block text-sm font-black leading-tight text-foreground">••••••</span>
          ) : (
            <OdometerAmount
              value={value}
              formatAmount={formatAmount}
              className={cn(
                "block text-sm font-black leading-tight transition-colors duration-300",
                flash === "up" && "text-emerald-600 dark:text-emerald-400",
                (flash === "down" || (!flash && negativo)) && "text-red-600 dark:text-red-400",
                !flash && !negativo && "text-foreground",
              )}
            />
          )}
        </span>
        <ChevronRight className="hidden sm:block h-3.5 w-3.5 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5" />
      </Link>

      {/* El ojito va aparte del enlace: ocultar no te saca de la pantalla */}
      {showToggle && (
        <button type="button" onClick={alternarOculto} aria-label={hidden ? tr("Mostrar saldo") : tr("Ocultar saldo")}
          className="absolute right-1.5 sm:right-6 top-1 sm:top-1.5 z-10 p-0.5 text-muted-foreground/60 hover:text-muted-foreground">
          {hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
        </button>
      )}

      {/* Indicador de diferencia */}
      {diff !== null && !hidden && (
        <p className={cn(
          "absolute -bottom-4 left-1/2 -translate-x-1/2 text-[9px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap animate-in fade-in zoom-in-95 duration-200",
          diff > 0 ? "text-emerald-600 bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-300" : "text-red-600 bg-red-100 dark:bg-red-900/40 dark:text-red-300"
        )}>
          {diff > 0 ? `+${formatAmount(diff)}` : `-${formatAmount(Math.abs(diff))}`}
        </p>
      )}
    </div>
  )
}
