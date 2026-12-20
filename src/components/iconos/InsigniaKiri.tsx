"use client"

/**
 * Insignias propias de Kiri (antes eran emojis): una roseta con cintas, del
 * color de su tramo, y en el centro un dibujo de crecimiento: la semilla, el
 * brote, la flor de 7 pétalos de la semana, el árbol, las raíces... Las de
 * racha suben de color con los días (verde, ámbar, naranja, violeta, oro).
 * `animada` le pasa un brillo de vez en cuando; `bloqueada` la deja gris.
 */
import { useId, type ReactNode } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"

type Tono = { borde: [string, string]; disco: [string, string]; cinta: string; acento: string }

const TONOS = {
  verde: { borde: ["#34d399", "#047857"], disco: ["#6ee7b7", "#059669"], cinta: "#065f46", acento: "#065f46" },
  ambar: { borde: ["#fcd34d", "#b45309"], disco: ["#fde68a", "#d97706"], cinta: "#92400e", acento: "#92400e" },
  naranja: { borde: ["#fb923c", "#c2410c"], disco: ["#fdba74", "#ea580c"], cinta: "#9a3412", acento: "#9a3412" },
  violeta: { borde: ["#a78bfa", "#5b21b6"], disco: ["#c4b5fd", "#7c3aed"], cinta: "#4c1d95", acento: "#4c1d95" },
  oro: { borde: ["#fde047", "#a16207"], disco: ["#fef08a", "#ca8a04"], cinta: "#713f12", acento: "#854d0e" },
  zen: { borde: ["#5eead4", "#0f766e"], disco: ["#99f6e4", "#0d9488"], cinta: "#134e4a", acento: "#115e59" },
  cielo: { borde: ["#7dd3fc", "#0369a1"], disco: ["#bae6fd", "#0284c7"], cinta: "#0c4a6e", acento: "#075985" },
  noche: { borde: ["#fde047", "#a16207"], disco: ["#3f3f46", "#18181b"], cinta: "#18181b", acento: "#ca8a04" },
} satisfies Record<string, Tono>

/* ─── Dibujos (en un cuadro de -20 a 20, centrados) ───────────────────────── */

const B = "#fff"
const brote = (a: string, s = 1, y = 0) => (
  <g transform={`translate(0 ${y}) scale(${s})`}>
    <path d="M-1.6 16 C-1.6 6 -1 0 0 -5 C1 0 1.6 6 1.6 16 Z" fill={B} />
    <path d="M0 2 C-4 -6 -15 -7 -17 -1 C-13 4 -5 4 0 2 Z" fill={B} />
    <path d="M0 -3 C3 -13 14 -15 17 -9 C13 -3 5 -1 0 -3 Z" fill={B} />
    <path d="M0 -3 C5 -7 10 -9 14 -9.5" stroke={a} strokeWidth="1.2" fill="none" strokeLinecap="round" opacity=".5" />
  </g>
)
const arbol = (a: string) => (
  <g>
    <path d="M-2.6 18 L-2 3 L2 3 L2.6 18 Z" fill={B} />
    <circle cx="-8" cy="0" r="7.5" fill={B} /><circle cx="8" cy="0" r="7.5" fill={B} /><circle cx="0" cy="-7" r="11" fill={B} />
    <circle cx="-3" cy="-9" r="2" fill={a} opacity=".35" /><circle cx="5" cy="-3" r="1.6" fill={a} opacity=".35" />
  </g>
)
const estrella = (r: number, cx = 0, cy = 0) => {
  const p = Array.from({ length: 10 }, (_, i) => { const ang = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; return `${(cx + Math.cos(ang) * rr).toFixed(2)} ${(cy + Math.sin(ang) * rr).toFixed(2)}` })
  return `M${p.join(" L")} Z`
}
const chispa = (cx: number, cy: number, s: number) =>
  `M${cx} ${cy - 17 * s} C${cx + 2 * s} ${cy - 5 * s} ${cx + 5 * s} ${cy - 2 * s} ${cx + 17 * s} ${cy} C${cx + 5 * s} ${cy + 2 * s} ${cx + 2 * s} ${cy + 5 * s} ${cx} ${cy + 17 * s} C${cx - 2 * s} ${cy + 5 * s} ${cx - 5 * s} ${cy + 2 * s} ${cx - 17 * s} ${cy} C${cx - 5 * s} ${cy - 2 * s} ${cx - 2 * s} ${cy - 5 * s} ${cx} ${cy - 17 * s} Z`

const DIBUJO: Record<string, (a: string) => ReactNode> = {
  // Semilla que abre
  semilla: a => (
    <g>
      <ellipse cx="0" cy="8" rx="10" ry="8" fill={B} />
      <path d="M-6 6 C-3 9 3 9 6 6" stroke={a} strokeWidth="1.4" fill="none" opacity=".45" strokeLinecap="round" />
      <path d="M0 1 C0 -5 1 -8 3 -10" stroke={B} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M2 -9 C6 -17 15 -15 14 -9 C10 -6 5 -6 2 -9 Z" fill={B} />
    </g>
  ),
  brote: a => brote(a),
  llama: a => (
    <g>
      <path d="M0 -18 C6 -10 14 -4 12 6 C11 13 6 18 0 18 C-6 18 -11 13 -12 6 C-13 -1 -7 -4 -6 -10 C-3 -6 -2 -3 -1 -1 C-1 -8 -3 -12 0 -18 Z" fill={B} />
      <path d="M0 2 C4 6 6 9 5 12 C4 15 2 16 0 16 C-3 16 -5 14 -5 11 C-5 8 -2 6 0 2 Z" fill={a} opacity=".55" />
    </g>
  ),
  // Flor de 7 pétalos: una semana
  flor: a => (
    <g>
      {Array.from({ length: 7 }, (_, i) => <ellipse key={i} cx="0" cy="-10" rx="4.2" ry="7.5" fill={B} transform={`rotate(${(i * 360) / 7})`} />)}
      <circle r="6.5" fill={a} opacity=".75" /><circle r="3" fill={B} opacity=".35" />
    </g>
  ),
  chispas: () => (
    <g fill={B}>
      <path d={chispa(-2, 2, 0.95)} /><path d={chispa(11, -11, 0.36)} /><path d={chispa(-12, -12, 0.22)} />
    </g>
  ),
  arbol,
  // Escudo con brote: hábito de hierro
  escudo: a => (
    <g>
      <path d="M0 -18 L15 -12 C15 2 9 12 0 18 C-9 12 -15 2 -15 -12 Z" fill={B} />
      <g fill={a} opacity=".7" transform="translate(0 1) scale(.55)">
        <path d="M-1.6 14 C-1.6 6 -1 0 0 -5 C1 0 1.6 6 1.6 14 Z" /><path d="M0 2 C-4 -6 -15 -7 -17 -1 C-13 4 -5 4 0 2 Z" /><path d="M0 -3 C3 -13 14 -15 17 -9 C13 -3 5 -1 0 -3 Z" />
      </g>
    </g>
  ),
  trofeo: a => (
    <g>
      <path d="M-11 -16 H11 V-7 C11 2 6 7 0 7 C-6 7 -11 2 -11 -7 Z" fill={B} />
      <path d="M-11 -12 C-18 -12 -18 -1 -9 0 M11 -12 C18 -12 18 -1 9 0" stroke={B} strokeWidth="2.6" fill="none" />
      <path d="M-2.2 7 H2.2 V12 H-2.2 Z M-9 12 H9 V17.5 H-9 Z" fill={B} />
      <path d="M0 -2 C-2 -7 -7 -8 -8 -5 C-6 -2 -3 -2 0 -2 Z M0 -4 C2 -9 7 -11 8 -8 C6 -5 3 -4 0 -4 Z" fill={a} opacity=".6" />
    </g>
  ),
  estrella: a => (<g><path d={estrella(18, 0, 1.5)} fill={B} /><path d={estrella(7, 0, 1.5)} fill={a} opacity=".35" /></g>),
  luna: () => (
    <g fill={B}>
      <path d="M3 -17 A17 17 0 1 0 16 8 A13 13 0 1 1 3 -17 Z" />
      <path d={chispa(10, -9, 0.3)} /><path d={chispa(14, 1, 0.18)} />
    </g>
  ),
  corona: a => (
    <g>
      <path d="M-16 9 L-17 -11 L-8 -2 L0 -16 L8 -2 L17 -11 L16 9 Z" fill={B} />
      <path d="M-16 11 H16 V17 H-16 Z" fill={B} />
      <circle cx="0" cy="2" r="3" fill={a} opacity=".7" /><circle cx="-9" cy="4" r="2" fill={a} opacity=".55" /><circle cx="9" cy="4" r="2" fill={a} opacity=".55" />
    </g>
  ),
  cohete: a => (
    <g>
      <path d="M-3.5 10 L0 19 L3.5 10 Z" fill="#fbbf24" />
      <path d="M-6 3 L-13 13 L-6 10 Z M6 3 L13 13 L6 10 Z" fill={B} />
      <path d="M0 -19 C8 -12 9 -2 6.5 10 H-6.5 C-9 -2 -8 -12 0 -19 Z" fill={B} />
      <circle cx="0" cy="-5" r="3.6" fill={a} opacity=".7" />
    </g>
  ),
  raices: a => (
    <g>
      <circle cx="0" cy="-9" r="9.5" fill={B} /><circle cx="-7" cy="-4" r="6" fill={B} /><circle cx="7" cy="-4" r="6" fill={B} />
      <path d="M-2 -2 H2 V5 H-2 Z" fill={B} />
      <path d="M-15 5 H15" stroke={B} strokeWidth="1.6" opacity=".6" />
      <path d="M0 5 C0 10 -6 12 -11 17 M0 5 C1 11 6 13 10 17 M0 5 V18 M-3 9 C-6 10 -9 9 -13 10" stroke={B} strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="-2" cy="-11" r="1.8" fill={a} opacity=".35" />
    </g>
  ),
  laurel: a => (
    <g>
      {[-1, 1].map(lado => Array.from({ length: 6 }, (_, i) => {
        const ang = (lado < 0 ? 200 : -20) + lado * -i * 24, r = 15.5
        const x = Math.cos((ang * Math.PI) / 180) * r, y = Math.sin((ang * Math.PI) / 180) * r
        return <ellipse key={`${lado}${i}`} cx={x} cy={y} rx="2.4" ry="5" fill={B} transform={`rotate(${ang + 90 + lado * 25} ${x} ${y})`} />
      }))}
      <text x="0" y="4" textAnchor="middle" fontSize="10.5" fontWeight="900" fill={B} fontFamily="system-ui, sans-serif">365</text>
      <path d="M-5 -8 L0 -12 L5 -8" stroke={a} strokeWidth="1.4" fill="none" opacity=".5" />
    </g>
  ),
  loto: () => (
    <g fill={B}>
      <path d="M0 -15 C5 -8 5 3 0 10 C-5 3 -5 -8 0 -15 Z" />
      <path d="M0 -15 C5 -8 5 3 0 10 C-5 3 -5 -8 0 -15 Z" transform="rotate(-42 0 10)" opacity=".92" />
      <path d="M0 -15 C5 -8 5 3 0 10 C-5 3 -5 -8 0 -15 Z" transform="rotate(42 0 10)" opacity=".92" />
      <path d="M0 -12 C4 -6 4 2 0 8 C-4 2 -4 -6 0 -12 Z" transform="rotate(-78 0 10)" opacity=".8" />
      <path d="M0 -12 C4 -6 4 2 0 8 C-4 2 -4 -6 0 -12 Z" transform="rotate(78 0 10)" opacity=".8" />
      <path d="M-16 15 Q-8 12 0 15 T16 15" stroke={B} strokeWidth="1.8" fill="none" opacity=".7" />
    </g>
  ),
  ahorro: a => (
    <g>
      <circle cx="0" cy="8" r="10" fill={B} />
      <circle cx="0" cy="8" r="6.5" fill="none" stroke={a} strokeWidth="1.3" opacity=".5" />
      <path d="M0 -2 C0 -6 0 -8 1 -10" stroke={B} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M1 -9 C-1 -16 -10 -17 -12 -12 C-8 -9 -3 -8 1 -9 Z M1 -10 C4 -16 12 -17 14 -12 C10 -9 5 -9 1 -10 Z" fill={B} />
    </g>
  ),
  dorado: a => (
    <g>
      {arbol(a)}
      <path d={chispa(13, -13, 0.3)} fill="#fde047" /><path d={chispa(-14, -10, 0.2)} fill="#fde047" />
    </g>
  ),
  hogar: a => (
    <g>
      <path d="M-15 -1 L0 -15 L15 -1 V16 H-15 Z" fill={B} />
      <path d="M0 11 C-8 5 -9 -1 -5 -3 C-3 -4 -1 -3 0 -1 C1 -3 3 -4 5 -3 C9 -1 8 5 0 11 Z" fill={a} opacity=".75" />
    </g>
  ),
  diana: a => (
    <g>
      <circle r="15" fill="none" stroke={B} strokeWidth="3.2" />
      <circle r="8.5" fill="none" stroke={B} strokeWidth="3.2" />
      <circle r="3" fill={B} />
      <path d="M2 -2 L15 -15" stroke={a} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M12 -18 L15 -15 L18 -12 M15 -15 L19 -19" stroke={a} strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  maceta: a => (
    <g>
      {brote(a, 0.62, -6)}
      <path d="M-11 4 H11 L8 18 H-8 Z" fill={B} />
      <path d="M-12 3 H12 V7 H-12 Z" fill={B} />
      <path d="M-6 11 H6" stroke={a} strokeWidth="1.4" opacity=".45" />
    </g>
  ),
  bosque: a => (
    <g>
      <g transform="translate(-10 4) scale(.55)">{arbol(a)}</g>
      <g transform="translate(10 4) scale(.55)">{arbol(a)}</g>
      <g transform="translate(0 -1) scale(.72)">{arbol(a)}</g>
    </g>
  ),
  bandera: a => (
    <g>
      <path d="M-13 -17 H-10 V18 H-13 Z" fill={B} />
      <path d="M-10 -16 C-2 -19 4 -12 15 -15 V3 C4 6 -2 -1 -10 2 Z" fill={B} />
      <g transform="translate(3 -6) scale(.4)" fill={a} opacity=".75">
        <path d="M0 2 C-4 -6 -15 -7 -17 -1 C-13 4 -5 4 0 2 Z" /><path d="M0 -3 C3 -13 14 -15 17 -9 C13 -3 5 -1 0 -3 Z" /><path d="M-1.6 14 C-1.6 6 -1 0 0 -5 C1 0 1.6 6 1.6 14 Z" />
      </g>
    </g>
  ),
}

/** Qué dibujo y color lleva cada insignia. */
export const INSIGNIA_ARTE: Record<string, { dibujo: keyof typeof DIBUJO; tono: keyof typeof TONOS }> = {
  primer_periodo: { dibujo: "semilla", tono: "verde" },
  dos_periodos: { dibujo: "brote", tono: "verde" },
  racha_5: { dibujo: "llama", tono: "verde" },
  tres_periodos: { dibujo: "flor", tono: "ambar" },
  racha_10: { dibujo: "chispas", tono: "ambar" },
  cuatro_periodos: { dibujo: "arbol", tono: "ambar" },
  racha_21: { dibujo: "escudo", tono: "naranja" },
  seis_periodos: { dibujo: "trofeo", tono: "naranja" },
  racha_50: { dibujo: "estrella", tono: "violeta" },
  racha_60: { dibujo: "luna", tono: "violeta" },
  doce_periodos: { dibujo: "corona", tono: "oro" },
  racha_150: { dibujo: "cohete", tono: "oro" },
  racha_200: { dibujo: "raices", tono: "oro" },
  racha_365: { dibujo: "laurel", tono: "oro" },
  fin_semana_sin_gastos: { dibujo: "loto", tono: "zen" },
  ahorro_completo: { dibujo: "ahorro", tono: "verde" },
  pro_jardin_dorado: { dibujo: "dorado", tono: "noche" },
  pro_hogar_equipo: { dibujo: "hogar", tono: "noche" },
  pro_estratega: { dibujo: "diana", tono: "noche" },
  ref_primer_brote: { dibujo: "maceta", tono: "cielo" },
  ref_jardinero_social: { dibujo: "bosque", tono: "cielo" },
  ref_embajador: { dibujo: "bandera", tono: "cielo" },
  // ── Logros con la plata (las entrega el backend: lib/insignias.ts) ──
  primer_sueldo: { dibujo: "chispas", tono: "ambar" },
  todo_al_dia: { dibujo: "escudo", tono: "verde" },
  deuda_saldada: { dibujo: "trofeo", tono: "zen" },
  cerca_completa: { dibujo: "escudo", tono: "cielo" },
  plan_4_semanas: { dibujo: "flor", tono: "violeta" },
  primera_meta: { dibujo: "diana", tono: "verde" },
  buen_vecino: { dibujo: "maceta", tono: "zen" },
  arbol_grande: { dibujo: "arbol", tono: "oro" },
  primer_regalo: { dibujo: "estrella", tono: "naranja" },
  semana_sin_hormigas: { dibujo: "loto", tono: "ambar" },
}

/* Borde de roseta: 18 ondas alrededor */
const ROSETA = (() => {
  const n = 18, cx = 50, cy = 46, r1 = 41, r2 = 37
  let d = ""
  for (let i = 0; i <= n * 2; i++) {
    const ang = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? r2 : r1
    const x = (cx + Math.cos(ang) * r).toFixed(2), y = (cy + Math.sin(ang) * r).toFixed(2)
    d += i === 0 ? `M${x} ${y}` : ` L${x} ${y}`
  }
  return d + " Z"
})()

export function InsigniaKiri({ id, className, bloqueada, animada, sinCintas }: {
  id: string; className?: string; bloqueada?: boolean; animada?: boolean; sinCintas?: boolean
}) {
  const uid = useId().replace(/:/g, "")
  const reducir = useReducedMotion()
  const arte = INSIGNIA_ARTE[id] ?? { dibujo: "brote", tono: "verde" }
  const t: Tono = TONOS[arte.tono]
  return (
    <svg viewBox={sinCintas ? "6 2 88 88" : "0 0 100 112"} className={cn("h-12 w-12", bloqueada && "grayscale opacity-40", className)} aria-hidden>
      <defs>
        <linearGradient id={`${uid}b`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={t.borde[0]} /><stop offset="1" stopColor={t.borde[1]} /></linearGradient>
        <radialGradient id={`${uid}d`} cx="0.35" cy="0.3" r="0.8"><stop offset="0" stopColor={t.disco[0]} /><stop offset="1" stopColor={t.disco[1]} /></radialGradient>
        <clipPath id={`${uid}c`}><circle cx="50" cy="46" r="31" /></clipPath>
        <linearGradient id={`${uid}s`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      {!sinCintas && (
        <g fill={t.cinta}>
          <path d="M33 70 L22 108 L32 101 L40 108 L47 76 Z" />
          <path d="M67 70 L78 108 L68 101 L60 108 L53 76 Z" />
        </g>
      )}
      <path d={ROSETA} fill={`url(#${uid}b)`} />
      <circle cx="50" cy="46" r="32.5" fill={t.borde[1]} opacity=".55" />
      <circle cx="50" cy="46" r="31" fill={`url(#${uid}d)`} />
      <circle cx="50" cy="46" r="27.5" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="1.2" />
      <g transform="translate(50 47) scale(.95)" style={{ filter: "drop-shadow(0 1.2px 0 rgba(0,0,0,.18))" }}>{DIBUJO[arte.dibujo](t.acento)}</g>
      <path d="M26 34 C31 24 40 18 50 17" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="2.4" strokeLinecap="round" />
      {animada && !bloqueada && !reducir && (
        <g clipPath={`url(#${uid}c)`}>
          <motion.rect y="10" width="22" height="80" fill={`url(#${uid}s)`} transform="skewX(-18)"
            initial={{ x: -20 }} animate={{ x: [-20, 120] }} transition={{ duration: 1.1, repeat: Infinity, repeatDelay: 2.6, ease: "easeInOut" }} />
        </g>
      )}
    </svg>
  )
}
