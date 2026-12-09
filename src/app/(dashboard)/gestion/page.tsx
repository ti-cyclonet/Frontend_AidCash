"use client"

import { useState, useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { AnimatePresence, motion } from "framer-motion"
import { cn } from "@/lib/utils"
import { Wallet, PieChart } from "lucide-react"
import { BilleteraTab } from "@/components/gestion/BilleteraTab"
import { GastosTab } from "@/components/gestion/GastosTab"
import { PresupuestoTab } from "@/components/gestion/PresupuestoTab"
import { IconoHormiga } from "@/components/gastos/HormigaArcilla"
import { TutorialSlider, useTutorialFirstTime } from "@/components/tutorial/TutorialSlider"
import { tr } from "@/lib/i18n"

type GestionTab = "billetera" | "gastos" | "presupuesto"
const ORDEN: GestionTab[] = ["billetera", "gastos", "presupuesto"]

export default function GestionPage() {
  const [activeTab, setActiveTab] = useState<GestionTab>("billetera")
  // Hacia dónde se desliza el contenido al cambiar de pestaña
  const [direccion, setDireccion] = useState(1)
  // ?tab=billetera|gastos|presupuesto — lo usan las notificaciones y los consejos.
  // Se escucha el parámetro y no solo al montar: Kiri Coach puede mandar a
  // otra pestaña estando ya aquí.
  // La pestaña Proyecciones se quitó: ahora las proyecciones las calcula Kiri
  // Coach en el chat. Un enlace viejo a ?tab=proyecciones abre el chat con esa
  // pregunta en vez de dejar al usuario sin nada.
  const tabParam = useSearchParams().get("tab")
  useEffect(() => {
    if (tabParam === "billetera" || tabParam === "gastos" || tabParam === "presupuesto") {
      setActiveTab(prev => { if (prev !== tabParam) setDireccion(ORDEN.indexOf(tabParam) > ORDEN.indexOf(prev) ? 1 : -1); return tabParam })
    }
    else if (tabParam === "proyecciones") {
      setActiveTab("billetera")
      // Con un respiro: el chat (en el layout) registra su escucha después que esta página
      const t = window.setTimeout(() => window.dispatchEvent(new CustomEvent("kiri:coach-ask", { detail: { mensaje: tr("¿Cuándo quedo libre de deudas y cuánto tendré ahorrado en un año?") } })), 600)
      return () => window.clearTimeout(t)
    }
  }, [tabParam])
  const { showTutorial, dismissTutorial } = useTutorialFirstTime("gestion")
  // La URL sigue a la pestaña: así un enlace a ?tab=gastos funciona aunque
  // ya estés en Gestión con otra pestaña abierta.
  const router = useRouter()
  const cambiarTab = (t: GestionTab) => {
    if (t === activeTab) return
    setDireccion(ORDEN.indexOf(t) > ORDEN.indexOf(activeTab) ? 1 : -1)
    setActiveTab(t)
    router.replace(`/gestion?tab=${t}`, { scroll: false })
  }

  return (
    <>
      {showTutorial && <TutorialSlider module="gestion" onClose={dismissTutorial} />}
    <div className="space-y-5">

      {/* Tabs: la pastilla de color se desliza a la pestaña elegida */}
      <div className="grid grid-cols-3 gap-1.5 rounded-[1.25rem] bg-muted/40 p-1">
        {ORDEN.map(t => {
          const activo = activeTab === t
          const Icono = t === "billetera" ? Wallet : t === "presupuesto" ? PieChart : IconoHormiga
          return (
            <button
              key={t}
              onClick={() => cambiarTab(t)}
              className={cn(
                "relative flex items-center justify-center gap-1.5 h-11 rounded-2xl text-xs font-bold transition-colors",
                activo ? "text-white" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {activo && (
                <motion.span layoutId="gestionTab" className="absolute inset-0 rounded-2xl bg-cyclon-lavender shadow-lg shadow-cyclon-lavender/25"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }} />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                <Icono className={cn("h-4 w-4 transition-transform duration-300", activo && "scale-110")} />
                {t === "billetera" ? tr("Billetera") : t === "presupuesto" ? tr("Presupuesto") : tr("Gastos")}
              </span>
            </button>
          )
        })}
      </div>

      <AnimatePresence mode="wait" initial={false} custom={direccion}>
        <motion.div
          key={activeTab}
          custom={direccion}
          initial={{ opacity: 0, x: direccion * 28 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: direccion * -28 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          {activeTab === "billetera" && <BilleteraTab />}
          {activeTab === "gastos" && <GastosTab />}
          {activeTab === "presupuesto" && <PresupuestoTab />}
        </motion.div>
      </AnimatePresence>
    </div>
    </>
  )
}
