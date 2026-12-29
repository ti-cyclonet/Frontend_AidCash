"use client"

/**
 * Aviso en Inicio cuando hay movimientos del banco por confirmar (o Gmail
 * pide aprobar el reenvío). Solo con KIRI PRO; si no hay nada, no se ve.
 */
import { useEffect, useState } from "react"
import Link from "next/link"
import { motion } from "framer-motion"
import { BellRing, ChevronRight, Mail } from "lucide-react"
import { usePlan } from "@/lib/plan-context"
import { movimientosBancoApi, type EstadoMovimientosBanco } from "@/lib/api-client"
import { tr } from "@/lib/i18n"

export function AvisoMovimientos() {
  const { hasFeature, loading } = usePlan()
  const [estado, setEstado] = useState<EstadoMovimientosBanco | null>(null)
  const esPro = hasFeature("openBanking")

  useEffect(() => {
    if (loading || !esPro) return
    const leer = () => { movimientosBancoApi.estado().then(({ data }) => { if (data) setEstado(data) }) }
    leer()
    // Llegó otro con Kiri abierta: el número sube solo
    window.addEventListener("kiri:movimiento-nuevo", leer)
    return () => window.removeEventListener("kiri:movimiento-nuevo", leer)
  }, [loading, esPro])

  if (!estado || (!estado.pendientes && !estado.reenvioGmailUrl)) return null
  const gmail = !!estado.reenvioGmailUrl && !estado.pendientes

  return (
    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
      <Link href="/movimientos"
        className="flex items-center gap-3 rounded-2xl border border-kiri-emerald/25 bg-kiri-emerald/[0.07] px-4 py-3 active:scale-[0.99] transition">
        <div className="relative h-9 w-9 rounded-xl bg-kiri-emerald text-white flex items-center justify-center shrink-0">
          {gmail ? <BellRing className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
          {!gmail && <span className="absolute -top-1.5 -right-1.5 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-rose-500 text-[10px] font-bold flex items-center justify-center">{estado.pendientes}</span>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{gmail ? tr("Aprueba el reenvío en Gmail") : estado.pendientes === 1 ? tr("1 movimiento del banco por confirmar") : tr("{0} movimientos del banco por confirmar", [estado.pendientes])}</p>
          <p className="text-[11px] text-muted-foreground">{gmail ? tr("Un toque y tus alertas empiezan a llegar a Kiri.") : tr("Revísalos y regístralos con un toque.")}</p>
        </div>
        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
      </Link>
    </motion.div>
  )
}
