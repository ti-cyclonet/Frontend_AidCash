/**
 * Quién es quién en un ahorro compartido. Puede tener más de dos personas:
 * cada depósito trae el `userId` de quien lo hizo, así que el nombre se busca
 * ahí y nunca se supone que "el otro" es uno solo.
 */
import type { MiembroBolsillo, SharedPocket } from "@/lib/types"
import { tr } from "@/lib/i18n"

const primerNombre = (n: string) => n.trim().split(/\s+/)[0]

/** Los demás miembros, siempre en el mismo orden. */
export function otrosMiembros(pocket: SharedPocket, myId?: string): MiembroBolsillo[] {
  return (pocket.members ?? []).filter(m => m.id !== myId).sort((a, b) => a.nombre.localeCompare(b.nombre) || a.id.localeCompare(b.id))
}

/** Primer nombre; el completo si en el grupo hay dos que se llaman igual. */
export function nombreCorto(m: MiembroBolsillo, todos: MiembroBolsillo[]): string {
  const corto = primerNombre(m.nombre)
  return todos.some(x => x.id !== m.id && primerNombre(x.nombre).toLowerCase() === corto.toLowerCase()) ? m.nombre : corto
}

/** "Laura Gómez" si es una; "Ana, Laura y Pedro" si son varias. */
export function nombresDe(personas: MiembroBolsillo[]): string {
  if (personas.length <= 1) return personas[0]?.nombre ?? tr("Otra persona")
  const cortos = personas.map(p => nombreCorto(p, personas))
  return tr("{0} y {1}", [cortos.slice(0, -1).join(", "), cortos[cortos.length - 1]])
}

/** Aviso de la campana y del celular sobre un ahorro compartido. */
export function textoAvisoBolsillo(d: Record<string, unknown>): string {
  const quien = (d.by as { nombre?: string } | undefined)?.nombre
  const persona = quien ?? tr("Tu contacto")
  const bolsillo = (d.pocketName ?? d.nombre) as string | undefined
  switch (d.type) {
    case "aporte":
    case "deposit":
      return tr("{0} depositó en \"{1}\"", [persona, bolsillo])
    case "retiro":
      return tr("{0} pidió retirar de \"{1}\"", [persona, bolsillo])
    case "approved":
      return quien && bolsillo ? tr("{0} aprobó tu retiro de \"{1}\"", [quien, bolsillo]) : tr("Aprobaron tu retiro")
    case "rejected":
      return quien && bolsillo ? tr("{0} rechazó tu retiro de \"{1}\"", [quien, bolsillo]) : tr("Rechazaron tu retiro")
    case "delete_request":
      return tr("{0} quiere eliminar el ahorro \"{1}\"", [persona, bolsillo])
    default:
      return tr("{0} creó el bolsillo \"{1}\"", [persona, bolsillo])
  }
}

/** Solo refresca la pantalla: el cambio de meta o de nombre ya llega con su propio aviso. */
export const esSoloRefresco = (d?: Record<string, unknown>) => d?.type === "updated"
