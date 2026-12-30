"use client"

import dynamic from "next/dynamic"
import { usePlan } from "@/lib/plan-context"

// La escena usa los modelos 3D del jardín: solo se descarga cuando alguien estrena plan
const BienvenidaPlan = dynamic(() => import("@/components/plan/BienvenidaPlan").then(m => m.BienvenidaPlan), { ssr: false })

/**
 * Al activarse un plan pago abre la bienvenida de ESE plan. Su gasto fijo lo
 * anota el servidor (lib/plan-obligacion.ts), aunque no se abra la app.
 */
export function PlanWelcomeModal() {
  const { welcomePackage, bienvenida, dismissWelcome } = usePlan()
  if (!welcomePackage || !bienvenida) return null
  return <BienvenidaPlan {...bienvenida} onClose={dismissWelcome} />
}
