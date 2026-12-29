"use client"

/**
 * Con Kiri abierta, un movimiento nuevo del banco se avisa arriba ("Gastaste
 * $45.000 en Éxito"); al tocarlo abre esa tarjeta. Con la app cerrada llega la
 * notificación del celular (lib/movimientos-correo/aviso.ts en el backend).
 */
import { useEffect } from "react"
import { usePathname, useRouter } from "next/navigation"
import { useToast } from "@/hooks/use-toast"

export function EscuchaMovimientos() {
  const router = useRouter()
  const ruta = usePathname()
  const { toast } = useToast()
  useEffect(() => {
    const h = (e: Event) => {
      // En Movimientos ya aparece la tarjeta
      if (ruta === "/movimientos") return
      const d = (e as CustomEvent<{ message?: string; detalle?: string; route: string }>).detail
      toast({ title: d.message, description: d.detalle, tono: "dinero", duration: 7000, alTocar: () => router.push(d.route) })
    }
    window.addEventListener("kiri:movimiento-nuevo", h)
    return () => window.removeEventListener("kiri:movimiento-nuevo", h)
  }, [ruta, router, toast])
  return null
}
