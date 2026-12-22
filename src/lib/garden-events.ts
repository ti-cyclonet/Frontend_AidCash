/**
 * Eventos del árbol (Jardín) que nacen en OTRAS pantallas.
 *
 * Antes el Jardín escuchaba "kiri:impulse-registered", pero nadie lo
 * disparaba nunca (la tormenta del gasto hormiga no salía jamás), y la lluvia
 * del ahorro dependía de comparar totales guardados en localStorage — con una
 * obligación por vencer, además, las nubes le ganaban a la lluvia y el ahorro
 * no se celebraba nunca.
 *
 * Ahora quien registra el ahorro / gasto hormiga (la capa de API, así cubre
 * todos los puntos de entrada) deja una marca pendiente y avisa en vivo:
 *   - si el usuario está viendo el árbol, reacciona en el momento;
 *   - si no, lo ve la próxima vez que entre (dentro de las 24 h).
 */

const LLUVIA_KEY = "kiri_garden_pending_rain"
const HORMIGAS_KEY = "kiri_garden_pending_storm"
const INGRESO_KEY = "kiri_garden_pending_income"
const PAGO_KEY = "kiri_garden_pending_payment"
const VIGENCIA_MS = 24 * 60 * 60 * 1000

export const GARDEN_EVENT_RAIN = "kiri:saving-registered"
export const GARDEN_EVENT_HORMIGA = "kiri:impulse-registered"
export const GARDEN_EVENT_INCOME = "kiri:income-registered"
/** Se pagó una obligación o se saldó una deuda: el Jardín vuelve a pedir sus monedas y cofres. */
export const GARDEN_EVENT_MONEDAS = "kiri:garden-coins"
/** El Jardín vio un cofre que antes no estaba: sale el aviso de cofre nuevo (CofreRegaloBienvenida). */
export const GARDEN_EVENT_COFRE = "kiri:garden-chest"

// Por cuenta: si en el mismo navegador entra otra persona, no hereda la
// lluvia / el rayo / el sol pendientes de la anterior.
function porUsuario(key: string): string {
  try { return `${key}_${localStorage.getItem("kiri_user_id") ?? "anon"}` } catch { return key }
}

function marcar(key: string, detalle: Record<string, unknown>, evento: string) {
  if (typeof window === "undefined") return
  try { localStorage.setItem(porUsuario(key), JSON.stringify({ ...detalle, at: Date.now() })) } catch { /* sin storage */ }
  window.dispatchEvent(new CustomEvent(evento, { detail: detalle }))
}

/** Se registró un aporte de ahorro (bolsillo propio o compartido). */
export function marcarLluviaDeAhorro(monto: number) {
  marcar(LLUVIA_KEY, { monto }, GARDEN_EVENT_RAIN)
}

/**
 * Se registró un gasto hormiga. A diferencia de la lluvia y el sol, aquí se
 * guarda una lista: cada gasto sale como una hormiga cuando entras al Jardín.
 */
export function marcarGastoHormiga(nombre: string, monto = 0) {
  if (typeof window === "undefined") return
  const detalle = { nombre, monto }
  try {
    const previos = leerLista<{ nombre: string; monto: number }>(HORMIGAS_KEY)
    localStorage.setItem(porUsuario(HORMIGAS_KEY), JSON.stringify([...previos, { ...detalle, at: Date.now() }].slice(-20)))
  } catch { /* sin storage */ }
  window.dispatchEvent(new CustomEvent(GARDEN_EVENT_HORMIGA, { detail: detalle }))
}

/**
 * Pago de una obligación (cuota de deuda o gasto fijo). Las monedas las abona el
 * servidor; esto solo avisa al Jardín si está abierto. Si la deuda quedó
 * saldada también ganó un cofre común.
 */
export function marcarPagoRealizado(refId: string, deudaSaldada = false) {
  if (typeof window === "undefined") return
  // Don Gnomo barre las hojas secas la próxima vez que se abra el Jardín
  try { localStorage.setItem(porUsuario(PAGO_KEY), JSON.stringify({ deudaSaldada, at: Date.now() })) } catch { /* sin storage */ }
  window.dispatchEvent(new CustomEvent(GARDEN_EVENT_MONEDAS, { detail: { motivo: deudaSaldada ? "deuda" : "pago", refId } }))
}

/** Se registró un ingreso (sueldo o extra) en la billetera. */
export function marcarSolDeIngreso(monto: number) {
  marcar(INGRESO_KEY, { monto }, GARDEN_EVENT_INCOME)
}

/**
 * Se cerró una semana del plan semanal (Billetera). Cada semana se avisa una
 * sola vez por dispositivo: al entrar al Jardín, si la logró sale el sol y caen
 * monedas; si no, un aviso de que unas hojas se secaron.
 */
const SEMANA_KEY = "kiri_garden_pending_week"
const SEMANAS_VISTAS_KEY = "kiri_plan_semanas_vistas"
export const GARDEN_EVENT_SEMANA = "kiri:plan-week-closed"

export function marcarSemanaDelPlan(clave: string, lograda: boolean) {
  if (typeof window === "undefined") return
  try {
    const vistas: string[] = JSON.parse(localStorage.getItem(porUsuario(SEMANAS_VISTAS_KEY)) ?? "[]")
    if (vistas.includes(clave)) return
    localStorage.setItem(porUsuario(SEMANAS_VISTAS_KEY), JSON.stringify([...vistas, clave].slice(-30)))
  } catch { /* sin storage: se avisa igual */ }
  const indice = Number(clave.split("#")[1]) || 0
  marcar(SEMANA_KEY, { indice, lograda }, GARDEN_EVENT_SEMANA)
}

export const consumirSemanaPendiente = () => consumir<{ indice: number; lograda: boolean }>(SEMANA_KEY)

function consumir<T>(key: string): T | null {
  if (typeof window === "undefined") return null
  try {
    const raw = localStorage.getItem(porUsuario(key))
    if (!raw) return null
    localStorage.removeItem(porUsuario(key))
    const data = JSON.parse(raw) as T & { at: number }
    return Date.now() - data.at <= VIGENCIA_MS ? data : null
  } catch {
    return null
  }
}

/** Gastos hormiga pendientes y vigentes (acepta el formato viejo de un solo gasto). */
function leerLista<T>(key: string): T[] {
  const raw = localStorage.getItem(porUsuario(key))
  if (!raw) return []
  const data = JSON.parse(raw) as (T & { at: number }) | (T & { at: number })[]
  return (Array.isArray(data) ? data : [data]).filter(d => Date.now() - d.at <= VIGENCIA_MS)
}

/** Lo llama el Jardín al entrar (y al recibir el evento en vivo). */
export const consumirLluviaPendiente = () => consumir<{ monto: number }>(LLUVIA_KEY)
export const consumirIngresoPendiente = () => consumir<{ monto: number }>(INGRESO_KEY)
export const consumirPagoPendiente = () => consumir<{ deudaSaldada: boolean }>(PAGO_KEY)
export function consumirHormigasPendientes(): { nombre: string; monto: number }[] {
  if (typeof window === "undefined") return []
  try {
    const lista = leerLista<{ nombre: string; monto?: number }>(HORMIGAS_KEY)
    localStorage.removeItem(porUsuario(HORMIGAS_KEY))
    return lista.map(g => ({ nombre: g.nombre, monto: Number(g.monto) || 0 }))
  } catch {
    return []
  }
}
