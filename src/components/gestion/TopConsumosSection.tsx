"use client"

import { useState, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { impulseApi, TopConsumoItem } from "@/lib/api-client"
import { useAppContext } from "@/lib/app-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import { Info, TrendingDown } from "lucide-react"
import { cn } from "@/lib/utils"
import Link from "next/link"
import { tr } from "@/lib/i18n"
import { JardinConsumos, SUPERFICIE } from "@/components/presupuesto/jardinPresupuesto"
import { iconoDeGasto } from "@/components/iconos/IconoKiri"

// Colores para las barras (degradado por posición)
const BAR_COLORS = ["#ef4444", "#f97316", "#f59e0b", "#3b82f6", "#6366f1"]



/**
 * Sección "Top Mayores Consumos" para la vista general de presupuesto.
 * Muestra los 5 ítems en los que más se ha gastado en el periodo, con barras de progreso.
 */
export function TopConsumosSection() {
  const { formatAmount } = useAppContext()
  const { impulseExpenses } = useFinanceData()
  const [items, setItems] = useState<TopConsumoItem[]>([])
  const [totalGastado, setTotalGastado] = useState(0)
  const [loading, setLoading] = useState(true)
  // "periodo" = tu quincena/mes de ingreso actual; "mes" = el mes calendario
  // completo. Para un usuario quincenal el periodo es solo media quincena de
  // gastos, y el top parecía "no traer toda la información".
  const [alcance, setAlcance] = useState<'periodo' | 'mes'>('periodo')

  // Se recarga al registrar/borrar/reclasificar un gasto (impulseExpenses
  // cambia) — antes solo se cargaba al montar y se quedaba desactualizado.
  useEffect(() => {
    impulseApi.topConsumos({ limit: 5, alcance }).then(({ data }) => {
      if (data) {
        setItems(data.items)
        setTotalGastado(data.totalGastado)
      }
      setLoading(false)
    })
  }, [alcance, impulseExpenses])

  if (loading) {
    return (
      <Card className="border-none bg-card shadow-sm rounded-2xl animate-pulse">
        <CardContent className="p-5 h-[200px]" />
      </Card>
    )
  }

  if (items.length === 0 && alcance === 'periodo') return null

  // El máximo para escalar las barras
  const maxAmount = items.length > 0 ? items[0].totalGastado : 1
  const topTotal = items.reduce((sum, i) => sum + i.totalGastado, 0)

  return (
    <section className={cn(SUPERFICIE, "p-4 sm:p-5")}>
        {/* Header */}
        <div className="flex items-start justify-between gap-2 mb-1">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-black leading-tight">{tr("Top Mayores Consumos")}</h3>
            <span title={tr("Suma todos los registros del mismo consumo, aunque tengan distinta categoría o mayúsculas (ej. «InDriver» e «InDriver [Transporte]»).")}>
              <Info className="h-3.5 w-3.5 text-muted-foreground" />
            </span>
          </div>
          <div className="flex shrink-0 rounded-full bg-[#2D6A4F]/10 p-0.5 dark:bg-white/10">
            {(['periodo', 'mes'] as const).map(a => (
              <button key={a} onClick={() => setAlcance(a)}
                className={cn("px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors",
                  alcance === a ? "bg-kiri-emerald text-white shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                {a === 'periodo' ? tr("Este periodo") : tr("Este mes")}
              </button>
            ))}
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground mb-3">{tr("Tus 5 mayores consumos variables {0}", [alcance === 'periodo' ? tr("en el periodo actual") : tr("en el mes calendario")])}</p>
        {items.length === 0 && <p className="text-xs text-muted-foreground py-4 text-center">{tr("Sin gastos registrados en este rango.")}</p>}

        {/* Cada consumo es una planta: la más alta es donde más se fue la plata */}
        {items.length > 0 && (
          <JardinConsumos plantas={items.slice(0, 5).map((item, i) => ({
            nombre: item.nombre, monto: formatAmount(item.totalGastado), pct: item.porcentaje, cantidad: item.cantidad,
            alto: maxAmount > 0 ? item.totalGastado / maxAmount : 0, color: BAR_COLORS[i], icono: iconoDeGasto(item.nombre),
          }))} />
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 mt-4 pt-3 border-t border-[#2D6A4F]/10">
          <p className="text-[10px] text-muted-foreground">{tr("Total gastado en estos ítems:")}{" "}<strong className="text-foreground">{formatAmount(topTotal)}</strong>
            {totalGastado > 0 && (
              <span className="text-muted-foreground">{" "}{tr("({0}% del total gastado)", [Math.round((topTotal / totalGastado) * 100)])}</span>
            )}
          </p>
          <Link
            href="/balance"
            className="shrink-0 rounded-full bg-kiri-emerald/10 px-3 py-1.5 text-[10px] font-bold text-kiri-emerald dark:text-emerald-400 hover:bg-kiri-emerald/20 flex items-center gap-1"
          >
            <TrendingDown className="h-3 w-3" />{" "}{tr("Ver todos los gastos")}</Link>
        </div>
    </section>
  )
}
