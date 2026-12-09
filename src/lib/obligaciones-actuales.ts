/**
 * Último total de obligaciones pendientes del periodo que calculó la app
 * (usePeriodBudget lo deja aquí). Lo usa registrar un ingreso desde donde no
 * hay hooks a mano (Kiri Coach, avisos de saldo): el backend lo necesita para
 * saber cuánto de ese ingreso se sugiere ahorrar.
 */
let ultimo: number | null = null

export function guardarObligacionesPendientes(total: number) {
  if (Number.isFinite(total) && total >= 0) ultimo = total
}

export function obligacionesPendientesActuales(): number | null {
  return ultimo
}
