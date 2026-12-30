"use client"

/**
 * "Me pagaron": la plata que llegó es de alguien a quien el usuario le prestó
 * (en "Me deben" o en Social). Muestra cómo baja lo que esa persona debe, y
 * deja elegir a otra si Kiri no acertó.
 */
import { motion, useReducedMotion } from "framer-motion"
import { Check, Users } from "lucide-react"
import type { Deudor, MovimientoBanco } from "@/lib/api-client"
import { tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const AZUL = "#0ea5e9"

/** Lo que debía → lo que queda después de este pago */
export function BajaLoQueDebe({ m, deudor, yaAnotado, formatAmount }: { m: MovimientoBanco; deudor: Deudor | null; yaAnotado: boolean; formatAmount: (n: number) => string }) {
  const reducir = useReducedMotion()
  if (yaAnotado) return (
    <p className="flex items-center gap-2.5 rounded-2xl bg-sky-500/10 p-3 text-[12.5px] font-semibold leading-snug">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-white"><Check className="h-4 w-4" strokeWidth={3} /></span>
      {tr("Ya habías anotado este pago. Confírmalo y no se suma otra vez.")}
    </p>
  )
  if (!deudor) return null
  const queda = Math.max(0, deudor.saldo - m.monto), sobra = Math.max(0, m.monto - deudor.saldo)
  return (
    <div className="space-y-2 rounded-2xl bg-sky-500/10 p-3.5">
      <div className="flex items-end justify-between gap-3">
        <span className="min-w-0"><span className="block text-[11px] text-muted-foreground">{tr("Te debía")}</span><span className="block truncate text-[14px] font-bold tabular-nums">{formatAmount(deudor.saldo)}</span></span>
        <span className="min-w-0 text-right"><span className="block text-[11px] text-muted-foreground">{queda > 0 ? tr("Queda debiendo") : tr("Queda")}</span>
          <span className={cn("block truncate text-[17px] font-black tabular-nums", queda > 0 ? "text-sky-700 dark:text-sky-300" : "text-kiri-emerald dark:text-emerald-400")}>{queda > 0 ? formatAmount(queda) : tr("A paz y salvo")}</span></span>
      </div>
      <div aria-hidden className="h-2.5 overflow-hidden rounded-full bg-background">
        <motion.div key={deudor.clave} className="h-full rounded-full" style={{ backgroundColor: AZUL }} initial={{ width: reducir ? `${(queda / deudor.saldo) * 100}%` : "100%" }}
          animate={{ width: `${(queda / deudor.saldo) * 100}%` }} transition={{ delay: 0.45, duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} />
      </div>
      {sobra > 0 && <p className="text-[12px] font-semibold">{tr("Te mandó {0} de más: eso queda como plata extra.", [formatAmount(sobra)])}</p>}
    </div>
  )
}

/** ¿Quién te pagó? */
export function ElegirDeudor({ deudores, clave, onElegir, formatAmount }: { deudores: Deudor[]; clave: string | null; onElegir: (clave: string) => void; formatAmount: (n: number) => string }) {
  return (
    <div className="grid max-h-60 gap-1.5 overflow-y-auto" role="radiogroup" aria-label={tr("¿Quién te pagó?")}>
      {deudores.map(d => {
        const activo = d.clave === clave
        return (
          <button key={d.clave} type="button" role="radio" aria-checked={activo} onClick={() => onElegir(d.clave)}
            className={cn("flex min-h-12 items-center gap-2.5 rounded-xl border-2 bg-background px-2.5 py-1.5 text-left transition-colors", activo ? "border-kiri-emerald" : "border-transparent hover:border-kiri-emerald/40")}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-500 text-[14px] font-black text-white">{d.persona.trim().charAt(0).toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-bold">{d.persona}</span>
              <span className="flex items-center gap-1 text-[11.5px] text-muted-foreground">{tr("Te debe {0}", [formatAmount(d.saldo)])}{d.origen === "social" && <><span aria-hidden>·</span><Users className="h-3 w-3" />{tr("Social")}</>}</span>
            </span>
            {activo && <Check className="h-4 w-4 shrink-0 text-kiri-emerald" strokeWidth={3} />}
          </button>
        )
      })}
    </div>
  )
}
