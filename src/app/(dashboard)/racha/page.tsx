"use client"

import { Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useAppContext } from "@/lib/app-context"
import { useStreaks } from "@/hooks/use-streaks"
import { RachaPantalla } from "@/components/racha/RachaSheet"

/** Pantalla de la racha. Al cerrarla vuelve a donde estaba (el Jardín si no se sabe). */
function Racha() {
  const router = useRouter()
  const params = useSearchParams()
  const { incomeFrequency } = useAppContext()
  const r = useStreaks(incomeFrequency)
  const volver = params.get("volver")
  const destino = volver && volver.startsWith("/") && !volver.startsWith("//") && !volver.startsWith("/racha") ? volver : "/jardin"
  return (
    <RachaPantalla dias={r.streakActual} mejor={r.streakMejor} ultimoCheck={r.ultimoCheck} desbloqueadas={r.badgesDesbloqueados}
      capullos={r.capullos} enTarjeta={r.enTarjeta} fechas={r.fechasInsignias} onTarjeta={r.guardarTarjeta}
      onCerrar={() => router.replace(destino)} />
  )
}

export default function RachaPage() {
  return <Suspense><Racha /></Suspense>
}
