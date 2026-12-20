"use client"

/**
 * Escenas animadas del dictado por voz y del escáner de recibos.
 *
 * El protagonista es Kiri, el brote en su maceta (el mismo de Kiri Coach):
 * escucha con las hojas moviéndose al ritmo de la voz, piensa mientras la IA
 * ubica los movimientos y salta cuando todo queda guardado. El escáner barre
 * el recibo con un láser y va "encontrando" datos antes de mostrar el total.
 */
import { useEffect, useMemo, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { cn } from "@/lib/utils"
import { tr } from "@/lib/i18n"

export type EstadoMascota = "quieto" | "escucha" | "piensa" | "feliz"

// ─── Kiri, el brote ───────────────────────────────────────────────────────────
export function MascotaKiri({ estado, nivel = 0, className }: { estado: EstadoMascota; nivel?: number; className?: string }) {
  const balanceo = estado === "escucha" ? 6 + nivel * 18 : estado === "piensa" ? 10 : estado === "feliz" ? 14 : 4
  const velocidad = estado === "escucha" ? 0.6 : estado === "piensa" ? 1.6 : estado === "feliz" ? 0.45 : 2.4
  return (
    <motion.svg viewBox="0 0 80 80" className={cn("h-24 w-24 drop-shadow-xl", className)} aria-hidden
      animate={estado === "feliz" ? { y: [0, -14, 0, -7, 0] } : { y: [0, -2, 0] }}
      transition={estado === "feliz" ? { duration: 0.9, repeat: Infinity, repeatDelay: 0.6 } : { duration: 2.6, repeat: Infinity, ease: "easeInOut" }}>
      {/* sombra */}
      <ellipse cx="40" cy="76" rx="16" ry="2.6" fill="rgba(0,0,0,.18)" />
      {/* tallo y hojas */}
      <motion.g style={{ originX: "40px", originY: "50px" }}
        animate={{ rotate: [-balanceo, balanceo, -balanceo] }} transition={{ duration: velocidad, repeat: Infinity, ease: "easeInOut" }}>
        <path d="M40 50 C40 40 40 34 40 26" stroke="#95D5B2" strokeWidth="4" strokeLinecap="round" fill="none" />
        <motion.ellipse cx="31" cy="25" rx="8" ry="12.5" fill="#52B788" transform="rotate(-28 31 25)"
          animate={estado === "piensa" ? { opacity: [1, 0.75, 1] } : {}} transition={{ duration: 1.2, repeat: Infinity }} />
        <ellipse cx="49" cy="22" rx="8" ry="11.5" fill="#40916C" transform="rotate(22 49 22)" />
        <path d="M31 30 C30 24 30 20 31 15" stroke="#2D6A4F" strokeOpacity=".35" strokeWidth="1.2" fill="none" />
      </motion.g>
      {/* maceta */}
      <path d="M24 50 H56 L52.5 72 Q52 75 49 75 H31 Q28 75 27.5 72 Z" fill="#D8F3DC" />
      <rect x="22" y="47" width="36" height="7" rx="3.5" fill="#B7E4C7" />
      {/* cara */}
      {estado === "feliz" ? (
        <>
          <path d="M33 61 Q35 58.5 37 61" stroke="#1B4332" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <path d="M43 61 Q45 58.5 47 61" stroke="#1B4332" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <path d="M35 65 Q40 70.5 45 65" stroke="#1B4332" strokeWidth="1.8" strokeLinecap="round" fill="#2D6A4F" fillOpacity=".25" />
        </>
      ) : (
        <>
          <motion.ellipse cx="35" cy="61" rx="1.9" ry="2.3" fill="#1B4332"
            animate={{ scaleY: [1, 1, 0.1, 1] }} transition={{ duration: 3.5, repeat: Infinity, times: [0, 0.9, 0.95, 1] }} style={{ originY: "61px" }} />
          <motion.ellipse cx="45" cy="61" rx="1.9" ry="2.3" fill="#1B4332"
            animate={{ scaleY: [1, 1, 0.1, 1] }} transition={{ duration: 3.5, repeat: Infinity, times: [0, 0.9, 0.95, 1] }} style={{ originY: "61px" }} />
          {estado === "escucha"
            ? <motion.ellipse cx="40" cy="67" rx="2.4" fill="#1B4332" animate={{ ry: 1 + nivel * 3.2 }} transition={{ duration: 0.08 }} />
            : estado === "piensa"
              ? <path d="M37 67 Q40 66 43 67.5" stroke="#1B4332" strokeWidth="1.6" strokeLinecap="round" fill="none" />
              : <path d="M37 66 Q40 68.5 43 66" stroke="#1B4332" strokeWidth="1.6" strokeLinecap="round" fill="none" />}
          <circle cx="31" cy="65" r="2.2" fill="#F4A6A6" opacity=".55" />
          <circle cx="49" cy="65" r="2.2" fill="#F4A6A6" opacity=".55" />
        </>
      )}
    </motion.svg>
  )
}

// ─── Escena del dictado ───────────────────────────────────────────────────────
/** Barras alrededor de Kiri que siguen la voz */
function AnilloVoz({ nivel, activo }: { nivel: number; activo: boolean }) {
  const barras = 28
  const semillas = useMemo(() => Array.from({ length: barras }, (_, i) => 0.45 + ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 0.55), [])
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
      {semillas.map((k, i) => {
        const alto = activo ? 6 + nivel * 34 * k : 5
        return (
          <motion.span key={i} className="absolute w-[3px] rounded-full bg-kiri-mint/80"
            style={{ transform: `rotate(${(360 / barras) * i}deg) translateY(-74px)`, transformOrigin: "center", top: "50%", left: "50%", marginLeft: -1.5 }}
            animate={{ height: alto, marginTop: -alto / 2, opacity: activo ? 0.45 + nivel * 0.55 : 0.25 }}
            transition={{ duration: 0.09 }} />
        )
      })}
    </div>
  )
}

/** Hojitas que suben mientras habla */
function HojasQueSuben({ activo }: { activo: boolean }) {
  const hojas = useMemo(() => Array.from({ length: 7 }, (_, i) => ({ x: 8 + i * 13, d: 2.8 + (i % 3) * 0.7, delay: i * 0.45, s: 10 + (i % 3) * 4 })), [])
  if (!activo) return null
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {hojas.map((h, i) => (
        <motion.svg key={i} viewBox="0 0 12 12" className="absolute bottom-0 text-kiri-spring/60" style={{ left: `${h.x}%`, width: h.s, height: h.s }}
          initial={{ y: 20, opacity: 0, rotate: 0 }} animate={{ y: -240, opacity: [0, 1, 1, 0], rotate: 220 }}
          transition={{ duration: h.d, delay: h.delay, repeat: Infinity, ease: "easeOut" }}>
          <path d="M6 0 C10 2 11 7 6 12 C1 7 2 2 6 0 Z" fill="currentColor" />
        </motion.svg>
      ))}
    </div>
  )
}

/** Las palabras van apareciendo una a una */
export function TextoVivo({ texto, className }: { texto: string; className?: string }) {
  const palabras = texto.split(/\s+/).filter(Boolean)
  const visibles = palabras.slice(-26)
  const desfase = palabras.length - visibles.length
  return (
    <p className={cn("text-center leading-relaxed", className)}>
      {desfase > 0 && <span className="opacity-50">… </span>}
      {visibles.map((p, i) => (
        <motion.span key={`${desfase + i}-${p}`} className="inline-block"
          initial={{ opacity: 0, y: 8, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.25 }}>
          {resaltarMonto(p)}&nbsp;
        </motion.span>
      ))}
    </p>
  )
}

/** Los montos ("18 mil", "50.000", "luca") se ven en dorado */
function resaltarMonto(p: string) {
  return /\d|mil|luca|palo|millon|millón/i.test(p) ? <span className="font-extrabold text-amber-300">{p}</span> : p
}

/** Frases que van cambiando solas */
export function FrasesCiclo({ frases, ms = 1400, className }: { frases: string[]; ms?: number; className?: string }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI(v => (v + 1) % frases.length), ms)
    return () => clearInterval(t)
  }, [frases.length, ms])
  return (
    <div className={cn("relative h-5 overflow-hidden", className)}>
      <AnimatePresence mode="wait">
        <motion.p key={i} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} transition={{ duration: 0.25 }}
          className="text-center">{frases[i]}</motion.p>
      </AnimatePresence>
    </div>
  )
}

export const EJEMPLOS_DICTADO = [
  tr("Gasté 18 mil en almuerzo"),
  tr("Pagué el arriendo"),
  tr("Me pagaron la quincena"),
  tr("Le presté 50 mil a Juan"),
  tr("Ahorré 100 mil para el viaje"),
  tr("Tanqueé la moto con 20 mil"),
]

/** El escenario del dictado: fondo de jardín, Kiri al centro y la voz alrededor */
export function EscenaVoz({ fase, nivel, texto, grabando }: {
  fase: "escucha" | "piensa"
  nivel: number
  texto: string
  /** true: se graba el audio (no hay texto en vivo) */
  grabando?: boolean
}) {
  const escucha = fase === "escucha"
  return (
    <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-b from-kiri-forest via-kiri-emerald to-kiri-sage px-4 pb-5 pt-6 text-white shadow-inner">
      <div aria-hidden className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-kiri-spring/30 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-20 -right-10 h-52 w-52 rounded-full bg-emerald-300/20 blur-3xl" />
      <HojasQueSuben activo={escucha && nivel > 0.15} />
      <div className="relative mx-auto flex h-[180px] w-[180px] items-center justify-center">
        {/* Ondas */}
        {[0, 1, 2].map(i => (
          <motion.span key={i} aria-hidden className="absolute inset-6 rounded-full border-2 border-kiri-mint/40"
            animate={escucha ? { scale: [1, 1.35 + nivel * 0.4], opacity: [0.6, 0] } : { scale: [1, 1.15], opacity: [0.35, 0] }}
            transition={{ duration: escucha ? 1.6 : 2.4, repeat: Infinity, delay: i * (escucha ? 0.5 : 0.8), ease: "easeOut" }} />
        ))}
        <AnilloVoz nivel={nivel} activo={escucha} />
        {/* En "piensa": chispas que orbitan */}
        {!escucha && (
          <motion.div aria-hidden className="absolute inset-0" animate={{ rotate: 360 }} transition={{ duration: 3.2, repeat: Infinity, ease: "linear" }}>
            {[0, 120, 240].map(g => (
              <span key={g} className="absolute left-1/2 top-1/2 h-2.5 w-2.5 rounded-full bg-amber-300 shadow-[0_0_12px_4px_rgba(252,211,77,.6)]"
                style={{ transform: `rotate(${g}deg) translateY(-78px)` }} />
            ))}
          </motion.div>
        )}
        <div className="relative flex h-28 w-28 items-center justify-center rounded-full bg-white/10 backdrop-blur-sm">
          <MascotaKiri estado={escucha ? "escucha" : "piensa"} nivel={nivel} />
        </div>
      </div>
      <div className="relative mt-3 min-h-[3.5rem] text-sm font-semibold">
        {escucha && !texto && (
          <div className="space-y-1 text-center">
            <p className="text-base font-extrabold">{grabando ? tr("Te escucho, habla tranquilo") : tr("Te escucho…")}</p>
            <FrasesCiclo frases={EJEMPLOS_DICTADO.map(e => `"${e}"`)} ms={2200} className="text-xs text-white/70" />
          </div>
        )}
        {texto && <TextoVivo texto={texto} className={cn(escucha ? "text-white" : "text-white/85")} />}
        {!escucha && (
          <FrasesCiclo className="mt-2 text-xs font-bold text-kiri-mint"
            frases={grabando && !texto
              ? [tr("Kiri está escuchando tu audio…"), tr("Buscando los montos…"), tr("Ubicando cada movimiento…")]
              : [tr("Buscando los montos…"), tr("Revisando tus categorías…"), tr("Ubicando cada movimiento…")]} />
        )}
      </div>
    </div>
  )
}

// ─── Celebración al guardar ───────────────────────────────────────────────────
export function Celebracion({ cantidad, titulo, subtitulo }: { cantidad: number; titulo: string; subtitulo: string }) {
  const piezas = useMemo(() => Array.from({ length: 14 }, (_, i) => ({ a: (i / 14) * Math.PI * 2, r: 70 + (i % 3) * 22, c: ["#52B788", "#B7E4C7", "#FCD34D", "#40916C"][i % 4] })), [])
  return (
    <div className="relative flex flex-col items-center pb-2 pt-4 text-center">
      <div className="relative">
        {piezas.map((p, i) => (
          <motion.svg key={i} viewBox="0 0 12 12" aria-hidden className="absolute left-1/2 top-1/2 h-3 w-3 -ml-1.5 -mt-1.5"
            initial={{ x: 0, y: 0, opacity: 1, scale: 0 }} animate={{ x: Math.cos(p.a) * p.r, y: Math.sin(p.a) * p.r, opacity: [1, 1, 0], scale: [0, 1.2, 0.8], rotate: 200 }}
            transition={{ duration: 1.1, delay: 0.1 + (i % 4) * 0.04, ease: "easeOut" }}>
            <path d="M6 0 C10 2 11 7 6 12 C1 7 2 2 6 0 Z" fill={p.c} />
          </motion.svg>
        ))}
        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 14 }}
          className="flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-b from-kiri-mint/40 to-kiri-spring/20">
          <MascotaKiri estado="feliz" />
        </motion.div>
      </div>
      <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
        className="mt-4 text-4xl font-black text-kiri-emerald">+{cantidad}</motion.p>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="text-base font-extrabold">{titulo}</motion.p>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45 }} className="mt-1 text-sm text-muted-foreground">{subtitulo}</motion.p>
    </div>
  )
}

// ─── Escáner ──────────────────────────────────────────────────────────────────
/** Recibo dibujado que se escanea solo, mientras se espera la foto */
export function ReciboAnimado() {
  return (
    <div className="relative mx-auto h-44 w-36">
      <motion.div className="absolute inset-0" animate={{ y: [0, -6, 0], rotate: [-2, 1, -2] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}>
        <svg viewBox="0 0 120 150" className="h-full w-full drop-shadow-xl" aria-hidden>
          <path d="M10 4 H110 V140 L100 146 L90 140 L80 146 L70 140 L60 146 L50 140 L40 146 L30 140 L20 146 L10 140 Z" fill="#fff" />
          <rect x="30" y="16" width="60" height="7" rx="3.5" fill="#2D6A4F" />
          {[34, 46, 58, 70, 82].map((y, i) => (
            <g key={y}><rect x="20" y={y} width={44 - (i % 2) * 10} height="4" rx="2" fill="#cbd5e1" /><rect x="80" y={y} width="20" height="4" rx="2" fill="#cbd5e1" /></g>
          ))}
          <rect x="20" y="100" width="80" height="1.5" fill="#94a3b8" />
          <rect x="20" y="110" width="30" height="7" rx="3" fill="#1B4332" />
          <rect x="66" y="108" width="34" height="11" rx="3" fill="#52B788" />
        </svg>
        {/* Láser */}
        <motion.div aria-hidden className="absolute inset-x-[-8px] h-1 rounded-full bg-kiri-spring shadow-[0_0_16px_6px_rgba(82,183,136,.55)]"
          animate={{ top: ["8%", "88%", "8%"] }} transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }} />
      </motion.div>
      <EsquinasVisor />
    </div>
  )
}

function EsquinasVisor({ className }: { className?: string }) {
  const e = "absolute h-6 w-6 border-kiri-spring"
  return (
    <div aria-hidden className={cn("pointer-events-none absolute -inset-3", className)}>
      <span className={cn(e, "left-0 top-0 rounded-tl-xl border-l-[3px] border-t-[3px]")} />
      <span className={cn(e, "right-0 top-0 rounded-tr-xl border-r-[3px] border-t-[3px]")} />
      <span className={cn(e, "bottom-0 left-0 rounded-bl-xl border-b-[3px] border-l-[3px]")} />
      <span className={cn(e, "bottom-0 right-0 rounded-br-xl border-b-[3px] border-r-[3px]")} />
    </div>
  )
}

/** La foto mientras la IA la lee: láser, cuadrícula y puntos que "encuentra" */
export function FotoEscaneando({ src }: { src: string | null }) {
  const puntos = useMemo(() => Array.from({ length: 9 }, (_, i) => ({ x: 12 + ((i * 37) % 76), y: 10 + ((i * 53) % 80), d: 0.3 + i * 0.32 })), [])
  return (
    <div className="relative mx-auto w-full max-w-[260px]">
      <div className="relative aspect-[3/4] overflow-hidden rounded-3xl bg-kiri-forest shadow-xl">
        {src && <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" />}
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(rgba(82,183,136,.18)_1px,transparent_1px),linear-gradient(90deg,rgba(82,183,136,.18)_1px,transparent_1px)] bg-[size:22px_22px]" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-kiri-forest/40 via-transparent to-kiri-forest/60" />
        {puntos.map((p, i) => (
          <motion.span key={i} aria-hidden className="absolute h-3 w-3 rounded-full border-2 border-amber-300 bg-amber-300/30"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            initial={{ scale: 0, opacity: 0 }} animate={{ scale: [0, 1.4, 1], opacity: [0, 1, 0.8] }} transition={{ delay: p.d, duration: 0.5 }} />
        ))}
        <motion.div aria-hidden className="absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-kiri-spring/40 to-transparent"
          animate={{ top: ["-15%", "95%", "-15%"] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}>
          <div className="absolute inset-x-0 top-1/2 h-[3px] bg-kiri-mint shadow-[0_0_18px_6px_rgba(183,228,199,.7)]" />
        </motion.div>
      </div>
      <EsquinasVisor className="-inset-2" />
    </div>
  )
}
