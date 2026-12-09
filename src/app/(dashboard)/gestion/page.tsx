"use client"

import { useState, useEffect } from "react"
import { useSearchParams } from "next/navigation"
import { cn } from "@/lib/utils"
import { Wallet, PieChart } from "lucide-react"
import { BilleteraTab } from "@/components/gestion/BilleteraTab"
import { PresupuestoTab } from "@/components/gestion/PresupuestoTab"
import { TutorialSlider, useTutorialFirstTime } from "@/components/tutorial/TutorialSlider"
import { tr } from "@/lib/i18n"

type GestionTab = "billetera" | "presupuesto"

export default function GestionPage() {
  const [activeTab, setActiveTab] = useState<GestionTab>("billetera")
  // ?tab=billetera|presupuesto — lo usan las notificaciones y los consejos.
  // Se escucha el parámetro y no solo al montar: Kiri Coach puede mandar a
  // otra pestaña estando ya aquí.
  // La pestaña Proyecciones se quitó: ahora las proyecciones las calcula Kiri
  // Coach en el chat. Un enlace viejo a ?tab=proyecciones abre el chat con esa
  // pregunta en vez de dejar al usuario sin nada.
  const tabParam = useSearchParams().get("tab")
  useEffect(() => {
    if (tabParam === "billetera" || tabParam === "presupuesto") setActiveTab(tabParam)
    else if (tabParam === "proyecciones") {
      setActiveTab("billetera")
      // Con un respiro: el chat (en el layout) registra su escucha después que esta página
      const t = window.setTimeout(() => window.dispatchEvent(new CustomEvent("kiri:coach-ask", { detail: { mensaje: tr("¿Cuándo quedo libre de deudas y cuánto tendré ahorrado en un año?") } })), 600)
      return () => window.clearTimeout(t)
    }
  }, [tabParam])
  const { showTutorial, dismissTutorial } = useTutorialFirstTime("gestion")

  return (
    <>
      {showTutorial && <TutorialSlider module="gestion" onClose={dismissTutorial} />}
    <div className="space-y-5">

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => setActiveTab("billetera")}
          className={cn(
            "flex items-center justify-center gap-1.5 h-11 rounded-2xl text-xs font-bold border-2 transition-colors",
            activeTab === "billetera"
              ? "bg-cyclon-lavender text-white border-cyclon-lavender shadow-lg shadow-cyclon-lavender/25"
              : "border-muted text-muted-foreground hover:border-cyclon-lavender/40"
          )}
        >
          <Wallet className="h-4 w-4" />{" "}{tr("Billetera")}</button>
        <button
          onClick={() => setActiveTab("presupuesto")}
          className={cn(
            "flex items-center justify-center gap-1.5 h-11 rounded-2xl text-xs font-bold border-2 transition-colors",
            activeTab === "presupuesto"
              ? "bg-cyclon-lavender text-white border-cyclon-lavender shadow-lg shadow-cyclon-lavender/25"
              : "border-muted text-muted-foreground hover:border-cyclon-lavender/40"
          )}
        >
          <PieChart className="h-4 w-4" />{" "}{tr("Presupuesto")}</button>
      </div>

      {activeTab === "billetera" && <BilleteraTab />}
      {activeTab === "presupuesto" && <PresupuestoTab />}
    </div>
    </>
  )
}
