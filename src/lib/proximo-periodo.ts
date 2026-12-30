/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * Próximo periodo — qué toca pagar en la quincena (o el mes) que sigue
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Billetera muestra "Próximo período" y al tocarlo la lista de lo que vence
 * en ese periodo, para saber con tiempo si alcanza el sueldo:
 *   - deudas y gastos fijos: cada fecha de pago que cae en el próximo periodo,
 *     con la misma regla de periodos de pago que el periodo actual
 *     (lib/obligaciones-pendientes.ts): si es la cuota del periodo de pago
 *     actual (vence después de que termine este periodo) va lo que falta de
 *     ella; si es la del siguiente, lo que falta después del adelanto; y si
 *     es una posterior, la cuota completa.
 *   - préstamos de Social donde debo: lo que vence en el próximo periodo
 *     (a cuotas, las cuotas de ese periodo).
 *   - mi parte de las obligaciones compartidas de otro (familia/pareja).
 * Lo vencido y lo del periodo actual NO está aquí: eso ya suma en "Balance
 * obligaciones".
 */
import type { Debt, FixedExpense, Loan, ObligacionCompartida, IncomeFrequency } from "@/lib/types"
import { cuotasPendientes, diasDeLaObligacion, etiqueta, fechaDelDia, fechaDelPrestamo, mesDeCobroAnual, prestamoEnPeriodo } from "@/lib/obligaciones-pendientes"
import { cuotasDelPlan } from "@/lib/prestamo-cuotas"
import { getPeriodDateRange } from "@/lib/period-filter"
import { tr } from "@/lib/i18n"

export type TipoItemProximo = "deuda" | "fijo" | "prestamo" | "compartida"

export interface ItemProximo {
  clave: string
  tipo: TipoItemProximo
  nombre: string
  /** A quién se le paga (préstamo o parte compartida) */
  conQuien?: string | null
  fecha: Date | null
  monto: number
}

export interface ProximoPeriodo {
  rango: { start: Date; end: Date }
  items: ItemProximo[]
  total: number
  porTipo: Record<TipoItemProximo, number>
}

type Rango = { start: Date; end: Date }
const dentro = (f: Date, r: Rango) => f >= r.start && f < r.end

/** Lo que vence de una deuda o gasto fijo en el próximo periodo, fecha por fecha. */
function cuotasEnRango(item: Debt | FixedExpense, rango: Rango, now: Date): { fecha: Date | null; monto: number }[] {
  const frecuencia = ("frecuenciaPago" in item ? item.frecuenciaPago : item.frecuencia) ?? "mensual"
  const dias = diasDeLaObligacion(item)
  const { pendActual, pendSiguiente, cuotaSiguiente } = cuotasPendientes(item)
  // Frecuencias raras (semanal, anual) o sin día de pago: una cuota normal, sin fecha
  const mesAnual = mesDeCobroAnual(item as { frecuencia?: string; fechaCorte?: string })
  if ((frecuencia !== "mensual" && frecuencia !== "quincenal" && mesAnual === null) || dias.length === 0) {
    return frecuencia === "mensual" || frecuencia === "quincenal" ? [{ fecha: null, monto: cuotaSiguiente }] : []
  }
  const actual = item.periodoActual ?? etiqueta(frecuencia, dias, now)
  const siguiente = item.periodoSiguiente
  const desde = item.activoDesdePeriodo ?? null
  const fechas = [-1, 0, 1, 2, 3].flatMap(m => dias.map(d => fechaDelDia(now.getFullYear(), now.getMonth() + m, d)))
    .filter(f => dentro(f, rango) && (mesAnual === null || f.getMonth() === mesAnual))
    .sort((a, b) => a.getTime() - b.getTime())
  const vistos = new Set<string>()
  const salida: { fecha: Date | null; monto: number }[] = []
  for (const fecha of fechas) {
    const periodo = etiqueta(frecuencia, dias, fecha)
    if (vistos.has(periodo)) continue
    vistos.add(periodo)
    if (periodo < actual) continue
    if (desde && periodo < desde) continue
    const monto = periodo === actual ? pendActual : periodo === siguiente ? pendSiguiente : cuotaSiguiente
    if (monto > 0) salida.push({ fecha, monto: Math.round(monto) })
  }
  return salida
}

/** Una obligación compartida de otro: mi parte en cada fecha que cae en el próximo periodo. */
function parteCompartidaEnRango(o: ObligacionCompartida, rango: Rango): { fecha: Date; monto: number }[] {
  if (!o.fechaVence) return []
  const [y, m, d] = o.fechaVence.split("-").map(Number)
  const salida: { fecha: Date; monto: number }[] = []
  for (let k = 0; k < 6; k++) {
    const fecha = o.frecuencia === "quincenal" ? new Date(y, m - 1, d + 15 * k) : fechaDelDia(y, m - 1 + k, d)
    if (fecha >= rango.end) break
    if (!dentro(fecha, rango)) continue
    // La del periodo en curso: lo que me falta; las siguientes: mi parte completa
    const monto = k === 0 ? o.miFalta : o.miParte
    if (monto > 0) salida.push({ fecha, monto: Math.round(monto) })
  }
  return salida
}

export function obligacionesProximoPeriodo(args: {
  debts: Debt[]
  fixedExpenses: FixedExpense[]
  prestamos: Loan[]
  compartidas: ObligacionCompartida[]
  frequency: IncomeFrequency
  diasCobro: string
  now?: Date
}): ProximoPeriodo {
  const now = args.now ?? new Date()
  const actual = getPeriodDateRange(args.frequency, args.diasCobro, now)
  const rango = getPeriodDateRange(args.frequency, args.diasCobro, actual.end)
  const items: ItemProximo[] = []

  for (const d of args.debts) {
    if (d.estado === "saldada") continue
    let restante = d.esLineaCredito ? Infinity : Math.max(0, d.saldoRestante ?? Infinity)
    cuotasEnRango(d, rango, now).forEach((c, i) => {
      // Un préstamo que se termina no pide más de lo que se debe
      const monto = Math.min(c.monto, restante)
      restante -= monto
      if (monto > 0) items.push({ clave: `d-${d.id}-${i}`, tipo: "deuda", nombre: d.nombre, conQuien: d.acreedor || null, fecha: c.fecha, monto })
    })
  }
  for (const f of args.fixedExpenses) {
    cuotasEnRango(f, rango, now).forEach((c, i) => items.push({ clave: `f-${f.id}-${i}`, tipo: "fijo", nombre: f.nombre, fecha: c.fecha, monto: c.monto }))
  }
  for (const p of args.prestamos) {
    // Lo que vence hasta el final del próximo periodo menos lo que ya cuenta en el actual
    const monto = prestamoEnPeriodo(p, rango) - prestamoEnPeriodo(p, actual)
    if (monto <= 0) continue
    const n = p.cuotas ?? 1
    const fecha = n > 1 && p.fechaCompromiso
      ? cuotasDelPlan(Number(p.baseCuotas ?? p.amount) || 0, n, p.frecuenciaCuotas ?? "mensual", p.fechaCompromiso).map(c => c.fecha).find(f => !!f && dentro(f, rango)) ?? null
      : fechaDelPrestamo(p)
    items.push({ clave: `p-${p.id}`, tipo: "prestamo", nombre: p.descripcion || tr("Préstamo"), conQuien: p.lender?.nombre ?? null, fecha, monto })
  }
  for (const o of args.compartidas) {
    parteCompartidaEnRango(o, rango).forEach((c, i) => items.push({ clave: `c-${o.id}-${i}`, tipo: "compartida", nombre: o.nombre, conQuien: o.dueno?.nombre ?? null, fecha: c.fecha, monto: c.monto }))
  }

  // Por fecha; lo que no tiene fecha, al final
  items.sort((a, b) => (a.fecha?.getTime() ?? Infinity) - (b.fecha?.getTime() ?? Infinity))
  const porTipo: Record<TipoItemProximo, number> = { deuda: 0, fijo: 0, prestamo: 0, compartida: 0 }
  for (const i of items) porTipo[i.tipo] += i.monto
  return { rango, items, total: items.reduce((s, i) => s + i.monto, 0), porTipo }
}

/**
 * Todo lo que se debe hoy: saldo de las deudas (sin contar el cupo libre de
 * las tarjetas), lo que falta de los préstamos de Social y de mi parte en las
 * deudas compartidas de otro.
 */
export function deudaTotal(args: { debts: Debt[]; prestamos: Loan[]; compartidas: ObligacionCompartida[] }) {
  const deudas = args.debts.filter(d => d.estado !== "saldada").reduce((s, d) => s + Math.max(0, d.saldoRestante || 0), 0)
  const social = args.prestamos.reduce((s, p) => s + Math.max(0, Number(p.remainingAmount) || 0), 0)
  // Mi parte de las deudas compartidas: la proporción de mi cuota sobre el saldo que queda
  const compartidas = args.compartidas
    .filter(o => o.tipo === "deuda" && (o.saldo ?? 0) > 0 && o.cuota > 0)
    .reduce((s, o) => s + Math.round((o.saldo ?? 0) * Math.min(1, o.miParte / o.cuota)), 0)
  return { total: Math.round(deudas + social + compartidas), deudas: Math.round(deudas), social: Math.round(social + compartidas), nDeudas: args.debts.filter(d => d.estado !== "saldada" && d.saldoRestante > 0).length }
}

// ─── Simulación: escoger qué pagar y abonos extra ───────────────────────────

export interface AbonoSimulado {
  deudaId: string
  nombre: string
  monto: number
}

export interface PlanPeriodo {
  /** Lo de la lista que vas a pagar (todo, si no escogiste nada) */
  pagos: number
  /** Lo que dejas para después (lo que no escogiste) */
  paraDespues: number
  abonos: number
  /** pagos + abonos */
  total: number
  /** ingreso − total (negativo: te faltaría) */
  queda: number
  /** Lo que aún te sobra después de pagos y abonos: tope sano para abonar más */
  puedesAbonar: number
  nEscogidas: number
}

/**
 * Cuenta del "Próximo período" mientras el usuario escoge qué pagar y simula
 * abonos. No cambia nada: es solo para ver cuánto sería y si le alcanza.
 * Sin nada escogido cuenta toda la lista.
 */
export function planDelPeriodo(args: {
  items: Pick<ItemProximo, "clave" | "monto">[]
  escogidas: ReadonlySet<string>
  abonos: Pick<AbonoSimulado, "monto">[]
  ingreso: number
}): PlanPeriodo {
  const todo = args.items.reduce((s, i) => s + i.monto, 0)
  const validas = args.items.filter(i => args.escogidas.has(i.clave))
  const pagos = args.escogidas.size > 0 ? validas.reduce((s, i) => s + i.monto, 0) : todo
  const abonos = args.abonos.reduce((s, a) => s + Math.max(0, a.monto || 0), 0)
  const ingreso = Math.max(0, args.ingreso || 0)
  return {
    pagos,
    paraDespues: todo - pagos,
    abonos,
    total: pagos + abonos,
    queda: ingreso - pagos - abonos,
    puedesAbonar: Math.max(0, ingreso - pagos - abonos),
    nEscogidas: validas.length,
  }
}
