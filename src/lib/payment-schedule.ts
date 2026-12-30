import { tr, localeFecha } from "@/lib/i18n"
import { diasDeLaObligacion, etiqueta, fechaDelPeriodo, mesDeCobroAnual } from "@/lib/obligaciones-pendientes"

/** Cuándo se paga una obligación y cómo mostrarlo */
export interface NextPaymentInfo {
  nextDate: string
  daysUntil: number
  status: 'pagado' | 'proximo' | 'pendiente' | 'vencido'
  statusLabel: string
  statusColor: string
  cardRing: string
}

/** Lo que se necesita para saber cuándo se paga una deuda o un gasto fijo */
export interface ItemConFecha {
  diasPago?: string
  fechaCorte?: string
  frecuenciaPago?: string
  frecuencia?: string
  pagadoEstePeriodo: boolean
  pendienteProximoPeriodo?: boolean
  periodoActual?: string
  periodoSiguiente?: string
  activoDesdePeriodo?: string | null
  proximaCuotaCubierta?: boolean
}

const RING = { rojo: 'ring-1 ring-red-500/40', ambar: 'ring-1 ring-amber-400/40' }

/** Primer periodo después de `periodo` */
function periodoDespuesDe(frecuencia: string, dias: number[], periodo: string, desde: Date): string {
  const f = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate())
  for (let i = 0; i < 800; i++) {
    const p = etiqueta(frecuencia, dias, f)
    if (p > periodo) return p
    f.setDate(f.getDate() + 1)
  }
  return periodo
}

/**
 * Cuándo se paga: si la cuota del periodo está sin pagar, su fecha (vencida si
 * ya pasó); si está pagada o todavía no empieza, la fecha de la siguiente que
 * no esté adelantada. Usa el periodo que dice el servidor, así la fecha y el
 * estado nunca se contradicen.
 */
export function infoDePago(item: ItemConFecha, now: Date = new Date()): NextPaymentInfo {
  const frecuencia = item.frecuenciaPago ?? item.frecuencia ?? 'mensual'
  const dias = diasDeLaObligacion(item)
  const hoy = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const actual = item.periodoActual ?? etiqueta(frecuencia, dias, now)
  const porPagar = !item.pagadoEstePeriodo && !item.pendienteProximoPeriodo

  let periodo = actual
  if (!porPagar) {
    periodo = item.periodoSiguiente ?? periodoDespuesDe(frecuencia, dias, actual, hoy)
    if (item.proximaCuotaCubierta) periodo = periodoDespuesDe(frecuencia, dias, periodo, hoy)
    if (item.activoDesdePeriodo && item.activoDesdePeriodo > periodo) periodo = item.activoDesdePeriodo
  }
  const fecha = fechaDelPeriodo(dias, periodo, mesDeCobroAnual(item)) ?? hoy
  const daysUntil = Math.round((fecha.getTime() - hoy.getTime()) / 86_400_000)
  const nextDate = fecha.toLocaleDateString(localeFecha(), { day: 'numeric', month: 'long' })

  if (item.pagadoEstePeriodo) return { nextDate, daysUntil, status: 'pagado', statusLabel: tr("Pagado ✓"), statusColor: 'text-emerald-600', cardRing: '' }
  if (item.pendienteProximoPeriodo || daysUntil > 3) return { nextDate, daysUntil, status: 'pendiente', statusLabel: tr("Pendiente"), statusColor: 'text-muted-foreground', cardRing: '' }
  if (daysUntil < 0) return { nextDate, daysUntil, status: 'vencido', statusLabel: tr("Vencido ({0}d)", [-daysUntil]), statusColor: 'text-red-500', cardRing: RING.rojo }
  return { nextDate, daysUntil, status: 'proximo', statusLabel: daysUntil === 0 ? tr("Vence hoy") : tr("Vence en {0}d", [daysUntil]), statusColor: 'text-amber-600', cardRing: RING.ambar }
}

/** "2026-08" → "agosto 2026"; "2026-09-Q1" → "1ª quincena de septiembre"; "2026-W35" → "semana del 24 de agosto". */
export function formatPeriodo(periodo: string): string {
  const m = periodo.match(/^(\d{4})-(\d{2})(?:-Q([12]))?$/)
  if (!m) {
    const fin = periodo.includes("W") ? fechaDelPeriodo([], periodo) : null
    if (!fin) return periodo
    return tr("semana del {0}", [new Date(fin.getFullYear(), fin.getMonth(), fin.getDate() - 6).toLocaleDateString(localeFecha(), { day: 'numeric', month: 'long' })])
  }
  const mes = new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString(localeFecha(), { month: 'long' })
  return m[3] ? tr("{0}ª quincena de {1}", [m[3], mes]) : `${mes} ${m[1]}`
}
