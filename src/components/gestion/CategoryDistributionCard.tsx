"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts"
import { ArrowRight } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { useAppContext } from "@/lib/app-context"
import { useBudgetCategories, useCategoryResumen } from "@/hooks/use-budget-categories"
import { tr } from "@/lib/i18n"

/**
 * "Distribución por categoría" — gasto del periodo actual por categoría de
 * presupuesto. Lee el resumen calculado en el servidor, así que el número es
 * el mismo en Dashboard, Balance y Presupuesto. `verMas` agrega el botón que
 * lleva a la pantalla con el detalle.
 */
export function CategoryDistributionCard({ verMas }: { verMas?: { href: string; label: string } }) {
  const { formatAmount } = useAppContext()
  const { budgetCategories } = useBudgetCategories()
  const { resumen, loading } = useCategoryResumen("periodo")

  const data = useMemo(
    () => (resumen?.categorias ?? []).map(c => ({ name: c.nombre, value: c.gastado, color: c.color })).filter(c => c.value > 0),
    [resumen],
  )
  const total = data.reduce((a, c) => a + c.value, 0)
  // La categoría tocada se muestra en el centro del anillo (antes salía un
  // globito que tapaba el total y se veía montado encima de los números)
  const [activa, setActiva] = useState<number | null>(null)
  const sel = activa !== null ? data[activa] : null

  return (
    <Card className="border-none bg-card shadow-sm rounded-2xl">
      <CardContent className="p-5">
        <div className="flex items-center justify-between mb-3 gap-2">
          <h2 className="font-bold text-sm">{tr("Distribución por categoría")}</h2>
          {verMas && (
            <Link href={verMas.href} className="text-[10px] font-bold text-kiri-emerald hover:underline flex items-center gap-1 shrink-0">
              {verMas.label} <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>
        {loading ? (
          <div className="h-[150px] rounded-xl bg-muted/20 animate-pulse" />
        ) : data.length > 0 ? (
          <div className="grid grid-cols-2 gap-4 items-center">
            <div className="h-[150px] relative [&_*:focus]:outline-none" onMouseLeave={() => setActiva(null)}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data} dataKey="value" nameKey="name" innerRadius={44} outerRadius={62} paddingAngle={3}
                    onMouseEnter={(_, i) => setActiva(i)} onClick={(_, i) => setActiva(v => (v === i ? null : i))}>
                    {data.map((c, i) => (
                      <Cell key={i} fill={c.color} stroke="none" opacity={activa === null || activa === i ? 1 : 0.35} style={{ cursor: "pointer", transition: "opacity .2s" }} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-8 text-center">
                {sel ? (
                  <>
                    <span className="text-[9px] font-bold truncate max-w-full" style={{ color: sel.color }}>{sel.name}</span>
                    <span className="text-xs font-black leading-tight">{formatAmount(sel.value)}</span>
                    <span className="text-[9px] text-muted-foreground">{total > 0 ? Math.round((sel.value / total) * 100) : 0}%</span>
                  </>
                ) : (
                  <>
                    <span className="text-[9px] text-muted-foreground">{tr("Total")}</span>
                    <span className="text-xs font-black leading-tight">{formatAmount(total)}</span>
                  </>
                )}
              </div>
            </div>
            <div className="space-y-2">
              {data.map((c, i) => (
                <button type="button" key={c.name} onClick={() => setActiva(v => (v === i ? null : i))}
                  className={`w-full flex items-center gap-2 text-left transition-opacity ${activa === null || activa === i ? "" : "opacity-40"}`}>
                  <div className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-bold truncate">{c.name}</p>
                    <p className="text-[9px] text-muted-foreground">{formatAmount(c.value)}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : budgetCategories.length === 0 ? (
          <div className="h-[150px] flex flex-col items-center justify-center gap-2 text-center px-4">
            <p className="text-muted-foreground text-xs">{tr("Aún no has creado categorías de presupuesto.")}</p>
            <Link href="/gestion" className="text-[10px] font-bold text-kiri-emerald hover:underline">{tr("Crear una categoría →")}</Link>
          </div>
        ) : (
          <div className="h-[150px] flex items-center justify-center text-muted-foreground text-xs">{tr("Sin gasto registrado en tus categorías este periodo")}</div>
        )}
      </CardContent>
    </Card>
  )
}
