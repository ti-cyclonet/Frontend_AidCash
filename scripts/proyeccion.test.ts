/**
 * Proyección del Coach (lib/projections-logic.ts): una deuda cuya cuota no
 * cubre los intereses nunca puede inflar las cifras que se muestran.
 *   npx tsx scripts/proyeccion.test.ts
 */
import assert from "node:assert/strict"
import { calculateProjections, type DebtInput } from "../src/lib/projections-logic"
import { eaAMensual, pareceAnual } from "../src/lib/tasas"

let n = 0
const caso = (nombre: string, f: () => void) => { f(); n++; console.log("  ok", nombre) }
const deuda = (nombre: string, saldo: number, cuotaMensual: number, tasaMensual: number | null): DebtInput => ({ id: nombre, nombre, saldo, cuotaMensual, tasaMensual })
const proyectar = (deudas: DebtInput[], aporteExtra = 200_000) => calculateProjections({
  ingresoMensual: 4_000_000, gastosFijosMensual: 1_000_000, gastoVariableMensual: 500_000, ahorroMensualActual: 100_000,
  ahorroInicial: 0, deudas, aporteExtra, meses: 12, now: new Date(2026, 11, 30),
})

caso("tasas mensuales reales: las dos rutas terminan y se comparan", () => {
  const r = proyectar([deuda("Nu", 2_000_000, 200_000, 2.05), deuda("Banco", 8_000_000, 400_000, 1.67)])
  assert.equal(r.sinCubrir.length, 0)
  assert.ok(r.fechaLibreActual && r.fechaLibreKiri)
  assert.ok(r.interesesAhorrados > 0 && r.interesesAhorrados < 10_000_000, String(r.interesesAhorrados))
})
caso("tasa anual en el campo mensual: avisa cuál y no inventa intereses", () => {
  const r = proyectar([deuda("Nu", 500_000, 200_000, 22), deuda("Banco", 8_000_000, 400_000, 28)])
  assert.deepEqual(r.sinCubrir.map(d => d.nombre), ["Banco"])
  assert.equal(r.sinCubrir[0].interesMes, 2_240_000)
  assert.equal(r.fechaLibreKiri, null)
  assert.equal(r.interesesAhorrados, 0)
  assert.equal(r.kiriFinal.interesesTotales, null)
})
caso("el extra sí la saca adelante: hay fecha con Kiri, no siguiendo igual", () => {
  const r = proyectar([deuda("Tarjeta", 3_000_000, 60_000, 2.2)], 400_000)
  assert.equal(r.sinCubrir.length, 1)
  assert.equal(r.fechaLibreActual, null)
  assert.ok(r.fechaLibreKiri)
  assert.equal(r.interesesAhorrados, 0)
})
caso("cuota igual al interés: tampoco baja", () => assert.equal(proyectar([deuda("X", 1_000_000, 20_000, 2)]).sinCubrir.length, 1))
caso("sin tasa registrada no se señala", () => assert.equal(proyectar([deuda("X", 1_000_000, 0, null)]).sinCubrir.length, 0))
caso("28% E.A. son 2,08% al mes y solo lo muy alto parece anual", () => {
  assert.equal(Math.round(eaAMensual(28) * 100) / 100, 2.08)
  assert.ok(pareceAnual(22) && !pareceAnual(2.5) && !pareceAnual(6))
})
console.log(`TODO BIEN: ${n} casos`)
