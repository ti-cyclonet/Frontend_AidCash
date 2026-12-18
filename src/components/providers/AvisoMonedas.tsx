"use client"

/**
 * Aviso grande cuando se ganan monedas (semana del plan lograda, ahorro, pagar
 * todo el periodo, saldar una deuda, un amigo, el regalo del plan): una moneda
 * que salta con otras volando, el número que sube y el porqué. Se quita solo
 * o al tocar la pantalla.
 *
 * El servidor guarda cada moneda en su libro (CoinLedger); aquí se recuerda
 * hasta cuándo ya se mostró y se pregunta por lo nuevo al volver a la app,
 * tras un movimiento y cada minuto y medio.
 */
import { useCallback, useEffect, useRef, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { gamificationApi, type MonedaGanada } from "@/lib/api-client"
import { GARDEN_EVENT_MONEDAS, GARDEN_EVENT_RAIN } from "@/lib/garden-events"
import { MonedaKiri } from "@/components/iconos/MonedaKiri"
import { vibrar } from "@/lib/nativo"
import { tr } from "@/lib/i18n"

const clave = () => `kiri_monedas_avisadas_${localStorage.getItem("kiri_user_id") ?? "anon"}`
const DURACION = 3400

function porque(m: MonedaGanada): string {
  switch (m.motivo) {
    case "semana": return tr("Lograste la semana de tu plan")
    case "ahorro": return tr("Por tu ahorro")
    case "obligaciones": return tr("Te pusiste al día con tus obligaciones")
    case "deuda": return tr("Saldaste una deuda")
    case "amigo": return tr("Tu amigo ya usa Kiri")
    case "plan": return tr("Regalo de bienvenida de tu plan")
    default: return m.detalle ?? tr("Monedas para tu jardín")
  }
}

export function AvisoMonedas() {
  const reducir = useReducedMotion()
  const [lote, setLote] = useState<MonedaGanada[] | null>(null)
  const [cuenta, setCuenta] = useState(0)
  const ocupado = useRef(false)
  const timer = useRef<number | null>(null)

  const cerrar = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current)
    setLote(null)
  }, [])

  const revisar = useCallback(async () => {
    if (ocupado.current || document.hidden || !localStorage.getItem("kiri_access_token")) return
    ocupado.current = true
    try {
      const desde = localStorage.getItem(clave())
      // Primera vez en este dispositivo: se empieza desde ahora (sin avisar lo viejo)
      if (!desde) { localStorage.setItem(clave(), new Date().toISOString()); return }
      const { data } = await gamificationApi.monedasGanadas(desde)
      if (!data) return
      localStorage.setItem(clave(), data.ahora)
      if (!data.ganadas.length) return
      setLote(data.ganadas)
      vibrar("logro")
      if (timer.current) window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setLote(null), DURACION + data.ganadas.length * 400)
    } finally { ocupado.current = false }
  }, [])

  useEffect(() => {
    const t0 = window.setTimeout(revisar, 1500)
    // el servidor abona después de guardar el movimiento: se espera un momento
    const tras = () => { window.setTimeout(revisar, 1200) }
    const alVolver = () => { if (!document.hidden) revisar() }
    const cada = window.setInterval(revisar, 90_000)
    window.addEventListener(GARDEN_EVENT_RAIN, tras)
    window.addEventListener(GARDEN_EVENT_MONEDAS, tras)
    window.addEventListener("kiri:wallet-updated", tras)
    window.addEventListener("kiri:monedas-revisar", tras)
    document.addEventListener("visibilitychange", alVolver)
    return () => {
      window.clearTimeout(t0); window.clearInterval(cada)
      window.removeEventListener(GARDEN_EVENT_RAIN, tras)
      window.removeEventListener(GARDEN_EVENT_MONEDAS, tras)
      window.removeEventListener("kiri:wallet-updated", tras)
      window.removeEventListener("kiri:monedas-revisar", tras)
      document.removeEventListener("visibilitychange", alVolver)
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [revisar])

  const total = lote?.reduce((s, m) => s + m.delta, 0) ?? 0

  // El número sube de 0 al total
  useEffect(() => {
    if (!total) return
    if (reducir) { setCuenta(total); return }
    setCuenta(0)
    const t0 = performance.now(), dur = 900
    let raf = 0
    const paso = (t: number) => {
      const p = Math.min(1, (t - t0) / dur)
      setCuenta(Math.round(total * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(paso)
    }
    raf = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(raf)
  }, [total, reducir])

  return (
    <AnimatePresence>
      {lote && (
        <motion.div key="aviso-monedas" role="status" aria-live="polite" onClick={cerrar}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 backdrop-blur-[2px] px-6 cursor-pointer">
          {/* Monedas que salen volando */}
          {!reducir && Array.from({ length: 14 }, (_, i) => {
            const ang = (i / 14) * Math.PI * 2, dist = 120 + (i % 3) * 40
            return (
              <motion.span key={i} className="absolute left-1/2 top-1/2 -ml-4 -mt-4"
                initial={{ x: 0, y: 0, scale: 0.2, opacity: 0, rotate: 0 }}
                animate={{ x: Math.cos(ang) * dist, y: Math.sin(ang) * dist + 60, scale: [0.2, 1, 0.8], opacity: [0, 1, 0], rotate: 360 * (i % 2 ? 1 : -1) }}
                transition={{ duration: 1.4, delay: 0.15 + (i % 5) * 0.05, ease: "easeOut" }}>
                <MonedaKiri className="h-8 w-8" brillo={false} />
              </motion.span>
            )
          })}

          <motion.div initial={{ scale: 0.6, y: 30, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} exit={{ scale: 0.85, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 20 }}
            className="relative w-full max-w-[300px] rounded-[28px] bg-gradient-to-b from-amber-50 to-white dark:from-amber-950/90 dark:to-zinc-900 px-6 pt-14 pb-5 text-center shadow-2xl">
            {/* La moneda grande */}
            <motion.div className="absolute left-1/2 -top-12 -ml-14 h-28 w-28"
              initial={{ rotateY: 0, y: -10 }} animate={reducir ? undefined : { rotateY: [0, 360, 720], y: [-10, -22, 0] }}
              transition={{ duration: 1.1, ease: "easeOut" }} style={{ transformStyle: "preserve-3d" }}>
              <span className="absolute inset-2 rounded-full bg-amber-300/60 blur-2xl" />
              <MonedaKiri className="relative h-28 w-28 drop-shadow-xl" />
            </motion.div>
            <p className="text-5xl font-black tabular-nums text-amber-600 dark:text-amber-300">+{cuenta}</p>
            <p className="mt-0.5 text-sm font-bold text-amber-800/80 dark:text-amber-100/80">{total === 1 ? tr("moneda para tu jardín") : tr("monedas para tu jardín")}</p>
            <ul className="mt-4 space-y-1.5 text-left">
              {lote.map((m, i) => (
                <motion.li key={m.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * 0.12 }}
                  className="flex items-center gap-2 rounded-xl bg-amber-100/70 dark:bg-white/5 px-3 py-2 text-[13px]">
                  <MonedaKiri className="h-4 w-4 shrink-0" brillo={false} />
                  <span className="flex-1 min-w-0 truncate">{porque(m)}</span>
                  <span className="font-black tabular-nums text-amber-700 dark:text-amber-300">+{m.delta}</span>
                </motion.li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-muted-foreground">{tr("Toca para seguir")}</p>
            {/* barra que se agota */}
            <motion.span className="absolute bottom-0 left-6 right-6 h-1 origin-left rounded-full bg-amber-400/70"
              initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: (DURACION + lote.length * 400) / 1000, ease: "linear" }} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
