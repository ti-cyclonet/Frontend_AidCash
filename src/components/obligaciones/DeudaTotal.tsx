"use client"

/**
 * Deuda total, discreta, bajo el título de Obligaciones: todo lo que se debe
 * hoy (saldo de las deudas + lo que falta en Social). Asusta ver la cifra
 * todo el tiempo, así que se puede ocultar con el ojo (se recuerda) y al
 * tocarla muestra de qué está hecha. Cálculo en lib/proximo-periodo.ts.
 */
import { useEffect, useMemo, useState } from "react"
import { Eye, EyeOff } from "lucide-react"
import { useFinanceData } from "@/hooks/use-finance-data"
import { deudaTotal } from "@/lib/proximo-periodo"
import { tr } from "@/lib/i18n"
import type { Loan } from "@/lib/types"

const CLAVE = "kiri_deuda_total_oculta"

export function DeudaTotal({ formatAmount }: { formatAmount: (n: number) => string }) {
  const { debts, prestamosQueDebo, compartidasQueDebo } = useFinanceData()
  const [oculta, setOculta] = useState(false)
  const [detalle, setDetalle] = useState(false)
  useEffect(() => { setOculta(localStorage.getItem(CLAVE) === "1") }, [])
  const cambiar = () => {
    setOculta(o => { localStorage.setItem(CLAVE, o ? "0" : "1"); return !o })
    setDetalle(false)
  }

  const d = useMemo(() => deudaTotal({ debts, prestamos: prestamosQueDebo as Loan[], compartidas: compartidasQueDebo }), [debts, prestamosQueDebo, compartidasQueDebo])
  if (d.total <= 0) return <p className="text-muted-foreground text-xs sm:text-sm leading-snug line-clamp-2">{tr("Gestiona tus compromisos y gastos.")}</p>

  return (
    <div className="text-xs sm:text-sm leading-snug">
      <div className="flex items-start gap-1.5 text-muted-foreground">
        <button type="button" onClick={() => !oculta && setDetalle(v => !v)} className="min-w-0 text-left" aria-expanded={detalle}>
          {tr("Deuda total")}{" "}
          <strong className="tabular-nums text-foreground/80 whitespace-nowrap">{oculta ? "••••••" : formatAmount(d.total)}</strong>
        </button>
        <button type="button" onClick={cambiar} className="p-1 -m-1 mt-px shrink-0 hover:text-foreground" aria-label={oculta ? tr("Mostrar deuda total") : tr("Ocultar deuda total")}>
          {oculta ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        </button>
      </div>
      {detalle && !oculta && (
        <p className="text-[11px] text-muted-foreground mt-0.5">
          {d.nDeudas === 1 ? tr("1 deuda: {0}", [formatAmount(d.deudas)]) : tr("{0} deudas: {1}", [d.nDeudas, formatAmount(d.deudas)])}
          {d.social > 0 && <>{" · "}{tr("en Social: {0}", [formatAmount(d.social)])}</>}
          {" · "}{tr("cada pago la baja")}
        </p>
      )}
    </div>
  )
}
