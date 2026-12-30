"use client"

/**
 * Lo que se ve en la versión limitada donde antes estaba el plan de cada
 * semana: un aviso corto con lo que vuelve al elegir un plan. No es un plan:
 * no se nombra junto a BÁSICO, PLUS y PRO.
 */
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { CalendarRange, Lock, Sprout } from "lucide-react"
import { irAPlanes } from "@/components/plan/OfertaPlan"
import { Hojita, SUPERFICIE } from "@/components/presupuesto/jardinPresupuesto"
import { usePlan } from "@/lib/plan-context"
import type { LimitePlanEvento } from "@/lib/api-client"
import { tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const pesos = (n: number) => `$${n.toLocaleString("es-CO")}`

/** Abre el aviso "No está en la versión limitada" con lo que trae KIRI BÁSICO. */
export const avisarLimitada = (mensaje: string) =>
  window.dispatchEvent(new CustomEvent<LimitePlanEvento>("kiri:limite", { detail: { codigo: "FUNCION", mensaje, mejora: { plan: "KIRI BÁSICO" } } }))

/** Billetera: el lugar del plan de la semana, con sus semanas dormidas. */
export function PlanSemanalBloqueado() {
  const router = useRouter()
  const promo = usePlan().plan?.precioPrimerMes?.FREE
  return (
    <section className={cn(SUPERFICIE, "p-5")}>
      <div className="flex items-center gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-md"><CalendarRange className="h-5 w-5" /></span>
        <div className="min-w-0">
          <h3 className="text-sm font-black">{tr("Tu plan de cada semana está en pausa")}</h3>
          <p className="text-[11.5px] leading-snug text-muted-foreground">{tr("Kiri te decía cuánto puedes gastar hasta tu próximo cobro.")}</p>
        </div>
      </div>
      <div className="relative mt-4 grid grid-cols-4 gap-2" aria-hidden>
        {[62, 84, 46, 70].map((h, i) => (
          <div key={i} className="flex h-24 flex-col items-center justify-end gap-1.5 rounded-2xl bg-[#2D6A4F]/[0.07] p-2 dark:bg-white/[0.05]">
            <motion.div initial={{ height: 0 }} animate={{ height: `${h}%` }} transition={{ duration: 0.7, delay: i * 0.08 }} className="relative w-full rounded-xl bg-gradient-to-t from-stone-300 to-stone-200 dark:from-stone-700 dark:to-stone-600">
              <Hojita color="#C9A56B" className="absolute -top-4 left-1/2 h-5 w-4 -translate-x-1/2" />
            </motion.div>
            <span className="text-[10px] font-bold text-muted-foreground">{tr("Semana {0}", [i + 1])}</span>
          </div>
        ))}
        <span className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-kiri-emerald shadow-lg dark:bg-[#16291f]"><Lock className="h-4 w-4" /></span>
      </div>
      <button type="button" onClick={() => irAPlanes(router, "limitada_plan_semanal")} className="mt-4 flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-kiri-emerald text-[13px] font-black text-white active:scale-[.98]">
        <Sprout className="h-4 w-4" />{promo ? tr("Recupéralo: primer mes {0}", [pesos(promo)]) : tr("Recupéralo desde $6.900 al mes")}
      </button>
    </section>
  )
}

/** Jardín: franja corta que recuerda que está sin plan. */
export function AvisoLimitada({ origen }: { origen: string }) {
  const router = useRouter()
  const promo = usePlan().plan?.precioPrimerMes?.FREE
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cn(SUPERFICIE, "flex items-center gap-3 rounded-2xl p-3")}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-md"><Sprout className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-extrabold leading-tight">{tr("Versión limitada")}</p>
        <p className="text-[11px] leading-snug text-muted-foreground">{promo ? tr("Tu primer mes de KIRI BÁSICO vale {0}", [pesos(promo)]) : tr("Planes desde $6.900 al mes")}</p>
      </div>
      <button type="button" onClick={() => irAPlanes(router, origen)} className="shrink-0 rounded-xl bg-kiri-emerald px-3 py-2 text-xs font-black text-white active:scale-95">{tr("Ver planes")}</button>
    </motion.div>
  )
}
