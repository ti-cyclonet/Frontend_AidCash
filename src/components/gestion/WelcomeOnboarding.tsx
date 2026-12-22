"use client"

/**
 * Bienvenida después del test: cuatro tarjetas, cada una con una mini
 * simulación animada de lo que hace Kiri, y la mascota del Coach contándolo
 * (por ahora la mascota solo sale aquí y en el botón del Coach).
 */
import { useState, useEffect } from "react"
import { motion, AnimatePresence, useReducedMotion } from "framer-motion"
import { ArrowRight, ChevronLeft, X, Wallet, Mic, Check, Coins, Droplet, Sun, CloudRain, Cloud, Zap, Sparkles, UtensilsCrossed, Bus, Coffee } from "lucide-react"
import { cn } from "@/lib/utils"
import { useAppContext } from "@/lib/app-context"
import { tr } from "@/lib/i18n"
import { userApi } from "@/lib/api-client"
import { MascotaKiri, type EstadoMascota } from "@/components/coach/VozYEscaner"
import { FONDO_MASCOTA } from "@/components/coach/CoachVivo"

interface WelcomeOnboardingProps {
  onComplete: () => void
}

type Tarjeta = { titulo: string; dice: string; texto: string; estado: EstadoMascota; fondo: string }

const TARJETAS: Tarjeta[] = [
  {
    titulo: tr("Tu plata de verdad"),
    dice: tr("¡Hola! Soy Kiri. Esta es tu plata de hoy."),
    texto: tr("Tu Sueldo Real baja con cada gasto y sube con cada ingreso. Si no cuadra con tu banco, se te escapó un gasto."),
    estado: "feliz",
    fondo: "from-emerald-500/20 via-emerald-400/5 to-transparent",
  },
  {
    titulo: tr("Cuánto puedes gastar"),
    dice: tr("Yo te digo cuánto puedes gastar cada semana."),
    texto: tr("Aparto tus pagos y tu ahorro, y el resto lo divido por semanas. Si cumples la semana, ganas monedas."),
    estado: "piensa",
    fondo: "from-sky-500/20 via-sky-400/5 to-transparent",
  },
  {
    titulo: tr("Anota hablando"),
    dice: tr("Dime lo que gastaste y yo lo anoto."),
    texto: tr("Toca el + o mi botón, y dicta o tómale foto al recibo. Gastos, ingresos, deudas y ahorros."),
    estado: "escucha",
    fondo: "from-violet-500/20 via-violet-400/5 to-transparent",
  },
  {
    titulo: tr("Tu árbol te cuenta todo"),
    dice: tr("Cuídame y verás crecer tu árbol."),
    texto: tr("Ahorrar lo riega, cobrar le da sol. Si un pago se acerca se nubla, y si se vence llega la tormenta."),
    estado: "feliz",
    fondo: "from-amber-400/20 via-amber-300/5 to-transparent",
  },
]

export function WelcomeOnboarding({ onComplete }: WelcomeOnboardingProps) {
  const [i, setI] = useState(0)
  const [dir, setDir] = useState(1)
  const { formatAmount } = useAppContext()
  const t = TARJETAS[i]
  const ultima = i === TARJETAS.length - 1

  // Su Sueldo Real de verdad (lo que dijo en el test); sin saldo, un ejemplo
  const [saldoReal, setSaldoReal] = useState<number | null>(null)
  useEffect(() => { userApi.getWallet().then(({ data }) => setSaldoReal(data?.wallet.cashBalance ?? 0)) }, [])

  const ir = (n: number) => { setDir(n > i ? 1 : -1); setI(Math.max(0, Math.min(TARJETAS.length - 1, n))) }
  const siguiente = () => ultima ? onComplete() : ir(i + 1)

  // Teclado: Escape = saltar; flechas para pasar
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onComplete()
      else if (e.key === "ArrowRight") setI(s => Math.min(s + 1, TARJETAS.length - 1))
      else if (e.key === "ArrowLeft") setI(s => Math.max(s - 1, 0))
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onComplete])

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-modal="true"
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4">
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", damping: 26, stiffness: 300 }}
        className="relative w-full max-w-md overflow-hidden rounded-[28px] bg-card shadow-2xl">
        <button onClick={onComplete} aria-label={tr("Saltar")}
          className="absolute right-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/10 text-foreground/70 hover:bg-black/20 dark:bg-white/10">
          <X className="h-4 w-4" />
        </button>

        <AnimatePresence mode="wait" custom={dir}>
          <motion.div key={i} custom={dir}
            initial={{ opacity: 0, x: 40 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 * dir }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.2}
            onDragEnd={(_, info) => { if (info.offset.x < -60) siguiente(); else if (info.offset.x > 60 && i > 0) ir(i - 1) }}>
            {/* La simulación */}
            <div className={cn("relative h-52 overflow-hidden bg-gradient-to-b", t.fondo)}>
              {i === 0 && <SimSaldo saldo={saldoReal && saldoReal > 0 ? saldoReal : 1250000} ejemplo={!saldoReal} formatAmount={formatAmount} />}
              {i === 1 && <SimSemana formatAmount={formatAmount} />}
              {i === 2 && <SimDictado formatAmount={formatAmount} />}
              {i === 3 && <SimArbol />}
            </div>

            {/* La mascota lo cuenta */}
            <div className="px-5 pt-4 pb-2">
              <div className="flex items-end gap-2.5">
                <span className="relative flex h-14 w-14 shrink-0 items-end justify-center overflow-hidden rounded-full shadow-md" style={{ background: FONDO_MASCOTA }}>
                  <MascotaKiri estado={t.estado} className="h-[118%] w-[118%] -mb-[14%] drop-shadow-none" />
                </span>
                <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.15, type: "spring", stiffness: 400, damping: 22 }}
                  style={{ originX: 0, originY: 1 }}
                  className="relative mb-2 rounded-2xl rounded-bl-md bg-kiri-emerald/10 px-3 py-2 text-[13px] font-semibold leading-snug text-foreground">
                  {t.dice}
                </motion.div>
              </div>
              <h2 className="mt-3 text-xl font-black leading-tight">{t.titulo}</h2>
              <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{t.texto}</p>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Pie: puntos y botones */}
        <div className="flex items-center justify-between gap-3 px-5 pb-5 pt-3">
          {i === 0 ? (
            <button onClick={onComplete} className="text-xs font-semibold text-muted-foreground hover:text-foreground">{tr("Saltar")}</button>
          ) : (
            <button onClick={() => ir(i - 1)} className="flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground">
              <ChevronLeft className="h-3.5 w-3.5" />{tr("Atrás")}
            </button>
          )}
          <div className="flex items-center gap-1.5">
            {TARJETAS.map((_, n) => (
              <button key={n} onClick={() => ir(n)} aria-label={tr("Tarjeta {0}", [n + 1])}
                className={cn("h-2 rounded-full transition-all duration-300", n === i ? "w-6 bg-kiri-emerald" : "w-2 bg-muted-foreground/25")} />
            ))}
          </div>
          <button onClick={siguiente}
            className="flex items-center gap-1.5 rounded-xl bg-kiri-emerald px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-kiri-emerald/30 hover:bg-kiri-emerald/90">
            {ultima ? <>{tr("¡Empezar!")}<Sparkles className="h-3.5 w-3.5" /></> : <>{tr("Siguiente")}<ArrowRight className="h-3.5 w-3.5" /></>}
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}

// ─── Mini simulaciones ────────────────────────────────────────────────────────

/** Repite un ciclo de `n` pasos cada `ms` milisegundos (quieto si se piden menos animaciones). */
function useCiclo(n: number, ms: number) {
  const reducir = useReducedMotion()
  const [k, setK] = useState(0)
  useEffect(() => {
    if (reducir) return
    const id = setInterval(() => setK(x => (x + 1) % n), ms)
    return () => clearInterval(id)
  }, [n, ms, reducir])
  return k
}

/** 1 · El saldo baja con un almuerzo y sube con el sueldo. */
function SimSaldo({ saldo, ejemplo, formatAmount }: { saldo: number; ejemplo: boolean; formatAmount: (n: number) => string }) {
  const k = useCiclo(4, 1600)
  const movs = [
    null,
    { t: tr("Almuerzo"), v: -18000, icono: UtensilsCrossed },
    { t: tr("Bus"), v: -3200, icono: Bus },
    { t: tr("Te pagaron"), v: 1500000, icono: Coins },
  ]
  const valor = saldo + movs.slice(1, k + 1).reduce((s, m) => s + (m?.v ?? 0), 0)
  const m = movs[k]
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6">
      <div className="w-full max-w-[260px] rounded-3xl bg-card p-4 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-kiri-emerald/15 text-kiri-emerald"><Wallet className="h-4 w-4" /></span>
          <span className="text-[11px] font-bold text-muted-foreground">{ejemplo ? tr("Sueldo Real (ejemplo)") : tr("Tu Sueldo Real")}</span>
        </div>
        <motion.p key={valor} initial={{ scale: 1.08 }} animate={{ scale: 1 }}
          className={cn("mt-2 text-2xl font-black tabular-nums", m && m.v > 0 ? "text-kiri-emerald" : "")}>
          {formatAmount(valor)}
        </motion.p>
      </div>
      <div className="h-9">
        <AnimatePresence mode="wait">
          {m && (
            <motion.span key={k} initial={{ y: 14, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -14, opacity: 0 }}
              className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold shadow-sm",
                m.v > 0 ? "bg-kiri-emerald text-white" : "bg-card text-foreground")}>
              <m.icono className="h-3.5 w-3.5" />{m.t}<span className="tabular-nums">{m.v > 0 ? "+" : "−"}{formatAmount(Math.abs(m.v))}</span>
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

/** 2 · La barra de la semana se llena con gastos y al final sale una moneda. */
function SimSemana({ formatAmount }: { formatAmount: (n: number) => string }) {
  const k = useCiclo(5, 1300)
  const meta = 350000
  const gastos = [0, 42000, 95000, 160000, 160000]
  const lleva = gastos[k]
  const logro = k === 4
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6">
      <div className="w-full max-w-[270px] rounded-3xl bg-card p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-black">{tr("Semana {0}", [2])}</span>
          <span className="text-[11px] font-bold text-muted-foreground">{formatAmount(meta)}</span>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
          <motion.div className="h-full rounded-full bg-sky-500" animate={{ width: `${(lleva / meta) * 100}%` }} transition={{ type: "spring", stiffness: 120, damping: 18 }} />
        </div>
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-sky-500/10 px-3 py-2">
          <span className="text-[11px] font-semibold text-muted-foreground">{tr("Hoy puedes gastar")}</span>
          <motion.span key={lleva} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="text-sm font-black text-sky-600 dark:text-sky-400 tabular-nums">
            {formatAmount(Math.round((meta - lleva) / 4 / 1000) * 1000)}
          </motion.span>
        </div>
      </div>
      <div className="relative h-9">
        <AnimatePresence>
          {logro ? (
            <motion.span key="logro" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }}
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1.5 text-xs font-black text-amber-950 shadow-md">
              <Coins className="h-3.5 w-3.5" />{tr("¡Semana cumplida! +30 monedas")}
            </motion.span>
          ) : k > 0 && (
            <motion.span key={k} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}
              className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-xs font-bold shadow-sm">
              <Coffee className="h-3.5 w-3.5 text-amber-600" />{tr("Gastaste {0}", [formatAmount(gastos[k] - gastos[k - 1])])}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

/** 3 · El micrófono escucha, aparece la frase y queda anotado el gasto. */
function SimDictado({ formatAmount }: { formatAmount: (n: number) => string }) {
  const k = useCiclo(4, 1500)
  const frase = tr("Gasté 20 mil en el almuerzo")
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6">
      <div className="relative flex h-14 w-14 items-center justify-center">
        {k === 0 && [0, 1].map(n => (
          <motion.span key={n} className="absolute inset-0 rounded-full bg-violet-500/30" initial={{ scale: 1, opacity: 0.6 }}
            animate={{ scale: 1.8, opacity: 0 }} transition={{ duration: 1.2, delay: n * 0.4, repeat: Infinity }} />
        ))}
        <span className={cn("relative flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg transition-colors", k === 0 ? "bg-violet-500" : "bg-violet-400")}>
          <Mic className="h-6 w-6" />
        </span>
      </div>
      <div className="h-8">
        {k >= 1 && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-2xl bg-card px-3 py-1.5 text-xs font-semibold shadow-sm">
            “{frase.slice(0, k === 1 ? Math.ceil(frase.length / 2) : frase.length)}{k === 1 ? "…" : ""}”
          </motion.p>
        )}
      </div>
      <div className="h-12">
        <AnimatePresence>
          {k === 3 && (
            <motion.div initial={{ y: 12, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              className="flex items-center gap-2.5 rounded-2xl bg-card px-3 py-2 shadow-md">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-500/15 text-orange-500"><UtensilsCrossed className="h-4 w-4" /></span>
              <span className="text-xs">
                <span className="block font-bold">{tr("Almuerzo")}</span>
                <span className="block text-muted-foreground">{tr("Comida")} · {formatAmount(20000)}</span>
              </span>
              <span className="ml-1 flex h-5 w-5 items-center justify-center rounded-full bg-kiri-emerald text-white"><Check className="h-3 w-3" /></span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

/** 4 · El árbol pasa por riego, sol, nubes y tormenta. */
function SimArbol() {
  const k = useCiclo(4, 1900)
  const escenas = [
    { t: tr("Ahorras"), icono: Droplet, cielo: "from-sky-200 to-emerald-100 dark:from-sky-900/50 dark:to-emerald-900/30" },
    { t: tr("Te pagan"), icono: Sun, cielo: "from-amber-100 to-emerald-100 dark:from-amber-900/30 dark:to-emerald-900/30" },
    { t: tr("Un pago se acerca"), icono: Cloud, cielo: "from-slate-300 to-emerald-100 dark:from-slate-700/60 dark:to-emerald-900/30" },
    { t: tr("Un pago se venció"), icono: CloudRain, cielo: "from-slate-500 to-slate-300 dark:from-slate-900 dark:to-slate-700/60" },
  ]
  const e = escenas[k]
  return (
    <div className={cn("relative h-full bg-gradient-to-b transition-colors duration-700", e.cielo)}>
      {/* Sol */}
      <motion.span className="absolute right-8 top-5 h-10 w-10 rounded-full bg-amber-300 shadow-[0_0_30px_rgba(252,211,77,0.8)]"
        animate={{ opacity: k === 1 ? 1 : k === 0 ? 0.5 : 0, scale: k === 1 ? 1.15 : 1 }} transition={{ duration: 0.6 }} />
      {/* Nubes: blancas, grises u oscuras */}
      {[{ l: "12%", t: 18, w: 64 }, { l: "46%", t: 8, w: 80 }, { l: "70%", t: 30, w: 56 }].map((n, idx) => (
        <motion.span key={idx} className="absolute h-6 rounded-full"
          style={{ left: n.l, top: n.t, width: n.w }}
          animate={{ opacity: k >= 2 ? 1 : 0.35, backgroundColor: k === 3 ? "#475569" : k === 2 ? "#cbd5e1" : "#ffffff", x: [0, 6, 0] }}
          transition={{ duration: 0.7, x: { duration: 5, repeat: Infinity, ease: "easeInOut" } }} />
      ))}
      {/* Rayo en la tormenta */}
      {k === 3 && (
        <motion.span className="absolute left-[52%] top-12 text-amber-300" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0, 1, 0] }} transition={{ duration: 1.2, repeat: Infinity }}>
          <Zap className="h-6 w-6 fill-current" />
        </motion.span>
      )}
      {/* Lluvia: del riego (azul) o de la tormenta (gris) */}
      {(k === 0 || k === 3) && Array.from({ length: 7 }).map((_, n) => (
        <motion.span key={`${k}-${n}`} className={cn("absolute h-3 w-0.5 rounded-full", k === 0 ? "bg-sky-500" : "bg-slate-200")}
          style={{ left: `${36 + n * 4.5}%`, top: 44 }}
          initial={{ y: 0, opacity: 0 }} animate={{ y: 90, opacity: [0, 1, 0] }} transition={{ duration: 0.8, delay: n * 0.1, repeat: Infinity }} />
      ))}
      <span className="absolute inset-x-0 bottom-0 h-10 rounded-t-[50%] bg-emerald-400/50 dark:bg-emerald-800/60" />
      <motion.img src="/garden/arbol_mediano.png" alt="" draggable={false}
        className="absolute bottom-3 left-1/2 h-32 w-32 -ml-16 object-contain drop-shadow-lg"
        animate={{ rotate: k === 3 ? [-2, 2, -2] : 0, filter: k === 3 ? "saturate(0.6)" : "saturate(1)" }}
        transition={{ rotate: { duration: 0.6, repeat: k === 3 ? Infinity : 0 } }} />
      <AnimatePresence mode="wait">
        <motion.span key={k} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }}
          className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-card/90 px-2.5 py-1 text-[11px] font-bold shadow-sm backdrop-blur-sm">
          <e.icono className="h-3.5 w-3.5 text-kiri-emerald" />{e.t}
        </motion.span>
      </AnimatePresence>
    </div>
  )
}
