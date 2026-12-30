"use client"

/**
 * Ventanas de la prueba gratis (30 días de KIRI BÁSICO):
 *
 *  - "Kiri se actualizó": una vez, a quien tenía cuenta antes del cambio de
 *    planes. Su prueba ya empezó (lib/planes.ts del backend).
 *  - Cuenta regresiva: faltando 3, 2 y 1 día de prueba, una vez por día.
 *  - Terminó la prueba (o el plan que pagaba): los 3 planes y, si no quiere
 *    ninguno, "Seguir con la versión limitada", que primero le muestra qué se
 *    queda y qué se guarda. Sale una vez; después lo recuerdan Inicio, el
 *    Jardín y Mi plan. La versión limitada no es un plan ni se ofrece como tal.
 */
import { useEffect, useState } from "react"
import { useRouter, usePathname } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import {
  ArrowLeft, Bot, CalendarClock, CalendarRange, Check, ChevronRight, Crown, Gift, History, Lock, ReceiptText,
  ShieldCheck, Sparkles, Sprout, TreeDeciduous, Wallet, type LucideIcon,
} from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { MascotaKiri } from "@/components/coach/VozYEscaner"
import { Hojita, PaisajeSuave } from "@/components/presupuesto/jardinPresupuesto"
import { api, planApi } from "@/lib/api-client"
import { usePlan, type PlanTier } from "@/lib/plan-context"
import { tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const pesos = (n: number) => `$${n.toLocaleString("es-CO")}`

/** Precios de lista (Authoriza, seeds/kiri-plan-matrix.ts) */
const PLANES: { tier: PlanTier; nombre: string; precio: number; icono: LucideIcon; ficha: string; caja: string; resumen: string }[] = [
  { tier: "FREE", nombre: "KIRI BÁSICO", precio: 6900, icono: Sprout, ficha: "from-emerald-400 to-emerald-600", caja: "from-emerald-50 to-white border-emerald-500/25 dark:from-emerald-500/15 dark:to-transparent", resumen: tr("Lo mismo que probaste: tu plan de cada semana y Kiri Coach con 30 mensajes al mes") },
  { tier: "PLUS", nombre: "KIRI PLUS", precio: 14900, icono: Sparkles, ficha: "from-sky-400 to-indigo-500", caja: "from-indigo-50 to-white border-indigo-500/25 dark:from-indigo-500/15 dark:to-transparent", resumen: tr("Proyecciones, 2 años de historial, préstamos con amigos y 150 mensajes con Kiri Coach") },
  { tier: "PRO", nombre: "KIRI PRO", precio: 24900, icono: Crown, ficha: "from-amber-300 to-amber-500", caja: "from-amber-50 to-white border-amber-500/30 dark:from-amber-500/15 dark:to-transparent", resumen: tr("Tus compras se anotan solas, escáner por productos, registros sin límite y 500 mensajes con Kiri Coach") },
]

/** Lo que cambia al quedar sin plan (lib/planes.ts del backend → VERSION_LIMITADA). */
export const SIGUE_CONTIGO: { i: LucideIcon; t: string }[] = [
  { i: Wallet, t: tr("Tus gastos, ingresos, deudas y gastos fijos, registrados a mano") },
  { i: TreeDeciduous, t: tr("Tu árbol, tu racha y tus misiones") },
  { i: ShieldCheck, t: tr("Todo lo que ya registraste: nada se borra") },
]
export const QUEDA_GUARDADO: { i: LucideIcon; t: string }[] = [
  { i: Bot, t: tr("Kiri Coach, dictar por voz y escanear recibos") },
  { i: CalendarRange, t: tr("Tu plan de cada semana") },
  { i: ReceiptText, t: tr("Crear más de 2 categorías y 1 bolsillo") },
  { i: History, t: tr("El historial de los meses pasados") },
]

/** Pantallas donde no se interrumpe con estas ventanas */
const LIBRES = ["/mi-plan", "/perfil"]

const hoy = () => new Date().toISOString().slice(0, 10)
const leer = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const guardar = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* sin almacenamiento */ } }

/** Tres hojas, una por día: las que quedan verdes y las que ya se fueron, secas. */
function HojasDeDias({ dias }: { dias: number }) {
  return (
    <div className="absolute inset-x-0 top-6 flex items-start justify-center gap-5" aria-hidden>
      {[1, 2, 3].map((n, i) => {
        const viva = n <= dias
        return (
          <motion.div key={n} className="relative flex h-[68px] w-14 items-center justify-center" style={{ rotate: [-9, 0, 9][i] }}
            initial={{ y: -50, opacity: 0 }} animate={viva ? { y: [0, -4, 0], opacity: 1 } : { y: 10, opacity: 0.75 }}
            transition={viva ? { y: { duration: 2.6, delay: i * 0.3, repeat: Infinity, ease: "easeInOut" }, opacity: { duration: 0.4, delay: i * 0.12 } } : { duration: 0.8, delay: 0.2 + i * 0.12 }}>
            <Hojita color={viva ? "#2D9A62" : "#D39A4E"} className="absolute inset-0 h-full w-full drop-shadow-[0_6px_8px_rgba(20,70,48,.28)]" />
            <span className="relative mt-3 text-xl font-black text-white drop-shadow">{n}</span>
          </motion.div>
        )
      })}
    </div>
  )
}

function Escena({ children, seco, estado, alto = "h-44" }: { children?: React.ReactNode; seco?: boolean; estado: "quieto" | "feliz" | "piensa"; alto?: string }) {
  return (
    <div className={cn("relative overflow-hidden", alto)}>
      <PaisajeSuave seco={seco} sol="left-[9%] top-6 h-11 w-11" />
      {children}
      <div className="absolute inset-x-0 -bottom-1 flex justify-center"><MascotaKiri estado={estado} className="h-24 w-24" /></div>
    </div>
  )
}

function Lista({ titulo, filas, tono }: { titulo: string; filas: { i: LucideIcon; t: string }[]; tono: "verde" | "gris" }) {
  const verde = tono === "verde"
  return (
    <div className={cn("rounded-2xl border bg-gradient-to-b p-3.5", verde ? "border-emerald-500/20 from-emerald-50 to-white dark:from-emerald-500/10 dark:to-transparent" : "border-stone-400/25 from-stone-100/80 to-white dark:from-white/[0.05] dark:to-transparent")}>
      <p className={cn("mb-2 flex items-center gap-1.5 text-xs font-black", verde ? "text-emerald-700 dark:text-emerald-300" : "text-stone-600 dark:text-stone-300")}>
        {verde ? <Check className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}{titulo}
      </p>
      <ul className="space-y-2">
        {filas.map((f, k) => (
          <motion.li key={f.t} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.06 * k }} className={cn("flex items-center gap-2.5 text-[12.5px] leading-snug", !verde && "text-muted-foreground")}>
            <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", verde ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-stone-500/10 text-stone-500 dark:text-stone-400")}><f.i className="h-3.5 w-3.5" /></span>
            {f.t}
          </motion.li>
        ))}
      </ul>
    </div>
  )
}

export function AccesoPlan() {
  const router = useRouter()
  const pathname = usePathname()
  const quieto = useReducedMotion()
  const { plan } = usePlan()
  const [novedadesCerrada, setNovedadesCerrada] = useState(false)
  const [avisoCerrado, setAvisoCerrado] = useState(true)
  const [finVisto, setFinVisto] = useState(true)
  const [paso, setPaso] = useState<"planes" | "limitada">("planes")

  const acceso = plan?.acceso
  const dias = plan?.pruebaBasico?.diasRestantes ?? null
  const promo = plan?.precioPrimerMes ?? null
  // Sin precio de primer mes = ya pagó alguna vez: lo que terminó fue su plan
  const teniaPlan = acceso === "limitado" && !promo
  const claveFin = `kiri_fin_prueba_${plan?.pruebaBasico?.hasta ?? ""}${teniaPlan ? "_plan" : ""}`

  // Cuenta regresiva: una vez al día faltando 3, 2 o 1 día
  useEffect(() => {
    if (acceso !== "prueba" || dias === null || dias > 3) return
    setAvisoCerrado(leer("kiri_aviso_prueba") === hoy())
  }, [acceso, dias])

  // Fin de la prueba: una sola vez. Al volver a pagar se olvida, por si algún día el plan termina otra vez
  useEffect(() => {
    if (acceso === "limitado") { setFinVisto(leer(claveFin) === "1"); setPaso("planes") }
    else if (acceso === "pago") try { localStorage.removeItem(`kiri_fin_prueba_${plan?.pruebaBasico?.hasta ?? ""}_plan`) } catch { /* sin almacenamiento */ }
  }, [acceso, claveFin, plan?.pruebaBasico?.hasta])

  // Quien ya paga no necesita la ventana de novedades. Quien aún tiene días de
  // PLUS/PRO ganados (fuente "prueba") la verá cuando terminen y empiece su prueba.
  const fuente = plan?.fuente
  useEffect(() => {
    if (plan?.novedadesPendientes && acceso === "pago" && fuente !== "prueba") api("/plan/novedades-visto", { method: "POST" })
  }, [plan?.novedadesPendientes, acceso, fuente])

  if (!plan) return null
  const libre = LIBRES.some(p => pathname?.startsWith(p))
  const irPlanes = (origen: string) => {
    planApi.evento("oferta_click", origen)
    router.push(`/mi-plan?origen=${origen}#planes`)
  }

  /* ── 1. Terminó la prueba: los planes, o seguir en la versión limitada ── */
  if (acceso === "limitado" && !finVisto && !libre) {
    const cerrar = (origen?: string) => {
      setFinVisto(true)
      guardar(claveFin, "1")
      if (origen) irPlanes(origen)
      else planApi.evento("oferta_vista", "fin_prueba_limitada")
    }
    return (
      <Dialog open onOpenChange={o => { if (!o) cerrar() }}>
        <DialogContent onOpenAutoFocus={e => e.preventDefault()} className="z-[85] gap-0 overflow-x-hidden p-0 sm:max-w-md max-sm:p-0 max-sm:pt-0">
          <AnimatePresence mode="wait" initial={false}>
            {paso === "planes" ? (
              <motion.div key="planes" initial={quieto ? false : { opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.2 }}>
                <Escena seco estado="quieto" alto="h-36">
                  {[[14, 28, -30], [30, 52, 40], [72, 34, 20], [84, 62, -50]].map(([x, y, r], k) => (
                    <motion.span key={k} aria-hidden className="absolute h-6 w-5" style={{ left: `${x}%`, top: `${y}%`, rotate: r }}
                      animate={quieto ? undefined : { y: [0, 9, 0], rotate: [r, r + 16, r] }} transition={{ duration: 3 + k * 0.5, repeat: Infinity, ease: "easeInOut" }}>
                      <Hojita color={["#E09F3E", "#C8752D", "#D98A3A", "#B98544"][k]} className="h-full w-full" />
                    </motion.span>
                  ))}
                </Escena>
                <div className="space-y-4 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
                  <div className="text-center">
                    <DialogTitle className="!px-0 text-xl font-black">{teniaPlan ? tr("Tu plan terminó") : tr("Terminó tu prueba gratis")}</DialogTitle>
                    <DialogDescription className="mt-1 text-sm leading-relaxed">{tr("Elige con cuál plan quieres seguir. Todo lo que registraste sigue aquí.")}</DialogDescription>
                  </div>
                  <div className="space-y-2.5">
                    {PLANES.map((p, i) => {
                      const primer = promo?.[p.tier]
                      return (
                        <motion.button key={p.tier} type="button" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .08 * i, type: "spring", stiffness: 260, damping: 22 }}
                          whileTap={{ scale: 0.98 }} onClick={() => cerrar(`fin_prueba_${p.tier === "FREE" ? "basico" : p.tier.toLowerCase()}`)}
                          className={cn("flex w-full items-center gap-3 rounded-2xl border bg-gradient-to-br p-3 text-left shadow-[0_10px_24px_-18px_rgba(20,70,48,.7)]", p.caja)}>
                          <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md", p.ficha)}><p.icono className="h-5 w-5" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-baseline gap-2">
                              <span className="text-sm font-black">{p.nombre}</span>
                              <span className="ml-auto text-sm font-black tabular-nums">{pesos(primer || p.precio)}</span>
                            </span>
                            <span className="block text-right text-[10px] text-muted-foreground">{primer ? tr("primer mes, luego {0}", [pesos(p.precio)]) : tr("al mes")}</span>
                            <span className="mt-0.5 block text-[11.5px] leading-snug text-muted-foreground">{p.resumen}</span>
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        </motion.button>
                      )
                    })}
                  </div>
                  <Button variant="ghost" className="h-11 w-full rounded-xl text-muted-foreground" onClick={() => setPaso("limitada")}>{tr("Seguir con la versión limitada")}</Button>
                </div>
              </motion.div>
            ) : (
              <motion.div key="limitada" initial={quieto ? false : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.2 }}
                className="space-y-3.5 p-5 pt-8 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
                <button type="button" onClick={() => setPaso("planes")} className="flex items-center gap-1 text-xs font-bold text-muted-foreground"><ArrowLeft className="h-3.5 w-3.5" />{tr("Ver los planes")}</button>
                <div>
                  <DialogTitle className="!px-0 text-xl font-black">{tr("Así queda tu Kiri sin un plan")}</DialogTitle>
                  <DialogDescription className="mt-1 text-sm">{tr("Puedes elegir un plan cuando quieras y todo vuelve como estaba.")}</DialogDescription>
                </div>
                <Lista titulo={tr("Sigue contigo")} filas={SIGUE_CONTIGO} tono="verde" />
                <Lista titulo={tr("Te espera hasta que elijas un plan")} filas={QUEDA_GUARDADO} tono="gris" />
                <div className="flex flex-col gap-1.5 pt-1">
                  <Button className="h-12 rounded-2xl bg-kiri-emerald font-black text-white hover:bg-kiri-emerald/90" onClick={() => cerrar("fin_prueba")}>{tr("Elegir un plan")}</Button>
                  <Button variant="ghost" className="h-11 rounded-2xl" onClick={() => cerrar()}>{tr("Seguir así por ahora")}</Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </DialogContent>
      </Dialog>
    )
  }

  /* ── 2. "Kiri se actualizó" (cuentas de antes del cambio) ───────────── */
  if (plan.novedadesPendientes && acceso === "prueba" && !novedadesCerrada) {
    const cerrar = (planes: boolean) => {
      setNovedadesCerrada(true)
      api("/plan/novedades-visto", { method: "POST" })
      if (planes) irPlanes("novedades")
    }
    const NOVEDADES = [
      { i: TreeDeciduous, t: tr("Tu Árbol Kiri en 3D, con tienda, cofres y capullos que salvan tu racha") },
      { i: CalendarClock, t: tr("Tu plan de cada semana: cuánto puedes gastar hasta tu próximo pago") },
      { i: Bot, t: tr("Kiri Coach te ayuda a registrar, entender y ahorrar") },
      { i: ShieldCheck, t: tr("Al terminar la prueba eliges tu plan; si no, sigues en una versión limitada") },
    ]
    return (
      <Dialog open onOpenChange={o => { if (!o) cerrar(false) }}>
        <DialogContent onOpenAutoFocus={e => e.preventDefault()} className="z-[85] gap-0 overflow-x-hidden p-0 sm:max-w-sm max-sm:p-0 max-sm:pt-0">
          <Escena estado="feliz" alto="h-36" />
          <div className="space-y-4 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
            <div className="text-center">
              <DialogTitle className="!px-0 text-xl font-black">{tr("Kiri se actualizó")}</DialogTitle>
              <DialogDescription className="mt-1 text-sm leading-relaxed">
                {tr("Tienes {0} días gratis de KIRI BÁSICO para conocer todo lo nuevo, sin tarjeta.", [plan.pruebaBasico?.diasRestantes ?? 30])}
              </DialogDescription>
            </div>
            <Lista titulo={tr("Lo nuevo")} filas={NOVEDADES} tono="verde" />
            {promo && (
              <p className="flex items-start gap-2 rounded-2xl border border-kiri-emerald/30 bg-kiri-emerald/5 p-3 text-xs">
                <Gift className="mt-0.5 h-4 w-4 shrink-0 text-kiri-emerald" />
                {tr("Cuando te suscribas, tu primer mes vale {0} en KIRI BÁSICO, {1} en KIRI PLUS o {2} en KIRI PRO.", [pesos(promo.FREE), pesos(promo.PLUS), pesos(promo.PRO)])}
              </p>
            )}
            <div className="flex flex-col gap-1.5">
              <Button className="h-12 rounded-2xl bg-kiri-emerald font-black text-white hover:bg-kiri-emerald/90" onClick={() => cerrar(false)}>{tr("Empezar mi prueba gratis")}</Button>
              <Button variant="ghost" className="h-11 rounded-2xl" onClick={() => cerrar(true)}>{tr("Ver planes")}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    )
  }

  /* ── 3. Faltan 3, 2 o 1 día ─────────────────────────────────────────── */
  if (acceso === "prueba" && dias !== null && dias <= 3 && !avisoCerrado && !libre) {
    const ultimo = dias <= 1
    const cerrar = (planes: boolean) => {
      setAvisoCerrado(true)
      guardar("kiri_aviso_prueba", hoy())
      if (planes) irPlanes(`prueba_${dias}d`)
    }
    return (
      <Dialog open onOpenChange={o => { if (!o) cerrar(false) }}>
        <DialogContent onOpenAutoFocus={e => e.preventDefault()} className="z-[85] gap-0 overflow-x-hidden p-0 sm:max-w-sm max-sm:p-0 max-sm:pt-0">
          <Escena seco={ultimo} estado={ultimo ? "piensa" : "quieto"} alto="h-48"><HojasDeDias dias={Math.max(1, dias)} /></Escena>
          <div className="space-y-4 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
            <div className="text-center">
              <DialogTitle className="!px-0 text-xl font-black">{ultimo ? tr("Hoy es el último día de tu prueba") : tr("Quedan {0} días de tu prueba gratis", [dias])}</DialogTitle>
              <DialogDescription className="mt-1 text-sm leading-relaxed">
                {tr("Con un plan todo sigue igual. Sin plan, Kiri queda en una versión limitada: sin Kiri Coach y sin tu plan de cada semana.")}
              </DialogDescription>
            </div>
            <div>
              {promo && <p className="mb-2 text-center text-xs font-bold text-muted-foreground">{tr("Tu primer mes, con precio de bienvenida")}</p>}
              <div className="grid grid-cols-3 gap-2">
                {PLANES.map((p, i) => (
                  <motion.button key={p.tier} type="button" whileTap={{ scale: 0.95 }} onClick={() => cerrar(true)} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.08 }}
                    className={cn("flex flex-col items-center gap-1 rounded-2xl border bg-gradient-to-b px-1 py-3 shadow-[0_10px_24px_-18px_rgba(20,70,48,.7)]", p.caja)}>
                    <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br text-white shadow", p.ficha)}><p.icono className="h-4 w-4" /></span>
                    <span className="text-[11px] font-black">{p.nombre.replace("KIRI ", "")}</span>
                    <span className="text-sm font-black tabular-nums">{pesos(promo?.[p.tier] || p.precio)}</span>
                    {promo && <span className="text-[10px] tabular-nums text-muted-foreground line-through">{pesos(p.precio)}</span>}
                  </motion.button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Button className="h-12 rounded-2xl bg-kiri-emerald font-black text-white hover:bg-kiri-emerald/90" onClick={() => cerrar(true)}>{tr("Elegir mi plan")}</Button>
              <Button variant="ghost" className="h-11 rounded-2xl" onClick={() => cerrar(false)}>{tr("Más tarde")}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    )
  }

  return null
}
