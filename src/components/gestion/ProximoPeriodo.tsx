"use client"

/**
 * "Próximo período" en Billetera: una línea que, al tocarla, muestra la lista
 * de lo que toca pagar en la quincena (o el mes) que sigue — deudas, gastos
 * fijos, préstamos de Social y la parte de obligaciones compartidas — y si el
 * sueldo de ese periodo alcanza. Cálculo en lib/proximo-periodo.ts.
 */
import { useMemo, useState } from "react"
import { CalendarClock, ChevronRight, HandCoins, Landmark, Receipt, Users } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useAppContext } from "@/lib/app-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import { obligacionesProximoPeriodo, type TipoItemProximo } from "@/lib/proximo-periodo"
import { getPeriodRangeLabel } from "@/lib/period-filter"
import { ingresoDelPeriodo, type PerfilIngreso } from "@/lib/ingresos"
import { localeFecha, tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { Loan } from "@/lib/types"

const TIPOS: Record<TipoItemProximo, { icono: typeof Landmark; etiqueta: () => string; clase: string }> = {
  deuda: { icono: Landmark, etiqueta: () => tr("Deuda"), clase: "bg-rose-500/10 text-rose-600 dark:text-rose-400" },
  fijo: { icono: Receipt, etiqueta: () => tr("Gasto fijo"), clase: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
  prestamo: { icono: HandCoins, etiqueta: () => tr("Préstamo en Social"), clase: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  compartida: { icono: Users, etiqueta: () => tr("Tu parte compartida"), clase: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
}

export function ProximoPeriodo({ formatAmount }: { formatAmount: (n: number) => string }) {
  const { incomeFrequency, diasCobro, perfilIngreso } = useAppContext()
  const { debts, fixedExpenses, prestamosQueDebo, compartidasQueDebo } = useFinanceData()
  const [abierto, setAbierto] = useState(false)

  const proximo = useMemo(() => obligacionesProximoPeriodo({
    debts, fixedExpenses, prestamos: prestamosQueDebo as Loan[], compartidas: compartidasQueDebo, frequency: incomeFrequency, diasCobro,
  }), [debts, fixedExpenses, prestamosQueDebo, compartidasQueDebo, incomeFrequency, diasCobro])

  const etiqueta = getPeriodRangeLabel(incomeFrequency, diasCobro, proximo.rango.start)
  const ingreso = perfilIngreso ? ingresoDelPeriodo(perfilIngreso as PerfilIngreso, proximo.rango.start) : 0
  const queda = ingreso - proximo.total
  const fecha = (f: Date) => f.toLocaleDateString(localeFecha(), { weekday: "short", day: "numeric", month: "short" })

  return (
    <>
      <button type="button" onClick={() => setAbierto(true)}
        className="w-full flex items-center gap-2 rounded-full bg-muted/40 hover:bg-muted/70 active:scale-[0.99] transition px-4 py-2 text-[11px] text-muted-foreground text-left">
        <CalendarClock className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{tr("Próximo período ({0})", [etiqueta])}</span>
        <strong className="ml-auto shrink-0 tabular-nums text-foreground/80">{proximo.total > 0 ? formatAmount(proximo.total) : tr("Sin pagos")}</strong>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" />
      </button>

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="max-w-md max-h-[88dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{tr("Próximo período")}</DialogTitle>
            <DialogDescription className="first-letter:uppercase">{etiqueta}</DialogDescription>
          </DialogHeader>

          {/* Resumen: lo que toca pagar y si alcanza el sueldo de ese periodo */}
          <div className="rounded-2xl bg-muted/40 p-4 space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm text-muted-foreground">{tr("Te toca pagar")}</p>
              <p className="text-2xl font-black tabular-nums">{formatAmount(proximo.total)}</p>
            </div>
            {ingreso > 0 && proximo.total > 0 && (
              <>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <p className="text-muted-foreground">{tr("Te entra (tu ingreso de ese periodo)")}</p>
                  <p className="font-semibold tabular-nums">{formatAmount(ingreso)}</p>
                </div>
                <div className={cn("rounded-xl px-3 py-2 text-sm font-semibold flex items-baseline justify-between gap-3",
                  queda >= 0 ? "bg-kiri-emerald/10 text-kiri-emerald" : "bg-rose-500/10 text-rose-600 dark:text-rose-400")}>
                  <p>{queda >= 0 ? tr("Te quedarían después de pagar") : tr("Te faltarían")}</p>
                  <p className="tabular-nums">{formatAmount(Math.abs(queda))}</p>
                </div>
                <p className="text-[11px] text-muted-foreground">{queda >= 0
                  ? tr("Las obligaciones se llevan el {0}% de tu ingreso de ese periodo.", [Math.round((proximo.total / ingreso) * 100)])
                  : tr("Con tu ingreso no alcanza para todo: piensa desde ya qué puedes adelantar, mover o negociar.")}</p>
              </>
            )}
          </div>

          {proximo.items.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">{tr("No tienes pagos en ese periodo.")}</p>
          ) : (
            <ul className="space-y-2">
              {proximo.items.map(i => {
                const t = TIPOS[i.tipo]
                const Icono = t.icono
                const conQuien = i.conQuien && i.conQuien.trim().toLowerCase() !== i.nombre.trim().toLowerCase() ? i.conQuien : null
                return (
                  <li key={i.clave} className="flex items-center gap-3 rounded-2xl border border-border px-3 py-2.5">
                    <div className={cn("h-9 w-9 rounded-xl flex items-center justify-center shrink-0", t.clase)}>
                      <Icono className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{i.nombre}</p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {t.etiqueta()}{conQuien ? ` · ${conQuien}` : ""}{i.fecha ? ` · ${fecha(i.fecha)}` : ""}
                      </p>
                    </div>
                    <p className="text-sm font-bold tabular-nums shrink-0">{formatAmount(i.monto)}</p>
                  </li>
                )
              })}
            </ul>
          )}

          {proximo.items.length > 0 && (
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {(Object.keys(TIPOS) as TipoItemProximo[]).filter(k => proximo.porTipo[k] > 0).map(k => (
                <div key={k} className="rounded-xl bg-muted/40 px-3 py-2">
                  <p className="text-muted-foreground">{TIPOS[k].etiqueta()}</p>
                  <p className="font-bold tabular-nums text-sm">{formatAmount(proximo.porTipo[k])}</p>
                </div>
              ))}
            </div>
          )}

          <p className="text-[11px] text-muted-foreground">{tr("Calculado con tus cuotas de hoy. Lo que adelantes antes baja de aquí; lo vencido y lo de este periodo está en Balance obligaciones.")}</p>
        </DialogContent>
      </Dialog>
    </>
  )
}
