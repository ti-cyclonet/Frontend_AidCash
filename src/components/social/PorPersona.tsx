"use client"

/**
 * Préstamos, ahorros y deudas de Social agrupados por persona.
 *
 * Al entrar a cada pestaña se ve primero la lista de personas (foto, nombre y
 * un resumen corto). Al tocar un nombre se despliega lo que se tiene con esa
 * persona. Antes salían todas las tarjetas seguidas ("Le debo a Laura…",
 * "Le debo a Laura…") y con varias personas no se sabía qué era de quién.
 *
 * Un enlace con el id de un elemento (p. ej. desde Obligaciones) abre el grupo
 * de esa persona y lleva hasta la tarjeta (ver useEnfocar).
 */
import { useEffect, useRef, useState, type ReactNode } from "react"
import { ChevronDown } from "lucide-react"
import { DuoPareja, Petalos, tarjetaSocial } from "@/components/social/jardinSocial"
import { UserAvatar } from "@/components/social/UserAvatar"
import { cn } from "@/lib/utils"
import { tr } from "@/lib/i18n"

export interface Persona { id: string; nombre: string; avatarUrl?: string | null }
export interface GrupoPersona<T> { persona: Persona; items: T[] }

/** Agrupa conservando el orden en que aparece cada persona por primera vez. */
export function agruparPorPersona<T>(items: T[], personaDe: (item: T) => Persona | null | undefined, sinPersona: Persona): GrupoPersona<T>[] {
  const grupos = new Map<string, GrupoPersona<T>>()
  for (const item of items) {
    const p = personaDe(item) ?? sinPersona
    const g = grupos.get(p.id)
    if (g) g.items.push(item)
    else grupos.set(p.id, { persona: p, items: [item] })
  }
  return Array.from(grupos.values())
}

export function GrupoDePersona({ persona, yo, esPareja, resumen, detalle, porRevisar = 0, abierto, onToggle, children }: {
  persona: Persona
  yo: Persona
  /** Lo de la pareja se distingue: los dos juntos, en rosado */
  esPareja?: boolean
  /** Cuántas cosas esperan mi respuesta */
  porRevisar?: number
  /** Línea corta debajo del nombre, p. ej. "2 préstamos" */
  resumen: string
  /** Dato destacado a la derecha, p. ej. "Le debes $ 1.135.000" */
  detalle?: { texto: string; tono?: "debo" | "me-deben" | "neutro" }
  abierto: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section id={`social-persona-${persona.id}`} className={cn("scroll-mt-24", esPareja ? "relative overflow-hidden rounded-[2rem] border border-pink-200/70 bg-gradient-to-b from-[#FFE4EC] to-[#FFF6F4] dark:border-pink-400/15 dark:from-[#331a26] dark:to-[#1d171a]" : tarjetaSocial("AMIGOS"))}>
        {esPareja && <Petalos n={3} />}
        <button type="button" onClick={onToggle} aria-expanded={abierto}
          className="relative w-full p-4 flex items-center gap-3 text-left">
          {esPareja ? <DuoPareja yo={yo} pareja={persona} /> : <UserAvatar nombre={persona.nombre} avatarUrl={persona.avatarUrl} className="h-11 w-11 shrink-0 border-2 border-white shadow-md dark:border-card" fallbackClassName="bg-kiri-mint text-kiri-emerald" />}
          <div className="flex-1 min-w-0">
            <p className={cn("font-black text-sm truncate", esPareja && "text-pink-900 dark:text-pink-100")}>{esPareja ? tr("Tú y {0}", [persona.nombre.split(" ")[0]]) : persona.nombre}</p>
            <p className="text-[11px] text-muted-foreground truncate">{resumen}</p>
            {/* Debajo del nombre (no a la derecha): así el nombre completo cabe en el celular */}
            {detalle && (
              <p className={cn("text-xs font-black tabular-nums truncate mt-0.5",
                detalle.tono === "debo" ? "text-orange-700 dark:text-orange-400" : detalle.tono === "me-deben" ? "text-kiri-emerald dark:text-emerald-400" : "text-foreground")}>
                {detalle.texto}
              </p>
            )}
          </div>
          {porRevisar > 0 && <span className="shrink-0 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-amber-950">{tr("{0} por revisar", [porRevisar])}</span>}
          <ChevronDown className={cn("h-4 w-4 text-muted-foreground shrink-0 transition-transform", abierto && "rotate-180")} />
        </button>
        {abierto && (
          <div className="relative px-2.5 pb-2.5 space-y-2.5 animate-in fade-in slide-in-from-top-1 duration-200">
            {children}
          </div>
        )}
    </section>
  )
}

/** Qué personas están abiertas. */
export function usePersonasAbiertas() {
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set())
  const alternar = (id: string) => setAbiertas(prev => { const s = new Set(prev); if (s.has(id)) s.delete(id); else s.add(id); return s })
  const abrir = (id: string) => setAbiertas(prev => prev.has(id) ? prev : new Set(prev).add(id))
  return { abiertas, alternar, abrir }
}

/**
 * Llega con un id para enfocar (`/social?tab=loans&id=...`): cuando ya cargó
 * la lista abre a la persona y lleva la tarjeta a la vista, resaltada un momento.
 * Devuelve el id resaltado para que la tarjeta se marque.
 */
export function useEnfocar(focoId: string | null | undefined, listo: boolean, personaDelFoco: () => string | null, abrir: (personaId: string) => void, alEnfocar?: (id: string) => void) {
  // Último id ya enfocado: un enlace nuevo (otra notificación) vuelve a enfocar
  const hecho = useRef<string | null>(null)
  const [resaltado, setResaltado] = useState<string | null>(null)
  useEffect(() => {
    if (!focoId || !listo || hecho.current === focoId) return
    const personaId = personaDelFoco()
    if (!personaId) return
    hecho.current = focoId
    abrir(personaId)
    alEnfocar?.(focoId)
    setResaltado(focoId)
    // Espera a que se pinte la tarjeta desplegada para llevarla a la vista
    window.setTimeout(() => document.getElementById(`social-item-${focoId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 250)
    // Sin cleanup: si la lista se recarga (listo pasa a false) el resaltado
    // igual debe apagarse.
    window.setTimeout(() => setResaltado(null), 2600)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focoId, listo])
  return resaltado
}

/**
 * Llega con una persona (`/social?tab=loans&persona=...`, desde Obligaciones):
 * cuando ya cargó la lista abre el grupo de esa persona y lo lleva a la vista.
 */
export function useEnfocarPersona(personaId: string | null | undefined, listo: boolean, abrir: (personaId: string) => void) {
  const hecho = useRef<string | null>(null)
  useEffect(() => {
    if (!personaId || !listo || hecho.current === personaId) return
    hecho.current = personaId
    abrir(personaId)
    window.setTimeout(() => document.getElementById(`social-persona-${personaId}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 250)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personaId, listo])
}
