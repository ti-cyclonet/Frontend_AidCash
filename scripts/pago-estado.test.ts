/**
 * Fecha y estado de cada obligación (lib/payment-schedule.ts): que editar o
 * adelantar nunca muestre una fecha que contradiga el estado.
 *   npx tsx scripts/pago-estado.test.ts
 */
import assert from "node:assert/strict"
import { infoDePago } from "../src/lib/payment-schedule"

let n = 0
const caso = (nombre: string, f: () => void) => { f(); n++; console.log("  ok", nombre) }
const el = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12)
const mensual = (dia: string, extra = {}) => ({ diasPago: dia, frecuenciaPago: "mensual", pagadoEstePeriodo: false, ...extra })

caso("sin pagar y ya pasó el día: vencida con la fecha de este mes", () => {
  const r = infoDePago(mensual("1", { periodoActual: "2026-12", periodoSiguiente: "2027-01" }), el(2026, 12, 30))
  assert.equal(r.status, "vencido"); assert.equal(r.daysUntil, -29)
})
caso("pagada: la fecha es la del mes que sigue", () => {
  const r = infoDePago(mensual("1", { pagadoEstePeriodo: true, periodoActual: "2026-12", periodoSiguiente: "2027-01" }), el(2026, 12, 30))
  assert.equal(r.status, "pagado"); assert.equal(r.daysUntil, 2)
})
caso("pagada y con la próxima adelantada: salta a la de después", () => {
  const r = infoDePago(mensual("1", { pagadoEstePeriodo: true, proximaCuotaCubierta: true, periodoActual: "2026-12", periodoSiguiente: "2027-01" }), el(2026, 12, 30))
  assert.equal(r.daysUntil, 33)
})
caso("empieza el próximo periodo: pendiente, nunca vencida", () => {
  const r = infoDePago(mensual("1", { pendienteProximoPeriodo: true, periodoActual: "2026-12", periodoSiguiente: "2027-01" }), el(2026, 12, 30))
  assert.equal(r.status, "pendiente"); assert.equal(r.daysUntil, 2)
})
caso("día 31 en febrero: el último del mes", () => {
  const r = infoDePago(mensual("31", { periodoActual: "2027-02", periodoSiguiente: "2027-03" }), el(2027, 2, 28))
  assert.equal(r.status, "proximo"); assert.equal(r.daysUntil, 0)
})
caso("quincenal: la quincena actual y la siguiente", () => {
  const q = { fechaCorte: "15,30", frecuencia: "quincenal", periodoActual: "2026-12-Q2", periodoSiguiente: "2027-01-Q1" }
  assert.equal(infoDePago({ ...q, pagadoEstePeriodo: false }, el(2026, 12, 30)).daysUntil, 0)
  assert.equal(infoDePago({ ...q, pagadoEstePeriodo: true }, el(2026, 12, 30)).daysUntil, 16)
})
caso("sin datos del servidor (formulario): se calcula igual", () => {
  assert.equal(infoDePago(mensual("20"), el(2026, 12, 10)).daysUntil, 10)
  assert.equal(infoDePago(mensual("5"), el(2026, 12, 10)).status, "vencido")
})
console.log(`${n} pruebas ok`)
