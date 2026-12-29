"use client"

/**
 * Plata que pasó de una cuenta del usuario a otra: llegan dos alertas (sale de
 * un banco, entra a otro) y aquí se muestran como un solo movimiento, que no
 * cuenta como gasto ni como ingreso.
 */
import { useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { ArrowLeftRight, Banknote, Check, Landmark, Loader2, Undo2 } from "lucide-react"
import type { TraspasoBanco } from "@/lib/api-client"
import { localeFecha, tr } from "@/lib/i18n"
import { vibrar } from "@/lib/nativo"

export function TarjetaTraspaso({ t, formatAmount, onConfirmar, onSeparar }: {
  t: TraspasoBanco
  formatAmount: (n: number) => string
  onConfirmar: (t: TraspasoBanco) => Promise<boolean>
  onSeparar: (t: TraspasoBanco) => Promise<void>
}) {
  const reducir = useReducedMotion()
  const [ocupado, setOcupado] = useState<"si" | "no" | null>(null)
  const cuando = new Date(t.salida.fecha).toLocaleDateString(localeFecha(), { weekday: "long", day: "numeric", month: "long" })
  const cuenta = (m: TraspasoBanco["salida"], texto: string) => (
    <span className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-background text-kiri-emerald shadow-sm"><Landmark className="h-5 w-5" /></span>
      <span className="line-clamp-2 w-full text-[12px] font-bold leading-tight lg:text-[13px]">{m.banco}</span>
      <span className="text-[11px] text-muted-foreground">{texto}{m.ultimos4 ? ` · *${m.ultimos4}` : ""}</span>
    </span>
  )
  return (
    <motion.li layout="position" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40, height: 0, marginTop: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className="space-y-3 overflow-hidden rounded-3xl border border-kiri-emerald/30 bg-kiri-emerald/[0.07] p-4 lg:p-5">
      <div className="flex items-center gap-2 text-[13px] font-bold"><ArrowLeftRight className="h-4 w-4 shrink-0 text-kiri-emerald" />{tr("Pasaste plata entre tus cuentas")}</div>
      <div className="flex items-start gap-2">
        {cuenta(t.salida, tr("Salió"))}
        <span className="relative mt-1 flex w-24 shrink-0 flex-col items-center lg:w-40">
          <span className="text-lg font-black tabular-nums leading-tight">{formatAmount(t.monto)}</span>
          <span className="relative mt-1 h-4 w-full">
            <span className="absolute left-0 right-0 top-1/2 border-t-2 border-dashed border-kiri-emerald/40" />
            <motion.span className="absolute top-1/2 -mt-2.5 text-kiri-emerald" initial={{ left: "40%" }}
              animate={reducir ? undefined : { left: ["0%", "80%"], opacity: [0, 1, 1, 0] }} transition={{ duration: 1.8, repeat: Infinity, repeatDelay: 0.8, ease: "easeInOut" }}>
              <Banknote className="h-5 w-5 fill-background" />
            </motion.span>
          </span>
        </span>
        {cuenta(t.entrada, tr("Entró"))}
      </div>
      <p className="text-center text-[12px] text-muted-foreground"><span className="inline-block first-letter:uppercase">{cuando}</span> · {tr("no cuenta como gasto ni como ingreso")}</p>
      {t.yaRegistrado && (
        <p className="flex items-start gap-1.5 rounded-xl bg-background/70 px-3 py-2 text-[12px] leading-snug">
          <Undo2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-kiri-emerald" />
          {t.yaRegistrado.lado === "gasto"
            ? tr("Ya habías anotado la salida como gasto: al confirmar lo quitamos y esa plata vuelve a tu billetera.")
            : tr("Ya habías anotado la entrada como ingreso: al confirmar lo quitamos para que no se sume dos veces.")}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" disabled={!!ocupado} onClick={async () => { setOcupado("no"); await onSeparar(t); setOcupado(null) }}
          className="flex h-11 items-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-background px-3 text-[13px] font-medium disabled:opacity-50">
          {ocupado === "no" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{tr("No, son dos")}
        </button>
        <button type="button" disabled={!!ocupado} onClick={async () => { setOcupado("si"); vibrar("toque"); if (!(await onConfirmar(t))) setOcupado(null) }}
          className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-kiri-emerald text-[13px] font-semibold text-white disabled:opacity-60">
          {ocupado === "si" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{tr("Sí, es mi plata")}
        </button>
      </div>
    </motion.li>
  )
}
