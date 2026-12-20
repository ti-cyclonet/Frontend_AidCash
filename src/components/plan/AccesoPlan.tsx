"use client"

/**
 * Ventanas del acceso a Kiri (desde 2026-12-10 no hay plan gratis):
 *
 *  - "Kiri se actualizó": una vez, a quien tenía cuenta antes del cambio. Su
 *    prueba de 30 días de KIRI BÁSICO ya empezó (lib/planes.ts del backend).
 *  - Cuenta regresiva: faltando 3, 2 y 1 día de prueba, una vez por día.
 *  - Prueba terminada sin plan pago: los 3 planes y nada más. La app queda
 *    bloqueada salvo Mi plan y Perfil (ahí se puede eliminar la cuenta). El
 *    backend responde 402 PLAN_VENCIDO y api() avisa con 'kiri:plan-vencido'.
 */
import { useEffect, useState } from "react"
import { useRouter, usePathname } from "next/navigation"
import { motion } from "framer-motion"
import { Sprout, Sparkles, Crown, Check, CalendarClock, Gift, Lock, UserRound, TreeDeciduous, Bot, ShieldCheck } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { api, planApi } from "@/lib/api-client"
import { usePlan, type PlanTier } from "@/lib/plan-context"
import { tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const pesos = (n: number) => `$${n.toLocaleString("es-CO")}`

/** Precios de lista (Authoriza, seeds/kiri-plan-matrix.ts) */
const PLANES: { tier: PlanTier; nombre: string; precio: number; icono: typeof Sprout; color: string; resumen: string }[] = [
  { tier: "FREE", nombre: "KIRI BÁSICO", precio: 6900, icono: Sprout, color: "text-kiri-emerald", resumen: tr("Tu quincena en orden, tu Árbol Kiri y Kiri Coach con 30 mensajes al mes") },
  { tier: "PLUS", nombre: "KIRI PLUS", precio: 14900, icono: Sparkles, color: "text-primary", resumen: tr("Proyecciones, 2 años de historial, préstamos con amigos y 150 mensajes con Kiri Coach") },
  { tier: "PRO", nombre: "KIRI PRO", precio: 24900, icono: Crown, color: "text-amber-600", resumen: tr("Tus compras se anotan solas, escáner por productos, registros sin límite y 500 mensajes con Kiri Coach") },
]

/** Pantallas que siguen abiertas sin plan */
const LIBRES = ["/mi-plan", "/perfil"]

const hoy = () => new Date().toISOString().slice(0, 10)

export function AccesoPlan() {
  const router = useRouter()
  const pathname = usePathname()
  const { plan, refreshPlan } = usePlan()
  const [vencidoServidor, setVencidoServidor] = useState(false)
  const [novedadesCerrada, setNovedadesCerrada] = useState(false)
  const [avisoCerrado, setAvisoCerrado] = useState(true)

  useEffect(() => {
    const h = () => { setVencidoServidor(true); refreshPlan() }
    window.addEventListener("kiri:plan-vencido", h)
    return () => window.removeEventListener("kiri:plan-vencido", h)
  }, [refreshPlan])

  const acceso = plan?.acceso
  const dias = plan?.pruebaBasico?.diasRestantes ?? null
  // Cuenta regresiva: una vez al día faltando 3, 2 o 1 día
  useEffect(() => {
    if (acceso !== "prueba" || dias === null || dias > 3) return
    try { setAvisoCerrado(localStorage.getItem("kiri_aviso_prueba") === hoy()) } catch { setAvisoCerrado(false) }
  }, [acceso, dias])

  // Quien ya paga no necesita la ventana de novedades. Quien aún tiene días de
  // PLUS/PRO ganados (fuente "prueba") la verá cuando terminen y empiece su prueba.
  const fuente = plan?.fuente
  useEffect(() => {
    if (plan?.novedadesPendientes && acceso === "pago" && fuente !== "prueba") api("/plan/novedades-visto", { method: "POST" })
  }, [plan?.novedadesPendientes, acceso, fuente])

  if (!plan) return null
  const libre = LIBRES.some(p => pathname?.startsWith(p))
  const vencido = (acceso === "vencido" || (vencidoServidor && acceso !== "pago" && acceso !== "prueba")) && !libre
  const promo = plan.precioPrimerMes ?? null
  const irPlanes = (origen: string) => {
    planApi.evento("oferta_click", origen)
    router.push(`/mi-plan?origen=${origen}#planes`)
  }

  /* ── 1. Prueba terminada: solo los planes ───────────────────────────── */
  if (vencido) {
    return (
      <Dialog open>
        <DialogContent className="max-w-md rounded-3xl z-[90] max-h-[92dvh] overflow-y-auto [&>button:last-child]:hidden"
          onEscapeKeyDown={e => e.preventDefault()} onPointerDownOutside={e => e.preventDefault()} onInteractOutside={e => e.preventDefault()}>
          <DialogHeader className="items-center text-center">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 280, damping: 14 }}
              className="mb-1 flex h-14 w-14 items-center justify-center rounded-2xl bg-kiri-emerald/10">
              <Lock className="h-7 w-7 text-kiri-emerald" />
            </motion.div>
            <DialogTitle>{tr("Terminó tu prueba gratis")}</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">
              {tr("Elige tu plan para seguir usando Kiri. Todo lo que registraste sigue aquí, y tu árbol te espera.")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {PLANES.map((p, i) => {
              const Icono = p.icono
              const primer = promo?.[p.tier]
              return (
                <motion.button key={p.tier} type="button" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .06 * i }}
                  onClick={() => irPlanes(`vencido_${p.tier.toLowerCase()}`)}
                  className={cn("w-full rounded-2xl border p-3 text-left transition-colors hover:bg-muted/50", p.tier === "PLUS" && "border-primary/40 bg-primary/5")}>
                  <div className="flex items-center gap-2">
                    <Icono className={cn("h-4 w-4 shrink-0", p.color)} />
                    <span className="text-sm font-extrabold">{p.nombre}</span>
                    <span className="ml-auto text-right">
                      {primer ? (
                        <>
                          <span className="block text-sm font-black">{pesos(primer)}</span>
                          <span className="block text-[10px] text-muted-foreground">{tr("primer mes, luego {0}", [pesos(p.precio)])}</span>
                        </>
                      ) : <span className="text-sm font-black">{tr("{0} al mes", [pesos(p.precio)])}</span>}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{p.resumen}</p>
                </motion.button>
              )
            })}
          </div>
          <Button className="w-full rounded-xl" onClick={() => irPlanes("vencido")}>{tr("Ver planes")}</Button>
          <button type="button" onClick={() => router.push("/perfil")} className="mx-auto flex items-center gap-1.5 text-xs text-muted-foreground hover:underline">
            <UserRound className="h-3.5 w-3.5" />{tr("Ir a mi perfil")}
          </button>
        </DialogContent>
      </Dialog>
    )
  }

  /* ── 2. "Kiri se actualizó" (cuentas de antes del cambio) ───────────── */
  if (plan.novedadesPendientes && acceso !== "pago" && !novedadesCerrada) {
    const cerrar = (planes: boolean) => {
      setNovedadesCerrada(true)
      api("/plan/novedades-visto", { method: "POST" })
      if (planes) irPlanes("novedades")
    }
    const NOVEDADES = [
      { i: TreeDeciduous, t: tr("Tu Árbol Kiri en 3D, con tienda, cofres y capullos que salvan tu racha") },
      { i: CalendarClock, t: tr("Tu plan de cada semana: cuánto puedes gastar hasta tu próximo pago") },
      { i: Bot, t: tr("Kiri Coach te ayuda a registrar, entender y ahorrar") },
      { i: ShieldCheck, t: tr("Kiri ya no tiene plan gratis: todo lo que registraste sigue aquí") },
    ]
    return (
      <Dialog open onOpenChange={o => { if (!o) cerrar(false) }}>
        <DialogContent className="max-w-sm rounded-3xl z-[85] max-h-[92dvh] overflow-y-auto">
          <DialogHeader className="items-center text-center">
            <motion.div initial={{ scale: 0, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 280, damping: 14 }}
              className="mb-1 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white">
              <Sparkles className="h-7 w-7" />
            </motion.div>
            <DialogTitle>{tr("Kiri se actualizó")}</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">
              {tr("Tienes {0} días gratis de KIRI BÁSICO para conocer todo lo nuevo, sin tarjeta.", [plan.pruebaBasico?.diasRestantes ?? 30])}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 rounded-2xl bg-muted/40 p-3">
            {NOVEDADES.map((n, k) => (
              <motion.div key={n.t} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .08 * k }} className="flex items-start gap-2 text-xs">
                <n.i className="mt-0.5 h-3.5 w-3.5 shrink-0 text-kiri-emerald" />{n.t}
              </motion.div>
            ))}
          </div>
          {promo && (
            <p className="flex items-start gap-2 rounded-2xl border border-kiri-emerald/30 bg-kiri-emerald/5 p-3 text-xs">
              <Gift className="mt-0.5 h-4 w-4 shrink-0 text-kiri-emerald" />
              {tr("Cuando te suscribas, tu primer mes vale {0} en KIRI BÁSICO, {1} en KIRI PLUS o {2} en KIRI PRO.", [pesos(promo.FREE), pesos(promo.PLUS), pesos(promo.PRO)])}
            </p>
          )}
          <div className="flex flex-col gap-2">
            <Button className="rounded-xl bg-kiri-emerald text-white hover:bg-kiri-emerald/90" onClick={() => cerrar(false)}>{tr("Empezar mi prueba gratis")}</Button>
            <Button variant="ghost" className="rounded-xl" onClick={() => cerrar(true)}>{tr("Ver planes")}</Button>
          </div>
        </DialogContent>
      </Dialog>
    )
  }

  /* ── 3. Faltan 3, 2 o 1 día ─────────────────────────────────────────── */
  if (acceso === "prueba" && dias !== null && dias <= 3 && !avisoCerrado && !libre) {
    const cerrar = (planes: boolean) => {
      setAvisoCerrado(true)
      try { localStorage.setItem("kiri_aviso_prueba", hoy()) } catch { /* sin almacenamiento */ }
      if (planes) irPlanes(`prueba_${dias}d`)
    }
    return (
      <Dialog open onOpenChange={o => { if (!o) cerrar(false) }}>
        <DialogContent className="max-w-sm rounded-3xl z-[85]">
          <DialogHeader className="items-center text-center">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 280, damping: 14 }}
              className="relative mb-1 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30">
              <span className="text-3xl font-black text-amber-600">{dias}</span>
            </motion.div>
            <DialogTitle>{dias <= 1 ? tr("Hoy es el último día de tu prueba") : tr("Quedan {0} días de tu prueba gratis", [dias])}</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">
              {tr("Elige tu plan para no perder el ritmo: tu racha, tu árbol y todo lo que registraste siguen contigo.")}
            </DialogDescription>
          </DialogHeader>
          {promo && (
            <div className="space-y-1.5 rounded-2xl bg-muted/40 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{tr("Tu primer mes")}</p>
              {PLANES.map(p => (
                <div key={p.tier} className="flex items-center gap-2 text-xs">
                  <Check className={cn("h-3.5 w-3.5 shrink-0", p.color)} />
                  <span className="font-bold">{p.nombre}</span>
                  <span className="ml-auto"><span className="font-black">{pesos(promo[p.tier])}</span> <span className="text-muted-foreground line-through">{pesos(p.precio)}</span></span>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-col gap-2">
            <Button className="rounded-xl" onClick={() => cerrar(true)}>{tr("Elegir mi plan")}</Button>
            <Button variant="ghost" className="rounded-xl" onClick={() => cerrar(false)}>{tr("Más tarde")}</Button>
          </div>
        </DialogContent>
      </Dialog>
    )
  }

  return null
}
