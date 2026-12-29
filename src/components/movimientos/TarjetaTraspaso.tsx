"use client"

/**
 * Plata que pasó de una cuenta del usuario a otra: llegan dos alertas (sale de
 * un banco, entra a otro) y aquí se muestran como un solo movimiento, que no
 * cuenta como gasto ni como ingreso.
 */
import { useState } from "react"
import { Check, Landmark, Loader2, Undo2 } from "lucide-react"
import type { TraspasoBanco } from "@/lib/api-client"
import { tr } from "@/lib/i18n"
import { vibrar } from "@/lib/nativo"
import { cn } from "@/lib/utils"
import { BOTON, BOTON_SUAVE, TARJETA, Viaje } from "./Viaje"

export function TarjetaTraspaso({ t, formatAmount, onConfirmar, onSeparar }: {
  t: TraspasoBanco
  formatAmount: (n: number) => string
  onConfirmar: (t: TraspasoBanco) => Promise<boolean>
  onSeparar: (t: TraspasoBanco) => Promise<void>
}) {
  const [ocupado, setOcupado] = useState<"si" | "no" | null>(null)
  const detalle = (texto: string, u: string | null) => u ? `${texto} · *${u}` : texto
  return (
    <div className={cn(TARJETA, "space-y-4")}>
      <Viaje
        de={{ icono: Landmark, titulo: t.salida.banco, detalle: detalle(tr("Salió"), t.salida.ultimos4), color: "#0ea5e9" }}
        a={{ icono: Landmark, titulo: t.entrada.banco, detalle: detalle(tr("Entró"), t.entrada.ultimos4), color: "#2d6a4f" }} />
      <div className="text-center">
        <p className="text-3xl font-black tabular-nums leading-tight">{formatAmount(t.monto)}</p>
        <p className="text-[15px] font-bold">{tr("¿Pasaste plata entre tus cuentas?")}</p>
        <p className="mt-0.5 text-[12px] text-muted-foreground">{tr("Si es tuya, no cuenta como gasto ni como ingreso.")}</p>
      </div>
      {t.yaRegistrado && (
        <p className="flex items-start gap-2 rounded-2xl bg-muted/50 px-3 py-2.5 text-[12px] leading-snug">
          <Undo2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-kiri-emerald" />
          {t.yaRegistrado.lado === "gasto" ? tr("La habías anotado como gasto: lo quitamos y vuelve a tu billetera.") : tr("La habías anotado como ingreso: lo quitamos para no sumarla dos veces.")}
        </p>
      )}
      <div className="flex gap-2.5 pb-1">
        <button type="button" disabled={!!ocupado} className={BOTON_SUAVE}
          onClick={async () => { setOcupado("no"); await onSeparar(t); setOcupado(null) }}>
          {ocupado === "no" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{tr("No, son dos")}
        </button>
        <button type="button" disabled={!!ocupado} className={cn(BOTON, "flex-1")}
          onClick={async () => { setOcupado("si"); vibrar("toque"); if (!(await onConfirmar(t))) setOcupado(null) }}>
          {ocupado === "si" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" strokeWidth={3} />}{tr("Sí, es mía")}
        </button>
      </div>
    </div>
  )
}
