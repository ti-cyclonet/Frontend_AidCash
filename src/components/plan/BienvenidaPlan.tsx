"use client"

/**
 * Bienvenida al activar un plan, una por plan:
 *  - BÁSICO: la mañana en el jardín, con la matica de Kiri contenta.
 *  - PLUS: una aurora sobre el jardín y el cofre raro que llega cada mes.
 *  - PRO: noche dorada y Don Gnomo, que ya vive en la isla.
 * Muestra el regalo que de verdad se abonó (GET /plan/welcome → regalo) y lo
 * que estrena; cada fila lleva a donde se usa.
 */
import { useMemo } from "react"
import { useRouter } from "next/navigation"
import { motion, useReducedMotion } from "framer-motion"
import {
  ArrowRight, Bot, CalendarCheck, CalendarRange, ChevronRight, Crown, Gift, History, Landmark, PackageOpen,
  ScanLine, Sparkles, Sprout, Tags, TrendingUp, TreeDeciduous, Users, type LucideIcon,
} from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { MascotaKiri } from "@/components/coach/VozYEscaner"
import { MonedaKiri } from "@/components/iconos/MonedaKiri"
import { nombreArticulo, VistaAccesorio } from "@/components/jardin/tienda/TiendaSheet"
import { VistaCofre } from "@/components/jardin/VistaCofre"
import { Hojita, PaisajeSuave } from "@/components/presupuesto/jardinPresupuesto"
import { useAppContext } from "@/lib/app-context"
import type { BienvenidaPlan as Datos, PlanTier } from "@/lib/plan-context"
import { localeFecha, tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const fechaLarga = (f: string) => new Date(`${f}T12:00:00`).toLocaleDateString(localeFecha(), { day: "numeric", month: "long" })

type Destino = string | { coach: string }
interface Fila { i: LucideIcon; t: string; d: string; ir: Destino }

const PLAN: Record<PlanTier, {
  nombre: string; icono: LucideIcon; frase: string; filas: Fila[]; cta: string; ctaIr: Destino
  /** Colores: fondo de la hoja, sello, ficha de cada fila, botón */
  hoja: string; sello: string; ficha: string; fila: string; boton: string; suave: string; regalo: string; pie: string
}> = {
  FREE: {
    nombre: "KIRI BÁSICO", icono: Sprout,
    frase: tr("Tu plata en orden, semana a semana."),
    filas: [
      { i: CalendarRange, t: tr("Tu plan de cada semana"), d: tr("Cuánto puedes gastar hasta tu próximo cobro"), ir: "/gestion?tab=billetera" },
      { i: Bot, t: tr("Kiri Coach contigo"), d: tr("30 mensajes, 20 dictados y 10 escaneos al mes"), ir: { coach: tr("¿Cómo voy este mes con mi plata?") } },
      { i: Tags, t: tr("5 categorías y 3 bolsillos"), d: tr("Ponle un tope a cada gasto y aparta para tus metas"), ir: "/gestion?tab=presupuesto" },
      { i: History, t: tr("3 meses de historial"), d: tr("Compara en qué se te va la plata"), ir: "/balance" },
    ],
    cta: tr("Ver mi semana"), ctaIr: "/gestion?tab=billetera",
    hoja: "bg-gradient-to-b from-[#F1FAF0] to-white dark:from-[#14281d] dark:to-[#0f1f17]",
    sello: "from-emerald-400 to-emerald-600 text-white", ficha: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    fila: "border-emerald-600/10 bg-white/85 dark:border-white/5 dark:bg-white/[0.05]", suave: "text-stone-600 dark:text-stone-300",
    boton: "bg-kiri-emerald text-white", regalo: "border-emerald-500/25 bg-emerald-500/10",
    pie: "from-white via-white dark:from-[#0f1f17] dark:via-[#0f1f17]",
  },
  PLUS: {
    nombre: "KIRI PLUS", icono: Sparkles,
    frase: tr("Ahora también ves lo que viene."),
    filas: [
      { i: TrendingUp, t: tr("Tus proyecciones a 24 meses"), d: tr("El día en que quedas libre de deudas"), ir: { coach: tr("¿Cuándo quedo libre de deudas y cuánto tendré ahorrado en un año?") } },
      { i: PackageOpen, t: tr("Un cofre raro cada mes"), d: tr("Llega solo a tu isla, y 1 capullo por semana cuida tu racha"), ir: "/jardin" },
      { i: Bot, t: tr("150 mensajes con Kiri Coach"), d: tr("Y cada semana te escribe cómo te fue"), ir: { coach: tr("¿Cómo me fue la semana pasada?") } },
      { i: Users, t: tr("Préstamos y ahorros con tus amigos"), d: tr("Cada quien ve lo que debe y lo que ha puesto"), ir: "/social" },
      { i: History, t: tr("2 años de historial y PDF"), d: tr("Tus meses completos, listos para guardar"), ir: "/balance" },
    ],
    cta: tr("Ver mi futuro"), ctaIr: { coach: tr("¿Cuándo quedo libre de deudas y cuánto tendré ahorrado en un año?") },
    hoja: "bg-gradient-to-b from-[#EEF3FF] to-white dark:from-[#141c3a] dark:to-[#0d1226]",
    sello: "from-sky-400 to-indigo-500 text-white", ficha: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
    fila: "border-indigo-600/10 bg-white/85 dark:border-white/5 dark:bg-white/[0.05]", suave: "text-slate-600 dark:text-slate-300",
    boton: "bg-gradient-to-r from-[#2C6FB5] to-[#4F46C8] text-white", regalo: "border-indigo-500/25 bg-indigo-500/10",
    pie: "from-white via-white dark:from-[#0d1226] dark:via-[#0d1226]",
  },
  PRO: {
    nombre: "KIRI PRO", icono: Crown,
    frase: tr("Kiri anota por ti. Tú solo decides."),
    filas: [
      { i: Landmark, t: tr("Los movimientos de tu banco"), d: tr("Tus compras y pagos llegan solos con las alertas por correo"), ir: "/movimientos" },
      { i: ScanLine, t: tr("Escáner por productos"), d: tr("Una foto del recibo y cada cosa va a su categoría"), ir: "/gestion?tab=gastos" },
      { i: Bot, t: tr("500 mensajes con Kiri Coach"), d: tr("Más 300 dictados y 100 escaneos al mes"), ir: { coach: tr("¿Qué puedo mejorar de mis gastos este mes?") } },
      { i: PackageOpen, t: tr("Un cofre legendario cada mes"), d: tr("Y 2 capullos por semana que cuidan tu racha"), ir: "/jardin" },
      { i: Tags, t: tr("Categorías y bolsillos sin límite"), d: tr("Y todo tu historial, desde el primer día"), ir: "/gestion?tab=presupuesto" },
    ],
    cta: tr("Conectar mi banco"), ctaIr: "/movimientos",
    hoja: "bg-gradient-to-b from-[#1d1a2b] to-[#12101c] text-white",
    sello: "from-amber-200 to-amber-500 text-amber-950", ficha: "bg-amber-300/15 text-amber-300",
    fila: "border-amber-200/10 bg-white/[0.06]", suave: "text-white/70",
    boton: "bg-gradient-to-r from-amber-300 to-amber-500 text-amber-950", regalo: "border-amber-300/25 bg-amber-300/10",
    pie: "from-[#12101c] via-[#12101c]",
  },
}

// ─── Escenas ──────────────────────────────────────────────────────────────────

function EscenaBasico({ quieto }: { quieto: boolean }) {
  const hojas = [[10, 0, 26], [24, 1.1, 18], [40, 2.2, 22], [63, 0.6, 18], [78, 1.7, 24], [90, 2.8, 18]]
  return (
    <>
      <PaisajeSuave sol="left-[10%] top-8 h-14 w-14" />
      {!quieto && hojas.map(([x, delay, s], k) => (
        <motion.span key={k} className="absolute bottom-6" style={{ left: `${x}%`, width: s * 0.8, height: s }}
          initial={{ y: 0, opacity: 0, rotate: 0 }} animate={{ y: -190, opacity: [0, 1, 1, 0], rotate: k % 2 ? 200 : -200 }} transition={{ duration: 4.2, delay, repeat: Infinity, ease: "easeOut" }}>
          <Hojita color={["#52B788", "#74C69D", "#40916C"][k % 3]} className="h-full w-full" />
        </motion.span>
      ))}
      <motion.div className="absolute inset-x-0 -bottom-1 flex justify-center" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 200, damping: 13 }}>
        <MascotaKiri estado="feliz" className="h-40 w-40" />
      </motion.div>
    </>
  )
}

function Estrellas({ n, color, quieto }: { n: number; color: string; quieto: boolean }) {
  const puntos = useMemo(() => Array.from({ length: n }, (_, i) => ({ x: (i * 61.803) % 100, y: ((i * i * 7.13 + i * 17) % 60) + 2, s: 1.5 + (i % 3), d: 1.8 + (i % 4) * 0.6 })), [n])
  return <>{puntos.map((p, i) => (
    <motion.span key={i} className="absolute rounded-full" style={{ left: `${p.x}%`, top: `${p.y}%`, width: p.s, height: p.s, background: color }}
      animate={quieto ? { opacity: 0.7 } : { opacity: [0.2, 1, 0.2] }} transition={{ duration: p.d, delay: (i % 5) * 0.3, repeat: Infinity }} />
  ))}</>
}

function EscenaPlus({ quieto }: { quieto: boolean }) {
  return (
    <>
      <div className="absolute inset-0 bg-gradient-to-b from-[#101a44] via-[#1c3f74] to-[#2f7d86]" />
      <Estrellas n={26} color="#dfeaff" quieto={quieto} />
      <svg viewBox="0 0 400 220" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <linearGradient id="bp-a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6CF5C2" stopOpacity="0" /><stop offset=".6" stopColor="#6CF5C2" stopOpacity=".65" /><stop offset="1" stopColor="#6CF5C2" stopOpacity="0" /></linearGradient>
          <linearGradient id="bp-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8E8BFF" stopOpacity="0" /><stop offset=".6" stopColor="#8E8BFF" stopOpacity=".6" /><stop offset="1" stopColor="#8E8BFF" stopOpacity="0" /></linearGradient>
        </defs>
        <motion.path fill="url(#bp-b)" d="M-20 40Q70 0 150 46T310 30T430 52V140Q330 100 240 132T80 116T-20 140Z" animate={quieto ? undefined : { x: [-14, 14, -14], opacity: [0.7, 1, 0.7] }} transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }} />
        <motion.path fill="url(#bp-a)" d="M-20 70Q90 30 180 76T350 62T430 80V170Q320 128 220 160T60 146T-20 168Z" animate={quieto ? undefined : { x: [12, -16, 12], opacity: [1, 0.65, 1] }} transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }} />
        <path d="M0 192Q90 160 200 184T400 176V220H0Z" fill="#12403f" />
      </svg>
      <motion.div className="absolute inset-x-0 bottom-0 flex justify-center" initial={{ y: -90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 170, damping: 13, delay: 0.15 }}>
        <VistaCofre tipo="raro" abierto grande className="h-40 w-40" />
      </motion.div>
    </>
  )
}

function EscenaPro({ quieto }: { quieto: boolean }) {
  return (
    <>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_70%,#7a5a1c_0%,#33284a_45%,#1a1630_100%)]" />
      <motion.div aria-hidden className="absolute left-1/2 top-[62%] h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 opacity-40"
        style={{ background: "repeating-conic-gradient(from 0deg, rgba(255,214,120,.55) 0deg 7deg, transparent 7deg 24deg)", maskImage: "radial-gradient(circle, #000 8%, transparent 62%)", WebkitMaskImage: "radial-gradient(circle, #000 8%, transparent 62%)" }}
        animate={quieto ? undefined : { rotate: 360 }} transition={{ duration: 60, repeat: Infinity, ease: "linear" }} />
      <Estrellas n={22} color="#ffe9b0" quieto={quieto} />
      <svg viewBox="0 0 400 60" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-12 w-full" aria-hidden><path d="M0 26Q100 2 200 18T400 14V60H0Z" fill="#1d1a2b" /></svg>
      <motion.div className="absolute inset-x-0 bottom-1 flex justify-center" initial={{ y: 60, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 190, damping: 14, delay: 0.1 }}>
        <VistaAccesorio tipo="aspectoGnomo" clave="clasico" grande className="h-48 w-48 overflow-visible bg-none" />
      </motion.div>
    </>
  )
}

// ─── Ventana ──────────────────────────────────────────────────────────────────

export function BienvenidaPlan({ tier, regalo, cobro, onClose }: { tier: PlanTier; regalo: Datos["regalo"]; cobro: Datos["cobro"]; onClose: () => void }) {
  const router = useRouter()
  const quieto = !!useReducedMotion()
  const { formatAmount } = useAppContext()
  const p = PLAN[tier]
  const pro = tier === "PRO"
  const Sello = p.icono
  const ir = (d: Destino) => {
    onClose()
    if (typeof d === "string") router.push(d)
    else window.setTimeout(() => window.dispatchEvent(new CustomEvent("kiri:coach-ask", { detail: { mensaje: d.coach } })), 250)
  }

  return (
    <Dialog open onOpenChange={o => { if (!o) onClose() }}>
      <DialogContent onOpenAutoFocus={e => e.preventDefault()} className={cn("z-[95] gap-0 overflow-x-hidden border-0 p-0 sm:max-w-md max-sm:p-0 max-sm:pt-0", p.hoja)} overlayClassName="z-[94]">
        <div className="relative h-56 overflow-hidden">
          {tier === "PRO" ? <EscenaPro quieto={quieto} /> : tier === "PLUS" ? <EscenaPlus quieto={quieto} /> : <EscenaBasico quieto={quieto} />}
        </div>
        <div className="space-y-4 px-5">
          <div className="relative -mt-5 text-center">
            <motion.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 280, damping: 14, delay: 0.35 }}
              className={cn("mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br shadow-lg", p.sello)}><Sello className="h-5 w-5" /></motion.span>
            <DialogTitle className="mt-2.5 !px-0 text-2xl font-black leading-tight">{tr("Ya tienes {0}", [p.nombre])}</DialogTitle>
            <DialogDescription className={cn("mt-1 text-sm", p.suave)}>{p.frase}</DialogDescription>
          </div>

          {regalo && (
            <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.45 }} className={cn("rounded-2xl border p-3", p.regalo)}>
              <p className="flex items-center gap-1.5 text-[11px] font-black"><Gift className="h-3.5 w-3.5" />{tr("Tu regalo de bienvenida")}</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
                <span className="flex items-center gap-2 text-sm font-black"><MonedaKiri className="h-7 w-7" />{tr("{0} monedas", [regalo.monedas])}</span>
                {regalo.especie && <span className="flex items-center gap-2 text-sm font-black"><span className={cn("flex h-7 w-7 items-center justify-center rounded-lg", p.ficha)}><TreeDeciduous className="h-4 w-4" /></span>{tr("Árbol {0}", [nombreArticulo("especie", regalo.especie)])}</span>}
                {regalo.gnomo && <span className="flex items-center gap-2 text-sm font-black"><span className={cn("flex h-7 w-7 items-center justify-center rounded-lg", p.ficha)}><Sparkles className="h-4 w-4" /></span>{tr("Don Gnomo, en tu isla")}</span>}
              </div>
            </motion.div>
          )}

          {/* Cuándo y cuánto paga: ya quedó en sus gastos fijos */}
          {cobro && (
            <button type="button" onClick={() => ir("/obligaciones?ver=plan")} className={cn("flex w-full items-center gap-3 rounded-2xl border border-dashed p-3 text-left", pro ? "border-white/20" : "border-stone-400/50")}>
              <CalendarCheck className={cn("h-5 w-5 shrink-0", pro ? "text-amber-300" : "text-kiri-emerald")} />
              <span className="min-w-0 flex-1 text-[12px] leading-snug">
                <span className="block font-black">{tr("Pagas {0} el {1}", [formatAmount(cobro.monto), fechaLarga(cobro.fecha)])}</span>
                <span className={cn("block", p.suave)}>{cobro.parcial ? tr("Es por lo que queda de este mes. Después, {0} al mes. Ya quedó en tus Obligaciones.", [formatAmount(cobro.despues)]) : cobro.despues !== cobro.monto && !cobro.anual ? tr("Después, {0} al mes. Ya quedó en tus Obligaciones.", [formatAmount(cobro.despues)]) : tr("Ya quedó en tus Obligaciones.")}</span>
              </span>
              <ChevronRight className={cn("h-4 w-4 shrink-0", p.suave)} />
            </button>
          )}

          <div className="space-y-2">
            {p.filas.map((f, k) => (
              <motion.button key={f.t} type="button" onClick={() => ir(f.ir)} whileTap={{ scale: 0.98 }}
                initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 + k * 0.07, type: "spring", stiffness: 260, damping: 24 }}
                className={cn("flex w-full items-center gap-3 rounded-2xl border p-3 text-left shadow-[0_10px_24px_-20px_rgba(20,40,60,.8)]", p.fila)}>
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", p.ficha)}><f.i className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-black leading-tight">{f.t}</span>
                  <span className={cn("mt-0.5 block text-[11.5px] leading-snug", p.suave)}>{f.d}</span>
                </span>
                <ChevronRight className={cn("h-4 w-4 shrink-0", p.suave)} />
              </motion.button>
            ))}
          </div>

          {/* Siempre a la vista, aunque la lista siga hacia abajo */}
          <div className={cn("sticky bottom-0 z-10 -mx-5 flex flex-col bg-gradient-to-t via-75% to-transparent px-5 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] pt-6", p.pie)}>
            <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={() => ir(p.ctaIr)} className={cn("flex h-12 items-center justify-center gap-2 rounded-2xl text-sm font-black shadow-lg", p.boton)}>
              {p.cta}<ArrowRight className="h-4 w-4" />
            </motion.button>
            <button type="button" onClick={onClose} className={cn("h-10 text-sm font-bold", p.suave)}>{tr("Ahora no")}</button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
