"use client"

import { useEffect, useMemo, useState } from "react"
import { useAppContext } from "@/lib/app-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import { projectionsApi } from "@/lib/api-client"
import { calculateProjections, aMensual, promedioMensual, type ProjectionResult } from "@/lib/projections-logic"

/**
 * Datos reales para proyectar el futuro del usuario (ver lib/projections-logic.ts).
 *
 * Antes vivía dentro de la pestaña Proyecciones de Gestión; esa pestaña se
 * quitó y ahora las proyecciones las hace Kiri Coach en el chat (tarjeta
 * ProyeccionCard), con exactamente el mismo cálculo.
 */
export function useProyeccion() {
  const { income } = useAppContext()
  const { debts, fixedExpenses, totalAhorrado, extraIncomes, loading } = useFinanceData()
  const [movs, setMovs] = useState<{ gastos: { monto: number; fecha: string; hormiga: boolean }[]; ahorros: { monto: number; fecha: string }[] } | null>(null)

  // Movimientos de los últimos meses (la lista de gastos del hook solo trae el periodo actual)
  useEffect(() => {
    projectionsApi.movimientos().then(({ data }) => setMovs(data ?? { gastos: [], ahorros: [] }))
  }, [])

  const datos = useMemo(() => {
    const now = new Date()
    // `income` ya es MENSUAL (sueldo del mes; con ingresos variables, su estimación o su promedio real)
    const extrasRecurrentes = extraIncomes
      .filter(e => e.temporalidad === "indefinido" || (e.temporalidad === "definido" && (e.mesesRestantes ?? 0) > 0))
      .reduce((a, e) => a + e.monto, 0)
    const activas = debts.filter(d => d.estado !== "saldada" && d.saldoRestante > 0)
    const gastos = movs?.gastos ?? []
    return {
      ingresoMensual: income + extrasRecurrentes,
      deudas: activas.map(d => ({
        id: d.id, nombre: d.nombre, saldo: d.saldoRestante,
        cuotaMensual: aMensual(d.cuotaBase ?? d.cuotaPeriodo, d.frecuenciaPago),
        tasaMensual: d.tasaInteres ?? null,
      })),
      gastosFijosMensual: fixedExpenses.reduce((a, f) => a + aMensual(f.monto, f.frecuencia), 0),
      // Gastos con tarjeta ya vienen excluidos (están en la cuota de la tarjeta)
      gastoVariableMensual: Math.round(promedioMensual(gastos, now)),
      hormigaMensual: Math.round(promedioMensual(gastos.filter(g => g.hormiga), now)),
      ahorroMensualActual: Math.round(promedioMensual(movs?.ahorros ?? [], now)),
    }
  }, [income, extraIncomes, debts, fixedExpenses, movs])

  // Espera a obligaciones y movimientos: con datos a medias la sugerencia salía enorme
  const listo = !loading && movs !== null

  /**
   * Proyección con un aporte extra al mes (null = el que sugiere Kiri) y,
   * opcionalmente, recortando la mitad de los gastos hormiga.
   */
  const calcular = (aporte: number | null, meses: number, recortarHormiga: boolean): { base: ProjectionResult; proyeccion: ProjectionResult; aporte: number; extraHormiga: number } | null => {
    if (!listo || datos.ingresoMensual <= 0) return null
    const base = calculateProjections({ ...datos, ahorroInicial: totalAhorrado, aporteExtra: 0, meses })
    const elegido = aporte ?? base.aporteSugerido
    const extraHormiga = recortarHormiga ? Math.round(datos.hormigaMensual / 2) : 0
    const proyeccion = calculateProjections({ ...datos, ahorroInicial: totalAhorrado, aporteExtra: elegido + extraHormiga, meses })
    return { base, proyeccion, aporte: elegido, extraHormiga }
  }

  return { listo, datos, totalAhorrado, calcular }
}
