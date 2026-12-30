"use client"

import { eaAMensual, pareceAnual } from "@/lib/tasas"
import { tr } from "@/lib/i18n"

/** Si la tasa "mensual" es altísima, casi siempre es la anual del extracto: se ofrece convertirla. */
export function AvisoTasaAnual({ valor, onUsar }: { valor: string | undefined; onUsar: (v: string) => void }) {
  const t = Number((valor ?? "").replace(",", "."))
  if (!(t > 0) || !pareceAnual(t)) return null
  const mensual = (Math.round(eaAMensual(t) * 100) / 100).toLocaleString("es-CO")
  return (
    <div className="space-y-1.5 rounded-xl bg-amber-500/10 p-2.5 text-[11px] leading-snug">
      <p>{tr("{0}% al mes es muy alto. ¿Es la tasa anual (E.A.) de tu extracto?", [t.toLocaleString("es-CO")])}</p>
      <button type="button" onClick={() => onUsar(mensual)} className="rounded-lg bg-amber-500/20 px-2.5 py-1.5 font-bold text-amber-900 dark:text-amber-200">{tr("Sí, usar {0}% mensual", [mensual])}</button>
    </div>
  )
}
