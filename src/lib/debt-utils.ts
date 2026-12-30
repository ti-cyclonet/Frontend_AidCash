import type { Debt } from "@/lib/types"

/**
 * ¿Es una línea de crédito (tarjeta o crédito de compras)? Solo manda el tipo de
 * la deuda, igual que en el servidor: antes también miraba el nombre y un
 * préstamo llamado "Préstamo Visa" salía como tarjeta para pagar.
 */
export function isCreditCard(debt: Pick<Debt, "tipoDeuda">): boolean {
  return debt.tipoDeuda === "TARJETA_CREDITO" || debt.tipoDeuda === "CREDITO_COMPRAS"
}

/**
 * Tarjetas y créditos de compras con los que se puede pagar: TODAS las que no
 * estén saldadas, incluidas las que están en $0. Antes se filtraba por
 * estado "activa" y una tarjeta pagada por completo desaparecía de aquí.
 */
export function lineasDeCredito<T extends Pick<Debt, "tipoDeuda" | "estado">>(debts: T[]): T[] {
  return debts.filter(d => d.estado !== "saldada" && isCreditCard(d))
}

/** Uso del cupo si se le carga `monto` (para avisar ANTES de confirmar; solo aviso, no bloquea). */
export function usoCupoTras(debt: Pick<Debt, "cupoTotal" | "saldoRestante">, monto: number): { pct: number; disponible: number } | null {
  if (!debt.cupoTotal || debt.cupoTotal <= 0) return null
  const ocupado = debt.saldoRestante + monto
  return { pct: Math.round((ocupado / debt.cupoTotal) * 100), disponible: Math.round(debt.cupoTotal - ocupado) }
}

/**
 * ¿El nombre suena a tarjeta? Solo para PROPONER el tipo al crear una deuda
 * nueva (DebtRegistrationForm); después manda tipoDeuda.
 *
 * OJO: a propósito NO incluye "credito"/"crédito" sueltos — esa palabra es
 * justo la que hacía que un préstamo llamado "Crédito Hipotecario" se colara
 * como tarjeta en una de las versiones antiguas de este chequeo.
 */
export function looksLikeCreditCardName(nombre: string): boolean {
  const lower = nombre.toLowerCase()
  return (
    lower.includes("tarjeta") ||
    lower.includes("tc ") ||
    lower.includes("visa") ||
    lower.includes("mastercard") ||
    lower.includes("amex")
  )
}
