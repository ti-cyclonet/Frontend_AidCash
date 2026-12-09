import type { ConnectionRole } from "@/lib/types"

/**
 * Con quiénes se arma algo entre varios (ahorro, préstamo entre varios u
 * obligación compartida) — las mismas reglas que el backend (lib/grupos.ts):
 * entre amigos entra cualquiera de tus conexiones; en familia, solo familia y
 * pareja; en pareja, solo tu pareja.
 */
export type TipoGrupo = "AMIGOS" | "FAMILIA" | "PAREJA"

export const ROLES_DEL_GRUPO: Record<TipoGrupo, ConnectionRole[]> = {
  AMIGOS: ["FRIEND", "FAMILY", "PARTNER"],
  FAMILIA: ["FAMILY", "PARTNER"],
  PAREJA: ["PARTNER"],
}

export const cabeEnGrupo = (tipo: TipoGrupo, rol: ConnectionRole) => ROLES_DEL_GRUPO[tipo].includes(rol)

/** Quita a quien ya no cabe al cambiar de tipo (y en pareja deja solo una persona). */
export function ajustarAlGrupo<T extends { rol: ConnectionRole }>(tipo: TipoGrupo, elegidos: string[], personas: (T & { id: string })[]): string[] {
  const quedan = elegidos.filter(id => {
    const p = personas.find(x => x.id === id)
    return p ? cabeEnGrupo(tipo, p.rol) : false
  })
  return tipo === "PAREJA" ? quedan.slice(0, 1) : quedan
}
