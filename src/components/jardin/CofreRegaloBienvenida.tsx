"use client"

/**
 * Aviso de cofre nuevo, a pantalla completa.
 *
 * Sale cuando recibe un cofre: se lo regaló una conexión de Social, saldó una
 * deuda, subió de nivel, completó semanas del plan, llegó el del mes o un amigo
 * invitado ya usa Kiri. El cofre es el mismo modelo 3D de la isla (VistaCofre):
 * cae, rebota y la luz se le escapa. Con "Ir a mi árbol" va al jardín con ese
 * cofre en la isla para abrirlo ahí (el premio lo sortea el servidor al
 * abrirlo); con "Ahora no" sigue usando la app y el cofre queda guardado.
 *
 * Cada cofre se anuncia una sola vez por dispositivo (los ids ya mostrados se
 * guardan en localStorage). La consulta es liviana (GET
 * /gamification/jardin/cofres/regalados) y se repite al volver a la app, al
 * saldar una deuda y cuando el Jardín detecta un cofre nuevo (EVENTO_COFRE).
 */
import { useCallback, useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Sparkles, TreePine } from "lucide-react"
import { gamificationApi, getUserId } from "@/lib/api-client"
import { vibrar } from "@/lib/nativo"
import { GARDEN_EVENT_COFRE, GARDEN_EVENT_MONEDAS } from "@/lib/garden-events"
import { vistaPrevia } from "@/components/jardin/arbol3d/motor/vistaPrevia"
import { VistaCofre, type TipoCofre } from "@/components/jardin/VistaCofre"
import { tr } from "@/lib/i18n"

interface CofreRecibido { id: string; tipo: TipoCofre; origen: string; createdAt: string; de: string | null }

/** Nombre y luz de fondo según el tipo. */
const ASPECTO: Record<TipoCofre, { nombre: string; brillo: string; fondo: string }> = {
  comun: { nombre: "Cofre común", brillo: "rgba(252,196,96,.5)", fondo: "from-[#5a3413] via-[#24150a] to-[#0d0906]" },
  raro: { nombre: "Cofre raro", brillo: "rgba(96,175,255,.55)", fondo: "from-[#16409c] via-[#0b1c4a] to-[#060b1c]" },
  legendario: { nombre: "Cofre legendario", brillo: "rgba(255,205,84,.6)", fondo: "from-[#5a24ad] via-[#24104d] to-[#0c0618]" },
}
/** Rayos de borde suave: el degradado entra y sale poco a poco, sin filos dentados. */
const rayos = (color: string) => `repeating-conic-gradient(from 0deg, transparent 0deg, ${color} 7deg, transparent 14deg, transparent 24deg)`

/** Qué pasó, según de dónde salió el cofre. */
function titulo(c: CofreRecibido) {
  const cofre = tr(ASPECTO[c.tipo].nombre).toLowerCase()
  switch (c.origen) {
    case "deuda": return tr("Saldaste una deuda y ganaste un {0}", [cofre])
    case "nivel": return tr("Tu árbol subió de nivel y te dio un {0}", [cofre])
    case "semanas": return tr("Lograste 4 semanas de tu plan y ganaste un {0}", [cofre])
    case "suscriptor": return tr("Llegó tu {0} del mes", [cofre])
    case "invitado": return tr("Tu amigo ya usa Kiri y ganaste un {0}", [cofre])
    default: return c.de ? tr("{0} te regaló un {1}", [c.de, cofre]) : tr("Te regalaron un {0}", [cofre])
  }
}

const ORDEN: TipoCofre[] = ["legendario", "raro", "comun"]
const masValioso = (lista: CofreRecibido[]) => [...lista].sort((x, y) => ORDEN.indexOf(x.tipo) - ORDEN.indexOf(y.tipo))[0]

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

export function CofreRegaloBienvenida() {
  const router = useRouter()
  const pathname = usePathname()
  const reducido = useReducedMotion()
  const [cofres, setCofres] = useState<CofreRecibido[]>([])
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
    const { data } = await gamificationApi.cofresRecibidos()
    consultando.current = false
    if (!data) return
    const vistos = new Set(leerVistos(userId))
    const nuevos = data.cofres.filter(c => !vistos.has(c.id))
    if (!nuevos.length) return
    // La imagen se arma antes de mostrar el aviso: el cofre cae completo desde el primer cuadro
    await vistaPrevia("cofre", masValioso(nuevos).tipo, true)
    setCofres(nuevos)
  }, [])

  useEffect(() => {
    // Un momento después de entrar, para no chocar con lo que carga la pantalla
    const t = window.setTimeout(() => revisar(), 2500)
    const alVolver = () => { if (document.visibilityState === "visible") revisar() }
    document.addEventListener("visibilitychange", alVolver)
    // Recién ganado: se espera a que el servidor lo guarde y a que cierre lo que esté en pantalla
    const esperas = new Set<number>()
    const pronto = (ms: number) => { const id = window.setTimeout(() => { esperas.delete(id); revisar() }, ms); esperas.add(id) }
    const alGanar = () => pronto(900)
    const alPagar = (e: Event) => { if ((e as CustomEvent<{ motivo?: string }>).detail?.motivo === "deuda") pronto(2000) }
    window.addEventListener(GARDEN_EVENT_COFRE, alGanar)
    window.addEventListener(GARDEN_EVENT_MONEDAS, alPagar)
    return () => {
      window.clearTimeout(t)
      if (reintento.current) window.clearTimeout(reintento.current)
      document.removeEventListener("visibilitychange", alVolver)
      window.removeEventListener(GARDEN_EVENT_COFRE, alGanar)
      window.removeEventListener(GARDEN_EVENT_MONEDAS, alPagar)
      esperas.forEach(id => window.clearTimeout(id))
    }
  }, [revisar])

  const visible = cofres.length > 0
  useEffect(() => {
    if (visible) vibrar("logro")
  }, [visible])

  // El más valioso va al frente; los demás se cuentan
  const principal = cofres.length ? masValioso(cofres) : null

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
            className="pointer-events-none absolute left-1/2 top-[38%] h-[640px] w-[640px] rounded-full opacity-60"
            style={{ x: "-50%", y: "-50%", background: rayos(a.brillo), maskImage: "radial-gradient(circle, #000 0%, transparent 62%)", WebkitMaskImage: "radial-gradient(circle, #000 0%, transparent 62%)" }}
            animate={reducido ? undefined : { rotate: 360 }}
            transition={{ duration: 40, repeat: Infinity, ease: "linear" }}
          />
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-[38%] h-[460px] w-[460px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: `radial-gradient(circle, ${a.brillo} 0%, transparent 68%)` }} />

          <div className="relative flex w-full max-w-sm flex-col items-center">
            <motion.p
              className="mb-2 flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-widest text-white/85"
              initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
            >
              <Sparkles className="h-3.5 w-3.5" />{principal.origen === "regalo" ? tr("¡Te llegó un regalo!") : tr("¡Cofre nuevo!")}
            </motion.p>

            {/* el cofre cae, rebota y se queda flotando */}
            <div className="relative h-64 w-64">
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
                  animate={reducido ? undefined : { y: [0, -9, 0], rotate: [0, -2.5, 2.5, 0] }}
                  transition={{ delay: 1, duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                >
                  <VistaCofre tipo={principal.tipo} grande className="h-full w-full drop-shadow-[0_18px_22px_rgba(0,0,0,.45)]" />
                </motion.div>
              </motion.div>
            </div>

            <motion.div className="mt-4 text-center" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}>
              <h2 id="cofre-regalo-titulo" className="text-balance text-2xl font-black leading-tight">
                {titulo(principal)}
              </h2>
              <p className="mt-2 text-balance text-sm text-white/75">{principal.tipo === "comun" ? tr("Ábrelo en tu árbol para ver cuántas monedas te tocaron.") : tr("Ábrelo en tu árbol para ver qué te tocó: monedas y, con suerte, algo nuevo para tu isla.")}</p>
              {otros > 0 && (
                <p className="mt-2 text-xs font-bold text-white/85">{otros === 1 ? tr("Y tienes 1 cofre más esperándote.") : tr("Y tienes {0} cofres más esperándote.", [otros])}</p>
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
