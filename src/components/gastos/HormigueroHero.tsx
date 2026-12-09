"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Bike, Car, Coffee, CupSoda, IceCreamCone, Pizza, Sandwich, ShoppingBag, Sprout, Ticket, type LucideIcon } from "lucide-react"
import { HormigaArcilla } from "@/components/gastos/HormigaArcilla"
import { OdometerAmount } from "@/components/ui/odometer-amount"
import { objetoParaGasto, nombreBaseGasto, type ObjetoHormiga } from "@/lib/hormiga"
import { cn } from "@/lib/utils"
import { tr } from "@/lib/i18n"

export const ICONO_OBJETO: Record<ObjetoHormiga | "otro", LucideIcon> = {
  cafe: Coffee, hamburguesa: Sandwich, pizza: Pizza, carro: Car, gaseosa: CupSoda,
  helado: IceCreamCone, boleta: Ticket, domicilio: Bike, otro: ShoppingBag,
}
export const iconoDeGasto = (nombre: string) => ICONO_OBJETO[objetoParaGasto(nombre, "otro")]

interface GastoFila { id: string; nombre: string; monto: number; createdAt: string }

/** Segundos que tarda una hormiga de la boca del hormiguero al borde. */
const VIAJE = 11
/** Segundos entre una hormiga y la siguiente (para que las etiquetas no se monten). */
const SEPARACION = 2.6
/** Si hay muchas, se juntan un poco más para que el desfile no dure eternidades. */
const separacionPara = (n: number) => Math.max(1.4, Math.min(SEPARACION, 24 / Math.max(n, 1)))
/** Un gasto cuenta como recién registrado si se creó hace menos de esto. */
const RECIEN_MS = 2 * 60_000

/** Una hormiga en camino: con su gasto encima, o vacía (paseando). */
interface Viajera { key: string; gasto: GastoFila | null; retraso: number; alto: boolean }

/**
 * Portada de Gestión > Gastos: el hormiguero del árbol en plastilina. Las
 * hormigas con gasto salen SOLO cuando registras uno: sale una hormiga por
 * cada gasto hormiga del periodo, cada una con su nombre y su monto (el
 * primer gasto saca 1, el segundo saca 2, y así), cruzan una vez y se van.
 * Al abrir la pestaña no sale ninguna cargada; de vez en cuando una sale a
 * pasear sin nada encima. Tocar el hormiguero también saca una vacía.
 */
export function HormigueroHero({ gastos, listo, total, proyeccionAnual, cantidad, formatAmount }: {
  gastos: GastoFila[]
  /** Ya cargaron los gastos: lo que hay en ese momento no es "recién registrado". */
  listo: boolean
  total: number
  proyeccionAnual: number
  cantidad: number
  formatAmount: (n: number) => string
}) {
  const reducir = useReducedMotion()
  const [tocada, setTocada] = useState<{ key: number; texto: string; x: number } | null>(null)
  const [viajeras, setViajeras] = useState<Viajera[]>([])
  // Gastos que ya conocemos; null mientras cargan
  const conocidos = useRef<Set<string> | null>(null)
  const alterna = useRef(0)
  const sinGastos = gastos.length === 0
  // Mientras haya hormigas con gasto en camino, no salen las de paseo
  const cargadasEnCamino = viajeras.some(v => v.gasto)

  // Al registrar un gasto hormiga, sale el desfile: una hormiga por cada gasto
  // hormiga del periodo (el más viejo primero, el nuevo de último). Marcar un
  // gasto viejo como hormiga no cuenta como registrar.
  useEffect(() => {
    if (!listo) return
    if (!conocidos.current) { conocidos.current = new Set(gastos.map(g => g.id)); return }
    const ahora = Date.now()
    const registrados = gastos.filter(g => !conocidos.current!.has(g.id) && ahora - +new Date(g.createdAt) < RECIEN_MS)
    gastos.forEach(g => conocidos.current!.add(g.id))
    if (registrados.length === 0 || reducir) return
    const fila = [...gastos].reverse()
    const sep = separacionPara(fila.length)
    const tanda = ahora
    // Las cargadas que todavía iban caminando dan paso al desfile nuevo
    setViajeras(v => [...v.filter(x => !x.gasto), ...fila.map((g, i) => ({
      key: `${tanda}-${g.id}`, gasto: g, retraso: 0.4 + i * sep, alto: alterna.current++ % 2 === 1,
    }))])
  }, [gastos, listo, reducir])

  // Cuando no hay gastos por mostrar (o ya pasaron todos): de vez en cuando
  // una sale a pasear, sin nada encima
  useEffect(() => {
    if (reducir || cargadasEnCamino) return
    let t: number
    const siguiente = (espera: number) => {
      t = window.setTimeout(() => {
        sacarVacia()
        siguiente(6000 + Math.random() * 6000)
      }, espera)
    }
    siguiente(sinGastos ? 1200 : 4000)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducir, cargadasEnCamino])

  const sacarVacia = () => setViajeras(v => v.filter(x => !x.gasto).length >= 3 ? v
    : [...v, { key: `vacia-${Date.now()}-${Math.random()}`, gasto: null, retraso: 0, alto: false }])
  const llego = (key: string) => setViajeras(v => v.filter(x => x.key !== key))

  useEffect(() => {
    if (!tocada) return
    const t = window.setTimeout(() => setTocada(null), 1800)
    return () => window.clearTimeout(t)
  }, [tocada])

  const tocarHormiguero = () => { if (!reducir) sacarVacia() }

  return (
    <div className="relative overflow-hidden rounded-[2rem] text-white shadow-[0_30px_60px_-30px_rgba(20,60,40,0.7)]"
      style={{ background: "radial-gradient(420px 220px at 88% 0%, rgba(183,247,209,0.28), transparent 60%), linear-gradient(160deg, #2d6a4f, #1b4332)" }}>
      {/* Brillo de plastilina en el borde */}
      <div className="pointer-events-none absolute inset-0 rounded-[2rem] shadow-[inset_0_-6px_0_rgba(0,0,0,0.18)]" />

      {/* Texto */}
      <div className="relative z-10 flex items-start justify-between gap-3 px-5 pt-5">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-200/80">{tr("Gastos hormiga")}</p>
          <motion.h2 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
            className="text-3xl font-black leading-none mt-1">{tr("Gastos")}</motion.h2>
          <p className="text-[11px] text-white/75 mt-1.5 max-w-[11rem] leading-snug">{tr("Los gastos pequeños también cuentan. Kiri te ayuda a verlos antes de que se coman tus metas.")}</p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[10px] text-white/70">{tr("Este periodo")}</p>
          <OdometerAmount value={total} formatAmount={formatAmount} className="text-2xl font-black text-[#b7f7d1]" />
          <p className="text-[10px] text-white/70">{cantidad === 1 ? tr("1 gasto hormiga") : tr("{0} gastos hormiga", [cantidad])}</p>
        </div>
      </div>

      {/* Escena: suelo, hierba y hormiguero */}
      <div className="relative h-36 mt-1">
        <svg viewBox="0 0 400 140" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-full w-full" aria-hidden>
          <defs>
            <linearGradient id="hhSuelo" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#52b788" />
              <stop offset="1" stopColor="#2d6a4f" />
            </linearGradient>
          </defs>
          <path d="M0 96 Q 90 80 190 92 T 400 84 V 140 H 0 Z" fill="url(#hhSuelo)" opacity="0.95" />
          <path d="M0 108 Q 120 96 220 106 T 400 100 V 140 H 0 Z" fill="#1b4332" opacity="0.35" />
          {[18, 46, 92, 140, 178, 236, 262, 330, 372].map((x, i) => (
            <path key={i} d={`M${x} ${92 - (i % 3) * 2} q -3 -10 -7 -14 M${x} ${92 - (i % 3) * 2} q 1 -12 3 -16 M${x} ${92 - (i % 3) * 2} q 4 -8 9 -11`}
              stroke="#95d5b2" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.8" />
          ))}
        </svg>

        {/* Hormiguero de arcilla (tocarlo saca una hormiga) */}
        <button type="button" onClick={tocarHormiguero} aria-label={tr("Toca el hormiguero")}
          className="absolute bottom-6 right-4 w-32 active:scale-95 transition-transform">
          <motion.svg viewBox="0 0 160 90" className="w-full" aria-hidden
            initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 180, damping: 14 }}>
            <defs>
              <radialGradient id="hhArena" cx=".42" cy=".3" r=".85">
                <stop offset="0" stopColor="#f2c48d" />
                <stop offset=".55" stopColor="#d39a5e" />
                <stop offset="1" stopColor="#a8703f" />
              </radialGradient>
            </defs>
            <ellipse cx="80" cy="84" rx="74" ry="6" fill="#143326" opacity="0.35" />
            <path d="M8 84 C 22 40, 52 14, 80 12 C 110 14, 140 42, 152 84 Z" fill="url(#hhArena)" />
            <path d="M30 60 q 14 -6 26 -2 M98 40 q 12 -4 22 4 M60 30 q 8 -4 16 0" stroke="#b98250" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.6" />
            {[[40, 72], [118, 70], [92, 58], [56, 48], [126, 56], [70, 74]].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={2 + (i % 2)} fill="#c58b55" />
            ))}
            {/* La boca mira hacia la izquierda, por donde salen */}
            <ellipse cx="58" cy="70" rx="15" ry="10" fill="#3b2416" />
            <ellipse cx="58" cy="67" rx="11" ry="6" fill="#24150c" />
          </motion.svg>
        </button>

        {/* Una hormiga por gasto (una sola vez) y las que salen a pasear vacías */}
        {viajeras.map(v => (
          <HormigaViajera
            key={v.key}
            gasto={v.gasto}
            alto={v.alto}
            retraso={v.retraso}
            formatAmount={formatAmount}
            onFin={() => llego(v.key)}
            onTocar={(x) => v.gasto && setTocada({ key: Date.now(), texto: `${nombreBaseGasto(v.gasto.nombre)} · ${formatAmount(v.gasto.monto)}`, x })}
          />
        ))}
        {sinGastos && (
          <span className="absolute bottom-24 right-40 z-10 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-emerald-800 shadow">{tr("Todo tranquilo por aquí")}</span>
        )}
        {/* Con movimiento reducido: una hormiga quieta junto al hormiguero */}
        {reducir && (
          <div className="absolute bottom-7 right-36 z-10">
            <HormigaArcilla size={38} izquierda caminando={false} />
          </div>
        )}

        <AnimatePresence>
          {tocada && (
            <motion.div key={tocada.key}
              initial={{ opacity: 0, y: 8, scale: 0.9, x: "-50%" }} animate={{ opacity: 1, y: -6, scale: 1, x: "-50%" }} exit={{ opacity: 0, y: -18, x: "-50%" }}
              className="absolute top-2 z-20 whitespace-nowrap rounded-full bg-white px-3 py-1 text-[11px] font-bold text-emerald-900 shadow-lg"
              style={{ left: `${Math.min(80, Math.max(20, tocada.x))}%` }}>
              {tocada.texto}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Pie: proyección y enlace al jardín */}
      <div className="relative z-10 flex items-center justify-between gap-2 bg-black/15 px-5 py-2.5">
        <p className="text-[11px] text-white/80">
          {tr("Si sigues así, al año se van")}{" "}
          <strong className="text-[#ffd6a5]">{formatAmount(proyeccionAnual)}</strong>
        </p>
        <Link href="/jardin" className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold hover:bg-white/25 transition-colors">
          <Sprout className="h-3.5 w-3.5" />{tr("Ver en tu árbol")}
        </Link>
      </div>
    </div>
  )
}

/** Nombre corto para la etiqueta que carga la hormiga. */
const corto = (n: string) => { const b = nombreBaseGasto(n); return b.length > 14 ? `${b.slice(0, 13).trimEnd()}…` : b }

/**
 * Una hormiga que sale de la boca, cruza una sola vez y se va por la
 * izquierda. Con gasto: lleva lo que compró en la espalda y su etiqueta
 * (nombre y monto). Sin gasto: va vacía.
 */
function HormigaViajera({ gasto, alto, retraso, formatAmount, onFin, onTocar }: {
  gasto: GastoFila | null
  /** Etiqueta más arriba (una sí y otra no, para que no se monten) */
  alto: boolean
  retraso: number
  formatAmount: (n: number) => string
  onFin: () => void
  onTocar: (xPct: number) => void
}) {
  const Icono = gasto ? iconoDeGasto(gasto.nombre) : null
  // Dónde va (en % del ancho) — para poner el globito encima al tocarla
  const x = useRef(60)
  return (
    <motion.button
      type="button"
      className="absolute bottom-7 z-10 focus:outline-none"
      initial={{ left: "62%", opacity: 0, scale: 0 }}
      animate={{ left: ["62%", "56%", "-14%"], opacity: [0, 1, 1], scale: [0, 1, 1] }}
      transition={{ duration: gasto ? VIAJE : VIAJE * 1.15, delay: retraso, ease: "linear", times: [0, 0.08, 1] }}
      onUpdate={(l) => { const v = parseFloat(String(l.left)); if (!Number.isNaN(v)) x.current = v }}
      onAnimationComplete={onFin}
      onClick={() => onTocar(x.current + 4)}
      aria-label={gasto ? `${nombreBaseGasto(gasto.nombre)} ${formatAmount(gasto.monto)}` : tr("Hormiga paseando")}
      tabIndex={gasto ? 0 : -1}
    >
      {gasto && Icono && (
        <>
          {/* El gasto que hizo: etiqueta colgando de un hilo */}
          <span className={cn("absolute left-1/2 -translate-x-1/2 flex flex-col items-center", alto ? "-top-[2.6rem]" : "-top-6")}>
            <span className="flex items-center gap-1 rounded-full bg-white px-1.5 py-px text-[9px] whitespace-nowrap shadow-md">
              <span className="font-bold text-emerald-900">{corto(gasto.nombre)}</span>
              <span className="font-black text-red-600">-{formatAmount(gasto.monto)}</span>
            </span>
            <span className={cn("w-px bg-white/70", alto ? "h-4" : "h-1")} />
          </span>
          {/* Lo que compró, cargado en la espalda */}
          <span className="absolute -top-1.5 left-[38%] -translate-x-1/2 flex h-5 w-5 items-center justify-center rounded-full bg-amber-50 text-amber-700 shadow ring-2 ring-amber-200/70">
            <Icono className="h-3 w-3" />
          </span>
        </>
      )}
      <HormigaArcilla size={gasto ? 36 : 32} izquierda simple={!gasto} />
    </motion.button>
  )
}
