/**
 * "Este periodo" en Obligaciones: qué gastos fijos y deudas toca pagar en el
 * periodo actual (quincena o mes), cuánto falta y en qué orden mostrarlos
 * (primero lo que vence antes).
 */
import { infoDePago, type ItemConFecha } from "@/lib/payment-schedule"
import { pendienteEnPeriodo, type ObligacionParaPeriodo } from "@/lib/obligaciones-pendientes"

type ItemObligacion = ItemConFecha & { montoPagadoEstePeriodo?: number | null; montoAtrasado?: number; pagadoPorFuera?: boolean; cuotaPeriodo?: number }

/** Falta la cuota de este periodo o alguna de antes */
const debe = (item: ItemObligacion) => !item.pagadoEstePeriodo || (item.montoAtrasado ?? 0) > 0

/** Días hasta su próximo vencimiento (0 = hoy, negativo = vencida). */
export function diasParaVencer(item: ItemObligacion, now: Date = new Date()): number {
  return infoDePago(item, now).daysUntil
}

/**
 * ¿Le toca pagarse en el periodo [start, end)? Si alguna de sus fechas de pago
 * cae en el rango (aunque sea del mes siguiente), si está vencida o tiene
 * atrasos. Misma regla que Billetera (lib/obligaciones-pendientes.ts).
 */
export function esDelPeriodo(item: ObligacionParaPeriodo, rango: { start: Date; end: Date }, now: Date = new Date()): boolean {
  return pendienteEnPeriodo(item, rango, now).enPeriodo
}

/**
 * Cuánto falta por pagar de esta obligación en el periodo: cada cuota que
 * vence en el rango buscada en SU periodo de pago (la del mes siguiente no se
 * da por pagada porque se pagó la de este mes), más lo vencido y los atrasos.
 */
export function pendienteDelPeriodo(item: ObligacionParaPeriodo, rango: { start: Date; end: Date }, now: Date = new Date()): number {
  return pendienteEnPeriodo(item, rango, now).monto
}

/** Lo ya cubierto de esta obligación en el periodo: lo que pagó en Kiri o, si dijo que la pagó por fuera, su cuota. */
export function pagadoDelPeriodo(item: ItemObligacion): number {
  return item.montoPagadoEstePeriodo ?? (item.pagadoPorFuera ? item.cuotaPeriodo ?? 0 : 0)
}

/**
 * Orden de la lista: pendientes primero; entre ellas, las del periodo (las
 * amarillas) y luego por cuál vence antes; las pagadas al final.
 */
export function ordenarObligaciones<T extends ItemObligacion & { id: string }>(items: T[], prioridad: Set<string>, now: Date = new Date()): T[] {
  return [...items].sort((a, b) => {
    if (debe(a) !== debe(b)) return debe(a) ? -1 : 1
    const pa = prioridad.has(a.id), pb = prioridad.has(b.id)
    if (pa !== pb) return pa ? -1 : 1
    const da = diasParaVencer(a, now), db = diasParaVencer(b, now)
    return da === db ? 0 : da - db
  })
}
