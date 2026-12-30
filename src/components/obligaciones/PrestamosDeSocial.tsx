"use client"

/**
 * Los préstamos de Social dentro de Obligaciones: lo que debo (pestaña Deudas)
 * y lo que me deben (pestaña Me deben). Una fila por persona; tocarla lleva a
 * Social con sus préstamos abiertos, que es donde se abonan y se confirman.
 */
import { useRouter } from "next/navigation"
import { BellRing, ChevronRight, Users } from "lucide-react"
import { UserAvatar } from "@/components/social/UserAvatar"
import { agruparPorPersona } from "@/components/social/PorPersona"
import { fechaDelPrestamo, prestamoEnPeriodo } from "@/lib/obligaciones-pendientes"
import type { Loan } from "@/lib/types"
import { localeFecha, tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export const hoy = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()) }
/** Ya pasó la fecha en que quedó de pagar */
export const estaVencido = (l: Loan) => { const f = fechaDelPrestamo(l); return !!f && f < hoy() }

export function PrestamosDeSocial({ prestamos, lado, rango, formatAmount }: {
  prestamos: Loan[]
  lado: "debo" | "me_deben"
  /** El periodo actual: para decir si el pago suma en él (solo lo que debo) */
  rango?: { start: Date; end: Date }
  formatAmount: (n: number) => string
}) {
  const router = useRouter()
  if (!prestamos.length) return null
  const debo = lado === "debo"
  const grupos = agruparPorPersona(prestamos, l => (debo ? l.lender : l.borrower) ?? null, { id: "?", nombre: tr("Otra persona") })
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 px-1 text-[11px] font-bold text-muted-foreground"><Users className="h-3.5 w-3.5" />{debo ? tr("Lo que debes en Social") : tr("Te deben en Social")}</p>
      {grupos.map(({ persona, items }) => {
        const total = items.reduce((a, l) => a + l.amount, 0), falta = items.reduce((a, l) => a + l.remainingAmount, 0)
        const proxima = items.map(l => ({ l, f: fechaDelPrestamo(l) })).filter((x): x is { l: Loan; f: Date } => !!x.f).sort((a, b) => a.f.getTime() - b.f.getTime())[0]
        const enPeriodo = !!rango && items.some(l => prestamoEnPeriodo(l, rango) > 0)
        const vencido = !!proxima && proxima.f < hoy()
        const cuando = proxima?.f.toLocaleDateString(localeFecha(), { day: "numeric", month: "short" }) ?? ""
        const porConfirmar = debo ? 0 : items.flatMap(l => l.payments ?? []).filter(p => p.status === "PENDING_CONFIRMATION").reduce((a, p) => a + Number(p.monto), 0)
        const linea = !proxima ? (debo ? tr("Sin fecha: no suma en el periodo") : tr("Sin fecha de pago"))
          : vencido ? tr("Se venció el {0}", [cuando])
          : debo && enPeriodo ? tr("El {0} · suma en este periodo", [cuando])
          : tr("Próximo pago el {0}", [cuando])
        return (
          <button key={persona.id} type="button" onClick={() => router.push(persona.id === "?" ? "/social?tab=loans" : `/social?tab=loans&persona=${persona.id}`)}
            className={cn("w-full rounded-2xl bg-card p-4 text-left shadow-sm transition-all hover:ring-2 hover:ring-cyclon-lavender/30", vencido && "ring-1 ring-red-500/40")}>
            <span className="flex items-center gap-3">
              <UserAvatar nombre={persona.nombre} avatarUrl={persona.avatarUrl} className="h-11 w-11 shrink-0" fallbackClassName="bg-cyclon-lavender/15 text-cyclon-lavender" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{persona.nombre}</span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {items.length === 1 ? tr("1 préstamo") : tr("{0} préstamos", [items.length])}{" · "}
                  <span className={cn("font-bold", debo ? "text-amber-600 dark:text-amber-400" : "text-sky-700 dark:text-sky-300")}>{debo ? tr("Le debes {0}", [formatAmount(falta)]) : tr("Te debe {0}", [formatAmount(falta)])}</span>
                </span>
                <span className={cn("block truncate text-[10.5px] font-semibold", vencido ? "text-red-600 dark:text-red-400" : enPeriodo ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>{linea}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </span>
            {total > 0 && falta < total && (
              <span aria-hidden className="mt-3 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-kiri-emerald" style={{ width: `${Math.round(((total - falta) / total) * 100)}%` }} /></span>
            )}
            {porConfirmar > 0 && (
              <span className="mt-3 flex items-center gap-2 rounded-xl bg-amber-400/15 px-3 py-2 text-[12px] font-bold text-amber-800 dark:text-amber-300"><BellRing className="h-3.5 w-3.5 shrink-0" />{tr("Dice que te abonó {0}: confírmalo", [formatAmount(porConfirmar)])}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
