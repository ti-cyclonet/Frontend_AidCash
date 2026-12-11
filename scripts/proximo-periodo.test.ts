/**
 * Pruebas de "Próximo período" y "Deuda total" (lib/proximo-periodo.ts):
 *   npx tsx scripts/proximo-periodo.test.ts
 * Usuario quincenal que cobra el 15 y el 30; hoy 10 de diciembre:
 * periodo actual 30 nov – 14 dic, próximo 15 – 29 dic.
 */
import assert from "node:assert/strict"
import { obligacionesProximoPeriodo, deudaTotal, planDelPeriodo } from "../src/lib/proximo-periodo"
import type { Debt, FixedExpense, Loan, ObligacionCompartida } from "../src/lib/types"

const hoy = new Date(2026, 11, 10, 12)
let ok = 0
const t = (nombre: string, fn: () => void) => { fn(); ok++; console.log("  ok", nombre) }

const deuda = (x: Partial<Debt>): Debt => ({
  id: "d" + Math.random(), userId: "u", nombre: "Deuda", tipoDeuda: "PRESTAMO" as Debt["tipoDeuda"], montoTotal: 5_000_000, saldoRestante: 5_000_000,
  cuotaPeriodo: 400_000, cuotaBase: 400_000, acreedor: "", frecuenciaPago: "mensual" as Debt["frecuenciaPago"], diasPago: "20",
  pagadoEstePeriodo: false, estado: "activa" as Debt["estado"], prioridad: "media" as Debt["prioridad"],
  periodoActual: "2026-12", periodoSiguiente: "2027-01", ...x,
})
const fijo = (x: Partial<FixedExpense>): FixedExpense => ({
  id: "f" + Math.random(), nombre: "Fijo", monto: 100_000, frecuencia: "mensual", fechaCorte: "18", pagadoEstePeriodo: false,
  periodoActual: "2026-12", periodoSiguiente: "2027-01", ...x,
} as unknown as FixedExpense)
const prestamo = (x: Partial<Loan>): Loan => ({
  id: "p" + Math.random(), lenderId: "l", borrowerId: "u", amount: 300_000, remainingAmount: 300_000, status: "ACTIVE",
  createdAt: "", updatedAt: "", lender: { id: "l", nombre: "Carlos" }, ...x,
} as Loan)
const calc = (o: { debts?: Debt[]; fixed?: FixedExpense[]; prestamos?: Loan[]; compartidas?: ObligacionCompartida[] }) =>
  obligacionesProximoPeriodo({ debts: o.debts ?? [], fixedExpenses: o.fixed ?? [], prestamos: o.prestamos ?? [], compartidas: o.compartidas ?? [], frequency: "quincenal", diasCobro: "15,30", now: hoy })

t("el próximo periodo es 15 – 29 de diciembre", () => {
  const r = calc({}).rango
  assert.equal(r.start.getDate(), 15); assert.equal(r.start.getMonth(), 11)
  assert.equal(r.end.getDate(), 30)
})

t("deuda mensual del 20 sin pagar: su cuota cae en el próximo periodo", () => {
  const p = calc({ debts: [deuda({})] })
  assert.equal(p.total, 400_000)
  assert.equal(p.items[0].fecha?.getDate(), 20)
})

t("lo ya abonado a la cuota del mes baja", () => {
  assert.equal(calc({ debts: [deuda({ montoPagadoEstePeriodo: 150_000 })] }).total, 250_000)
  assert.equal(calc({ debts: [deuda({ pagadoEstePeriodo: true })] }).total, 0)
})

t("deuda del 5 (ya pagada en diciembre): la de enero no es de este periodo", () => {
  assert.equal(calc({ debts: [deuda({ diasPago: "5", pagadoEstePeriodo: true })] }).total, 0)
})

t("deuda quincenal 15 y 30: la del 15 con lo adelantado descontado", () => {
  const p = calc({ debts: [deuda({ frecuenciaPago: "quincenal" as Debt["frecuenciaPago"], diasPago: "15,30", cuotaPeriodo: 350_000, cuotaBase: 350_000, periodoActual: "2026-11-Q2", periodoSiguiente: "2026-12-Q1", pagadoEstePeriodo: true, montoAdelantado: 100_000 })] })
  assert.equal(p.total, 250_000)
  assert.equal(p.items.length, 1)
})

t("obligación que empieza en enero no aparece", () => {
  assert.equal(calc({ debts: [deuda({ activoDesdePeriodo: "2027-01", pendienteProximoPeriodo: true })] }).total, 0)
})

t("un préstamo que se está terminando no pide más del saldo", () => {
  assert.equal(calc({ debts: [deuda({ saldoRestante: 120_000 })] }).total, 120_000)
  assert.equal(calc({ debts: [deuda({ estado: "saldada" as Debt["estado"] })] }).total, 0)
})

t("gasto fijo del 18 y deuda del 20 se ordenan por fecha", () => {
  const p = calc({ debts: [deuda({ nombre: "Moto" })], fixed: [fijo({ nombre: "Luz" })] })
  assert.deepEqual(p.items.map(i => i.nombre), ["Luz", "Moto"])
  assert.deepEqual(p.porTipo, { deuda: 400_000, fijo: 100_000, prestamo: 0, compartida: 0 })
})

t("préstamo de Social: solo el que vence en el próximo periodo, con quién", () => {
  const p = calc({ prestamos: [
    prestamo({ fechaCompromiso: "2026-12-20" }),
    prestamo({ fechaCompromiso: "2026-12-01", remainingAmount: 90_000 }), // ya cuenta en el actual
    prestamo({ fechaCompromiso: "2027-01-05" }),
  ] })
  assert.equal(p.total, 300_000)
  assert.equal(p.items[0].conQuien, "Carlos")
})

t("préstamo a cuotas quincenales: la cuota que cae en el próximo periodo", () => {
  const p = calc({ prestamos: [prestamo({ amount: 600_000, remainingAmount: 600_000, cuotas: 3, frecuenciaCuotas: "quincenal", fechaCompromiso: "2026-12-05", cuotasPagadas: 0 })] })
  // Cuotas: 5 dic (actual), 20 dic (próximo), 4 ene: en el próximo solo la de 200.000
  assert.equal(p.total, 200_000)
  assert.equal(p.items[0].fecha?.getDate(), 20)
})

t("mi parte de una obligación compartida de otro", () => {
  const comp = (fechaVence: string) => ({ id: "c" + fechaVence, tipo: "deuda", nombre: "Arriendo", dueno: { id: "x", nombre: "Ana" }, soyDueno: false, frecuencia: "mensual", fechaVence, cuota: 1_000_000, saldo: null, miParte: 500_000, miFalta: 200_000 } as unknown as ObligacionCompartida)
  assert.equal(calc({ compartidas: [comp("2026-12-20")] }).total, 200_000) // la de este mes, aún sin completar
  assert.equal(calc({ compartidas: [comp("2026-12-12")] }).total, 0)       // la de enero cae el 12: fuera
})

t("deuda total: saldos + Social + mi parte de deudas compartidas", () => {
  const d = deudaTotal({
    debts: [deuda({ saldoRestante: 2_000_000 }), deuda({ saldoRestante: 500_000 }), deuda({ saldoRestante: 900_000, estado: "saldada" as Debt["estado"] })],
    prestamos: [prestamo({ remainingAmount: 300_000 })],
    compartidas: [{ tipo: "deuda", saldo: 4_000_000, cuota: 400_000, miParte: 200_000 } as unknown as ObligacionCompartida],
  })
  assert.equal(d.deudas, 2_500_000)
  assert.equal(d.social, 300_000 + 2_000_000)
  assert.equal(d.total, 4_800_000)
  assert.equal(d.nDeudas, 2)
})

t("escoger qué pagar: sin escoger cuenta todo; escogiendo, solo lo escogido", () => {
  const items = [{ clave: "a", monto: 100 }, { clave: "b", monto: 100 }, { clave: "c", monto: 300 }]
  const todo = planDelPeriodo({ items, escogidas: new Set(), abonos: [], ingreso: 1000 })
  assert.equal(todo.pagos, 500); assert.equal(todo.paraDespues, 0); assert.equal(todo.queda, 500); assert.equal(todo.nEscogidas, 0)
  const dos = planDelPeriodo({ items, escogidas: new Set(["a", "b", "zz"]), abonos: [], ingreso: 1000 })
  assert.equal(dos.pagos, 200); assert.equal(dos.paraDespues, 300); assert.equal(dos.nEscogidas, 2); assert.equal(dos.puedesAbonar, 800)
})

t("abonos: se suman al total y bajan lo que queda; puede faltar", () => {
  const items = [{ clave: "a", monto: 400 }]
  const p = planDelPeriodo({ items, escogidas: new Set(["a"]), abonos: [{ monto: 250 }, { monto: 100 }], ingreso: 600 })
  assert.equal(p.abonos, 350); assert.equal(p.total, 750); assert.equal(p.queda, -150); assert.equal(p.puedesAbonar, 0)
  assert.equal(planDelPeriodo({ items, escogidas: new Set(["a"]), abonos: [{ monto: 100 }], ingreso: 600 }).puedesAbonar, 100)
  assert.equal(planDelPeriodo({ items, escogidas: new Set(), abonos: [], ingreso: 0 }).puedesAbonar, 0)
})

console.log(`${ok} pruebas ok`)
