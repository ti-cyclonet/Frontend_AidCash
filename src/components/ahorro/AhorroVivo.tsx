"use client"

/**
 * Ahorro con el árbol: en Kiri ahorrar es regar tu árbol (sale la regadera en
 * el jardín) y el fondo de emergencia es la cerca que lo protege. Aquí se ve
 * igual: una escena con el árbol que crece con lo ahorrado y la regadera que
 * lo riega, bolsillos que son plantas (semilla → brote → árbol con frutos al
 * llegar a la meta) y gotas que caen cuando aportas.
 */
import { useEffect, useMemo, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"

// ─── Escena: el árbol y la regadera ───────────────────────────────────────────
/**
 * `progreso` 0..1 hace crecer el árbol (copa, tronco y frutos). `regando`
 * inclina la regadera y caen gotas; si no, riega sola de vez en cuando.
 */
export function EscenaRiego({ progreso, regando, className }: { progreso: number; regando?: boolean; className?: string }) {
  const reducir = useReducedMotion()
  const p = Math.max(0, Math.min(1, progreso))
  const [auto, setAuto] = useState(false)
  useEffect(() => {
    if (reducir) return
    let fin: number | undefined
    const t = window.setInterval(() => { setAuto(true); fin = window.setTimeout(() => setAuto(false), 2200) }, 7000)
    const primero = window.setTimeout(() => { setAuto(true); fin = window.setTimeout(() => setAuto(false), 2200) }, 1200)
    return () => { window.clearInterval(t); window.clearTimeout(primero); window.clearTimeout(fin) }
  }, [reducir])
  const riega = !!regando || auto

  const copa = 0.55 + p * 0.55        // tamaño de la copa
  const alto = 18 + p * 16            // alto del tronco
  const frutos = p >= 1 ? 5 : p >= 0.66 ? 3 : p >= 0.33 ? 1 : 0
  const gotas = useMemo(() => Array.from({ length: 7 }, (_, i) => ({ x: i * 3.2, d: 0.55 + (i % 3) * 0.12, delay: i * 0.13 })), [])

  return (
    <svg viewBox="0 0 160 110" className={cn("w-full h-auto", className)} aria-hidden>
      {/* suelo */}
      <ellipse cx="72" cy="100" rx="58" ry="8" fill="rgba(255,255,255,.14)" />
      <ellipse cx="72" cy="98" rx="40" ry="5" fill="#1B4332" opacity=".55" />

      {/* árbol */}
      <motion.g initial={false} animate={{ scale: 1 }} style={{ originX: "72px", originY: "98px" }}>
        <motion.rect x="69" width="6" rx="3" fill="#8B5E3C" initial={false}
          animate={{ y: 98 - alto, height: alto }} transition={{ type: "spring", stiffness: 120, damping: 18 }} />
        <motion.g initial={false} animate={{ scale: copa, y: -(alto - 18) }} transition={{ type: "spring", stiffness: 120, damping: 16 }}
          style={{ originX: "72px", originY: "76px" }}>
          <motion.g animate={reducir ? undefined : { rotate: riega ? [-2, 2, -2] : [-1, 1, -1] }}
            transition={{ duration: riega ? 0.8 : 3.5, repeat: Infinity, ease: "easeInOut" }} style={{ originX: "72px", originY: "80px" }}>
            <circle cx="72" cy="58" r="22" fill="#52B788" />
            <circle cx="56" cy="66" r="14" fill="#40916C" />
            <circle cx="88" cy="66" r="14" fill="#40916C" />
            <circle cx="72" cy="48" r="13" fill="#74C69D" />
            <circle cx="64" cy="54" r="4" fill="#95D5B2" opacity=".7" />
            {Array.from({ length: frutos }, (_, i) => {
              const pos = [[62, 62], [82, 58], [72, 70], [58, 52], [86, 70]][i]
              return (
                <motion.circle key={i} cx={pos[0]} cy={pos[1]} r="3.6" fill="#F7C948" stroke="#E0A800" strokeWidth=".8"
                  initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + i * 0.12, type: "spring", stiffness: 300, damping: 12 }} />
              )
            })}
          </motion.g>
        </motion.g>
      </motion.g>

      {/* regadera */}
      <motion.g initial={false} animate={{ rotate: riega ? -28 : 0, x: riega ? -6 : 0, y: riega ? 4 : 0 }}
        transition={{ type: "spring", stiffness: 140, damping: 14 }} style={{ originX: "132px", originY: "36px" }}>
        <path d="M120 30 h22 a4 4 0 0 1 4 4 v14 a4 4 0 0 1 -4 4 h-22 a4 4 0 0 1 -4 -4 v-14 a4 4 0 0 1 4 -4z" fill="#F7C948" />
        <path d="M142 34 q10 0 10 9 q0 8 -9 8" fill="none" stroke="#E0A800" strokeWidth="3" />
        <path d="M118 38 L100 26 L97 30 L114 44 z" fill="#F7C948" />
        <rect x="93" y="23" width="8" height="9" rx="2" fill="#E0A800" transform="rotate(-34 97 27)" />
        <rect x="123" y="26" width="16" height="4" rx="2" fill="#E0A800" />
      </motion.g>

      {/* gotas */}
      <AnimatePresence>
        {riega && !reducir && gotas.map((g, i) => (
          <motion.ellipse key={i} rx="1.4" ry="2.4" fill="#90E0EF"
            initial={{ cx: 94 - g.x, cy: 38, opacity: 0 }}
            animate={{ cy: [38, 62], opacity: [0, 1, 0] }} exit={{ opacity: 0 }}
            transition={{ duration: g.d, delay: g.delay, repeat: Infinity, ease: "easeIn" }} />
        ))}
      </AnimatePresence>
    </svg>
  )
}

// ─── Bolsillo como planta ─────────────────────────────────────────────────────
/** Semilla (0) → brote → planta → arbolito → árbol con frutos (meta lograda) */
export function PlantaBolsillo({ pct, color = "#52B788", className }: { pct: number; color?: string; className?: string }) {
  const reducir = useReducedMotion()
  const etapa = pct >= 100 ? 4 : pct >= 60 ? 3 : pct >= 30 ? 2 : pct > 0 ? 1 : 0
  return (
    <svg viewBox="0 0 40 40" className={cn("h-10 w-10", className)} aria-hidden>
      {/* maceta */}
      <path d="M11 27 H29 L27 37 Q26.6 38.5 25 38.5 H15 Q13.4 38.5 13 37 Z" fill={color} opacity=".9" />
      <rect x="10" y="25" width="20" height="4" rx="2" fill={color} />
      <motion.g key={etapa} initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 14 }} style={{ originX: "20px", originY: "25px" }}>
        <motion.g animate={reducir ? undefined : { rotate: [-3, 3, -3] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
          style={{ originX: "20px", originY: "25px" }}>
          {etapa === 0 && <ellipse cx="20" cy="23.5" rx="2.6" ry="1.8" fill="#8B5E3C" />}
          {etapa >= 1 && <path d={`M20 25 V${etapa === 1 ? 19 : etapa === 2 ? 15 : 12}`} stroke="#2D6A4F" strokeWidth="1.8" strokeLinecap="round" />}
          {etapa === 1 && <>
            <ellipse cx="17.5" cy="18.5" rx="2.6" ry="1.5" fill="#52B788" transform="rotate(-30 17.5 18.5)" />
            <ellipse cx="22.5" cy="18" rx="2.6" ry="1.5" fill="#40916C" transform="rotate(30 22.5 18)" />
          </>}
          {etapa === 2 && <>
            <ellipse cx="16.5" cy="16" rx="4" ry="2.2" fill="#52B788" transform="rotate(-30 16.5 16)" />
            <ellipse cx="23.5" cy="14.5" rx="4" ry="2.2" fill="#40916C" transform="rotate(30 23.5 14.5)" />
            <ellipse cx="18" cy="21" rx="3" ry="1.6" fill="#74C69D" transform="rotate(-20 18 21)" />
          </>}
          {etapa >= 3 && <>
            <circle cx="20" cy="11" r={etapa === 4 ? 9 : 7.5} fill="#52B788" />
            <circle cx="15" cy="14" r={etapa === 4 ? 5.5 : 4.5} fill="#40916C" />
            <circle cx="25" cy="14" r={etapa === 4 ? 5.5 : 4.5} fill="#40916C" />
          </>}
          {etapa === 4 && [[16, 10], [24, 9], [20, 15]].map(([x, y], i) => (
            <motion.circle key={i} cx={x} cy={y} r="1.9" fill="#F7C948" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + i * 0.1 }} />
          ))}
        </motion.g>
      </motion.g>
    </svg>
  )
}

/** Gotas que caen sobre una tarjeta al aportar */
export function LluviaAporte({ activa }: { activa: boolean }) {
  const reducir = useReducedMotion()
  const gotas = useMemo(() => Array.from({ length: 14 }, (_, i) => ({ x: 4 + ((i * 37) % 92), delay: (i % 5) * 0.09, d: 0.6 + (i % 4) * 0.1 })), [])
  if (reducir) return null
  return (
    <AnimatePresence>
      {activa && (
        <motion.div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          {gotas.map((g, i) => (
            <motion.span key={i} className="absolute top-0 h-3 w-1 rounded-full bg-sky-400/70" style={{ left: `${g.x}%` }}
              initial={{ y: -12, opacity: 0 }} animate={{ y: 180, opacity: [0, 1, 0] }} transition={{ duration: g.d, delay: g.delay, repeat: 2, ease: "easeIn" }} />
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
