"use client"

/**
 * Racha: una sola tarjeta con dos rankings que se eligen arriba.
 *  - "Toda Kiri": la comunidad entera (top 10 del servidor). De los demás solo
 *    se ve el primer nombre y la inicial del apellido, sin foto.
 *  - "Mis conexiones": tú y tus conexiones (con foto, mejor racha e insignias).
 * Cada opción muestra tu puesto, para ver de un vistazo dónde vas en las dos.
 * Reemplaza al antiguo "Ranking de hábitos" de Conexiones.
 */
import { useEffect, useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ChevronDown, Crown, Flame, Globe2, Sprout, Users } from "lucide-react"
import { gamificationApi, type RachaGlobal as Datos } from "@/lib/api-client"
import { UserAvatar } from "@/components/social/UserAvatar"
import { cn } from "@/lib/utils"
import { tr } from "@/lib/i18n"

/** Una persona del ranking de tus conexiones (tú incluido) */
export interface RachaConexion {
  id: string
  nombre: string
  avatarUrl?: string | null
  racha: number
  mejor: number
  insignias: number
  esYo?: boolean
}

type Modo = "kiri" | "conexiones"

/** Fila común a los dos rankings */
interface Fila { clave: string; puesto: number; nombre: string; iniciales: string; avatarUrl?: string | null; foto: boolean; racha: number; detalle?: string; esYo: boolean }

const dias = (n: number) => (n === 1 ? tr("1 día") : tr("{0} días", [n]))
const miles = (n: number) => n.toLocaleString("es-CO")
const iniciales = (n: string) => n.trim().split(/\s+/).slice(0, 2).map(p => p[0] ?? "").join("").toUpperCase()

function Llama({ className }: { className?: string }) {
  const reducir = useReducedMotion()
  return (
    <motion.span className={cn("inline-flex", className)} animate={reducir ? undefined : { scale: [1, 1.12, 0.96, 1], rotate: [0, -4, 3, 0] }}
      transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}>
      <Flame className="h-full w-full" />
    </motion.span>
  )
}

function Ficha({ f, className }: { f: Fila; className?: string }) {
  if (f.foto) {
    return <UserAvatar nombre={f.nombre} avatarUrl={f.avatarUrl} className={cn("shrink-0", f.esYo ? "ring-2 ring-white" : "ring-1 ring-white/40", className)} fallbackClassName={cn("font-black text-white", f.esYo ? "bg-kiri-emerald" : "bg-white/25")} />
  }
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-full font-black text-white",
      f.esYo ? "bg-kiri-emerald ring-2 ring-white" : "bg-white/25", className)}>{f.esYo ? tr("Tú") : f.iniciales}</span>
  )
}

/** En Toda Kiri tu nombre va con "(tú)"; en tus conexiones ya dice "Tú" */
const nombreDe = (f: Fila) => (f.esYo && f.nombre !== tr("Tú") ? tr("{0} (tú)", [f.nombre]) : f.nombre)

export function RachaGlobal({ conexiones = [] }: { conexiones?: RachaConexion[] }) {
  const [d, setD] = useState<Datos | null>(null)
  const [modo, setModo] = useState<Modo>("kiri")
  const [verTodos, setVerTodos] = useState(false)
  useEffect(() => {
    let vivo = true
    const cargar = () => gamificationApi.rachaGlobal().then(({ data }) => { if (vivo && data) setD(data) })
    cargar()
    window.addEventListener("focus", cargar)
    return () => { vivo = false; window.removeEventListener("focus", cargar) }
  }, [])

  if (!d) return <div className="h-56 rounded-[28px] bg-muted/40 animate-pulse" />

  // ── Toda Kiri ──
  const filasKiri: Fila[] = d.top.map(p => ({ clave: `k${p.puesto}`, puesto: p.puesto, nombre: p.nombre, iniciales: p.iniciales, foto: false, racha: p.racha, esYo: p.esYo }))
  const yoEnTopKiri = d.top.some(p => p.esYo)

  // ── Mis conexiones (tú incluido): racha, luego mejor racha, luego insignias ──
  const hayConexiones = conexiones.some(c => !c.esYo)
  const filasCon: Fila[] = hayConexiones
    ? [...conexiones]
        .sort((a, b) => b.racha - a.racha || b.mejor - a.mejor || b.insignias - a.insignias)
        .map((c, i) => ({
          clave: `c${c.id}`, puesto: i + 1, nombre: c.esYo ? tr("Tú") : c.nombre.split(" ")[0], iniciales: iniciales(c.nombre),
          avatarUrl: c.avatarUrl, foto: true, racha: c.racha, esYo: !!c.esYo,
          detalle: [c.mejor > 0 ? tr("Mejor {0}", [c.mejor]) : null, c.insignias > 0 ? (c.insignias === 1 ? tr("1 insignia") : tr("{0} insignias", [c.insignias])) : null].filter(Boolean).join(" · "),
        }))
    : []
  const miPuestoCon = filasCon.find(f => f.esYo && f.racha > 0)?.puesto ?? null

  const puestos: Record<Modo, { puesto: number | null; de: number }> = {
    kiri: { puesto: d.yo.puesto, de: d.comunidad.conRacha },
    conexiones: { puesto: miPuestoCon, de: filasCon.length },
  }
  const filas = modo === "kiri" ? filasKiri : filasCon
  const actual = puestos[modo]

  const [primero, segundo, tercero] = filas
  const podio = [segundo, primero, tercero].filter(Boolean) as Fila[]
  const resto = filas.slice(3)
  const alturas: Record<number, number> = { 1: 68, 2: 50, 3: 38 }
  const extraYoKiri = modo === "kiri" && !yoEnTopKiri && !!d.yo.puesto

  const cambiar = (m: Modo) => { setModo(m); setVerTodos(false) }

  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      className="relative overflow-clip rounded-[28px] text-white shadow-xl shadow-orange-900/20"
      style={{ background: "linear-gradient(160deg, #F97316 0%, #E1495E 55%, #7C2D5B 100%)" }}>
      <div aria-hidden className="absolute -top-14 -right-10 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
      <div className="relative p-5 pb-4 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/75 flex items-center gap-1.5"><Llama className="h-3.5 w-3.5" />{tr("Racha de Kiri")}</p>
            <h2 className="text-[17px] font-black leading-tight mt-0.5">
              {modo === "kiri" ? tr("Toda la comunidad, cuidando su árbol") : tr("Tú y tus conexiones")}
            </h2>
          </div>
          <div className="text-right shrink-0">
            {actual.puesto ? (
              <>
                <p className="text-[10px] font-bold uppercase text-white/70">{tr("Tu puesto")}</p>
                <motion.p key={`${modo}-${actual.puesto}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 14 }}
                  className="text-[28px] font-black leading-none">#{miles(actual.puesto)}</motion.p>
                <p className="text-[10px] text-white/75">{tr("de {0}", [miles(actual.de)])}</p>
              </>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[10.5px] font-bold"><Sprout className="h-3 w-3" />{tr("Sin racha hoy")}</span>
            )}
          </div>
        </div>

        {/* Selector: en cada opción, tu puesto */}
        <div role="tablist" className="grid grid-cols-2 gap-1 rounded-2xl bg-black/15 p-1">
          {([
            { m: "kiri" as Modo, t: tr("Toda Kiri"), Icono: Globe2 },
            { m: "conexiones" as Modo, t: tr("Conexiones"), Icono: Users },
          ]).map(({ m, t, Icono }) => {
            const activo = modo === m
            const p = puestos[m].puesto
            return (
              <button key={m} type="button" role="tab" aria-selected={activo} onClick={() => cambiar(m)}
                className={cn("relative z-10 flex items-center justify-center gap-1.5 rounded-xl h-10 px-2 text-[12px] font-bold transition-colors", activo ? "text-[#9A2E4A]" : "text-white/85")}>
                {activo && <motion.span layoutId="racha-modo" className="absolute inset-0 -z-10 rounded-xl bg-white shadow" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                <Icono className="hidden sm:block h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t}</span>
                {p && <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums", activo ? "bg-[#9A2E4A]/10" : "bg-white/20")}>#{miles(p)}</span>}
              </button>
            )
          })}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={modo} initial={{ opacity: 0, x: modo === "kiri" ? -16 : 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: modo === "kiri" ? 16 : -16 }}
            transition={{ duration: 0.22 }} className="space-y-4">

            {/* Podio */}
            {modo === "conexiones" && !hayConexiones ? (
              <p className="text-[12px] text-white/85 leading-snug">{tr("Aún no tienes conexiones. Invita a alguien desde el botón de arriba y compitan por la racha más larga.")}</p>
            ) : podio.length > 0 ? (
              <div className="flex items-end justify-center gap-2.5 pt-1">
                {podio.map((f, i) => (
                  <div key={f.clave} className="flex flex-1 max-w-[110px] flex-col items-center gap-1 min-w-0">
                    {f.puesto === 1 && <motion.span initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }}><Crown className="h-5 w-5 text-amber-200" /></motion.span>}
                    <Ficha f={f} className={f.puesto === 1 ? "h-11 w-11 text-[13px]" : "h-9 w-9 text-[11px]"} />
                    <p className="text-[11px] font-bold truncate max-w-full">{nombreDe(f)}</p>
                    <motion.div initial={{ height: 0 }} animate={{ height: alturas[f.puesto] }} transition={{ type: "spring", stiffness: 140, damping: 16, delay: 0.15 * i }}
                      className={cn("w-full rounded-t-2xl flex flex-col items-center justify-start pt-1.5", f.puesto === 1 ? "bg-white/30" : "bg-white/20")}>
                      <span className="text-[13px] font-black flex items-center gap-0.5"><Flame className="h-3.5 w-3.5" />{f.racha}</span>
                      <span className="text-[9px] text-white/80">{tr("días")}</span>
                    </motion.div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-white/85">{tr("Nadie tiene racha todavía hoy: registra algo y sé el primero.")}</p>
            )}

            {/* Chips */}
            <div className="flex flex-wrap gap-1.5">
              {modo === "kiri" && <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold"><Users className="h-3 w-3" />{tr("{0} cuidaron su árbol hoy", [miles(d.comunidad.cuidaronHoy)])}</span>}
              {modo === "conexiones" && hayConexiones && <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold"><Users className="h-3 w-3" />{filasCon.length - 1 === 1 ? tr("1 conexión") : tr("{0} conexiones", [filasCon.length - 1])}</span>}
              {d.yo.racha > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold"><Flame className="h-3 w-3" />{tr("Tu racha: {0}", [dias(d.yo.racha)])}</span>}
            </div>

            {/* Lista completa */}
            {(resto.length > 0 || extraYoKiri) && (
              <button type="button" onClick={() => setVerTodos(v => !v)} aria-expanded={verTodos}
                className="w-full flex items-center justify-center gap-1 rounded-2xl bg-white/15 h-10 text-[12px] font-bold hover:bg-white/20">
                {verTodos ? tr("Ver menos") : modo === "kiri" ? tr("Ver el top 10") : tr("Ver a todos ({0})", [filas.length])}
                <motion.span animate={{ rotate: verTodos ? 180 : 0 }}><ChevronDown className="h-4 w-4" /></motion.span>
              </button>
            )}
            <AnimatePresence initial={false}>
              {verTodos && (
                <motion.ol initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="space-y-1.5 overflow-hidden">
                  {resto.map((f, i) => (
                    <motion.li key={f.clave} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * i }}
                      className={cn("flex items-center gap-2.5 rounded-2xl px-3 py-2", f.esYo ? "bg-white/30" : "bg-white/10")}>
                      <span className="w-5 text-center text-[12px] font-black text-white/80">{f.puesto}</span>
                      <Ficha f={f} className="h-7 w-7 text-[10px]" />
                      <span className="flex-1 min-w-0">
                        <span className="block truncate text-[12.5px] font-bold">{nombreDe(f)}</span>
                        {f.detalle && <span className="block truncate text-[10px] text-white/70">{f.detalle}</span>}
                      </span>
                      <span className="text-[12px] font-black flex items-center gap-0.5"><Flame className="h-3.5 w-3.5" />{dias(f.racha)}</span>
                    </motion.li>
                  ))}
                  {extraYoKiri && (
                    <li className="flex items-center gap-2.5 rounded-2xl px-3 py-2 bg-white/30">
                      <span className="min-w-5 text-center text-[12px] font-black">{miles(d.yo.puesto!)}</span>
                      <span className="h-7 w-7 rounded-full bg-kiri-emerald ring-2 ring-white flex items-center justify-center text-[10px] font-black">{tr("Tú")}</span>
                      <span className="flex-1 min-w-0 truncate text-[12.5px] font-bold">{tr("Tú")}</span>
                      <span className="text-[12px] font-black flex items-center gap-0.5"><Flame className="h-3.5 w-3.5" />{dias(d.yo.racha)}</span>
                    </li>
                  )}
                </motion.ol>
              )}
            </AnimatePresence>
          </motion.div>
        </AnimatePresence>

        <p className="text-[10.5px] text-white/75 leading-snug">
          {modo === "kiri"
            ? tr("Registra algo cada día para subir: cada día de racha le da XP a tu árbol. Solo se ve tu primer nombre y la inicial de tu apellido.")
            : tr("Registra algo cada día para subir: cada día de racha le da XP a tu árbol.")}{" "}
          <Link href="/racha" className="font-bold underline underline-offset-2">{tr("Ver mi racha")}</Link>
        </p>
      </div>
    </motion.section>
  )
}
