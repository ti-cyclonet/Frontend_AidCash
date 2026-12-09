"use client"

import { useEffect } from "react"
import { gamificationApi } from "@/lib/api-client"
import { precargarRacha } from "@/hooks/use-streaks"

/** "2026-12-08" en la fecha local del teléfono */
function hoyLocal() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

/**
 * Racha por entrar: abrir Kiri (o volver a la app otro día) cuenta como el día
 * de racha, con su XP para el árbol. Se llama al servidor una vez por día; el
 * servidor decide si suma, si ya contó hoy o si la racha arranca de nuevo.
 */
export function RachaDiaria() {
  useEffect(() => {
    let enCurso = false
    const marcar = async () => {
      if (enCurso || document.visibilityState === "hidden") return
      const userId = localStorage.getItem("kiri_user_id")
      if (!userId) return
      const clave = `kiri_racha_checkin_${userId}`
      if (localStorage.getItem(clave) === hoyLocal()) return
      enCurso = true
      const { data } = await gamificationApi.checkin()
      enCurso = false
      if (!data) return
      localStorage.setItem(clave, hoyLocal())
      await precargarRacha(userId, true)
      window.dispatchEvent(new CustomEvent("kiri:racha-actualizada", { detail: data.streak }))
    }
    marcar()
    // El Jardín abre al instante: se trae la racha y el motor 3D mientras el
    // usuario está en otra pantalla (sin competir con lo que se está cargando)
    const precargar = () => {
      const userId = localStorage.getItem("kiri_user_id")
      if (userId) precargarRacha(userId)
      import("@/components/jardin/arbol3d/motor").catch(() => {})
    }
    const conIdle = typeof window.requestIdleCallback === "function"
    const idPrecarga = conIdle ? window.requestIdleCallback(precargar, { timeout: 4000 }) : window.setTimeout(precargar, 2500)
    // Al volver a la app (otro día con la app abierta) o con cualquier toque
    const alVolver = () => { if (document.visibilityState === "visible") marcar() }
    document.addEventListener("visibilitychange", alVolver)
    window.addEventListener("focus", marcar)
    window.addEventListener("pointerdown", marcar, { passive: true })
    return () => {
      if (conIdle) window.cancelIdleCallback(idPrecarga)
      else window.clearTimeout(idPrecarga)
      document.removeEventListener("visibilitychange", alVolver)
      window.removeEventListener("focus", marcar)
      window.removeEventListener("pointerdown", marcar)
    }
  }, [])
  return null
}
