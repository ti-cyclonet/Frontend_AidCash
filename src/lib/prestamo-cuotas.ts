/**
 * Préstamos de Social a cuotas (misma lógica que Backend lib/loan-cuotas.ts).
 * `fechaCompromiso` es la fecha de la primera cuota; las demás caen cada
 * quincena (+15 días, alternando) o cada mes. Lo pagado va cubriendo las
 * cuotas en orden.
 */
export type FrecuenciaCuotas = "quincenal" | "mensual"

export interface PrestamoConCuotas {
  amount?: number | string
  remainingAmount: number | string
  fechaCompromiso?: string | null
  cuotas?: number | null
  frecuenciaCuotas?: string | null
  baseCuotas?: number | null
}

/** "YYYY-MM-DD" → Date local a medianoche */
function aFechaLocal(raw: string): Date {
  const [y, m, d] = raw.slice(0, 10).split("-").map(Number)
  return new Date(y, m - 1, d)
}

/** Fecha de la cuota `i` (0 = la primera), en hora local. */
export function fechaDeCuota(primera: Date, i: number, frecuencia: FrecuenciaCuotas): Date {
  const y = primera.getFullYear(), m = primera.getMonth(), d = primera.getDate()
  const meses = frecuencia === "quincenal" ? Math.floor(i / 2) : i
  const extra = frecuencia === "quincenal" && i % 2 === 1 ? 15 : 0
  const ultimo = new Date(y, m + meses + 1, 0).getDate()
  const f = new Date(y, m + meses, Math.min(d, ultimo))
  f.setDate(f.getDate() + extra)
  return f
}

function datos(p: PrestamoConCuotas) {
  const saldo = Math.max(0, Number(p.remainingAmount) || 0)
  const total = Math.max(0, Number(p.baseCuotas ?? p.amount ?? saldo) || 0)
  const n = Math.max(1, Math.min(48, Math.round(Number(p.cuotas) || 1)))
  const frecuencia: FrecuenciaCuotas = p.frecuenciaCuotas === "quincenal" ? "quincenal" : "mensual"
  const pagado = Math.max(0, total - saldo)
  const hasta = (k: number) => Math.round((total * k) / n)
  return { saldo, total, n, frecuencia, pagado, hasta }
}

/** Lo que ya debía estar pagado antes de `fin` (cuotas con fecha anterior) y aún no se paga. */
export function debidoAntesDe(p: PrestamoConCuotas, fin: Date): number {
  if (!p.fechaCompromiso) return 0
  const { saldo, n, frecuencia, pagado, hasta } = datos(p)
  const primera = aFechaLocal(p.fechaCompromiso)
  let k = 0
  while (k < n && fechaDeCuota(primera, k, frecuencia) < fin) k++
  if (k === 0) return 0
  // La última cuota se lleva lo que haya crecido el saldo después del plan
  const esperado = k === n ? pagado + saldo : hasta(k)
  return Math.max(0, Math.min(saldo, Math.round(esperado - pagado)))
}

/** Montos y fechas de todas las cuotas (para mostrar el plan). */
export function cuotasDelPlan(monto: number, cuotas: number, frecuencia: FrecuenciaCuotas, primera: string | null) {
  const n = Math.max(1, Math.round(cuotas))
  return Array.from({ length: n }, (_, i) => ({
    numero: i + 1,
    monto: Math.round((monto * (i + 1)) / n) - Math.round((monto * i) / n),
    fecha: primera ? fechaDeCuota(aFechaLocal(primera), i, frecuencia) : null,
  }))
}
