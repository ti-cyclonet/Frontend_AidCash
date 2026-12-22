"use client"

/**
 * Estado de la tienda del árbol 3D: saldo de monedas, lo equipado, inventario y
 * cofres por abrir. Todo viene del servidor (lib/economia.ts del backend); aquí
 * solo se muestra. Se vuelve a pedir cuando el usuario ahorra, paga o salda una
 * deuda, y avisa cuánto ganó.
 */
import { useCallback, useEffect, useRef, useState } from "react"
import { gamificationApi, type EstadoTienda } from "@/lib/api-client"
import { GARDEN_EVENT_COFRE, GARDEN_EVENT_MONEDAS, GARDEN_EVENT_RAIN } from "@/lib/garden-events"

const claveVistas = () => `kiri_monedas_vistas_${localStorage.getItem("kiri_user_id") ?? "anon"}`

export function useTiendaJardin() {
  const [estado, setEstado] = useState<EstadoTienda | null>(null)
  const [aviso, setAviso] = useState<{ id: number; texto: string } | null>(null)
  const previo = useRef<EstadoTienda | null>(null)
  const avisoTimer = useRef<number | null>(null)

  const avisar = useCallback((texto: string) => {
    setAviso({ id: Date.now(), texto })
    if (avisoTimer.current) window.clearTimeout(avisoTimer.current)
    avisoTimer.current = window.setTimeout(() => setAviso(null), 3600)
  }, [])

  /** Pide el estado y, si hay un cofre que antes no estaba, lo anuncia. */
  const cargar = useCallback(async () => {
    const { data } = await gamificationApi.tienda()
    if (!data) return
    const antes = previo.current
    previo.current = data
    setEstado(data)
    // Las monedas ganadas las anuncia el aviso grande (providers/AvisoMonedas);
    // aquí solo se guarda el saldo visto. Los cofres tienen su propio aviso.
    try { localStorage.setItem(claveVistas(), String(data.monedas)) } catch { /* sin storage */ }
    if (!antes) return
    // Los cofres comprados pasan por `fijar`: uno que no estaba en el estado anterior es ganado o regalado
    if (data.cofres.some(c => !antes.cofres.some(a => a.id === c.id))) window.dispatchEvent(new CustomEvent(GARDEN_EVENT_COFRE))
  }, [])

  useEffect(() => {
    cargar()
    // el servidor abona después de guardar el movimiento: se espera un momento
    const alMoverPlata = () => { window.setTimeout(() => cargar(), 700) }
    const alVolver = () => { if (!document.hidden) cargar() }
    window.addEventListener(GARDEN_EVENT_RAIN, alMoverPlata)
    window.addEventListener(GARDEN_EVENT_MONEDAS, alMoverPlata)
    document.addEventListener("visibilitychange", alVolver)
    return () => {
      window.removeEventListener(GARDEN_EVENT_RAIN, alMoverPlata)
      window.removeEventListener(GARDEN_EVENT_MONEDAS, alMoverPlata)
      document.removeEventListener("visibilitychange", alVolver)
      if (avisoTimer.current) window.clearTimeout(avisoTimer.current)
    }
  }, [cargar])

  /** Estado que devolvió una compra, un equipo o un cofre: ya se mostró, no cuenta como "ganado desde la última visita". */
  const fijar = useCallback((e: EstadoTienda) => {
    previo.current = e; setEstado(e)
    try { localStorage.setItem(claveVistas(), String(e.monedas)) } catch { /* sin storage */ }
  }, [])

  return { estado, aviso, avisar, recargar: cargar, setEstado: fijar }
}
