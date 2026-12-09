"use client"

/**
 * Kiri Coach te escribe: el resumen de tu semana pasada (KIRI PLUS y PRO).
 * Llega cada lunes a la campana y al celular; aquí se queda hasta que lo
 * cierras. Si no hay resumen (FREE, o ya lo cerraste) no se muestra nada.
 */
import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { Lightbulb, MessageCircle, Sparkles, X } from "lucide-react"
import { resumenCoachApi, type ResumenCoach } from "@/lib/api-client"
import { tr } from "@/lib/i18n"

export function ResumenCoachCard() {
  const [resumen, setResumen] = useState<ResumenCoach | null>(null)

  useEffect(() => {
    let vivo = true
    resumenCoachApi.actual().then(({ data }) => { if (vivo) setResumen(data?.resumen ?? null) }).catch(() => {})
    return () => { vivo = false }
  }, [])

  const cerrar = () => {
    if (!resumen) return
    resumenCoachApi.visto(resumen.id).catch(() => {})
    setResumen(null)
  }
  const hablar = () => {
    window.dispatchEvent(new CustomEvent("kiri:coach-ask", { detail: { mensaje: tr("Cuéntame más de mi semana pasada y qué hago esta semana") } }))
  }

  return (
    <AnimatePresence>
      {resumen && (
        <motion.section key={resumen.id}
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0, marginTop: 0 }}
          className="relative overflow-hidden rounded-3xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-card to-teal-500/5 p-4 sm:p-5">
          <button type="button" onClick={cerrar} aria-label={tr("Cerrar")}
            className="absolute right-3 top-3 h-8 w-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-start gap-3 pr-8">
            <motion.span className="h-10 w-10 shrink-0 rounded-2xl bg-emerald-600 text-white flex items-center justify-center"
              initial={{ rotate: -12, scale: 0.7 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 14 }}>
              <Sparkles className="h-5 w-5" />
            </motion.span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">{tr("Kiri Coach te escribe")}</p>
              <h2 className="text-base font-black text-foreground leading-snug">{resumen.titulo}</h2>
            </div>
          </div>
          <p className="mt-3 text-sm text-foreground/90">{resumen.mensaje}</p>
          {resumen.consejo && (
            <div className="mt-3 flex gap-2 rounded-2xl bg-amber-500/10 p-3 text-sm">
              <Lightbulb className="h-4 w-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <p><span className="font-bold">{tr("Para esta semana:")}</span> {resumen.consejo}</p>
            </div>
          )}
          <button type="button" onClick={hablar}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700">
            <MessageCircle className="h-3.5 w-3.5" />{tr("Hablar con Kiri Coach")}
          </button>
        </motion.section>
      )}
    </AnimatePresence>
  )
}
