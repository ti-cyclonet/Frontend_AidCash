"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import { usePathname, useRouter } from "next/navigation"
import {
  X, Send, Mic, Loader2, Sparkles, CheckCircle2, AlertTriangle, ScanLine, Camera, Upload,
  Calculator, ArrowRight, Keyboard, RotateCcw, ListChecks, Lock,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { useAppContext } from "@/lib/app-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import dynamic from "next/dynamic"
import type { EscenarioAhorro } from "@/components/recommendations/savings-simulator"
import { SimulacionCard } from "@/components/coach/SimulacionCard"
import { getPeriodData } from "@/lib/period-filter"
import { calculateBudgetAllocation } from "@/lib/budget-logic"
import { resizeImageToDataUrl } from "@/lib/avatar-upload"
import { AccionesReview } from "@/components/coach/AccionesReview"
import {
  iaApi, useDestinos, useEjecutarAcciones, faltantes, conFechaDelRecibo, pantallaActual,
  type Accion, type RespuestaRecibo, type UsoIA, type UsoIAMes, type SimulacionIA,
} from "@/lib/kiri-acciones"
import { usePlan } from "@/lib/plan-context"
import { avisarLimitada } from "@/components/plan/VersionLimitada"
import { tr } from "@/lib/i18n"

// Los simuladores traen la librería de gráficas (recharts): se cargan solo cuando el
// coach abre uno, no en cada pantalla donde está el botón del coach.
const DebtSimulator = dynamic(() => import("@/components/recommendations/debt-simulator").then(m => m.DebtSimulator), { ssr: false })
const SavingsSimulator = dynamic(() => import("@/components/recommendations/savings-simulator").then(m => m.SavingsSimulator), { ssr: false })
import { unirFrases, esIOS, esAndroid } from "@/lib/dictado-voz"
import { debeGrabar, puedeGrabar, iniciarGrabacion, type Grabacion } from "@/lib/grabadora-voz"
import { AnimatePresence, motion } from "framer-motion"
import { EscenaVoz, MascotaKiri, Celebracion, ReciboAnimado, FotoEscaneando, FrasesCiclo, EJEMPLOS_DICTADO } from "@/components/coach/VozYEscaner"
import { OdometerAmount } from "@/components/ui/odometer-amount"
import { BotonCoach, KiriPensando, AvatarKiri, FONDO_MASCOTA } from "@/components/coach/CoachVivo"

/** "Te quedan 7 mensajes este mes" (nada si es ilimitado o aún no se sabe). */
function CuotaIA({ uso, que }: { uso?: UsoIA | null; que: string }) {
  if (!uso || uso.ilimitado || uso.restantes == null) return null
  const poco = uso.restantes <= Math.max(1, Math.round(uso.limite * 0.2))
  return (
    <span className={cn("min-w-0 truncate text-[10px] font-bold tabular-nums", uso.restantes === 0 ? "text-destructive" : poco ? "text-amber-600" : "text-muted-foreground")}>
      {uso.restantes === 0 ? tr("Sin {0} este mes", [tr(que)]) : tr("Te quedan {0} {1} este mes", [uso.restantes, tr(que)])}
    </span>
  )
}

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * Kiri Coach — chat, dictado por voz y escáner de recibos
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Los tres usan la IA del backend (/api/ai/*, con login), que recibe los datos
 * reales del usuario y el manual completo de la app, y devuelve "acciones"
 * (registrar un gasto, un ingreso, pagar una obligación, ahorrar, crear una
 * categoría/deuda/gasto fijo/bolsillo, "Me deben"…). Las acciones se muestran
 * en tarjetas editables y solo se guardan cuando el usuario confirma.
 */

type EstadoAcciones = "pendiente" | "guardando" | "guardado" | "descartado"
interface Msg {
  id: string
  role: "user" | "assistant"
  texto: string
  error?: boolean
  acciones?: Accion[]
  estado?: EstadoAcciones
  errores?: Record<string, string>
  resultado?: string
  sugerencias?: string[]
  ir?: { ruta: string; etiqueta: string } | null
  simulacion?: SimulacionIA | null
}

const nuevoId = () => Math.random().toString(36).slice(2, 10)

// ─── Texto con **negritas** y listas ──────────────────────────────────────────
function TextoCoach({ texto, vivo }: { texto: string; vivo?: boolean }) {
  const negritas = (linea: string) => linea.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong>
      : p.length > 1 && p.startsWith("`") && p.endsWith("`") ? <code key={i} className="rounded bg-kiri-emerald/10 px-1 py-0.5 text-[12px] font-semibold text-kiri-emerald">{p.slice(1, -1)}</code>
      : <span key={i}>{p}</span>)
  const lineas = texto.split("\n")
  const entra = (i: number) => vivo ? { initial: { opacity: 0, y: 6, filter: "blur(3px)" }, animate: { opacity: 1, y: 0, filter: "blur(0px)" }, transition: { delay: Math.min(i, 12) * 0.07, duration: 0.3 } } : {}
  return (
    <div className="space-y-1 min-w-0 break-words [overflow-wrap:anywhere]">
      {lineas.map((l, i) => {
        const t = l.trim()
        if (!t) return <div key={i} className="h-1" />
        const bullet = t.match(/^[-•*]\s+(.*)/)
        const num = t.match(/^(\d+)[.)]\s+(.*)/)
        if (bullet) return <motion.div key={i} {...entra(i)} className="flex gap-1.5"><span className="text-kiri-emerald shrink-0">•</span><span className="min-w-0">{negritas(bullet[1])}</span></motion.div>
        if (num) return <motion.div key={i} {...entra(i)} className="flex gap-1.5"><span className="font-bold text-kiri-emerald shrink-0">{num[1]}.</span><span className="min-w-0">{negritas(num[2])}</span></motion.div>
        return <motion.p key={i} {...entra(i)}>{negritas(t)}</motion.p>
      })}
    </div>
  )
}

// ─── Reconocimiento de voz ────────────────────────────────────────────────────
// Español de Colombia, continuo (antes se cortaba a los 8 s y en la primera
// pausa): junta todo lo que el usuario dice y se detiene tras ~2,5 s de
// silencio, al tocar el micrófono, o a los 60 s.
type SR = SpeechRecognition
/** Solo revisa que el navegador tenga dictado (sin crear nada ni pedir el micrófono). */
function soportaVoz(): boolean {
  if (typeof window === "undefined") return false
  const w = window as unknown as Record<string, unknown>
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition)
}
function crearReconocimiento(): SR | null {
  if (typeof window === "undefined") return null
  const C = (window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition
  return C ? new (C as new () => SR)() : null
}

export function CoachFab() {
  const router = useRouter()
  const pathname = usePathname()
  const { income, ingresoPeriodo, incomeFrequency, diasCobro, formatAmount, user } = useAppContext()
  const { debts, fixedExpenses, extraIncomes, pagosSocialesQueDebo: prestamosQueDebo } = useFinanceData()
  const { ejecutar } = useEjecutarAcciones()

  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState<Msg[]>([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [iaActiva, setIaActiva] = useState<boolean | null>(null)
  const [usoIA, setUsoIA] = useState<UsoIAMes | null>(null)
  const { hasFeature, limitado } = usePlan()
  const actualizarUso = (tipo: "coach" | "dictado" | "escaneo", u?: UsoIA) => {
    if (u) setUsoIA(prev => prev ? { ...prev, [tipo]: { ...prev[tipo], ...u } } : prev)
  }
  // Versión limitada: sin IA, salvo los usos ganados invitando amigos. En un ref
  // porque los avisos de otros módulos se escuchan una sola vez (closures viejas).
  const bloqueoIA = useRef<(tipo: "coach" | "dictado" | "escaneo") => boolean>(() => false)
  bloqueoIA.current = tipo => {
    if (!limitado || (usoIA?.[tipo]?.restantes ?? 0) > 0) return false
    avisarLimitada({
      coach: tr("Kiri Coach no está en la versión limitada. Con KIRI BÁSICO tienes 30 mensajes al mes."),
      dictado: tr("Dictar por voz no está en la versión limitada. Con KIRI BÁSICO tienes 20 dictados al mes."),
      escaneo: tr("Escanear recibos no está en la versión limitada. Con KIRI BÁSICO tienes 10 escaneos al mes."),
    }[tipo])
    return true
  }
  const [showSatellites, setShowSatellites] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  // Simuladores: elegir cuál (atajo), o abrir uno ya lleno desde el chat
  const [simElegir, setSimElegir] = useState(false)
  const [simDeuda, setSimDeuda] = useState<{ nombre?: string | null; monto?: number | null } | null>(null)
  const [simAhorro, setSimAhorro] = useState<EscenarioAhorro | null>(null)
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Voz
  const [voiceOpen, setVoiceOpen] = useState(false)
  const [voicePhase, setVoicePhase] = useState<"idle" | "listening" | "processing" | "review" | "done">("idle")
  const [transcript, setTranscript] = useState("")
  const [escribiendo, setEscribiendo] = useState(false)
  const [voiceResumen, setVoiceResumen] = useState("")
  const [voiceConfianza, setVoiceConfianza] = useState<"alta" | "media" | "baja" | null>(null)
  const [voiceAcciones, setVoiceAcciones] = useState<Accion[]>([])
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const [voiceErrores, setVoiceErrores] = useState<Record<string, string>>({})
  const [guardando, setGuardando] = useState(false)
  const [savedCount, setSavedCount] = useState(0)
  const [chatEscuchando, setChatEscuchando] = useState(false)
  const recRef = useRef<SR | null>(null)
  // Volumen de la voz (0..1) para animar a Kiri; y la grabación de audio
  // cuando el reconocimiento del navegador no sirve (app de iPhone)
  const [vozNivel, setVozNivel] = useState(0)
  const [grabandoAudio, setGrabandoAudio] = useState(false)
  const grabRef = useRef<Grabacion | null>(null)

  // Escáner
  const [scanOpen, setScanOpen] = useState(false)
  const [scanState, setScanState] = useState<"idle" | "scanning" | "result" | "error" | "done">("idle")
  const [scanPreview, setScanPreview] = useState<string | null>(null)
  const [scanResult, setScanResult] = useState<RespuestaRecibo | null>(null)
  const [scanAcciones, setScanAcciones] = useState<Accion[]>([])
  const [porItems, setPorItems] = useState(false)
  const [scanError, setScanError] = useState<string | null>(null)
  const [scanErrores, setScanErrores] = useState<Record<string, string>>({})
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)

  const destinos = useDestinos(isOpen || voiceOpen || scanOpen)

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 1024)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }) }, [messages, loading])

  // ¿La IA está activa? (se pregunta una vez, al abrir cualquier cosa)
  useEffect(() => {
    if (iaActiva !== null || !(isOpen || voiceOpen || scanOpen)) return
    iaApi.estado().then(({ data }) => setIaActiva(data?.activa ?? false))
  }, [isOpen, voiceOpen, scanOpen, iaActiva])

  // Cuotas del mes (se vuelven a pedir cada vez que se abre algo)
  useEffect(() => {
    if (!(isOpen || voiceOpen || scanOpen || limitado)) return
    iaApi.uso().then(({ data }) => { if (data) setUsoIA(data) })
  }, [isOpen, voiceOpen, scanOpen, limitado])

  // "Ver planes" desde el aviso de límite: cerrar el chat para que se vea Mi plan
  useEffect(() => {
    const h = () => { setIsOpen(false); setVoiceOpen(false); setScanOpen(false) }
    window.addEventListener("kiri:ir-mi-plan", h)
    return () => window.removeEventListener("kiri:ir-mi-plan", h)
  }, [])

  // ── Simulador (satélite) ──────────────────────────────────────────────────
  const periodData = getPeriodData(income, extraIncomes.reduce((a, e) => a + e.monto, 0), debts, fixedExpenses, incomeFrequency, diasCobro, ingresoPeriodo, prestamosQueDebo)
  const allocation = periodData.effectiveIncome > 0
    ? calculateBudgetAllocation(periodData.effectiveIncome, periodData.totalObligations)
    : null
  const debtCapacityAmount = Math.max(0, allocation?.debtCapacityAmount ?? 0)
  const ahorroSugerido = Math.max(0, allocation?.savingsAmount ?? 0)

  /** Abre el simulador de la tarjeta del chat, ya lleno con el escenario. */
  // El chat va encima de los modales: se oculta mientras está el simulador y
  // vuelve al cerrarlo (la conversación sigue ahí)
  const [volverAlChat, setVolverAlChat] = useState(false)
  // La mascota del chat se alegra un momento cuando Kiri responde
  const [contento, setContento] = useState(false)
  // Mensajes que llegaron con el chat abierto: entran animados (los viejos no)
  const [vivos, setVivos] = useState<Set<string>>(() => new Set())
  // Solo con mouse: en el celular el toque dejaba el "hover" pegado y la
  // mascota seguía saltando después de cerrar el chat
  const [fabHover, setFabHover] = useState(false)
  useEffect(() => { if (isOpen) { setFabHover(false); setShowSatellites(false) } }, [isOpen])
  const cerrarSimulador = () => {
    setSimDeuda(null); setSimAhorro(null)
    if (volverAlChat) { setVolverAlChat(false); setIsOpen(true) }
  }
  const abrirSimulacion = (s: SimulacionIA) => {
    setIsOpen(false)
    setVolverAlChat(true)
    if (s.tipo === "proyeccion") return
    if (s.tipo === "compra_cuotas") { setSimDeuda({ nombre: s.nombre, monto: s.monto }); return }
    setSimAhorro({ modo: s.tipo === "ahorro_futuro" ? "futuro" : "meta", nombre: s.nombre, monto: s.monto, aporte: s.aporte, meses: s.meses, fecha: s.fecha, inicial: s.inicial, tasaAnual: s.tasaAnual })
  }

  // ══════════════════════════════════════════════════════════════════════════
  // CHAT
  // ══════════════════════════════════════════════════════════════════════════
  const enviar = useCallback(async (texto: string) => {
    const t = texto.trim()
    if (!t || loading) return
    const historial = messages.filter(m => !m.error).slice(-10).map(m => ({
      rol: (m.role === "assistant" ? "coach" : "usuario") as "coach" | "usuario",
      texto: m.texto + (m.acciones?.length ? tr("\n[Propuse {0} registro(s); el usuario {1}]", [m.acciones.length, m.estado === "guardado" ? tr("los guardó") : m.estado === "descartado" ? tr("los descartó") : tr("aún no confirma")]) : "")
        // Para que en la siguiente pregunta ("¿y si fueran 300 mil?") sepa qué simuló
        + (m.simulacion ? `\n[Simulación ${JSON.stringify(Object.fromEntries(Object.entries(m.simulacion).filter(([, v]) => v != null)))}]` : ""),
    }))
    setMessages(p => [...p, { id: nuevoId(), role: "user", texto: t }])
    setInput("")
    setLoading(true)
    const { data, error } = await iaApi.coach(t, historial, pantallaActual(pathname))
    setLoading(false)
    if (!data) {
      setMessages(p => [...p, { id: nuevoId(), role: "assistant", texto: error ?? tr("No pude responder ahora. Intenta de nuevo."), error: true }])
      return
    }
    actualizarUso("coach", data.uso)
    const idResp = nuevoId()
    setVivos(v => new Set(v).add(idResp))
    setContento(true); window.setTimeout(() => setContento(false), 1800)
    setMessages(p => [...p, {
      id: idResp, role: "assistant", texto: data.respuesta,
      acciones: data.acciones.length ? data.acciones : undefined,
      estado: data.acciones.length ? "pendiente" : undefined,
      sugerencias: data.sugerencias, ir: data.ir, simulacion: data.simulacion ?? null,
    }])
  }, [loading, messages, pathname])

  // Otros módulos pueden abrir el chat con una pregunta (ej. "Tu futuro" en el simulador, o un enlace viejo a Proyecciones)
  useEffect(() => {
    const onAsk = (e: Event) => {
      if (bloqueoIA.current("coach")) return
      const mensaje = (e as CustomEvent<{ mensaje?: string }>).detail?.mensaje
      setIsOpen(true)
      if (mensaje) setTimeout(() => enviar(mensaje), 50)
    }
    window.addEventListener("kiri:coach-ask", onAsk)
    return () => window.removeEventListener("kiri:coach-ask", onAsk)
  }, [enviar])

  const editarAccionMsg = (msgId: string, accId: string, patch: Partial<Accion>) =>
    setMessages(p => p.map(m => m.id === msgId ? { ...m, acciones: m.acciones?.map(a => a.id === accId ? { ...a, ...patch } : a), errores: { ...m.errores, [accId]: "" } } : m))
  const quitarAccionMsg = (msgId: string, accId: string) =>
    setMessages(p => p.map(m => m.id === msgId ? { ...m, acciones: m.acciones?.filter(a => a.id !== accId) } : m))

  const confirmarMsg = async (msg: Msg) => {
    const acciones = msg.acciones ?? []
    const conFalta = acciones.filter(a => faltantes(a).length > 0)
    if (conFalta.length) {
      setMessages(p => p.map(m => m.id === msg.id ? { ...m, errores: Object.fromEntries(conFalta.map(a => [a.id, faltantes(a)[0]])) } : m))
      return
    }
    setMessages(p => p.map(m => m.id === msg.id ? { ...m, estado: "guardando" } : m))
    const { ok, errores } = await ejecutar(acciones)
    setMessages(p => p.map(m => m.id !== msg.id ? m : errores.length
      ? { ...m, estado: "pendiente", acciones: acciones.filter(a => errores.some(e => e.id === a.id)), errores: Object.fromEntries(errores.map(e => [e.id, e.mensaje])), resultado: ok ? tr("{0} guardado{1}. Revisa lo que falló:", [ok, ok === 1 ? "" : "s"]) : undefined }
      : { ...m, estado: "guardado", resultado: tr("Listo: {0} movimiento{1} guardado{2}.", [ok, ok === 1 ? "" : "s", ok === 1 ? "" : "s"]) }))
  }

  // ══════════════════════════════════════════════════════════════════════════
  // VOZ
  // ══════════════════════════════════════════════════════════════════════════
  // Terminar la escucha actual (el usuario tocó el micrófono otra vez)
  const detenerRef = useRef<(() => void) | null>(null)
  const anularRef = useRef<(() => void) | null>(null)
  const detenerVoz = () => { if (grabRef.current) { terminarGrabacion(); return } detenerRef.current?.() }
  /** Corta la escucha sin entregar el texto (al cerrar el dictado o empezar otra). */
  const cancelarVoz = () => {
    grabRef.current?.cancelar()
    grabRef.current = null
    setGrabandoAudio(false)
    setVozNivel(0)
    const r = recRef.current
    anularRef.current?.()
    recRef.current = null
    detenerRef.current = null
    anularRef.current = null
    try { r?.abort() } catch { /* ya terminó */ }
  }

  /**
   * Escucha hasta que el usuario toque el micrófono otra vez o deje de hablar.
   * Se llama DENTRO del toque del usuario: Safari en iPhone no enciende el
   * micrófono si `start()` llega después (antes iba en un setTimeout y en
   * iPhone "escuchaba" sin oír nada).
   *
   * - Cada escucha solo responde a su propio reconocedor (el `onend` tardío de
   *   una anterior no apaga la nueva).
   * - Parar SIEMPRE funciona: si el navegador no confirma el fin en 1,5 s, se
   *   aborta y se entrega lo que se alcanzó a oír (en iPhone el `onend` a veces
   *   no llega y quedaba "Escuchando…" sin forma de salir).
   * - Si en 6 s no llegó audio ni texto, el micrófono no arrancó: se avisa.
   * - Android: una frase por sesión y se reanuda sola hasta que haya silencio;
   *   en modo continuo Chrome repetía lo dicho. iPhone no se reanuda (fuera del
   *   toque no puede) y termina al primer corte.
   */
  const escuchar = (onFin: (texto: string, sinAudio?: boolean) => void, onParcial: (texto: string) => void, alNoPermitido?: () => void) => {
    cancelarVoz()
    const r = crearReconocimiento()
    if (!r) { onFin(""); return false }
    const ios = esIOS()
    r.lang = "es-CO"
    r.continuous = !esAndroid()
    r.interimResults = true
    r.maxAlternatives = 1
    let previas: string[] = []   // frases de sesiones anteriores (Android se reanuda)
    let sesion: string[] = []    // finales de la sesión actual
    let parcial = ""
    let hubo = false             // llegó audio o texto: el micrófono sí arrancó
    let terminado = false
    let entregado = false
    let silencio: ReturnType<typeof setTimeout> | null = null
    let respaldo: ReturnType<typeof setTimeout> | null = null
    const texto = () => unirFrases([...previas, ...sesion, parcial])
    /** Apaga todo lo de esta escucha; true si todavía no se había entregado. */
    const apagar = () => {
      if (entregado) return false
      entregado = true
      terminado = true
      clearTimeout(maximo)
      clearTimeout(arranque)
      if (silencio) clearTimeout(silencio)
      if (respaldo) clearTimeout(respaldo)
      if (recRef.current === r) { recRef.current = null; detenerRef.current = null; anularRef.current = null }
      r.onresult = r.onerror = r.onend = r.onstart = r.onaudiostart = null
      return true
    }
    const entregar = () => { if (apagar()) onFin(texto(), !hubo) }
    const terminar = () => {
      if (terminado) return
      terminado = true
      if (silencio) clearTimeout(silencio)
      try { r.stop() } catch { /* ya terminó */ }
      respaldo = setTimeout(() => { try { r.abort() } catch { /* ya terminó */ } entregar() }, 1500)
    }
    const maximo = setTimeout(terminar, 90000)
    const arranque = setTimeout(() => { if (!hubo) terminar() }, 6000)
    // Al empezar hay más tiempo para arrancar a hablar; después de hablar, 3 s de silencio terminan
    const esperarSilencio = (ms: number) => {
      if (silencio) clearTimeout(silencio)
      silencio = setTimeout(terminar, ms)
    }
    r.onaudiostart = () => { hubo = true }
    r.onresult = (e: SpeechRecognitionEvent) => {
      if (recRef.current !== r) return
      hubo = true
      // Se reconstruye con la lista completa de la sesión (no se va sumando):
      // así una frase que el navegador corrige no queda dos veces
      sesion = []
      parcial = ""
      for (let i = 0; i < e.results.length; i++) {
        const t = e.results[i][0]?.transcript ?? ""
        if (e.results[i].isFinal) sesion.push(t)
        else parcial += t
      }
      onParcial(texto())
      esperarSilencio(2500)
    }
    r.onerror = (e: SpeechRecognitionErrorEvent) => {
      if (recRef.current !== r) return
      if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") {
        hubo = true // no es "sin audio": es falta de permiso, con su propio mensaje
        // En la app de iPhone el reconocimiento del navegador no está permitido:
        // se graba el audio y la IA lo escucha
        if (alNoPermitido && puedeGrabar()) {
          terminado = true
          try { r.abort() } catch { /* ya terminó */ }
          if (apagar()) alNoPermitido()
          return
        }
        setVoiceError(tr("Kiri no tiene permiso para usar el micrófono. Actívalo en tu navegador, o escríbelo aquí abajo."))
        setEscribiendo(true)
        terminado = true
        try { r.abort() } catch { /* ya terminó */ }
        entregar()
      }
    }
    r.onend = () => {
      if (recRef.current !== r) return // escucha vieja (cancelada): no toca la nueva
      // Lo de esta sesión pasa a las anteriores (un parcial sin final también cuenta)
      previas = [...previas, ...(sesion.length ? sesion : parcial ? [parcial] : [])]
      sesion = []
      parcial = ""
      if (!terminado && !ios) {
        // El navegador cortó solo: se sigue escuchando hasta que haya silencio
        try { r.start(); return } catch { /* no se pudo reanudar: termina */ }
      }
      entregar()
    }
    recRef.current = r
    detenerRef.current = terminar
    anularRef.current = apagar
    try { r.start() } catch { apagar(); onFin(""); return false }
    esperarSilencio(8000)
    return true
  }

  const interpretar = async (entrada: string | { data: string; mimeType: string }) => {
    const esTexto = typeof entrada === "string"
    if (esTexto && !entrada.trim()) { setVoicePhase("idle"); return }
    if (esTexto) setTranscript(entrada)
    setVoicePhase("processing")
    setVoiceError(null)
    const { data, error } = await iaApi.dictado(entrada)
    if (!data) { setVoiceError(error ?? tr("No pude interpretar lo que dijiste.")); setVoicePhase("idle"); setEscribiendo(true); return }
    actualizarUso("dictado", data.uso)
    if (data.transcripcion) setTranscript(data.transcripcion)
    setVoiceResumen(data.resumen)
    setVoiceConfianza(data.confianza)
    setVoiceAcciones(data.acciones)
    setVoiceErrores({})
    setVoicePhase("review")
  }

  /** Graba el audio (app de iPhone, o si el navegador no tiene dictado) */
  const iniciarGrabacionVoz = async () => {
    setGrabandoAudio(true)
    setVoicePhase("listening")
    setVoiceError(null)
    setTranscript("")
    try {
      grabRef.current = await iniciarGrabacion({ onNivel: setVozNivel, onSilencio: () => terminarGrabacion() })
    } catch {
      setGrabandoAudio(false)
      setVoicePhase("idle")
      setEscribiendo(true)
      setVoiceError(tr("Kiri no tiene permiso para usar el micrófono. Actívalo en los ajustes del teléfono, o escríbelo aquí abajo."))
    }
  }
  const terminarGrabacion = async () => {
    const g = grabRef.current
    grabRef.current = null
    if (!g) return
    setVozNivel(0)
    setVoicePhase("processing")
    const audio = await g.detener()
    setGrabandoAudio(false)
    if (!audio) { setVoicePhase("idle"); setVoiceError(tr("No alcancé a oírte. Intenta otra vez, o escríbelo.")); return }
    interpretar({ data: audio.base64, mimeType: audio.mimeType })
  }

  // Sin grabación, el volumen se simula: cada palabra nueva "sube" la voz y luego baja
  useEffect(() => {
    if (voicePhase !== "listening" || grabandoAudio) return
    const t = setInterval(() => setVozNivel(n => (n < 0.02 ? 0 : n * 0.82)), 70)
    return () => clearInterval(t)
  }, [voicePhase, grabandoAudio])

  const abrirVoz = () => {
    setShowSatellites(false)
    if (bloqueoIA.current("dictado")) return
    // El chat (z-60) tapaba el diálogo del dictado: se cierra para que se vea
    setIsOpen(false)
    setChatEscuchando(false)
    cancelarVoz()
    setVoiceOpen(true)
    setVoiceError(null); setTranscript(""); setVoiceAcciones([]); setVoiceResumen(""); setVoiceConfianza(null); setVoiceErrores({})
    // App de iPhone: el dictado del navegador no funciona, se graba el audio
    if (debeGrabar()) { setEscribiendo(false); iniciarGrabacionVoz(); return }
    const puede = soportaVoz()
    setEscribiendo(!puede)
    if (!puede) { setVoicePhase("idle"); return }
    setVoicePhase("listening")
    // Sin setTimeout: el micrófono tiene que encenderse en el mismo toque (iPhone)
    const ok = escuchar((t, sinAudio) => {
      if (t) { interpretar(t); return }
      setVoicePhase(p => p === "listening" ? "idle" : p)
      if (sinAudio) {
        setVoiceError(e => e ?? tr("No te pude escuchar en este dispositivo. Escríbelo aquí abajo y Kiri lo ubica igual."))
        setEscribiendo(true)
      }
    }, t => { setTranscript(t); setVozNivel(0.55 + Math.random() * 0.45) }, () => iniciarGrabacionVoz())
    if (!ok) { setVoicePhase("idle"); setEscribiendo(true) }
  }

  const cerrarVoz = () => {
    cancelarVoz()
    setVoiceOpen(false)
    setVoicePhase("idle")
  }

  const confirmarVoz = async () => {
    const conFalta = voiceAcciones.filter(a => faltantes(a).length > 0)
    if (conFalta.length) { setVoiceErrores(Object.fromEntries(conFalta.map(a => [a.id, faltantes(a)[0]]))); return }
    setGuardando(true)
    const { ok, errores } = await ejecutar(voiceAcciones)
    setGuardando(false)
    if (errores.length) {
      setVoiceAcciones(prev => prev.filter(a => errores.some(e => e.id === a.id)))
      setVoiceErrores(Object.fromEntries(errores.map(e => [e.id, e.mensaje])))
      setVoiceError(ok ? tr("Se guardaron {0}; revisa lo que falló.", [ok]) : null)
      return
    }
    setSavedCount(ok)
    setVoicePhase("done")
  }

  // Micrófono dentro del chat: dicta la pregunta
  const vozEnChat = () => {
    if (chatEscuchando) { detenerVoz(); return }
    const ok = escuchar((t, sinAudio) => {
      setChatEscuchando(false)
      if (t) setInput(t)
      else if (sinAudio) setMessages(p => [...p, { id: nuevoId(), role: "assistant", texto: tr("No te pude escuchar en este dispositivo. Escríbeme tu pregunta."), error: true }])
    }, t => setInput(t))
    setChatEscuchando(ok)
    if (!ok) setMessages(p => [...p, { id: nuevoId(), role: "assistant", texto: tr("Tu navegador no permite dictar por voz. Escríbeme tu pregunta."), error: true }])
  }

  // Botones del "+" de la barra inferior (celular)
  useEffect(() => {
    const onSim = () => { setShowSatellites(false); setSimElegir(true) }
    const onVoice = () => abrirVoz()
    const onScan = () => abrirScanner()
    window.addEventListener("kiri:open-simulator", onSim)
    window.addEventListener("kiri:open-voice", onVoice)
    window.addEventListener("kiri:open-scanner", onScan)
    return () => {
      window.removeEventListener("kiri:open-simulator", onSim)
      window.removeEventListener("kiri:open-voice", onVoice)
      window.removeEventListener("kiri:open-scanner", onScan)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ══════════════════════════════════════════════════════════════════════════
  // ESCÁNER
  // ══════════════════════════════════════════════════════════════════════════
  const abrirScanner = () => {
    setShowSatellites(false)
    if (bloqueoIA.current("escaneo")) return
    setScanOpen(true)
    resetScan()
  }
  const resetScan = () => {
    setScanState("idle"); setScanPreview(null); setScanResult(null); setScanAcciones([]); setScanError(null); setScanErrores({}); setPorItems(false)
  }

  const procesarImagen = async (file: File) => {
    setScanState("scanning")
    setScanError(null)
    try {
      // Reescalada a 1600 px: se lee igual de bien y pesa 10-20 veces menos
      const dataUrl = await resizeImageToDataUrl(file, 1600, 0.85)
      setScanPreview(dataUrl)
      const { data, error } = await iaApi.recibo(dataUrl.split(",")[1], "image/jpeg")
      if (!data) { setScanError(error ?? tr("No se pudo leer el recibo.")); setScanState("error"); return }
      actualizarUso("escaneo", data.uso)
      if (!data.esRecibo) { setScanError(tr("Esa foto no parece un recibo o factura. Intenta con otra más cerca y con buena luz.")); setScanState("error"); return }
      setScanResult(data)
      data.acciones = conFechaDelRecibo(data.acciones, data.fecha)
      setScanAcciones(data.acciones)
      setScanErrores({})
      setScanState("result")
    } catch (e) {
      setScanError(e instanceof Error ? e.message : tr("No se pudo leer la imagen."))
      setScanState("error")
    }
  }

  const onArchivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (file) procesarImagen(file)
  }

  // "Separar por ítems": un gasto por cada ítem (con la categoría que la IA eligió para el total)
  const cambiarModoItems = (v: boolean) => {
    if (!scanResult) return
    // Separar el recibo en un gasto por producto es de KIRI PRO
    if (v && !hasFeature("receiptItems")) {
      window.dispatchEvent(new CustomEvent("kiri:limite", { detail: {
        codigo: "FUNCION", mensaje: tr("Separar un recibo en un gasto por cada producto es parte de KIRI PRO."), mejora: { plan: tr("KIRI PRO") },
      } }))
      return
    }
    setPorItems(v)
    setScanErrores({})
    if (!v) { setScanAcciones(scanResult.acciones); return }
    const base = scanResult.acciones[0]
    setScanAcciones(scanResult.items.map(it => ({
      id: nuevoId(), tipo: base && base.tipo !== "sin_destino" ? "gasto" : "sin_destino", nombre: it.descripcion, monto: it.monto,
      categoriaId: base?.categoriaId ?? null, esHormiga: base?.esHormiga ?? null, faltan: [],
      tarjetaId: base?.tarjetaId ?? null, cuotasTarjeta: base?.cuotasTarjeta ?? null, fecha: base?.fecha ?? null,
    })))
  }

  const confirmarScan = async () => {
    const conFalta = scanAcciones.filter(a => faltantes(a).length > 0)
    if (conFalta.length) { setScanErrores(Object.fromEntries(conFalta.map(a => [a.id, faltantes(a)[0]]))); return }
    setGuardando(true)
    const { ok, errores } = await ejecutar(scanAcciones)
    setGuardando(false)
    if (errores.length) {
      setScanAcciones(prev => prev.filter(a => errores.some(e => e.id === a.id)))
      setScanErrores(Object.fromEntries(errores.map(e => [e.id, e.mensaje])))
      return
    }
    setSavedCount(ok)
    setScanState("done")
  }

  // ── FAB ───────────────────────────────────────────────────────────────────
  const handleFabMouseEnter = () => {
    if (isMobile) return
    hoverTimer.current = setTimeout(() => setShowSatellites(true), 300)
  }
  const handleFabMouseLeave = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    setShowSatellites(false)
  }

  const avisoIA = iaActiva === false && (
    <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" />
      <span>{tr("La IA de Kiri todavía no está activada. Mientras tanto puedes registrar todo desde los formularios de la app.")}</span>
    </div>
  )

  const ultimaAsistente = [...messages].reverse().find(m => m.role === "assistant" && !m.error)

  return (
    <>
      {/* ══════════ FAB principal + satélites ══════════ */}
      {!isOpen && (
        <div className="fixed z-50 flex flex-col items-center gap-3 bottom-[calc(6.5rem+env(safe-area-inset-bottom,0px))] right-4 lg:bottom-8 lg:right-8"
          onPointerEnter={e => { if (e.pointerType !== "mouse") return; setFabHover(true); handleFabMouseEnter() }}
          onPointerLeave={() => { setFabHover(false); handleFabMouseLeave() }}>
          <div className={cn("flex-col items-center gap-3 transition-all duration-300 ease-out hidden lg:flex",
            showSatellites ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 translate-y-4 pointer-events-none")}>
            {[
              { onClick: abrirScanner, icon: <ScanLine className="h-5 w-5" />, label: tr("Escanear recibo"), color: "bg-cyclon-periwinkle shadow-cyclon-periwinkle/30", anim: "animate-[satellite-enter_0.3s_ease-out_0.1s_both]" },
              { onClick: () => { setShowSatellites(false); setSimElegir(true) }, icon: <Calculator className="h-5 w-5" />, label: tr("Simulador"), color: "bg-cyclon-lavender shadow-cyclon-lavender/30", anim: "animate-[satellite-enter_0.3s_ease-out_0.05s_both]" },
              { onClick: abrirVoz, icon: <Mic className="h-5 w-5" />, label: tr("Dictar datos"), color: "bg-kiri-emerald shadow-kiri-emerald/30", anim: "animate-[satellite-enter_0.3s_ease-out_0s_both]" },
            ].map(s => (
              <div key={s.label} className="relative group/sat">
                <button onClick={s.onClick} aria-label={s.label}
                  className={cn("h-12 w-12 rounded-full text-white shadow-lg flex items-center justify-center transition-all duration-200 hover:scale-110 hover:shadow-xl active:scale-95", s.color,
                    showSatellites && s.anim)}>
                  {s.icon}
                </button>
                <span className="absolute right-14 top-1/2 -translate-y-1/2 whitespace-nowrap bg-foreground text-background text-[10px] font-bold px-2 py-1 rounded-lg opacity-0 group-hover/sat:opacity-100 transition-opacity duration-150 pointer-events-none">
                  {s.label}
                </span>
              </div>
            ))}
          </div>
          <BotonCoach onClick={() => { if (!bloqueoIA.current("coach")) setIsOpen(true) }} hover={fabHover} />
        </div>
      )}

      {/* ══════════ Simuladores: elegir cuál ══════════ */}
      <Dialog open={simElegir} onOpenChange={setSimElegir}>
        <DialogContent className="[&>*]:min-w-0">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Calculator className="h-5 w-5 text-cyclon-lavender" />{" "}{tr("¿Qué quieres simular?")}</DialogTitle>
            <DialogDescription>{tr("Prueba escenarios antes de decidir: nada se guarda hasta que lo aceptes.")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <button onClick={() => { setSimElegir(false); setSimDeuda({}) }}
              className="rounded-2xl border-2 border-cyclon-lavender/30 bg-cyclon-lavender/5 hover:border-cyclon-lavender/60 p-4 text-left">
              <p className="font-bold text-sm text-cyclon-lavender">{tr("Comprar algo a cuotas")}</p>
              <p className="text-xs text-muted-foreground">{tr("¿Qué pasa si me compro X? Cuota, plazo e impacto en tu presupuesto.")}</p>
            </button>
            <button onClick={() => { setSimElegir(false); setSimAhorro({ modo: "futuro" }) }}
              className="rounded-2xl border-2 border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/60 p-4 text-left">
              <p className="font-bold text-sm text-emerald-600 dark:text-emerald-400">{tr("Ahorro")}</p>
              <p className="text-xs text-muted-foreground">{tr("¿Cuánto tendré si ahorro X? ¿Cuánto debo guardar para comprar algo?")}</p>
            </button>
            {/* Proyecciones: antes una pestaña de Gestión, ahora las calcula Kiri Coach */}
            <button onClick={() => { setSimElegir(false); window.dispatchEvent(new CustomEvent("kiri:coach-ask", { detail: { mensaje: tr("¿Cuándo quedo libre de deudas y cuánto tendré ahorrado en un año?") } })) }}
              className="rounded-2xl border-2 border-kiri-emerald/30 bg-kiri-emerald/5 hover:border-kiri-emerald/60 p-4 text-left">
              <p className="font-bold text-sm text-kiri-emerald">{tr("Tu futuro")}</p>
              <p className="text-xs text-muted-foreground">{tr("¿Cuándo quedo libre de deudas? ¿Cuánto tendré en un año? Te lo calcula Kiri Coach.")}</p>
            </button>
          </div>
        </DialogContent>
      </Dialog>
      {simDeuda && <DebtSimulator debtCapacity={debtCapacityAmount} incomeFrequency={incomeFrequency} forceOpen inicial={simDeuda.monto ? simDeuda : null} onClose={cerrarSimulador} />}
      {simAhorro && <SavingsSimulator ahorroSugerido={ahorroSugerido} margenLibre={debtCapacityAmount} incomeFrequency={incomeFrequency} forceOpen
        inicial={simAhorro.aporte || simAhorro.monto ? simAhorro : null} onClose={cerrarSimulador} />}

      {/* ══════════ MODAL: Dictado por voz ══════════
          Kiri (el brote) escucha con las hojas al ritmo de la voz, piensa
          mientras la IA ubica cada movimiento y salta al guardar. */}
      <Dialog open={voiceOpen} onOpenChange={v => { if (!v) cerrarVoz() }}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto [&>*]:min-w-0 sm:max-w-md">
          {voicePhase === "done" ? (
            <>
              <DialogTitle className="sr-only">{tr("¡Listo!")}</DialogTitle>
              <Celebracion cantidad={savedCount} titulo={savedCount === 1 ? tr("movimiento guardado") : tr("movimientos guardados")} subtitulo={tr("Tu árbol lo nota: cada registro lo hace crecer.")} />
              <div className="flex gap-2">
                <Button variant="outline" onClick={abrirVoz} className="h-11 flex-1 gap-1.5 rounded-2xl font-bold"><Mic className="h-4 w-4" />{tr("Dictar otro")}</Button>
                <Button onClick={cerrarVoz} className="h-11 flex-1 rounded-2xl bg-kiri-emerald font-bold text-white hover:bg-kiri-sage">{tr("Listo")}</Button>
              </div>
            </>
          ) : voicePhase === "review" ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">{tr("Kiri entendió esto")}</DialogTitle>
                <DialogDescription>{tr("Revisa, ajusta lo que haga falta y confirma. Nada se guarda sin tu confirmación.")}</DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                {/* Kiri cuenta lo que entendió, como en un globo de diálogo */}
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex items-end gap-2">
                  <div className="shrink-0 rounded-full" style={{ background: FONDO_MASCOTA }}><MascotaKiri estado={voiceAcciones.length ? "feliz" : "piensa"} className="h-14 w-14" /></div>
                  <div className="relative min-w-0 flex-1 rounded-2xl rounded-bl-md bg-kiri-emerald/10 p-3">
                    {voiceResumen && <p className="text-xs leading-relaxed text-foreground/90">{voiceResumen}</p>}
                    {transcript && <p className="mt-1.5 text-[11px] italic text-muted-foreground">&ldquo;{transcript}&rdquo;</p>}
                    {voiceConfianza && voiceConfianza !== "alta" && (
                      <span className="mt-1.5 inline-block rounded-full bg-yellow-100 px-2 py-0.5 text-[9px] font-bold text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-400">{tr("Confianza {0}: revisa bien", [voiceConfianza])}</span>
                    )}
                  </div>
                </motion.div>
                <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                  <AccionesReview acciones={voiceAcciones} destinos={destinos} errores={voiceErrores}
                    onChange={(id, patch) => { setVoiceAcciones(p => p.map(a => a.id === id ? { ...a, ...patch } : a)); setVoiceErrores(e => ({ ...e, [id]: "" })) }}
                    onRemove={id => setVoiceAcciones(p => p.filter(a => a.id !== id))} />
                </motion.div>
                {voiceError && <p className="rounded-xl bg-destructive/10 p-2 text-center text-[11px] font-bold text-destructive">{voiceError}</p>}
              </div>
              <DialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
                <Button onClick={confirmarVoz} disabled={guardando || voiceAcciones.length === 0} className="h-12 w-full gap-1.5 rounded-2xl bg-kiri-emerald text-sm font-extrabold text-white shadow-lg shadow-kiri-emerald/25 hover:bg-kiri-sage">
                  {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {guardando ? tr("Guardando...") : voiceAcciones.length === 0 ? tr("Nada para guardar") : voiceAcciones.length === 1 ? tr("Guardar") : tr("Guardar los {0}", [voiceAcciones.length])}
                </Button>
                <div className="flex w-full gap-2">
                  <Button variant="ghost" onClick={() => { setEscribiendo(true); setVoicePhase("idle") }} disabled={guardando} className="h-10 flex-1 gap-1.5 rounded-xl text-xs font-bold">
                    <RotateCcw className="h-3.5 w-3.5" />{tr("Corregir")}</Button>
                  <Button variant="ghost" onClick={abrirVoz} disabled={guardando} className="h-10 flex-1 gap-1.5 rounded-xl text-xs font-bold">
                    <Mic className="h-3.5 w-3.5" />{tr("Decirlo otra vez")}</Button>
                </div>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>{tr("Cuéntale a Kiri")}</DialogTitle>
                <DialogDescription>{tr("Gastos, ingresos, pagos, ahorros o préstamos: dilo como te salga y Kiri lo ubica.")}</DialogDescription>
                <CuotaIA uso={usoIA?.dictado} que="dictados" />
              </DialogHeader>
              <div className="space-y-4">
                {avisoIA}
                {(voicePhase === "listening" || voicePhase === "processing") && (
                  <>
                    <EscenaVoz fase={voicePhase === "listening" ? "escucha" : "piensa"} nivel={vozNivel} texto={transcript} grabando={grabandoAudio} />
                    {voicePhase === "listening" && (
                      <div className="flex flex-col items-center gap-3">
                        <motion.button onClick={detenerVoz} whileTap={{ scale: 0.9 }} aria-label={tr("Terminar")}
                          className="flex h-14 items-center gap-2 rounded-full bg-kiri-emerald px-7 text-sm font-extrabold text-white shadow-lg shadow-kiri-emerald/30">
                          <CheckCircle2 className="h-5 w-5" />{tr("Ya terminé")}
                        </motion.button>
                        <button onClick={() => { cancelarVoz(); setVoicePhase("idle"); setEscribiendo(true) }} className="flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-foreground">
                          <Keyboard className="h-3.5 w-3.5" />{tr("Prefiero escribir")}</button>
                      </div>
                    )}
                  </>
                )}
                {voicePhase === "idle" && (
                  <div className="space-y-3">
                    {voiceError && (
                      <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0, x: [0, -5, 5, -3, 3, 0] }} transition={{ x: { duration: 0.4 } }}
                        className="rounded-2xl bg-destructive/10 p-3 text-center text-[11px] font-bold text-destructive">{voiceError}</motion.p>
                    )}
                    {escribiendo ? (
                      <>
                        <Textarea value={transcript} onChange={e => setTranscript(e.target.value)} rows={3} autoFocus
                          placeholder={tr("Ej: \"Me pagaron la quincena, gasté 25 mil en mercado y le presté 50 mil a Juan\"")} className="rounded-2xl text-sm" />
                        {/* Ejemplos para tocar */}
                        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
                          {EJEMPLOS_DICTADO.map(e => (
                            <button key={e} type="button" onClick={() => setTranscript(t => (t ? `${t}, ` : "") + e.toLowerCase())}
                              className="shrink-0 rounded-full border border-kiri-emerald/30 bg-kiri-emerald/5 px-3 py-1.5 text-[11px] font-bold text-kiri-emerald">{e}</button>
                          ))}
                        </div>
                        <Button onClick={() => interpretar(transcript)} disabled={!transcript.trim()} className="h-12 w-full gap-1.5 rounded-2xl bg-kiri-emerald font-extrabold text-white hover:bg-kiri-sage">
                          <Sparkles className="h-4 w-4" />{tr("Que Kiri lo ubique")}</Button>
                        {(soportaVoz() || puedeGrabar()) && (
                          <button onClick={abrirVoz} className="flex w-full items-center justify-center gap-1 text-xs font-bold text-kiri-emerald"><Mic className="h-3.5 w-3.5" />{tr("Mejor hablar")}</button>
                        )}
                      </>
                    ) : (
                      <div className="flex flex-col items-center gap-3 rounded-[28px] bg-gradient-to-b from-kiri-emerald/10 to-transparent py-5">
                        <MascotaKiri estado="quieto" />
                        <motion.button onClick={abrirVoz} whileTap={{ scale: 0.9 }}
                          className="flex h-16 w-16 items-center justify-center rounded-full bg-kiri-emerald text-white">
                          <Mic className="h-7 w-7" />
                        </motion.button>
                        <p className="text-sm font-bold">{tr("Toca y habla")}</p>
                        <FrasesCiclo frases={EJEMPLOS_DICTADO.map(e => `"${e}"`)} ms={2200} className="text-xs text-muted-foreground" />
                        <button onClick={() => setEscribiendo(true)} className="flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-foreground"><Keyboard className="h-3.5 w-3.5" />{tr("Prefiero escribir")}</button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ══════════ MODAL: Escáner de recibos ══════════
          El recibo se barre con un láser, Kiri "encuentra" los datos y el
          total aparece rodando. */}
      <Dialog open={scanOpen} onOpenChange={v => { if (!v) { setScanOpen(false); resetScan() } }}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto [&>*]:min-w-0 sm:max-w-md">
          {scanState === "done" ? (
            <>
              <DialogTitle className="sr-only">{tr("¡Recibo registrado!")}</DialogTitle>
              <Celebracion cantidad={savedCount} titulo={tr("¡Recibo registrado!")} subtitulo={tr("Sin escribir nada. Tu árbol lo nota.")} />
              <div className="flex gap-2">
                <Button variant="outline" onClick={resetScan} className="h-11 flex-1 gap-1.5 rounded-2xl font-bold"><ScanLine className="h-4 w-4" />{tr("Escanear otro")}</Button>
                <Button onClick={() => { setScanOpen(false); resetScan() }} className="h-11 flex-1 rounded-2xl bg-kiri-emerald font-bold text-white hover:bg-kiri-sage">{tr("Listo")}</Button>
              </div>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>{scanState === "result" ? tr("Esto dice tu recibo") : tr("Escanear recibo")}</DialogTitle>
                <DialogDescription>{scanState === "result" ? tr("Revisa y confirma. Nada se guarda sin tu confirmación.") : tr("Kiri lee el total, el comercio y los productos por ti.")}</DialogDescription>
                {scanState !== "result" && <CuotaIA uso={usoIA?.escaneo} que="escaneos" />}
              </DialogHeader>
              <div className="space-y-4">
                {avisoIA}
                {scanState === "idle" && (
                  <>
                    <div className="rounded-[28px] bg-gradient-to-b from-kiri-forest to-kiri-emerald px-4 py-7">
                      <ReciboAnimado />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <motion.button whileTap={{ scale: 0.95 }} onClick={() => cameraInputRef.current?.click()}
                        className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-kiri-emerald text-sm font-extrabold text-white shadow-lg shadow-kiri-emerald/25">
                        <Camera className="h-5 w-5" />{tr("Tomar foto")}
                      </motion.button>
                      <motion.button whileTap={{ scale: 0.95 }} onClick={() => fileInputRef.current?.click()}
                        className="flex h-14 items-center justify-center gap-2 rounded-2xl border-2 border-kiri-emerald/30 text-sm font-extrabold text-kiri-emerald">
                        <Upload className="h-5 w-5" />{tr("Subir imagen")}
                      </motion.button>
                    </div>
                    <div className="flex justify-center gap-2 text-[10px] font-bold text-muted-foreground">
                      {[tr("Completo"), tr("Plano"), tr("Con buena luz")].map(c => (
                        <span key={c} className="flex items-center gap-1 rounded-full bg-muted/50 px-2.5 py-1"><CheckCircle2 className="h-3 w-3 text-kiri-emerald" />{c}</span>
                      ))}
                    </div>
                    <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onArchivo} />
                    <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={onArchivo} />
                  </>
                )}
                {scanState === "scanning" && (
                  <div className="space-y-4 py-1">
                    <FotoEscaneando src={scanPreview} />
                    <FrasesCiclo className="text-sm font-bold text-kiri-emerald" ms={1300}
                      frases={[tr("Buscando el total…"), tr("Leyendo el comercio…"), tr("Separando los productos…"), tr("Eligiendo la categoría…")]} />
                  </div>
                )}
                {scanState === "error" && (
                  <div className="flex flex-col items-center gap-3 py-2 text-center">
                    <motion.div animate={{ rotate: [0, -8, 8, -4, 0] }} transition={{ duration: 0.6 }} className="rounded-full p-2" style={{ background: FONDO_MASCOTA }}><MascotaKiri estado="piensa" className="h-20 w-20" /></motion.div>
                    <p className="text-sm font-bold">{scanError}</p>
                    <Button onClick={resetScan} className="h-11 gap-1.5 rounded-2xl bg-kiri-emerald px-6 font-bold text-white hover:bg-kiri-sage"><Camera className="h-4 w-4" />{tr("Intentar con otra foto")}</Button>
                  </div>
                )}
                {scanState === "result" && scanResult && (
                  <>
                    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                      className="relative flex gap-3 overflow-hidden rounded-3xl bg-gradient-to-br from-kiri-forest to-kiri-emerald p-3.5 text-white shadow-lg">
                      {scanPreview && <img src={scanPreview} alt="" className="h-20 w-16 shrink-0 rounded-xl object-cover ring-2 ring-white/20" />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-extrabold">{scanResult.establecimiento || tr("Comercio no legible")}</p>
                        <p className="text-[11px] text-white/70">{scanResult.fecha ?? tr("Sin fecha")} · {scanResult.items.length}{" "}{scanResult.items.length !== 1 ? tr("productos") : tr("producto")}</p>
                        <OdometerAmount value={scanResult.total} formatAmount={formatAmount} className="mt-0.5 text-2xl font-black" />
                      </div>
                      <span className={cn("self-start shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold",
                        scanResult.confianza === "alta" ? "bg-kiri-mint text-kiri-forest" : scanResult.confianza === "media" ? "bg-yellow-200 text-yellow-800" : "bg-red-200 text-red-700")}>
                        {scanResult.confianza === "alta" ? tr("Se lee bien") : scanResult.confianza === "media" ? tr("Revisa") : tr("Borroso")}
                      </span>
                    </motion.div>
                    {scanResult.items.length > 1 && (
                      <div className="relative grid grid-cols-2 rounded-2xl bg-muted/50 p-1 text-[11px] font-bold">
                        {([false, true] as const).map(v => (
                          <button key={String(v)} onClick={() => cambiarModoItems(v)}
                            className={cn("relative z-10 flex h-9 items-center justify-center gap-1 rounded-xl transition-colors", porItems === v ? "text-foreground" : "text-muted-foreground")}>
                            {porItems === v && <motion.span layoutId="modoRecibo" className="absolute inset-0 -z-10 rounded-xl bg-card shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                            {v ? <>{hasFeature("receiptItems") ? <ListChecks className="h-3.5 w-3.5" /> : <Lock className="h-3 w-3" />}{tr("Por productos")}{!hasFeature("receiptItems") && <span className="ml-0.5 text-[9px] font-black text-amber-600">{tr("PRO")}</span>}</> : tr("Todo en uno")}
                          </button>
                        ))}
                      </div>
                    )}
                    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                      <AccionesReview acciones={scanAcciones} destinos={destinos} errores={scanErrores} compacto={porItems}
                        onChange={(id, patch) => { setScanAcciones(p => p.map(a => a.id === id ? { ...a, ...patch } : a)); setScanErrores(e => ({ ...e, [id]: "" })) }}
                        onRemove={id => setScanAcciones(p => p.filter(a => a.id !== id))} />
                    </motion.div>
                    {porItems && scanAcciones.length > 0 && (
                      <p className="text-right text-[10px] text-muted-foreground">{tr("Suma:")}{" "}{formatAmount(scanAcciones.reduce((s, a) => s + a.monto, 0))}{" "}{tr("de")}{" "}{formatAmount(scanResult.total)}</p>
                    )}
                  </>
                )}
              </div>
              {scanState === "result" && (
                <DialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
                  <Button onClick={confirmarScan} disabled={guardando || scanAcciones.length === 0} className="h-12 w-full gap-2 rounded-2xl bg-kiri-emerald text-sm font-extrabold text-white shadow-lg shadow-kiri-emerald/25 hover:bg-kiri-sage">
                    {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    {guardando ? tr("Guardando...") : scanAcciones.length === 1 ? tr("Guardar") : tr("Guardar los {0}", [scanAcciones.length])}
                  </Button>
                  <Button variant="ghost" onClick={resetScan} disabled={guardando} className="h-10 w-full rounded-xl text-xs font-bold">{tr("Usar otra foto")}</Button>
                </DialogFooter>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ══════════ PANEL DE CHAT ══════════ */}
      <AnimatePresence>
      {isOpen && (
        <motion.div key="chat" initial={{ opacity: 0, y: 40, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 30, scale: 0.97 }}
          transition={{ type: "spring", stiffness: 380, damping: 32 }} style={{ transformOrigin: "bottom right" }}
          className="fixed z-[60] bg-card border border-border shadow-2xl shadow-black/10 flex flex-col overflow-hidden inset-x-0 top-0 bottom-0 sm:inset-auto sm:bottom-4 sm:right-4 sm:top-4 sm:w-[400px] sm:rounded-2xl lg:bottom-8 lg:right-8 lg:top-auto lg:w-[420px] lg:h-[640px] lg:rounded-3xl">
          <div className="flex items-center gap-3 px-4 py-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] sm:pt-3 border-b border-border bg-kiri-emerald/5">
            <div className="relative h-11 w-11 shrink-0 rounded-2xl flex items-end justify-center overflow-hidden ring-1 ring-kiri-emerald/40"
              style={{ background: FONDO_MASCOTA }}>
              <MascotaKiri estado={loading ? "piensa" : chatEscuchando ? "escucha" : contento ? "feliz" : "quieto"} nivel={chatEscuchando ? 0.6 : 0} className="h-14 w-14 -mb-1.5 drop-shadow-none" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold">{tr("Kiri Coach")}</p>
              <AnimatePresence mode="wait" initial={false}>
                <motion.p key={loading ? "p" : chatEscuchando ? "e" : "l"} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
                  className="flex items-center gap-1.5 text-[10px] text-muted-foreground truncate leading-tight">
                  <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", loading ? "bg-amber-400 animate-pulse" : chatEscuchando ? "bg-rose-500 animate-pulse" : "bg-kiri-spring")} />
                  {loading ? tr("Pensando…") : chatEscuchando ? tr("Escuchando…") : usoIA?.coach && !usoIA.coach.ilimitado && usoIA.coach.restantes != null
                    ? <CuotaIA uso={usoIA.coach} que="mensajes" /> : <span className="min-w-0 truncate">{tr("En línea · tu experto en Kiri y en tu plata")}</span>}
                </motion.p>
              </AnimatePresence>
            </div>
            <button onClick={abrirVoz} title={tr("Dictar movimientos")} className="h-8 w-8 rounded-lg bg-kiri-emerald/10 text-kiri-emerald hover:bg-kiri-emerald/20 flex items-center justify-center"><Mic className="h-4 w-4" /></button>
            <button onClick={() => { setIsOpen(false); abrirScanner() }} title={tr("Escanear recibo")} className="h-8 w-8 rounded-lg bg-cyclon-periwinkle/10 text-cyclon-periwinkle hover:bg-cyclon-periwinkle/20 flex items-center justify-center"><ScanLine className="h-4 w-4" /></button>
            <button onClick={() => setIsOpen(false)} className="h-8 w-8 rounded-lg bg-muted/50 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted" aria-label={tr("Cerrar")}><X className="h-4 w-4" /></button>
          </div>

          <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-4 space-y-3">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center min-h-full gap-4 text-center px-4">
                <div className="relative">
                  <div className="relative h-24 w-24 rounded-full flex items-end justify-center overflow-hidden shadow-lg shadow-kiri-emerald/30" style={{ background: FONDO_MASCOTA }}>
                    <MascotaKiri estado="feliz" className="h-28 w-28 -mb-2" />
                  </div>
                </div>
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                  <p className="text-lg font-black">{tr("¡Hola{0}! Soy Kiri", [user.nombre ? `, ${user.nombre.split(" ")[0]}` : ""])}</p>
                  <p className="text-sm text-muted-foreground mt-1">{tr("Te explico cualquier parte de la app, analizo tus finanzas y registro lo que me digas.")}</p>
                </motion.div>
                {avisoIA}
                <div className="grid grid-cols-1 gap-2 w-full max-w-xs">
                  <button onClick={abrirVoz} className="flex items-center gap-2 text-left text-xs bg-kiri-emerald/10 hover:bg-kiri-emerald/20 px-3 py-2.5 rounded-xl text-kiri-emerald font-bold"><Mic className="h-4 w-4 shrink-0" />{" "}{tr("Dictar mis movimientos")}</button>
                  <button onClick={() => { setIsOpen(false); abrirScanner() }} className="flex items-center gap-2 text-left text-xs bg-cyclon-periwinkle/10 hover:bg-cyclon-periwinkle/20 px-3 py-2.5 rounded-xl text-cyclon-periwinkle font-bold"><ScanLine className="h-4 w-4 shrink-0" />{" "}{tr("Escanear un recibo")}</button>
                  {[tr("¿Cómo voy este mes?"), tr("¿Cuándo quedo libre de deudas?"), tr("Registra un gasto de 20 mil en almuerzo"), tr("¿Cómo hago que mis compras se anoten solas?")].map((q, k) => (
                    <motion.button key={q} onClick={() => enviar(q)} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + k * 0.07 }}
                      whileTap={{ scale: 0.97 }}
                      className="flex items-center gap-2 text-left text-xs bg-muted/50 hover:bg-kiri-mint/20 px-3 py-2 rounded-lg text-muted-foreground hover:text-foreground">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-kiri-emerald" />{q}
                    </motion.button>
                  ))}
                </div>
              </div>
            )}

            <AnimatePresence initial={false}>
            {messages.map((msg, k) => (
              <motion.div key={msg.id} layout="position"
                initial={{ opacity: 0, y: 12, x: msg.role === "user" ? 16 : -16, scale: 0.96 }} animate={{ opacity: 1, y: 0, x: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 30 }}
                className={cn("flex items-end gap-2", msg.role === "user" ? "justify-end" : "justify-start")}>
                {msg.role === "assistant" && (messages[k + 1]?.role !== "assistant" ? <AvatarKiri estado={msg.error ? "piensa" : "quieto"} /> : <span className="w-7 shrink-0" />)}
                <div className={cn("min-w-0 max-w-[84%] space-y-2", msg.role === "user" && "max-w-[80%]")}>
                  <div className={cn("px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed break-words [overflow-wrap:anywhere]",
                    msg.role === "user" ? "bg-gradient-to-br from-kiri-sage to-kiri-emerald text-white rounded-br-md shadow-sm shadow-kiri-emerald/20" : msg.error ? "bg-amber-500/10 text-amber-900 dark:text-amber-200 rounded-bl-md" : "bg-muted rounded-bl-md")}>
                    {msg.role === "assistant" ? <TextoCoach texto={msg.texto} vivo={vivos.has(msg.id)} /> : msg.texto}
                  </div>

                  {/* Acciones propuestas */}
                  {msg.acciones && msg.estado !== "descartado" && msg.estado !== "guardado" && (
                    <div className="space-y-2">
                      {msg.resultado && <p className="text-[11px] font-bold text-kiri-emerald">{msg.resultado}</p>}
                      <AccionesReview acciones={msg.acciones} destinos={destinos} errores={msg.errores} compacto
                        onChange={(id, patch) => editarAccionMsg(msg.id, id, patch)} onRemove={id => quitarAccionMsg(msg.id, id)} />
                      {msg.acciones.length > 0 && (
                        <div className="flex gap-2">
                          <Button size="sm" variant="ghost" disabled={msg.estado === "guardando"} onClick={() => setMessages(p => p.map(m => m.id === msg.id ? { ...m, estado: "descartado" } : m))} className="flex-1 h-8 rounded-xl text-xs">{tr("Descartar")}</Button>
                          <Button size="sm" disabled={msg.estado === "guardando"} onClick={() => confirmarMsg(msg)} className="flex-1 h-8 rounded-xl text-xs font-bold bg-kiri-emerald hover:bg-kiri-sage text-white gap-1">
                            {msg.estado === "guardando" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}{" "}{tr("Confirmar ({0})", [msg.acciones.length])}</Button>
                        </div>
                      )}
                    </div>
                  )}
                  {msg.simulacion && (
                    <SimulacionCard sim={msg.simulacion} ahorroSugerido={ahorroSugerido} margenLibre={debtCapacityAmount} debtCapacity={debtCapacityAmount}
                      incomeFrequency={incomeFrequency} formatAmount={formatAmount} onAbrir={() => abrirSimulacion(msg.simulacion!)} />
                  )}
                  {msg.estado === "guardado" && <p className="text-[11px] font-bold text-kiri-emerald">{msg.resultado}</p>}
                  {msg.estado === "descartado" && <p className="text-[11px] text-muted-foreground">{tr("Descartado — no se guardó nada.")}</p>}

                  {msg.ir && (
                    <button onClick={() => { router.push(msg.ir!.ruta); if (isMobile) setIsOpen(false) }}
                      className="flex items-center gap-1 text-[11px] font-bold text-kiri-emerald hover:underline">
                      {msg.ir.etiqueta} <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                  {msg === ultimaAsistente && !loading && (msg.sugerencias?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {msg.sugerencias!.map((s, j) => (
                        <motion.button key={s} onClick={() => enviar(s)} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: 0.35 + j * 0.08, type: "spring", stiffness: 420, damping: 22 }} whileTap={{ scale: 0.94 }}
                          className="text-[11px] px-2.5 py-1 rounded-full border border-kiri-emerald/30 text-kiri-emerald hover:bg-kiri-emerald/10">{s}</motion.button>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
            {loading && <KiriPensando key="pensando" />}
            </AnimatePresence>
            <div ref={messagesEndRef} />
          </div>

          <div className="border-t border-border px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:pb-3 flex items-center gap-2">
            <button onClick={vozEnChat} aria-label={tr("Dictar pregunta")}
              className={cn("h-10 w-10 rounded-xl flex items-center justify-center shrink-0",
                chatEscuchando ? "bg-destructive/10 text-destructive animate-pulse" : "bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted")}>
              <Mic className="h-4 w-4" />
            </button>
            <Input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(input) } }}
              placeholder={chatEscuchando ? "Escuchando…" : tr("Pregúntale o pídele algo a Kiri…")}
              className="flex-1 h-10 rounded-xl bg-muted/40 border-none text-sm" disabled={loading} />
            <motion.button type="button" onClick={() => enviar(input)} disabled={!input.trim() || loading} whileTap={{ scale: 0.85, rotate: -12 }}
              animate={{ scale: input.trim() ? 1 : 0.92 }}
              className="h-10 w-10 rounded-xl bg-kiri-emerald hover:bg-kiri-sage text-white shrink-0 flex items-center justify-center disabled:opacity-50" aria-label={tr("Enviar")}>
              <Send className="h-4 w-4" />
            </motion.button>
          </div>
        </motion.div>
      )}
      </AnimatePresence>
    </>
  )
}
