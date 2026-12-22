"use client"

/**
 * Imagen de un cofre, armada con el mismo modelo 3D de la isla: en la tienda,
 * al regalar, en el aviso de cofre nuevo y al abrirlo se ve siempre igual.
 */
import { useEffect, useState } from "react"
import { vistaPrevia } from "@/components/jardin/arbol3d/motor/vistaPrevia"
import { cn } from "@/lib/utils"

export type TipoCofre = "comun" | "raro" | "legendario"

export function VistaCofre({ tipo, abierto = false, grande = false, className }: { tipo: TipoCofre; abierto?: boolean; grande?: boolean; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    vistaPrevia("cofre", abierto ? `${tipo}:abierto` : tipo, grande).then(u => { if (vivo) setUrl(u) })
    return () => { vivo = false }
  }, [tipo, abierto, grande])
  return (
    <span className={cn("block", className)}>
      {url && <img src={url} alt="" draggable={false} className="h-full w-full select-none object-contain" />}
    </span>
  )
}
