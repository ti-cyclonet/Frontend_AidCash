"use client"

/**
 * Cofre de regalo al entrar a la app.
 *
 * Cuando una conexión de Social le regala un cofre a alguien, la próxima vez
 * que esa persona abre Kiri le sale el cofre cayendo con brillo y destellos:
 * "Laura te regaló un cofre raro". Con "Ir a mi árbol" va al jardín con ese
 * cofre en la isla para abrirlo ahí (el premio lo sortea el servidor al
 * abrirlo); con "Ahora no" sigue usando la app y el cofre queda guardado.
 *
 * Cada cofre se anuncia una sola vez por dispositivo (los ids ya mostrados se
 * guardan en localStorage). La consulta es liviana (GET
 * /gamification/jardin/cofres/regalados) y se repite al volver a la app.
 */
import { useCallback, useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Sparkles, TreePine } from "lucide-react"
import { gamificationApi, getUserId } from "@/lib/api-client"
import { vibrar } from "@/lib/nativo"
import { tr } from "@/lib/i18n"

type TipoCofre = "comun" | "raro" | "legendario"
interface CofreRegalo { id: string; tipo: TipoCofre; createdAt: string; de: string | null }

/** Colores del cofre y del brillo de fondo según el tipo. */
const ASPECTO: Record<TipoCofre, { nombre: string; madera: string; maderaOscura: string; metal: string; brillo: string; fondo: string }> = {
  comun: { nombre: "Cofre común", madera: "#b7773b", maderaOscura: "#8a5426", metal: "#f2c14e", brillo: "rgba(252,211,77,.55)", fondo: "from-amber-950 via-slate-950 to-slate-950" },
  raro: { nombre: "Cofre raro", madera: "#3b6fd1", maderaOscura: "#284f9e", metal: "#dbe7ff", brillo: "rgba(96,165,250,.6)", fondo: "from-blue-950 via-slate-950 to-slate-950" },
  legendario: { nombre: "Cofre legendario", madera: "#7c3aed", maderaOscura: "#5b21b6", metal: "#fcd34d", brillo: "rgba(250,204,21,.65)", fondo: "from-violet-950 via-slate-950 to-slate-950" },
}

const claveVistos = (userId: string) => `kiri_cofres_regalo_vistos_${userId}`
function leerVistos(userId: string): string[] {
  try { return JSON.parse(localStorage.getItem(claveVistos(userId)) ?? "[]") as string[] } catch { return [] }
}
function marcarVistos(userId: string, ids: string[]) {
  try {
    // Solo se guardan los últimos 50: un cofre abierto ya no vuelve a aparecer en la consulta
    const todos = Array.from(new Set([...leerVistos(userId), ...ids])).slice(-50)
    localStorage.setItem(claveVistos(userId), JSON.stringify(todos))
  } catch { /* sin storage */ }
}

/** Destellos que suben alrededor del cofre (posiciones fijas para que no salten entre renders). */
const DESTELLOS = Array.from({ length: 16 }, (_, i) => ({
  x: Math.round(Math.sin(i * 2.4) * 130),
  y: 40 + ((i * 37) % 90),
  tam: 8 + ((i * 7) % 10),
  retraso: (i * 0.23) % 2.6,
  dur: 2.2 + ((i * 13) % 10) / 10,
}))

function DibujoCofre({ tipo, entreabierto }: { tipo: TipoCofre; entreabierto: boolean }) {
  const a = ASPECTO[tipo]
  return (
    <svg viewBox="0 0 200 170" className="h-full w-full overflow-visible" aria-hidden>
      {/* sombra en el piso */}
      <ellipse cx="100" cy="160" rx="72" ry="9" fill="rgba(0,0,0,.35)" />
      {/* luz que se escapa por la rendija de la tapa */}
      <motion.path
        d="M42 78 L158 78 L188 20 L12 20 Z"
        fill={a.brillo}
        initial={{ opacity: 0 }}
        animate={{ opacity: entreabierto ? [0.15, 0.6, 0.15] : 0 }}
        transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
        style={{ filter: "blur(6px)" }}
      />
      {/* cuerpo */}
      <rect x="30" y="78" width="140" height="78" rx="10" fill={a.madera} stroke={a.maderaOscura} strokeWidth="3" />
      <rect x="30" y="78" width="140" height="78" rx="10" fill="url(#vetas)" opacity=".25" />
      <rect x="30" y="138" width="140" height="18" rx="8" fill={a.maderaOscura} opacity=".55" />
      {/* bandas de metal */}
      <rect x="50" y="78" width="14" height="78" fill={a.metal} />
      <rect x="136" y="78" width="14" height="78" fill={a.metal} />
      <rect x="30" y="78" width="140" height="8" fill={a.metal} opacity=".9" />
      {/* cerradura */}
      <rect x="86" y="90" width="28" height="32" rx="6" fill={a.metal} stroke={a.maderaOscura} strokeWidth="2" />
      <circle cx="100" cy="102" r="5" fill={a.maderaOscura} />
      <rect x="98" y="104" width="4" height="10" rx="2" fill={a.maderaOscura} />
      {/* tapa: se levanta un poquito, como si algo empujara desde adentro */}
      {/* tapa con bisagra a la izquierda (abajo-izquierda de su caja) */}
      <motion.g
        style={{ originX: 0, originY: 1 }}
        animate={entreabierto ? { rotate: [0, -7, 0, -4, 0] } : { rotate: 0 }}
        transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 0.6, ease: "easeInOut" }}
      >
        <path d="M26 78 L26 52 Q26 18 100 18 Q174 18 174 52 L174 78 Z" fill={a.madera} stroke={a.maderaOscura} strokeWidth="3" />
        <path d="M26 78 L26 52 Q26 18 100 18 Q174 18 174 52 L174 78 Z" fill="#fff" opacity=".12" />
        <path d="M26 78 L26 52 Q26 18 100 18 Q174 18 174 52 L174 78 Z" fill="url(#vetas)" opacity=".25" />
        <path d="M30 62 Q30 30 100 30" stroke="rgba(255,255,255,.35)" strokeWidth="5" fill="none" strokeLinecap="round" />
        <rect x="50" y="20" width="14" height="58" fill={a.metal} />
        <rect x="136" y="20" width="14" height="58" fill={a.metal} />
        <rect x="26" y="70" width="148" height="8" fill={a.metal} opacity=".9" />
        {/* borde oscuro donde cierra la tapa */}
        <rect x="26" y="76" width="148" height="4" rx="2" fill={a.maderaOscura} />
      </motion.g>
      <defs>
        <pattern id="vetas" width="20" height="10" patternUnits="userSpaceOnUse">
          <path d="M0 5 Q5 2 10 5 T20 5" stroke="#000" strokeWidth="1" fill="none" opacity=".5" />
        </pattern>
      </defs>
    </svg>
  )
}

export function CofreRegaloBienvenida() {
  const router = useRouter()
  const pathname = usePathname()
  const reducido = useReducedMotion()
  const [cofres, setCofres] = useState<CofreRegalo[]>([])
  const [entreabierto, setEntreabierto] = useState(false)
  const consultando = useRef(false)
  const reintento = useRef<number | null>(null)

  const revisar = useCallback(async (intento = 0) => {
    const userId = getUserId()
    if (!userId || consultando.current) return
    // No se pone encima de otra ventana que esté pidiendo algo (términos, contraseña,
    // bienvenida…): espera a que la cierren y vuelve a mirar
    if (document.querySelector('[role="dialog"], [role="alertdialog"]')) {
      if (reintento.current) window.clearTimeout(reintento.current)
      if (intento < 40) reintento.current = window.setTimeout(() => revisar(intento + 1), 3000)
      return
    }
    consultando.current = true
    const { data } = await gamificationApi.cofresRegalados()
    consultando.current = false
    if (!data) return
    const vistos = new Set(leerVistos(userId))
    const nuevos = data.cofres.filter(c => !vistos.has(c.id))
    if (nuevos.length) setCofres(nuevos)
  }, [])

  useEffect(() => {
    // Un momento después de entrar, para no chocar con lo que carga la pantalla
    const t = window.setTimeout(() => revisar(), 2500)
    const alVolver = () => { if (document.visibilityState === "visible") revisar() }
    document.addEventListener("visibilitychange", alVolver)
    return () => {
      window.clearTimeout(t)
      if (reintento.current) window.clearTimeout(reintento.current)
      document.removeEventListener("visibilitychange", alVolver)
    }
  }, [revisar])

  const visible = cofres.length > 0
  useEffect(() => {
    if (!visible) { setEntreabierto(false); return }
    vibrar("logro")
    const t = window.setTimeout(() => setEntreabierto(true), 900)
    return () => window.clearTimeout(t)
  }, [visible])

  // El más valioso va al frente; los demás se cuentan
  const orden: TipoCofre[] = ["legendario", "raro", "comun"]
  const principal = [...cofres].sort((x, y) => orden.indexOf(x.tipo) - orden.indexOf(y.tipo))[0]

  const cerrar = () => {
    const userId = getUserId()
    if (userId) marcarVistos(userId, cofres.map(c => c.id))
    setCofres([])
  }
  const irAlArbol = () => {
    const tipo = principal?.tipo
    cerrar()
    if (!tipo) return
    // En el jardín ya abierto se avisa por evento; si no, se llega con el cofre elegido
    if (pathname?.startsWith("/jardin")) window.dispatchEvent(new CustomEvent("kiri:ver-cofre", { detail: { tipo } }))
    else router.push(`/jardin?cofre=${tipo}`)
  }

  const a = principal ? ASPECTO[principal.tipo] : ASPECTO.comun
  const otros = cofres.length - 1

  return (
    <AnimatePresence>
      {visible && principal && (
        <motion.div
          key="cofre-regalo"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="cofre-regalo-titulo"
          className={`fixed inset-0 z-[75] flex flex-col items-center justify-center overflow-hidden bg-gradient-to-b ${a.fondo} px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-white`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
        >
          {/* rayos de luz girando detrás del cofre */}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-[38%] h-[640px] w-[640px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-60"
            style={{ background: `repeating-conic-gradient(from 0deg, ${a.brillo} 0deg 9deg, transparent 9deg 24deg)`, maskImage: "radial-gradient(circle, #000 0%, transparent 62%)", WebkitMaskImage: "radial-gradient(circle, #000 0%, transparent 62%)" }}
            animate={reducido ? undefined : { rotate: 360 }}
            transition={{ duration: 40, repeat: Infinity, ease: "linear" }}
          />
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-[36%] h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-90 blur-3xl" style={{ background: a.brillo }} />

          <div className="relative flex w-full max-w-sm flex-col items-center">
            <motion.p
              className="mb-2 flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-widest text-white/85"
              initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
            >
              <Sparkles className="h-3.5 w-3.5" />{tr("¡Te llegó un regalo!")}
            </motion.p>

            {/* el cofre cae, rebota y se queda flotando */}
            <div className="relative h-52 w-60">
              {!reducido && DESTELLOS.map((d, i) => (
                <motion.span
                  key={i}
                  aria-hidden
                  className="absolute left-1/2 top-1/2 rounded-full"
                  style={{ width: d.tam, height: d.tam, marginLeft: d.x, background: `radial-gradient(circle, #fff 0%, ${a.brillo} 45%, transparent 70%)` }}
                  initial={{ opacity: 0, y: d.y }}
                  animate={{ opacity: [0, 1, 0], y: [d.y, d.y - 150], scale: [0.6, 1.1, 0.4] }}
                  transition={{ delay: 1 + d.retraso, duration: d.dur, repeat: Infinity, ease: "easeOut" }}
                />
              ))}
              <motion.div
                className="absolute inset-0"
                initial={reducido ? { opacity: 0 } : { y: -420, rotate: -14, scale: 0.7 }}
                animate={reducido ? { opacity: 1 } : { y: 0, rotate: 0, scale: 1 }}
                transition={reducido ? { duration: 0.3 } : { type: "spring", stiffness: 140, damping: 11, mass: 0.9 }}
              >
                <motion.div
                  className="h-full w-full"
                  animate={reducido || !entreabierto ? undefined : { y: [0, -8, 0], rotate: [0, -2, 2, 0] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                >
                  <DibujoCofre tipo={principal.tipo} entreabierto={entreabierto && !reducido} />
                </motion.div>
              </motion.div>
            </div>

            <motion.div className="mt-4 text-center" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}>
              <h2 id="cofre-regalo-titulo" className="text-2xl font-black leading-tight">
                {principal.de
                  ? tr("{0} te regaló un {1}", [principal.de, tr(a.nombre).toLowerCase()])
                  : tr("Te regalaron un {0}", [tr(a.nombre).toLowerCase()])}
              </h2>
              <p className="mt-2 text-sm text-white/75">{tr("Ábrelo en tu árbol para ver qué te tocó: monedas y, con suerte, algo nuevo para tu isla.")}</p>
              {otros > 0 && (
                <p className="mt-2 text-xs font-bold text-white/85">{otros === 1 ? tr("Y tienes 1 cofre más de regalo esperándote.") : tr("Y tienes {0} cofres más de regalo esperándote.", [otros])}</p>
              )}
            </motion.div>

            <motion.div className="mt-7 flex w-full flex-col gap-2.5" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.95 }}>
              <button
                type="button"
                onClick={irAlArbol}
                autoFocus
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-base font-extrabold text-slate-900 shadow-lg shadow-black/30 transition-transform active:scale-[.98]"
              >
                <TreePine className="h-5 w-5 text-emerald-600" />{tr("Ir a mi árbol a abrirlo")}
              </button>
              <button
                type="button"
                onClick={cerrar}
                className="h-11 w-full rounded-2xl text-sm font-bold text-white/75 hover:text-white"
              >
                {tr("Ahora no, lo abro después")}
              </button>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
