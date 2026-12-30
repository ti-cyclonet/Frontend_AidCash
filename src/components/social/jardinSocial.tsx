"use client"

/**
 * Lo compartido de Social con el lenguaje del árbol Kiri:
 *  - ArbolCompartido: un ahorro es un árbol. Diez ramos = la meta, y cada ramo
 *    lleva el color de quien lo puso. En pareja es un cerezo en forma de corazón.
 *  - MacetaPersona: una obligación son macetas; la tuya florece al pagar tu parte.
 *  - HojasCuotas / RamaBalanza: un préstamo es una rama; cada cuota, una hoja.
 *  - SeccionGrupo / DuoPareja: lo de la pareja vive en su propio rincón rosado.
 */

import type { ReactNode } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { HandHeart, Heart, Home, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { tr } from "@/lib/i18n"
import type { TipoGrupo } from "@/lib/grupos"
import { UserAvatar } from "@/components/social/UserAvatar"
import { ETIQUETA_GRUPO } from "@/components/social/SelectorTipoGrupo"

// ─── Tema según con quién es ──────────────────────────────────────────────────

export const TEMA_GRUPO: Record<TipoGrupo, {
  icono: LucideIcon; chip: string; texto: string; boton: string; suave: string; borde: string; hex: string
  cielo: string; atras: string; frente: string
}> = {
  PAREJA: {
    icono: Heart, hex: "#DB5B8B",
    chip: "bg-pink-500/15 text-pink-700 dark:text-pink-300", texto: "text-pink-700 dark:text-pink-300",
    boton: "bg-pink-600 text-white hover:bg-pink-700", suave: "bg-pink-500/10 text-pink-700 hover:bg-pink-500/20 dark:text-pink-300",
    borde: "border-pink-200/80 dark:border-pink-400/15",
    cielo: "from-[#FFDCE7] to-[#FFF3EC] dark:from-[#3b1c2b] dark:to-[#231a1f]",
    atras: "fill-[#F4C5D3] dark:fill-[#4c2737]", frente: "fill-[#A8D5AF] dark:fill-[#21513a]",
  },
  FAMILIA: {
    icono: Home, hex: "#D08A2E",
    chip: "bg-amber-500/15 text-amber-800 dark:text-amber-300", texto: "text-amber-800 dark:text-amber-300",
    boton: "bg-kiri-emerald text-white hover:bg-kiri-emerald/90", suave: "bg-kiri-emerald/10 text-kiri-emerald hover:bg-kiri-emerald/20 dark:text-emerald-300",
    borde: "border-white/70 dark:border-white/5",
    cielo: "from-[#FBE6C0] to-[#F3F6E2] dark:from-[#36290f] dark:to-[#16291f]",
    atras: "fill-[#CFE0AE] dark:fill-[#2f4a26]", frente: "fill-[#98CFA0] dark:fill-[#21513a]",
  },
  AMIGOS: {
    icono: HandHeart, hex: "#2D8F63",
    chip: "bg-sky-500/15 text-sky-800 dark:text-sky-300", texto: "text-sky-800 dark:text-sky-300",
    boton: "bg-kiri-emerald text-white hover:bg-kiri-emerald/90", suave: "bg-kiri-emerald/10 text-kiri-emerald hover:bg-kiri-emerald/20 dark:text-emerald-300",
    borde: "border-white/70 dark:border-white/5",
    cielo: "from-[#C6E8EE] to-[#E8F6E6] dark:from-[#12343c] dark:to-[#16291f]",
    atras: "fill-[#B5DFBC] dark:fill-[#1c4631]", frente: "fill-[#94CFA0] dark:fill-[#21513a]",
  },
}

/** Tarjeta con volumen (no plana); la de pareja va sobre un papel rosado. */
export const tarjetaSocial = (tipo: TipoGrupo) => cn(
  "relative overflow-hidden rounded-[1.75rem] border bg-gradient-to-b from-white shadow-[0_20px_44px_-28px_rgba(20,70,48,0.55)] dark:from-[#16291f] dark:to-card",
  tipo === "PAREJA" ? "to-[#FFF6F8] dark:from-[#291c22]" : "to-[#F3FAF4]", TEMA_GRUPO[tipo].borde,
)

const OTROS_COLORES = ["#E9A23B", "#4A9CC9", "#9B7BD4", "#E07A5F", "#2BA8A0", "#B7709A", "#8A9A5B"]
/** Un color fijo por persona: el mismo en el árbol, la lista y las macetas. */
export function coloresDe(ids: string[], myId: string, tipo: TipoGrupo): Record<string, string> {
  const otros = ids.filter(id => id !== myId).sort()
  const lista = tipo === "PAREJA" ? ["#C13D77", ...OTROS_COLORES] : OTROS_COLORES
  return Object.fromEntries([[myId, tipo === "PAREJA" ? "#F48FB1" : "#40916C"], ...otros.map((id, i) => [id, lista[i % lista.length]])])
}

export function ChipGrupo({ tipo, className }: { tipo: TipoGrupo; className?: string }) {
  const { icono: Icono, chip } = TEMA_GRUPO[tipo]
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold", chip, className)}>
      <Icono className={cn("h-2.5 w-2.5", tipo === "PAREJA" && "fill-current")} />{ETIQUETA_GRUPO[tipo]}
    </span>
  )
}

/** Cielo y colinas del color del grupo. */
export function PaisajeGrupo({ tipo }: { tipo: TipoGrupo }) {
  const t = TEMA_GRUPO[tipo]
  return (
    <div className={cn("absolute inset-0 overflow-hidden bg-gradient-to-b", t.cielo)} aria-hidden="true">
      <svg viewBox="0 0 400 100" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[46%] w-full">
        <path d="M0 52Q70 10 160 44T330 30T400 46V100H0Z" className={t.atras} />
        <path d="M0 78Q110 40 220 70T400 62V100H0Z" className={t.frente} />
      </svg>
    </div>
  )
}

/** Pétalos de cerezo que caen despacio (solo en lo de pareja). */
export function Petalos({ n = 5 }: { n?: number }) {
  const quieto = useReducedMotion()
  if (quieto) return null
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <motion.span key={i} className="absolute -top-2 h-2 w-1.5 rounded-[80%_10%_80%_10%] bg-pink-400/60"
          style={{ left: `${12 + ((i * 41) % 78)}%` }}
          animate={{ y: [0, 260], x: [0, i % 2 ? 18 : -16, 4], rotate: [0, 240], opacity: [0, 0.9, 0.9, 0] }}
          transition={{ duration: 9 + (i % 3) * 2, delay: i * 1.9, repeat: Infinity, ease: "linear" }} />
      ))}
    </div>
  )
}

// ─── Árbol del ahorro ─────────────────────────────────────────────────────────

const HOJA = "M0 0C7-5 9-14 0-24C-9-14-7-5 0 0Z"
const mezcla = (c: string, pct: number, con: string) => `color-mix(in srgb, ${c} ${pct}%, ${con})`

function Ramo({ color }: { color: string }) {
  const tonos = [color, mezcla(color, 82, "white"), mezcla(color, 86, "black")]
  return (
    <>
      <circle cy={-1} r={13} style={{ fill: mezcla(color, 80, "black") }} />
      {[-150, -100, -50, 0, 50, 100, 150].map((a, i) => <path key={a} d={HOJA} style={{ fill: tonos[i % 3] }} transform={`rotate(${a})`} />)}
      {[-70, -15, 40].map(a => <path key={a} d={HOJA} style={{ fill: mezcla(color, 62, "white") }} transform={`rotate(${a}) scale(.66)`} />)}
    </>
  )
}

/** Puntas de las ramas [x, y, tamaño], de abajo hacia arriba: en ese orden brotan. */
const COPA_REDONDA = [[100, 88, 0.95], [68, 88, 0.9], [134, 86, 0.9], [50, 66, 0.95], [151, 64, 0.95], [84, 62, 1.05], [118, 58, 1.05], [64, 40, 0.98], [138, 38, 0.98], [101, 30, 1]] as const
const COPA_CORAZON = [[100, 104, 0.85], [80, 88, 0.95], [120, 88, 0.95], [61, 69, 0.95], [139, 69, 0.95], [100, 66, 1.05], [51, 47, 0.92], [149, 47, 0.92], [73, 36, 0.98], [127, 36, 0.98]] as const

export interface Aporte { id: string; monto: number; color: string }

/** Reparte `n` ramos según lo que puso cada quien (los decimales más grandes primero). */
function repartirRamos(aportes: Aporte[], n: number): string[] {
  const ponen = aportes.filter(a => a.monto > 0)
  const total = ponen.reduce((s, a) => s + a.monto, 0)
  if (!total) return Array(n).fill(aportes[0]?.color ?? "#52B788")
  const partes = ponen.map(a => ({ color: a.color, base: Math.floor((a.monto / total) * n), resto: ((a.monto / total) * n) % 1 }))
  let faltan = n - partes.reduce((s, p) => s + p.base, 0)
  for (const p of [...partes].sort((a, b) => b.resto - a.resto)) { if (faltan <= 0) break; p.base++; faltan-- }
  return partes.flatMap(p => Array<string>(p.base).fill(p.color))
}

/** `pct` null = ahorro sin meta: el árbol sale completo si ya hay algo. */
export function ArbolCompartido({ tipo, pct, aportes, className }: { tipo: TipoGrupo; pct: number | null; aportes: Aporte[]; className?: string }) {
  const quieto = useReducedMotion()
  const copa = tipo === "PAREJA" ? COPA_CORAZON : COPA_REDONDA
  const hay = aportes.some(a => a.monto > 0)
  const ramos = !hay ? 0 : pct === null || pct >= 100 ? 10 : Math.max(1, Math.min(9, Math.round(pct / 10)))
  // Al principio hay menos ramos que personas: sale un brote chiquito por cada una
  const ponen = aportes.filter(a => a.monto > 0)
  const brotes = ramos > 0 && ramos < ponen.length
  const n = brotes ? Math.min(10, ponen.length) : ramos
  // Cada persona ocupa un lado del árbol: se asignan de izquierda a derecha
  const orden = copa.slice(0, n).map((c, i) => ({ i, x: c[0] })).sort((a, b) => a.x - b.x)
  const colores = brotes ? ponen.map(a => a.color) : repartirRamos(aportes, n)
  const colorDe = new Map(orden.map((o, k) => [o.i, colores[k]]))
  const base = tipo === "PAREJA" ? "#E58AAA" : "#52B788"
  return (
    <svg viewBox="0 0 200 172" className={cn("overflow-visible", className)} role="img"
      aria-label={pct === null ? tr("Árbol del ahorro") : tr("El árbol del ahorro va en {0}%", [Math.round(pct)])}>
      <defs><linearGradient id="js-tronco" x1="0" x2="1"><stop offset="0" stopColor="#A9744A" /><stop offset="1" stopColor="#6E4529" /></linearGradient></defs>
      <ellipse cx={100} cy={156} rx={64} ry={9} fill="#123524" opacity={0.13} />
      <motion.g style={{ transformOrigin: "100px 154px" }} animate={quieto ? undefined : { rotate: [-0.9, 0.9, -0.9] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}>
        {copa.map(([x, y], i) => (
          <path key={i} d={`M100 118 Q${(100 + x) / 2 + (x < 100 ? 6 : -6)} ${y + 26} ${x} ${y}`} fill="none" stroke="url(#js-tronco)" strokeWidth={4} strokeLinecap="round" opacity={i < n ? 1 : 0.35} />
        ))}
        <path d="M89 156C94 142 94 126 95 112H106C107 126 107 142 113 156Q101 150 89 156Z" fill="url(#js-tronco)" />
        {copa.map(([x, y, s], i) => i < n ? (
          <motion.g key={i} initial={quieto ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 210, damping: 15, delay: 0.08 + i * 0.05 }} style={{ transformOrigin: `${x}px ${y}px` }}>
            <g transform={`translate(${x} ${y}) scale(${brotes ? 0.62 : s})`}><Ramo color={colorDe.get(i) ?? base} /></g>
          </motion.g>
        ) : (
          // Lo que falta por crecer
          <g key={i} transform={`translate(${x} ${y}) scale(${s})`} opacity={0.26}><circle r={17} style={{ fill: base }} /></g>
        ))}
        {/* Meta lograda: frutos dorados */}
        {pct !== null && pct >= 100 && [[70, 60], [132, 62], [100, 82], [84, 40], [118, 42]].map(([x, y], i) => (
          <motion.circle key={i} cx={x} cy={y} r={5} fill="#F7C948" stroke="#D99A00" strokeWidth={1.2} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.7 + i * 0.1, type: "spring" }} style={{ transformOrigin: `${x}px ${y}px` }} />
        ))}
      </motion.g>
    </svg>
  )
}

// ─── Macetas de una obligación ────────────────────────────────────────────────

export type EstadoMaceta = "florecida" | "espera" | "falta"

export function MacetaPersona({ estado, color, className }: { estado: EstadoMaceta; color: string; className?: string }) {
  const quieto = useReducedMotion()
  return (
    <svg viewBox="0 0 60 78" className={cn("overflow-visible", className)} aria-hidden="true">
      <ellipse cx={30} cy={75} rx={18} ry={3} fill="#123524" opacity={0.15} />
      <motion.g key={estado} initial={quieto ? false : { scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 240, damping: 14 }} style={{ transformOrigin: "30px 54px" }}>
        <motion.g animate={quieto ? undefined : { rotate: [-2.5, 2.5, -2.5] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }} style={{ transformOrigin: "30px 54px" }}>
          <path d={`M30 54V${estado === "falta" ? 44 : estado === "espera" ? 32 : 22}`} stroke="#2D6A4F" strokeWidth={3} strokeLinecap="round" />
          {estado === "falta" && [-52, 52].map(a => <path key={a} d={HOJA} transform={`translate(30 45) rotate(${a}) scale(.5)`} fill="#8DBF9A" />)}
          {estado !== "falta" && [[-58, 47, 0.62], [58, 44, 0.62]].map(([a, y, s]) => <path key={a} d={HOJA} transform={`translate(30 ${y}) rotate(${a}) scale(${s})`} fill="#52B788" />)}
          {/* Capullo mientras se confirma; flor al estar al día */}
          {estado === "espera" && <path d={HOJA} transform="translate(30 36) scale(.72)" style={{ fill: color }} />}
          {estado === "florecida" && (
            <g transform="translate(30 20)">
              {[0, 60, 120, 180, 240, 300].map(a => <ellipse key={a} cy={-8.5} rx={5.6} ry={8} transform={`rotate(${a})`} style={{ fill: a % 120 ? mezcla(color, 78, "white") : color }} />)}
              <circle r={5} fill="#F7C948" />
            </g>
          )}
        </motion.g>
      </motion.g>
      <path d="M15 56H45L41.5 73Q41 75.500 38.500 75.500H21.500Q19 75.500 18.500 73Z" style={{ fill: mezcla(color, 88, "black") }} />
      <rect x={13} y={52} width={34} height={6.500} rx={3} style={{ fill: color }} />
    </svg>
  )
}

// ─── Préstamos: una hoja por cuota y la rama que se inclina ───────────────────

export function HojasCuotas({ total, pagadas, color }: { total: number; pagadas: number; color: string }) {
  return (
    <div className="relative flex h-6 items-end" role="img" aria-label={tr("{0} de {1} cuotas pagadas", [pagadas, total])}>
      <span className="absolute inset-x-0 bottom-0.5 h-[3px] rounded-full bg-gradient-to-r from-[#A9744A] to-[#C99B6E]" />
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className="flex flex-1 justify-center">
          <motion.svg viewBox="-10 -25 20 26" className="h-5 w-4 overflow-visible" initial={{ scale: 0 }} animate={{ scale: 1, rotate: i % 2 ? 16 : -16 }}
            transition={{ type: "spring", stiffness: 260, damping: 16, delay: i * 0.04 }} style={{ transformOrigin: "50% 100%" }}>
            <path d={HOJA} style={i < pagadas ? { fill: color } : { fill: mezcla(color, 10, "transparent"), stroke: color }} strokeWidth={i < pagadas ? 0 : 1.6} strokeDasharray={i < pagadas ? undefined : "3 2.500"} />
          </motion.svg>
        </span>
      ))}
    </div>
  )
}

function Canasta({ x, y, color, peso }: { x: number; y: number; color: string; peso: number }) {
  const quieto = useReducedMotion()
  return (
  <motion.g initial={false} animate={{ y }} transition={quieto ? { duration: 0 } : { type: "spring", stiffness: 60, damping: 9 }}>
    <path d={`M${x} 40L${x - 15} 66M${x} 40L${x + 15} 66`} stroke="#8A5A35" strokeWidth={1.500} />
    {peso > 0 && [[-8, 64], [1, 61], [9, 64]].slice(0, peso > 0.6 ? 3 : peso > 0.25 ? 2 : 1).map(([dx, cy]) => <circle key={dx} cx={x + dx} cy={cy} r={6} style={{ fill: color }} stroke="#fff" strokeOpacity={0.5} />)}
    <path d={`M${x - 19} 65H${x + 19}L${x + 14} 80Q${x} 85 ${x - 14} 80Z`} fill="#D6A46C" stroke="#8A5A35" strokeWidth={1.300} />
    <path d={`M${x - 16} 72H${x + 16}`} stroke="#8A5A35" strokeWidth={1} opacity={0.6} />
  </motion.g>
)
}

/** Lo que debes a un lado y lo que te deben al otro: la rama baja hacia lo que pesa más. */
export function RamaBalanza({ debo, meDeben, className }: { debo: number; meDeben: number; className?: string }) {
  const quieto = useReducedMotion()
  const total = debo + meDeben
  const giro = total > 0 ? ((meDeben - debo) / total) * 9 : 0
  const baja = Math.sin((giro * Math.PI) / 180) * 76
  return (
    <svg viewBox="0 0 220 112" className={className} aria-hidden="true">
      <ellipse cx={110} cy={106} rx={44} ry={5} fill="#123524" opacity={0.14} />
      <path d="M102 106C106 88 106 62 107 38H113C114 62 114 88 118 106Q110 101 102 106Z" fill="#8B5E3C" />
      <motion.g initial={false} animate={{ rotate: giro }} transition={quieto ? { duration: 0 } : { type: "spring", stiffness: 60, damping: 9 }} style={{ transformOrigin: "110px 40px" }}>
        <path d="M30 40Q110 32 190 40" fill="none" stroke="#A9744A" strokeWidth={6} strokeLinecap="round" />
        {[[62, -30], [88, 24], [132, -24], [160, 30]].map(([x, a]) => <path key={x} d={HOJA} transform={`translate(${x} 37) rotate(${a}) scale(.6)`} fill="#52B788" />)}
      </motion.g>
      <g transform="translate(110 30)"><path d={HOJA} transform="rotate(-34) scale(.95)" fill="#40916C" /><path d={HOJA} transform="rotate(34) scale(.95)" fill="#52B788" /><path d={HOJA} fill="#74C69D" /></g>
      <Canasta x={34} y={-baja} color="#E07A5F" peso={total ? debo / total : 0} />
      <Canasta x={186} y={baja} color="#F2B93B" peso={total ? meDeben / total : 0} />
    </svg>
  )
}

// ─── Personas ─────────────────────────────────────────────────────────────────

export interface Rostro { id: string; nombre: string; avatarUrl?: string | null; color?: string }

/** Caritas una sobre otra, con el borde del color de cada quien. */
export function Rostros({ personas, max = 4, className }: { personas: Rostro[]; max?: number; className?: string }) {
  return (
    <div className={cn("flex -space-x-2", className)}>
      {personas.slice(0, max).map(p => (
        <span key={p.id} className="rounded-full border-2 bg-card" style={{ borderColor: p.color ?? "white" }} title={p.nombre}>
          <UserAvatar nombre={p.nombre} avatarUrl={p.avatarUrl} className="h-6 w-6" fallbackClassName="bg-white text-[8px] text-foreground dark:bg-card" />
        </span>
      ))}
      {personas.length > max && <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-muted text-[9px] font-bold dark:border-card">+{personas.length - max}</span>}
    </div>
  )
}

/** Los dos, unidos por un corazón que late suave. */
export function DuoPareja({ yo, pareja, className }: { yo: Rostro; pareja: Rostro; className?: string }) {
  const quieto = useReducedMotion()
  const aro = "h-11 w-11 border-2 border-white shadow-md dark:border-[#3b1c2b]"
  return (
    <div className={cn("relative flex shrink-0", className)} aria-hidden="true">
      <UserAvatar nombre={yo.nombre} avatarUrl={yo.avatarUrl} className={aro} fallbackClassName="bg-pink-200 text-pink-900" />
      <UserAvatar nombre={pareja.nombre} avatarUrl={pareja.avatarUrl} className={cn(aro, "-ml-2.5")} fallbackClassName="bg-pink-600 text-white" />
      <motion.span className="absolute -bottom-1 left-1/2 flex h-5 w-5 items-center justify-center rounded-full bg-white shadow dark:bg-[#291c22]" style={{ x: "-50%" }}
        animate={quieto ? undefined : { scale: [1, 1.15, 1] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}>
        <Heart className="h-3 w-3 fill-pink-600 text-pink-600" />
      </motion.span>
    </div>
  )
}

// ─── Secciones ────────────────────────────────────────────────────────────────

/** Todo lo de un tipo junto. El de pareja es un rincón aparte, con cerezo. */
export function SeccionGrupo({ tipo, resumen, yo, pareja, children }: { tipo: TipoGrupo; resumen?: string; yo: Rostro; pareja?: Rostro | null; children: ReactNode }) {
  const { icono: Icono, chip } = TEMA_GRUPO[tipo]
  if (tipo === "PAREJA") {
    return (
      <section className="relative overflow-hidden rounded-[2rem] border border-pink-200/70 bg-gradient-to-b from-[#FFE4EC] to-[#FFF6F4] p-3 dark:border-pink-400/15 dark:from-[#331a26] dark:to-[#1d171a]">
        <Petalos />
        <header className="relative flex items-center gap-3 px-1.5 pb-3 pt-1">
          {pareja && <DuoPareja yo={yo} pareja={pareja} />}
          <div className="min-w-0">
            <h2 className="truncate text-base font-black text-pink-900 dark:text-pink-100">{pareja ? tr("Tú y {0}", [pareja.nombre.split(" ")[0]]) : ETIQUETA_GRUPO.PAREJA}</h2>
            {resumen && <p className="text-[11px] font-medium text-pink-900/70 dark:text-pink-100/70">{resumen}</p>}
          </div>
        </header>
        <div className="relative space-y-3">{children}</div>
      </section>
    )
  }
  return (
    <section className="space-y-2.5">
      <header className="flex items-center gap-2 px-1">
        <span className={cn("flex h-7 w-7 items-center justify-center rounded-full", chip)}><Icono className="h-3.5 w-3.5" /></span>
        <h2 className="text-sm font-black">{ETIQUETA_GRUPO[tipo]}</h2>
        {resumen && <p className="ml-auto text-[11px] text-muted-foreground">{resumen}</p>}
      </header>
      <div className="grid items-start gap-3 lg:grid-cols-2">{children}</div>
    </section>
  )
}

/** Tiene pareja conectada pero aún nada juntos: la invitación a empezar. */
export function InvitacionPareja({ yo, pareja, titulo, texto, boton, onClick }: { yo: Rostro; pareja: Rostro; titulo: string; texto: string; boton: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="relative flex w-full items-center gap-3 overflow-hidden rounded-[1.75rem] border border-pink-200/70 bg-gradient-to-r from-[#FFE4EC] to-[#FFF6F4] p-4 text-left transition-transform active:scale-[0.99] dark:border-pink-400/15 dark:from-[#331a26] dark:to-[#1d171a]">
      <Petalos n={3} />
      <DuoPareja yo={yo} pareja={pareja} />
      <span className="relative min-w-0 flex-1">
        <span className="block text-sm font-black text-pink-900 dark:text-pink-100">{titulo}</span>
        <span className="mt-0.5 block text-[11px] leading-snug text-pink-900/70 dark:text-pink-100/70">{texto}</span>
        <span className="mt-2 inline-flex rounded-full bg-pink-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm">{boton}</span>
      </span>
    </button>
  )
}

/** Pantalla sin nada todavía: el terreno listo para sembrar. */
export function VacioSocial({ dibujo, titulo, texto }: { dibujo: ReactNode; titulo: string; texto: string }) {
  return (
    <div className={tarjetaSocial("AMIGOS")}>
      <div className="relative flex h-40 items-end justify-center pb-2"><PaisajeGrupo tipo="AMIGOS" /><div className="relative">{dibujo}</div></div>
      <div className="px-6 py-5 text-center">
        <p className="text-sm font-black">{titulo}</p>
        <p className="mx-auto mt-1 max-w-xs text-xs text-muted-foreground">{texto}</p>
      </div>
    </div>
  )
}
