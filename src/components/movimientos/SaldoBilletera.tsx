"use client"

/**
 * Lo que hay en la billetera, a la vista mientras se registran los movimientos:
 * al registrar uno, el saldo cambia ahí mismo y se ve cuánto subió o bajó.
 */
import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ChevronRight, Wallet } from "lucide-react"
import { userApi } from "@/lib/api-client"
import { tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export function SaldoBilletera({ formatAmount }: { formatAmount: (n: number) => string }) {
  const reducir = useReducedMotion()
  const [saldo, setSaldo] = useState<number | null>(null)
  const [cambio, setCambio] = useState<{ n: number; monto: number } | null>(null)
  const previo = useRef<number | null>(null)

  useEffect(() => {
    let vivo = true
    const cargar = () => userApi.getWallet().then(({ data }) => {
      if (!vivo || !data) return
      const nuevo = data.wallet.cashBalance, antes = previo.current
      previo.current = nuevo
      setSaldo(nuevo)
      if (antes !== null && Math.abs(nuevo - antes) >= 1) setCambio(c => ({ n: (c?.n ?? 0) + 1, monto: nuevo - antes }))
    })
    cargar()
    window.addEventListener("kiri:wallet-updated", cargar)
    return () => { vivo = false; window.removeEventListener("kiri:wallet-updated", cargar) }
  }, [])
  useEffect(() => {
    if (!cambio) return
    const t = window.setTimeout(() => setCambio(null), 4000)
    return () => window.clearTimeout(t)
  }, [cambio])

  if (saldo === null) return null
  return (
    <Link href="/gestion?tab=billetera" className="flex items-center gap-3 rounded-2xl border border-border bg-card px-3.5 py-2.5 transition-colors hover:border-kiri-emerald/40">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-kiri-emerald/10 text-kiri-emerald dark:text-emerald-400"><Wallet className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12px] font-semibold text-muted-foreground">{tr("En tu billetera")}</span>
        <motion.span key={saldo} initial={reducir ? false : { scale: 1.08 }} animate={{ scale: 1 }} aria-live="polite" className={cn("block origin-left whitespace-nowrap text-[17px] font-black leading-tight tabular-nums", saldo < 0 && "text-rose-600 dark:text-rose-400")}>{formatAmount(saldo)}</motion.span>
      </span>
      <AnimatePresence>
        {cambio && (
          <motion.span key={cambio.n} initial={{ opacity: 0, x: reducir ? 0 : 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
            className={cn("shrink-0 rounded-full px-2.5 py-1 text-[12.5px] font-bold tabular-nums", cambio.monto > 0 ? "bg-kiri-emerald/15 text-kiri-emerald dark:text-emerald-400" : "bg-rose-500/12 text-rose-700 dark:text-rose-300")}>
            {cambio.monto > 0 ? "+" : "−"}{formatAmount(Math.abs(cambio.monto))}
          </motion.span>
        )}
      </AnimatePresence>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
    </Link>
  )
}
