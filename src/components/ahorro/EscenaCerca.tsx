"use client"

/**
 * El fondo de emergencia es la cerca que protege tu árbol (igual que en el
 * jardín: se arma con el % del fondo frente a la meta de 3 meses de gastos
 * fijos y, completa, las hormigas ya no llegan al árbol). 10 tablones: cada 10 %
 * es uno. Al aportar cae un tablón nuevo y el martillo lo clava.
 */
import { useMemo } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"

export const TABLONES = 10

/** Cuántos tablones lleva la cerca con un % de la meta mínima */
export const tablonesDe = (pct: number) => Math.max(0, Math.min(TABLONES, Math.floor(pct / (100 / TABLONES))))

function Tablon({ x, y, i, puesto, completa }: { x: number; y: number; i: number; puesto: boolean; completa: boolean }) {
  const d = `M${x} ${y} v-17 l4 -5 l4 5 v17 z`
  if (!puesto) return <path d={d} fill="none" stroke="rgba(255,255,255,.28)" strokeWidth=".8" strokeDasharray="2 2" />
  return (
    <motion.path d={d} fill={completa ? "#FFF6D6" : "#F4F1EA"} stroke={completa ? "#E0A800" : "#CFC6B4"} strokeWidth=".8"
      initial={{ y: -22, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 14, delay: 0.05 * i }} />
  )
}

export function EscenaCerca({ tablones, martillando, className }: { tablones: number; martillando?: boolean; className?: string }) {
  const reducir = useReducedMotion()
  const completa = tablones >= TABLONES
  // Tablones en un arco delante del árbol
  const pos = useMemo(() => Array.from({ length: TABLONES }, (_, i) => {
    const t = i / (TABLONES - 1)
    return { x: 22 + t * 136, y: 104 - Math.sin(t * Math.PI) * 7 }
  }), [])
  const puestos = Math.min(tablones, TABLONES)
  const ultimo = pos[Math.max(0, puestos - 1)]

  return (
    <svg viewBox="0 0 180 118" className={cn("w-full h-auto", className)} aria-hidden>
      {/* suelo */}
      <ellipse cx="90" cy="104" rx="80" ry="10" fill="rgba(255,255,255,.12)" />
      <ellipse cx="90" cy="100" rx="44" ry="5" fill="#1B4332" opacity=".5" />

      {/* árbol */}
      <motion.g animate={reducir ? undefined : { rotate: [-1, 1, -1] }} transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }}
        style={{ originX: "90px", originY: "98px" }}>
        <rect x="87" y="66" width="6" height="32" rx="3" fill="#8B5E3C" />
        <circle cx="90" cy="52" r="22" fill="#52B788" />
        <circle cx="74" cy="60" r="14" fill="#40916C" />
        <circle cx="106" cy="60" r="14" fill="#40916C" />
        <circle cx="90" cy="40" r="13" fill="#74C69D" />
      </motion.g>

      {/* escudo de luz cuando la cerca está completa */}
      {completa && !reducir && (
        <motion.ellipse cx="90" cy="70" rx="70" ry="44" fill="none" stroke="#F7C948" strokeWidth="1.2"
          animate={{ opacity: [0.15, 0.6, 0.15] }} transition={{ duration: 2.4, repeat: Infinity }} />
      )}

      {/* hormiga: si la cerca tiene huecos, llega al árbol; si está completa, se devuelve */}
      {!reducir && (
        <motion.g animate={{ x: completa ? [0, -12, 0] : [0, -70, 0] }}
          transition={{ duration: completa ? 2.2 : 6, repeat: Infinity, ease: "easeInOut", repeatDelay: 1 }}>
          <g transform="translate(170 108)">
            <circle cx="0" cy="0" r="1.6" fill="#3B2A20" />
            <circle cx="3" cy="0" r="1.2" fill="#3B2A20" />
            <circle cx="5.4" cy="-.4" r="1.4" fill="#3B2A20" />
          </g>
        </motion.g>
      )}

      {/* travesaños: solo donde ya hay tablones */}
      {puestos > 1 && (
        <>
          <motion.polyline points={pos.slice(0, puestos).map(p => `${p.x + 4},${p.y - 5}`).join(" ")} fill="none" stroke={completa ? "#E0A800" : "#CFC6B4"} strokeWidth="1.6"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6 }} />
          <motion.polyline points={pos.slice(0, puestos).map(p => `${p.x + 4},${p.y - 13}`).join(" ")} fill="none" stroke={completa ? "#E0A800" : "#CFC6B4"} strokeWidth="1.6"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6, delay: 0.1 }} />
        </>
      )}

      {/* tablones */}
      {pos.map((p, i) => <Tablon key={`${i}-${i < puestos}`} x={p.x} y={p.y} i={i} puesto={i < puestos} completa={completa} />)}

      {/* martillo que clava el último tablón al aportar */}
      <AnimatePresence>
        {martillando && puestos > 0 && !reducir && (
          <motion.g key="martillo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.g animate={{ rotate: [0, -35, 0, -35, 0, -35, 0] }} transition={{ duration: 1.4 }}
              style={{ originX: `${ultimo.x + 22}px`, originY: `${ultimo.y - 14}px` }}>
              <rect x={ultimo.x + 8} y={ultimo.y - 32} width="3" height="18" rx="1.5" fill="#8B5E3C" transform={`rotate(50 ${ultimo.x + 9} ${ultimo.y - 22})`} />
              <rect x={ultimo.x + 2} y={ultimo.y - 34} width="11" height="6" rx="1.5" fill="#94A3B8" transform={`rotate(50 ${ultimo.x + 9} ${ultimo.y - 22})`} />
            </motion.g>
            <motion.circle cx={ultimo.x + 4} cy={ultimo.y - 23} r="5" fill="none" stroke="#F7C948" strokeWidth="1"
              animate={{ scale: [0.4, 1.6], opacity: [1, 0] }} transition={{ duration: 0.45, repeat: 3, repeatDelay: 0 }} />
          </motion.g>
        )}
      </AnimatePresence>
    </svg>
  )
}
