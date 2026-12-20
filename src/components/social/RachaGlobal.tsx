"use client"

/**
 * Racha de Kiri: el ranking de rachas de TODA la comunidad (la de amigos sigue
 * en Conexiones). Podio animado con los 3 primeros, tu puesto y cuántas
 * personas cuidaron su árbol hoy. De los demás solo se ve el primer nombre y
 * la inicial del apellido, sin foto.
 */
import { useEffect, useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ChevronDown, Crown, Flame, Sprout, Users } from "lucide-react"
import { gamificationApi, type PuestoRacha, type RachaGlobal as Datos } from "@/lib/api-client"
import { cn } from "@/lib/utils"
import { tr } from "@/lib/i18n"

const dias = (n: number) => (n === 1 ? tr("1 día") : tr("{0} días", [n]))
const miles = (n: number) => n.toLocaleString("es-CO")

function Llama({ className }: { className?: string }) {
  const reducir = useReducedMotion()
  return (
    <motion.span className={cn("inline-flex", className)} animate={reducir ? undefined : { scale: [1, 1.12, 0.96, 1], rotate: [0, -4, 3, 0] }}
      transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}>
      <Flame className="h-full w-full" />
    </motion.span>
  )
}

function Ficha({ p, className }: { p: PuestoRacha; className?: string }) {
  return (
    <span className={cn("flex items-center justify-center rounded-full font-black text-white",
      p.esYo ? "bg-kiri-emerald ring-2 ring-white" : "bg-white/25", className)}>{p.esYo ? tr("Tú") : p.iniciales}</span>
  )
}

export function RachaGlobal() {
  const [d, setD] = useState<Datos | null>(null)
  const [verTodos, setVerTodos] = useState(false)
  useEffect(() => {
    let vivo = true
    const cargar = () => gamificationApi.rachaGlobal().then(({ data }) => { if (vivo && data) setD(data) })
    cargar()
    window.addEventListener("focus", cargar)
    return () => { vivo = false; window.removeEventListener("focus", cargar) }
  }, [])

  if (!d) return <div className="h-48 rounded-[28px] bg-muted/40 animate-pulse" />

  const [primero, segundo, tercero] = d.top
  const podio = [segundo, primero, tercero].filter(Boolean) as PuestoRacha[]
  const resto = d.top.slice(3)
  const alturas: Record<number, number> = { 1: 68, 2: 50, 3: 38 }
  const yoEnTop = d.top.some(p => p.esYo)

  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-[28px] text-white shadow-xl shadow-orange-900/20"
      style={{ background: "linear-gradient(160deg, #F97316 0%, #E1495E 55%, #7C2D5B 100%)" }}>
      <div aria-hidden className="absolute -top-14 -right-10 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
      <div className="relative p-5 pb-4 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/75 flex items-center gap-1.5"><Llama className="h-3.5 w-3.5" />{tr("Racha de Kiri")}</p>
            <h2 className="text-[17px] font-black leading-tight mt-0.5">{tr("Toda la comunidad, cuidando su árbol")}</h2>
          </div>
          <div className="text-right shrink-0">
            {d.yo.puesto ? (
              <>
                <p className="text-[10px] font-bold uppercase text-white/70">{tr("Tu puesto")}</p>
                <motion.p key={d.yo.puesto} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 14 }}
                  className="text-[28px] font-black leading-none">#{miles(d.yo.puesto)}</motion.p>
                <p className="text-[10px] text-white/75">{tr("de {0}", [miles(d.comunidad.conRacha)])}</p>
              </>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[10.5px] font-bold"><Sprout className="h-3 w-3" />{tr("Sin racha hoy")}</span>
            )}
          </div>
        </div>

        {/* Podio */}
        {podio.length > 0 ? (
          <div className="flex items-end justify-center gap-2.5 pt-1">
            {podio.map((p, i) => (
              <div key={p.puesto} className="flex flex-1 max-w-[110px] flex-col items-center gap-1 min-w-0">
                {p.puesto === 1 && <motion.span initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }}><Crown className="h-5 w-5 text-amber-200" /></motion.span>}
                <Ficha p={p} className={p.puesto === 1 ? "h-11 w-11 text-[13px]" : "h-9 w-9 text-[11px]"} />
                <p className="text-[11px] font-bold truncate max-w-full">{p.esYo ? tr("{0} (tú)", [p.nombre]) : p.nombre}</p>
                <motion.div initial={{ height: 0 }} animate={{ height: alturas[p.puesto] }} transition={{ type: "spring", stiffness: 140, damping: 16, delay: 0.15 * i }}
                  className={cn("w-full rounded-t-2xl flex flex-col items-center justify-start pt-1.5", p.puesto === 1 ? "bg-white/30" : "bg-white/20")}>
                  <span className="text-[13px] font-black flex items-center gap-0.5"><Flame className="h-3.5 w-3.5" />{p.racha}</span>
                  <span className="text-[9px] text-white/80">{tr("días")}</span>
                </motion.div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[12px] text-white/85">{tr("Nadie tiene racha todavía hoy: registra algo y sé el primero.")}</p>
        )}

        {/* Comunidad */}
        <div className="flex flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold"><Users className="h-3 w-3" />{tr("{0} cuidaron su árbol hoy", [miles(d.comunidad.cuidaronHoy)])}</span>
          {d.yo.racha > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold"><Flame className="h-3 w-3" />{tr("Tu racha: {0}", [dias(d.yo.racha)])}</span>}
        </div>

        {(resto.length > 0 || (!yoEnTop && d.yo.puesto)) && (
          <button type="button" onClick={() => setVerTodos(v => !v)} aria-expanded={verTodos}
            className="w-full flex items-center justify-center gap-1 rounded-2xl bg-white/15 h-10 text-[12px] font-bold hover:bg-white/20">
            {verTodos ? tr("Ver menos") : tr("Ver el top 10")}
            <motion.span animate={{ rotate: verTodos ? 180 : 0 }}><ChevronDown className="h-4 w-4" /></motion.span>
          </button>
        )}
        <AnimatePresence initial={false}>
          {verTodos && (
            <motion.ol initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="space-y-1.5 overflow-hidden">
              {resto.map((p, i) => (
                <motion.li key={p.puesto} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * i }}
                  className={cn("flex items-center gap-2.5 rounded-2xl px-3 py-2", p.esYo ? "bg-white/30" : "bg-white/10")}>
                  <span className="w-5 text-center text-[12px] font-black text-white/80">{p.puesto}</span>
                  <Ficha p={p} className="h-7 w-7 text-[10px]" />
                  <span className="flex-1 min-w-0 truncate text-[12.5px] font-bold">{p.esYo ? tr("{0} (tú)", [p.nombre]) : p.nombre}</span>
                  <span className="text-[12px] font-black flex items-center gap-0.5"><Flame className="h-3.5 w-3.5" />{dias(p.racha)}</span>
                </motion.li>
              ))}
              {!yoEnTop && d.yo.puesto && (
                <li className="flex items-center gap-2.5 rounded-2xl px-3 py-2 bg-white/30">
                  <span className="min-w-5 text-center text-[12px] font-black">{miles(d.yo.puesto)}</span>
                  <span className="h-7 w-7 rounded-full bg-kiri-emerald ring-2 ring-white flex items-center justify-center text-[10px] font-black">{tr("Tú")}</span>
                  <span className="flex-1 min-w-0 truncate text-[12.5px] font-bold">{tr("Tú")}</span>
                  <span className="text-[12px] font-black flex items-center gap-0.5"><Flame className="h-3.5 w-3.5" />{dias(d.yo.racha)}</span>
                </li>
              )}
            </motion.ol>
          )}
        </AnimatePresence>

        <p className="text-[10.5px] text-white/75 leading-snug">
          {tr("Registra algo cada día para subir: cada día de racha le da XP a tu árbol. Solo se ve tu primer nombre y la inicial de tu apellido.")}{" "}
          <Link href="/racha" className="font-bold underline underline-offset-2">{tr("Ver mi racha")}</Link>
        </p>
      </div>
    </motion.section>
  )
}
