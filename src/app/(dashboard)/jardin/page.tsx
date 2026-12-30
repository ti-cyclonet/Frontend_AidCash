"use client"

import { useMemo, useState, useEffect, useRef, useCallback } from "react"
import type { PointerEvent as ReactPointerEvent } from "react"
import { motion, useAnimationControls } from "framer-motion"
import { useRouter } from "next/navigation"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import {
  Heart, Sparkles,
  Flame, ChevronRight,
  Droplets, Lock, Check, Gift, Coins, Store, Lightbulb, UserPlus, Volume2, VolumeX, CloudLightning, CalendarClock, Leaf,
} from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { InviteLinkModal } from "@/components/social/InviteLinkPanel"
import { calcularClima, type ObligacionClima } from "@/lib/garden-clima"
import { tocarTrueno, prepararAudio, tocarToque, tocarPremio } from "@/lib/thunder-sound"
import { usePlan } from "@/lib/plan-context"
import { AvisoLimitada } from "@/components/plan/VersionLimitada"
import { OfertaPlan, irAPlanes } from "@/components/plan/OfertaPlan"
import {
  useJardinJuego, useCombo, useToquesSeguidos, useCosechaFrutos, FrutosArbol, ComboBadge, PremioSacudida, type PremioDelArbol, BotonRegar, HoyEnTuJardin, VuelosXP,
  TOQUES_PARA_SACUDIR, ID_BARRA_XP,
} from "@/components/jardin/juego"
import { ArbolKiri3D, type ClimaArbol, type EventoIsla, type EventoIslaCola, type GastoHormigaCola } from "@/components/jardin/arbol3d/ArbolKiri3D"
import { useTiendaJardin } from "@/components/jardin/tienda/useTiendaJardin"
import { vistaPrevia } from "@/components/jardin/arbol3d/motor/vistaPrevia"
import { PremioCofre, type PremioDeCofre } from "@/components/jardin/PremioCofre"
import { IconoEmoji } from "@/components/iconos/IconoKiri"
import { TiendaSheet, type PestanaTienda, type TipoCofre } from "@/components/jardin/tienda/TiendaSheet"
import { useToast } from "@/hooks/use-toast"
import { EQUIPADO_INICIAL, type Equipado } from "@/components/jardin/arbol3d/motor/especies"
import { nombreBaseGasto } from "@/lib/hormiga"
import { InvitaWidget } from "@/components/referidos/InvitaYGana"
import { celebrarLogro } from "@/components/referidos/CompartirLogro"
import {
  GARDEN_EVENT_RAIN, GARDEN_EVENT_HORMIGA, GARDEN_EVENT_INCOME, GARDEN_EVENT_SEMANA, GARDEN_EVENT_MONEDAS, consumirPagoPendiente,
  consumirLluviaPendiente, consumirHormigasPendientes, consumirIngresoPendiente, consumirSemanaPendiente,
} from "@/lib/garden-events"
import Link from "next/link"
import { cn } from "@/lib/utils"
import { useAppContext } from "@/lib/app-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import { useStreaks } from "@/hooks/use-streaks"
import { RachaChip } from "@/components/racha/RachaSheet"
import { userApi, loansApi, connectionsApi, emergencyFundApi, gamificationApi, planSemanalApi, WalletState, type PlanSemanalArbol } from "@/lib/api-client"
import { analyzeEmergencyFund } from "@/lib/recommendations"
import { useAuth } from "@/lib/auth-context"
import { useSocket, SOCKET_EVENTS } from "@/lib/socket-context"
import { calculateGardenXP, progresoNivel } from "@/lib/garden-xp"
import { useBudgetCategories } from "@/hooks/use-budget-categories"
import { TutorialSlider, useTutorialFirstTime } from "@/components/tutorial/TutorialSlider"
import type { Loan } from "@/lib/types"
import { tr, localeFecha } from "@/lib/i18n"
import { vibrar } from "@/lib/nativo"

// ─── Niveles del jardín ───────────────────────────────────────────────────────

interface GardenLevel {
  level: number
  name: string
  image: string
  xpRequired: number
}

const GARDEN_LEVELS: GardenLevel[] = [
  { level: 1, name: tr("Semilla"),             image: "/garden/tierra.png",          xpRequired: 0 },
  // XP que pide cada nivel: 850 para el 2, luego +1000, +2500, +4000, +6000.
  // Con uso diario (racha + misiones) se llega al 2 en ~2 semanas y al último
  // en varios meses de constancia.
  { level: 2, name: tr("Brote"),               image: "/garden/brote.png",           xpRequired: 850 },
  { level: 3, name: tr("Planta joven"),        image: "/garden/arbol_pequeno.png",   xpRequired: 1850 },
  { level: 4, name: tr("Árbol en crecimiento"), image: "/garden/arbol_mediano.png",  xpRequired: 4350 },
  { level: 5, name: tr("Árbol floreciente"),   image: "/garden/arbol_grande.png",    xpRequired: 8350 },
  { level: 6, name: tr("Jardín próspero"),     image: "/garden/arbol_flores.png",    xpRequired: 14350 },
]

function getGardenHealth(
  streak: number,
  hasIncome: boolean,
  totalAhorrado: number,
  totalDeuda: number,
  hasObligations: boolean,
  hasBudgetCategories: boolean,
): number {
  /**
   * Salud del jardín: 0–100%
   * Se calcula sumando puntos por cada hábito positivo:
   *
   * - Registrar ingreso (sueldo real): +15
   * - Tener racha activa: +5 por cada periodo (max +20)
   * - Tener ahorro > 0: +15
   * - No tener deudas: +15 (o +5 si tiene pero está pagando)
   * - Tener presupuesto por categorías: +10
   * - Tener obligaciones registradas: +10
   * - Base: +15 (todos empiezan con algo de vida)
   *
   * Total posible: 100
   */
  let health = 15 // Base: el jardín siempre tiene algo de vida

  // +15 por registrar ingreso
  if (hasIncome) health += 15

  // +5 por cada periodo de racha (max 20)
  health += Math.min(streak * 5, 20)

  // +15 por tener ahorros
  if (totalAhorrado > 0) health += 15

  // +15 si no tiene deudas, +5 si tiene pero está activamente pagando
  if (totalDeuda <= 0) {
    health += 15
  } else if (streak > 0) {
    health += 5 // Tiene deuda pero está pagando (racha activa)
  }

  // +10 por tener categorías de presupuesto configuradas
  if (hasBudgetCategories) health += 10

  // +10 por tener obligaciones registradas (demuestra control)
  if (hasObligations) health += 10

  return Math.max(0, Math.min(100, health))
}

/**
 * Con obligaciones vencidas el jardín está "En tormenta" sin importar el
 * puntaje — antes podía decir "Estable" (o incluso "Creciendo") mientras
 * había cuotas sin pagar, contradiciendo lo que mostraba Obligaciones.
 */
function getHealthLabel(h: number, hayVencidas = false): string {
  if (hayVencidas) return "En tormenta"
  if (h >= 85) return "Floreciendo"
  if (h >= 65) return "Creciendo"
  if (h >= 40) return "Estable"
  return "Necesita atención"
}

function getHealthEmoji(h: number, hayVencidas = false): string {
  if (hayVencidas) return "⛈️"
  if (h >= 85) return "🌳"
  if (h >= 65) return "🌿"
  if (h >= 40) return "🌱"
  return "🍂"
}

/**
 * Genera una recomendación contextual basada en lo que le falta al usuario.
 * Prioriza la acción más impactante que puede tomar ahora mismo.
 */
function getGardenRecommendation(
  hasIncome: boolean,
  totalAhorrado: number,
  totalDeuda: number,
  hasObligations: boolean,
  hasBudgetCategories: boolean,
  streak: number,
): string {
  if (!hasIncome) return tr("Registra tu sueldo real en Gestión → Billetera. Es el primer paso para que tu jardín crezca.")
  if (!hasObligations && !hasBudgetCategories) return tr("Registra tus obligaciones y crea tu presupuesto para tener el control total.")
  if (!hasBudgetCategories) return tr("Crea categorías de presupuesto en Gestión para saber exactamente a dónde va tu dinero.")
  if (!hasObligations) return tr("Registra tus deudas y gastos fijos en Obligaciones para visualizar tu balance real.")
  if (totalAhorrado <= 0) return tr("¡Es momento de ahorrar! Ve a Ahorro y crea tu primer bolsillo. Cada peso cuenta.")
  if (totalDeuda > 0 && streak < 3) return tr("Mantén tu racha pagando a tiempo. Cada periodo consistente fortalece tu jardín.")
  if (streak < 6) return tr("Sigue así, tu constancia está dando frutos. Cada periodo suma XP a tu jardín.")
  return tr("Excelente trabajo. Tu jardín florece gracias a tus decisiones financieras inteligentes.")
}

/**
 * Clima financiero del jardín — capa puramente visual (sol/lluvia/nubes) que se
 * superpone al árbol sin tocar tu imagen. Ligado a eventos reales, no es un
 * estado fijo:
 * - Nubes: hay una obligación sin pagar que vence en ≤3 días (o vencida). Gana
 *   siempre, es la señal más urgente. Desaparecen solas en cuanto se paga.
 * - Lluvia: acabas de registrar un ahorro — dura unos segundos (showRainCelebration)
 *   y para sola, no se queda lloviendo para siempre.
 * - Sol: estado neutro, todo en orden.
 */
type GardenWeather = "sol" | "lluvia" | "nubes" | "tormenta"

/**
 * Tormenta: hay obligaciones VENCIDAS — rayos cada pocos segundos mientras se
 * esté en el jardín. La lluvia del ahorro gana unos segundos sobre todo lo
 * demás (antes las nubes le ganaban y el ahorro no se celebraba nunca si
 * había un pago próximo).
 */
function getGardenWeather(hayVencidas: boolean, hayProximas: boolean, showRainCelebration: boolean): GardenWeather {
  if (showRainCelebration) return "lluvia"
  if (hayVencidas) return "tormenta"
  if (hayProximas) return "nubes"
  return "sol"
}

const WEATHER_META: Record<GardenWeather, { icon: string; label: string }> = {
  sol: { icon: "☀️", label: tr("Todo en orden") },
  lluvia: { icon: "🌧️", label: tr("¡Buen ahorro!") },
  nubes: { icon: "☁️", label: tr("Pago próximo") },
  tormenta: { icon: "⛈️", label: tr("Pagos vencidos") },
}

/**
 * Filtro CSS según salud del jardín. No usa hue-rotate a propósito: funciona
 * igual de bien sobre follaje verde que sobre la imagen de tierra/semilla del
 * nivel 1, sin riesgo de desfasar el color hacia tonos raros.
 * Incluye el drop-shadow existente para no pisar el filtro que ya tenías en
 * className (dos "filter" — uno por clase de Tailwind y otro por style inline—
 * no conviven: el inline gana y borra el otro).
 */
function moodFilter(health: number): string {
  const sat = (0.5 + (health / 100) * 0.8).toFixed(2)
  const bright = (0.85 + (health / 100) * 0.25).toFixed(2)
  const gray = health < 35 ? 0.25 : 0
  return `grayscale(${gray}) saturate(${sat}) brightness(${bright}) drop-shadow(0 0 40px rgba(16,185,129,0.15))`
}

// Frases cortas de "personalidad" — no reemplazan tu gardenRecommendation
// (esa sigue siendo la instrucción accionable); esto es solo tono/carácter.
const GARDEN_PHRASES: Record<string, string[]> = {
  "Floreciendo": [tr("¡Hoy me siento espectacular!"), tr("Gracias por cuidarme tan bien"), tr("Este es tu mejor periodo hasta ahora")],
  "Creciendo": [tr("Vamos bien, sigue así"), tr("Un gasto hormiga menos hoy = más crecimiento"), tr("Me gusta cómo vas esta semana")],
  "Estable": [tr("Podemos llegar más lejos juntos"), tr("Un pequeño ahorro hoy ayuda bastante"), tr("Sigamos construyendo el hábito")],
  "Necesita atención": [tr("Hace días que no me visitas..."), tr("Necesito que registres algo hoy"), tr("Mis hojas se sienten un poco tristes")],
  "En tormenta": [tr("Tengo pagos vencidos encima..."), tr("Toca las nubes y te muestro qué falta"), tr("Ponte al día y vuelve el sol")],
}

function useCyclePhrase(list: string[], intervalMs = 4500): string {
  const [i, setI] = useState(0)
  useEffect(() => {
    setI(0)
    if (list.length <= 1) return
    const t = setInterval(() => setI((v) => (v + 1) % list.length), intervalMs)
    return () => clearInterval(t)
  }, [list, intervalMs])
  return list[i] ?? ""
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function JardinPage() {
  const router = useRouter()
  const { showTutorial, dismissTutorial } = useTutorialFirstTime("jardin")
  const { formatAmount, incomeFrequency, user, income } = useAppContext()
  const { user: authUser } = useAuth()
  const { debts, fixedExpenses, totalAhorrado, savingsHistory, loading: financeLoading } = useFinanceData()
  const { streakActual, badgesDesbloqueados, capullos, xpFromMissions, xpFromWatering, xpFromJardin, xpFromRacha, loading: streakLoading } = useStreaks(incomeFrequency)
  const { plan, limitado } = usePlan()
  const { budgetCategories } = useBudgetCategories()

  const [wallet, setWallet] = useState<WalletState>({
    cashBalance: 0, ahorro: 0, obligaciones: 0, libre: 0, endeudamiento: 0,
  })
  useEffect(() => {
    userApi.getWallet().then(({ data }) => { if (data) setWallet(data.wallet) })
    const refresh = () => userApi.getWallet().then(({ data }) => { if (data) setWallet(data.wallet) })
    window.addEventListener("kiri:wallet-updated", refresh)
    return () => window.removeEventListener("kiri:wallet-updated", refresh)
  }, [])

  // ── Plan semanal (Billetera): si la semana va rápido se nubla; si la última
  //    semana se cerró fallida se secan unas hojas hasta lograr la siguiente ──
  const [planArbol, setPlanArbol] = useState<PlanSemanalArbol | null>(null)
  useEffect(() => {
    const cargar = () => planSemanalApi.arbol().then(({ data }) => { if (data) setPlanArbol(data) })
    cargar()
    window.addEventListener("kiri:wallet-updated", cargar)
    return () => window.removeEventListener("kiri:wallet-updated", cargar)
  }, [])
  const semanaFallida = planArbol?.ultima?.estado === "fallida"

  // ── Clima según obligaciones (vencidas → tormenta, próximas → nubes) ──────
  const clima = useMemo(() => calcularClima(debts, fixedExpenses), [debts, fixedExpenses])
  const hayVencidas = clima.vencidas.length > 0
  const [climaOpen, setClimaOpen] = useState(false)
  const [invitarOpen, setInvitarOpen] = useState(false)

  // Sonido de los truenos — activado por defecto, se recuerda por dispositivo
  const [sonidoOn, setSonidoOn] = useState(true)
  useEffect(() => {
    try { setSonidoOn(localStorage.getItem("kiri_garden_sound") !== "off") } catch { /* sin storage */ }
    const unlock = () => prepararAudio()
    window.addEventListener("pointerdown", unlock, { once: true })
    return () => window.removeEventListener("pointerdown", unlock)
  }, [])
  const toggleSonido = () => {
    prepararAudio()
    setSonidoOn(v => {
      try { localStorage.setItem("kiri_garden_sound", v ? "off" : "on") } catch { /* sin storage */ }
      return !v
    })
  }

  // ── Minijuego: frutos, combo para sacudir y riego (components/jardin/juego) ──
  // La XP que se gana jugando se suma aquí al instante (el servidor ya la guardó)
  const [xpJugando, setXpJugando] = useState(0)
  const [xpPulso, setXpPulso] = useState<{ id: number; xp: number } | null>(null)
  const sumarXp = useCallback((xp: number) => {
    setXpJugando(v => v + xp)
    window.setTimeout(() => setXpPulso({ id: Date.now(), xp }), 850) // cuando el fruto llega a la barra
  }, [])
  const juego = useJardinJuego(sumarXp)
  const [sacudidaKey, setSacudidaKey] = useState(0)
  // Árbol 3D: si el dispositivo no tiene WebGL se vuelve al árbol en imágenes
  const [fallo3D, setFallo3D] = useState(false)
  const [premio, setPremio] = useState<PremioDelArbol | null>(null)
  /** Cae como fruto dorado en el árbol 3D; al abrirse se muestra en `premio` */
  const [premioCae, setPremioCae] = useState<(PremioDelArbol & { id: number; grande: boolean }) | null>(null)
  const mostrarPremio = useCallback((p: PremioDelArbol) => { if (sonidoOn) tocarPremio(); vibrar("logro"); setPremio(p) }, [sonidoOn])
  const recibirPremio = (r: { tipo: "xp" | "boost"; xp: number; etiqueta: string }) => {
    const p = { tipo: r.tipo, xp: r.xp, etiqueta: r.etiqueta }
    if (fallo3D) window.setTimeout(() => mostrarPremio(p), 450)
    else setPremioCae({ ...p, id: Date.now(), grande: r.tipo === "boost" || r.xp >= 20 })
  }
  const recibirPremioRef = useRef(recibirPremio)
  recibirPremioRef.current = recibirPremio
  const [avisoJuego, setAvisoJuego] = useState<string | null>(null)
  const sacudiendo = useRef(false)
  const onCombo = useCallback((n: number) => {
    if (sonidoOn) tocarToque(n)
    if (n !== TOQUES_PARA_SACUDIR || !juego.estado || sacudiendo.current) return
    if (juego.estado.sacudida) {
      setAvisoJuego(tr("Ya sacudiste tu árbol hoy. Vuelve mañana por otro premio"))
      window.setTimeout(() => setAvisoJuego(null), 2600)
      return
    }
    sacudiendo.current = true
    setSacudidaKey(k => k + 1)
    vibrar("fuerte")
    juego.sacudir().then(r => {
      sacudiendo.current = false
      if (!r) return
      recibirPremioRef.current(r)
    })
  }, [juego, sonidoOn])
  const combo = useCombo(onCombo)
  // 50 toques seguidos (si para más de 1,2 s vuelve a 0) → premio mayor, 1 vez al día
  const ganandoToques = useRef(false)
  const onMetaToques = useCallback(() => {
    if (!juego.estado || juego.estado.premioToques || ganandoToques.current) return
    ganandoToques.current = true
    vibrar("logro")
    setSacudidaKey(k => k + 1)
    juego.ganarToques().then(r => {
      ganandoToques.current = false
      if (!r) return
      recibirPremioRef.current(r)
    })
  }, [juego, sonidoOn])
  const toquesDia = useToquesSeguidos(juego.estado?.toquesPremio ?? 50, onMetaToques)
  const tocarArbol = useCallback(() => { vibrar("toque"); combo.tocar(); toquesDia.contar() }, [combo, toquesDia])
  const cosecha = useCosechaFrutos(sonidoOn, juego.cosechar)
  // Mientras se mantiene presionado Regar, la regadera del árbol 3D echa agua
  const [regandoBoton, setRegandoBoton] = useState(false)
  // Monedas, cofres y lo equipado vienen del servidor (lib/economia.ts del backend);
  // la tienda compra y equipa por allá, y el cofre de la isla solo anima el premio que sorteó el servidor.
  const tienda = useTiendaJardin()
  const { toast } = useToast()
  const equipado: Equipado = (tienda.estado?.equipado as Equipado | undefined) ?? EQUIPADO_INICIAL
  const [tiendaAbierta, setTiendaAbierta] = useState(false)
  const [pestanaTienda, setPestanaTienda] = useState<PestanaTienda>("habitantes")
  const [cofreElegido, setCofreElegido] = useState<TipoCofre | null>(null)
  const [premioCofre, setPremioCofre] = useState<PremioDeCofre | null>(null)
  const cofresPendientes = tienda.estado?.cofres ?? []
  // En la isla sale el cofre que eligió en la tienda; si no, el mejor que tenga pendiente
  const cofreIsla: TipoCofre | null = (cofreElegido && cofresPendientes.some(c => c.tipo === cofreElegido) ? cofreElegido : null)
    ?? (["legendario", "raro", "comun"] as const).find(t => cofresPendientes.some(c => c.tipo === t)) ?? null
  const abrirTienda = (p?: PestanaTienda) => { if (p) setPestanaTienda(p); setTiendaAbierta(true) }
  const verCofre = (t: TipoCofre) => { setCofreElegido(t); setTiendaAbierta(false) }
  // Llega desde el aviso del cofre regalado (CofreRegaloBienvenida): "/jardin?cofre=raro"
  // o, si ya estaba en el jardín, con el evento kiri:ver-cofre. Ese cofre sale en la isla.
  useEffect(() => {
    const esTipo = (v: unknown): v is TipoCofre => v === "comun" || v === "raro" || v === "legendario"
    const delParametro = new URLSearchParams(window.location.search).get("cofre")
    if (esTipo(delParametro)) {
      verCofre(delParametro)
      window.history.replaceState(null, "", window.location.pathname)
    }
    const alPedir = (e: Event) => { const t = (e as CustomEvent<{ tipo?: unknown }>).detail?.tipo; if (esTipo(t)) verCofre(t) }
    window.addEventListener("kiri:ver-cofre", alPedir)
    return () => window.removeEventListener("kiri:ver-cofre", alPedir)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // La imagen del cofre abierto se deja lista para que el premio salga completo de una
  useEffect(() => { if (cofreIsla) vistaPrevia("cofre", `${cofreIsla}:abierto`, true) }, [cofreIsla])
  /** Tocaron el cofre de la isla: el servidor sortea el premio; true = la tapa se abre. */
  const abrirCofre = async (tipo: TipoCofre): Promise<boolean> => {
    const id = tienda.estado?.cofres.find(c => c.tipo === tipo)?.id
    if (!id) return false
    const { data, error } = await gamificationApi.abrirCofre(id)
    if (!data) {
      toast({ title: tr("No se pudo abrir el cofre"), description: error ?? tr("Intenta de nuevo."), variant: "destructive" })
      tienda.recargar()
      return false
    }
    // El premio se anuncia cuando la tapa ya se abrió y saltan las monedas
    window.setTimeout(() => {
      tienda.setEstado(data.tienda)
      const { monedas, articulo } = data.premio
      setPremioCofre({ tipo, monedas, articulo: articulo ?? null })
      if (sonidoOn) tocarPremio()
      vibrar("logro")
    }, 650)
    return true
  }

  // ── Habitantes de la isla: muestran tus finanzas reales sin leer números ──
  const habitantes = tienda.estado?.equipado.habitantes ?? []
  // Ahorro del mes contra una meta del 10 % del ingreso (mínimo $50.000)
  const ahorroMes = useMemo(() => {
    const mes = new Date().toISOString().slice(0, 7)
    return savingsHistory.reduce((a, e) => !e.created_at?.startsWith(mes) ? a : e.tipo === "ahorro" ? a + e.monto : e.tipo === "retiro" ? a - e.monto : a, 0)
  }, [savingsHistory])
  const metaAhorroMes = Math.max(50000, Math.round((income || 0) * 0.1))
  const finanzasIsla = useMemo(() => ({
    ahorroPct: Math.max(0, ahorroMes) / metaAhorroMes,
    racha: streakActual,
  }), [ahorroMes, metaAhorroMes, streakActual])
  const [avisoIsla, setAvisoIsla] = useState<{ id: number; texto: string } | null>(null)
  const avisoIslaTimer = useRef<number | null>(null)
  const decirIsla = (texto: string) => {
    setAvisoIsla({ id: Date.now(), texto })
    if (avisoIslaTimer.current) window.clearTimeout(avisoIslaTimer.current)
    avisoIslaTimer.current = window.setTimeout(() => setAvisoIsla(null), 3800)
  }
  useEffect(() => () => { if (avisoIslaTimer.current) window.clearTimeout(avisoIslaTimer.current) }, [])
  /** Al tocar un habitante te cuenta lo que muestra. */
  const tocarHabitante = (clave: string) => {
    vibrar("toque")
    const f = finanzasIsla
    switch (clave) {
      case "chanchito":
        decirIsla(ahorroMes > 0
          ? tr("Llevas {0} ahorrados este mes ({1} % de tu meta de {2})", [formatAmount(ahorroMes), Math.round(f.ahorroPct * 100), formatAmount(metaAhorroMes)])
          : tr("El chanchito tiene hambre: registra tu primer ahorro del mes"))
        break
      case "gnomo":
        decirIsla(f.racha > 0 ? tr("Llevas {0} días de racha. ¡No la rompas!", [f.racha]) : tr("Tu racha está en cero y Don Gnomo apagó su farol. Entra cada día para volver a prenderlo"))
        break
      case "pajaros":
        decirIsla(tr("Los pájaros cantan cada vez que registras un ingreso"))
        break
    }
  }

  // ── Cerca del fondo de emergencia: se arma con el % real del fondo (misma
  //    meta mínima de 3 meses de gastos fijos que muestra Ahorro → Emergencia).
  //    Completa, los gastos hormiga ya no alcanzan el árbol.
  const [fondoActual, setFondoActual] = useState(0)
  useEffect(() => {
    const cargar = () => emergencyFundApi.get().then(({ data }) => { if (data) setFondoActual(Number(data.fondoActual) || 0) })
    cargar()
    window.addEventListener("kiri:wallet-updated", cargar)
    return () => window.removeEventListener("kiri:wallet-updated", cargar)
  }, [])
  const totalGastosFijos = fixedExpenses.reduce((a, fe) => a + Number(fe.monto), 0)
  const fondoPct = analyzeEmergencyFund(totalGastosFijos, fondoActual, 0).pctMinima
  const cercaCompleta = fondoPct >= 100
  const cercaCompletaRef = useRef(cercaCompleta)
  cercaCompletaRef.current = cercaCompleta
  // Regadera del árbol 3D tras regar, ahorrar o cuando un amigo riega: un
  // momento corto (el mensaje y el clima "¡Buen ahorro!" duran aparte)
  const [regadera, setRegadera] = useState(false)
  const regaderaTimer = useRef<number | null>(null)
  const sacarRegadera = () => {
    setRegadera(true)
    if (regaderaTimer.current) window.clearTimeout(regaderaTimer.current)
    regaderaTimer.current = window.setTimeout(() => setRegadera(false), 2800)
  }
  const regar = async () => {
    const r = await juego.regar()
    if (!r) return false
    sacarRegadera()
    setShowRainCelebration(true)
    setRainMessage(tr("¡Regaste tu árbol! +{0} XP", [r.xp]))
    if (rainTimer.current) window.clearTimeout(rainTimer.current)
    rainTimer.current = window.setTimeout(() => { setShowRainCelebration(false); setRainMessage(null) }, 5000)
    return true
  }

  // ── XP y nivel actual ─────────────────────────────────────────────────────
  // Mientras streakLoading es true, streakActual/xpFromMissions todavía valen 0
  // (estado inicial antes de que responda la API) — eso calculaba nivel 1
  // (Semilla) por un instante y se veía un parpadeo semilla→árbol real en cada
  // refresh. dataReady evita mostrar el árbol hasta tener el nivel real.
  const dataReady = !streakLoading && !financeLoading
  // Insignia "Cerca completa": el fondo de emergencia llegó al 100 % (el servidor la da una sola vez)
  const cercaPedida = useRef(false)
  useEffect(() => {
    if (fondoPct < 100 || cercaPedida.current || !dataReady) return
    cercaPedida.current = true
    gamificationApi.unlockBadge("cerca_completa").catch(() => {})
  }, [fondoPct, dataReady])
  // Un capullo salvó la racha hoy: se abre en el árbol una sola vez (por día)
  const [capulloAbierto, setCapulloAbierto] = useState(0)
  useEffect(() => {
    const hoy = new Date(), clave = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`
    if (capullos.ultimoUso !== clave) return
    try {
      if (localStorage.getItem("kiri_capullo_visto") === clave) return
      localStorage.setItem("kiri_capullo_visto", clave)
    } catch { /* sin storage: se muestra igual */ }
    setCapulloAbierto(Date.now())
  }, [capullos.ultimoUso])

  const currentXP = calculateGardenXP(xpFromRacha, badgesDesbloqueados.length, xpFromMissions, xpFromWatering, xpFromJardin) + xpJugando
  const currentLevelIdx = GARDEN_LEVELS.findIndex((l, i) =>
    i === GARDEN_LEVELS.length - 1 || currentXP < GARDEN_LEVELS[i + 1].xpRequired
  )
  const currentLevel = GARDEN_LEVELS[currentLevelIdx]
  const nextLevel = GARDEN_LEVELS[currentLevelIdx + 1]

  // ── Detección de level-up (aura dorada) ───────────────────────────────────
  const [showLevelUpGlow, setShowLevelUpGlow] = useState(false)
  useEffect(() => {
    const LS_KEY = "kiri_garden_last_level"
    const savedLevel = parseInt(localStorage.getItem(LS_KEY) ?? "0", 10)
    if (savedLevel > 0 && currentLevelIdx > savedLevel - 1) {
      // ¡Subió de nivel! Mostrar aura dorada
      setShowLevelUpGlow(true)
      // Auto-ocultar después de 8 segundos
      const timer = setTimeout(() => setShowLevelUpGlow(false), 8000)
      localStorage.setItem(LS_KEY, String(currentLevelIdx + 1))
      return () => clearTimeout(timer)
    }
    // Guardar nivel actual si es la primera vez
    if (savedLevel === 0 || savedLevel !== currentLevelIdx + 1) {
      localStorage.setItem(LS_KEY, String(currentLevelIdx + 1))
    }
  }, [currentLevelIdx])
  // Momentos de alegría → celebrar y ofrecer compartir (CompartirLogro)
  useEffect(() => {
    if (!showLevelUpGlow) return
    if (sonidoOn) tocarPremio()
    celebrarLogro({ clave: `nivel_${currentLevel.level}`, icono: "arbol", titulo: tr("Mi árbol Kiri subió a nivel {0}: {1}", [currentLevel.level, currentLevel.name]), detalle: tr("Cuidando mi plata todos los días, mi jardín financiero crece.") })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showLevelUpGlow])
  useEffect(() => {
    const hitos = [7, 14, 30, 60, 100, 200, 365]
    if (!dataReady || !hitos.includes(streakActual)) return
    celebrarLogro({ clave: `racha_${streakActual}`, icono: "llama", titulo: tr("{0} días seguidos cuidando mi plata", [streakActual]), detalle: tr("Mi racha en Kiri sigue viva. ¡La constancia es lo que hace crecer el árbol!") })
  }, [dataReady, streakActual])

  // La barra arranca en 0 en cada nivel y se llena con lo que cuesta el siguiente
  const nivelXp = progresoNivel(currentXP, currentLevel.xpRequired, nextLevel?.xpRequired ?? null)
  const xpProgress = nivelXp.pct
  const xpNeeded = nivelXp.faltan

  // ── Lluvia por ahorro — la registra la capa de API al aportar a un
  //    bolsillo (lib/garden-events.ts): si estás viendo el árbol llueve en el
  //    momento; si no, llueve apenas entras. ──
  const [showRainCelebration, setShowRainCelebration] = useState(false)
  const [rainMessage, setRainMessage] = useState<string | null>(null)
  const rainTimer = useRef<number | null>(null)
  // Lo que pasa en la app y los habitantes de la isla muestran (Don Gnomo, chanchito, pájaros)
  const [eventosIsla, setEventosIsla] = useState<EventoIslaCola[]>([])
  const eventoIslaId = useRef(0)
  const avisarIsla = (tipo: EventoIsla) => setEventosIsla(prev => [...prev.slice(-8), { id: ++eventoIslaId.current, tipo }])
  const celebrarAhorro = (monto?: number) => {
    avisarIsla("ahorro")
    sacarRegadera()
    setShowRainCelebration(true)
    setRainMessage(monto ? tr("Ahorraste {0}. ¡Tu ahorro riega tu árbol!", [formatAmount(monto)]) : tr("Ahorro registrado. ¡Tu ahorro riega tu árbol!"))
    if (rainTimer.current) window.clearTimeout(rainTimer.current)
    rainTimer.current = window.setTimeout(() => { setShowRainCelebration(false); setRainMessage(null) }, 8000)
  }
  useEffect(() => {
    const pendiente = consumirLluviaPendiente()
    if (pendiente) window.setTimeout(() => celebrarAhorro(pendiente.monto), 900)
    const onSaving = (e: Event) => {
      consumirLluviaPendiente()
      celebrarAhorro((e as CustomEvent<{ monto?: number }>).detail?.monto)
    }
    window.addEventListener(GARDEN_EVENT_RAIN, onSaving)
    return () => window.removeEventListener(GARDEN_EVENT_RAIN, onSaving)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Ingreso registrado: sale el sol dorado y caen monedas ────────────────
  const [showIncome, setShowIncome] = useState(false)
  const [incomeMessage, setIncomeMessage] = useState<string | null>(null)
  const incomeTimer = useRef<number | null>(null)
  const celebrarIngreso = (monto?: number) => {
    setShowIncome(true)
    setIncomeMessage(monto ? tr("Llegó tu ingreso de {0}. ¡Sale el sol en tu jardín!", [formatAmount(monto)]) : tr("Ingreso registrado. ¡Sale el sol en tu jardín!"))
    if (incomeTimer.current) window.clearTimeout(incomeTimer.current)
    incomeTimer.current = window.setTimeout(() => { setShowIncome(false); setIncomeMessage(null) }, 6000)
  }
  useEffect(() => {
    const pendiente = consumirIngresoPendiente()
    if (pendiente) window.setTimeout(() => celebrarIngreso(pendiente.monto), 700)
    const onIncome = (e: Event) => {
      consumirIngresoPendiente()
      celebrarIngreso((e as CustomEvent<{ monto?: number }>).detail?.monto)
    }
    window.addEventListener(GARDEN_EVENT_INCOME, onIncome)
    return () => window.removeEventListener(GARDEN_EVENT_INCOME, onIncome)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Semana del plan cerrada: lograda → sol y monedas; fallida → aviso ─────
  const celebrarSemana = (indice: number, lograda: boolean) => {
    if (lograda) {
      avisarIsla("celebrar")
      setShowIncome(true)
      setIncomeMessage(tr("Lograste la semana {0} de tu plan", [indice]))
      if (incomeTimer.current) window.clearTimeout(incomeTimer.current)
      incomeTimer.current = window.setTimeout(() => { setShowIncome(false); setIncomeMessage(null) }, 6000)
    } else {
      toast({ title: tr("Semana {0}: te pasaste del plan", [indice]), description: tr("Unas hojas se secaron. Logra la próxima semana y tu árbol reverdece.") })
    }
  }
  useEffect(() => {
    const pendiente = consumirSemanaPendiente()
    if (pendiente) window.setTimeout(() => celebrarSemana(pendiente.indice, pendiente.lograda), 1200)
    const onSemana = (e: Event) => {
      consumirSemanaPendiente()
      const d = (e as CustomEvent<{ indice: number; lograda: boolean }>).detail
      celebrarSemana(d.indice, d.lograda)
    }
    window.addEventListener(GARDEN_EVENT_SEMANA, onSemana)
    return () => window.removeEventListener(GARDEN_EVENT_SEMANA, onSemana)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Pagaste una obligación: Don Gnomo barre las hojas secas ──────────────
  useEffect(() => {
    if (consumirPagoPendiente()) window.setTimeout(() => avisarIsla("pago"), 1000)
    const onPago = () => { consumirPagoPendiente(); avisarIsla("pago") }
    window.addEventListener(GARDEN_EVENT_MONEDAS, onPago)
    return () => window.removeEventListener(GARDEN_EVENT_MONEDAS, onPago)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── "Fulano regó tu árbol" — mensajito flotante + lluvia después ──────────
  // Antes de esto, regar el jardín de un amigo no dejaba NADA visible para
  // quien lo recibía salvo un push genérico ("alguien regó tu jardín") — acá
  // nunca aparecía nada dentro de la app. Ahora, si estás viendo el jardín
  // justo cuando te riegan, sale el aviso con el nombre real y, cuando
  // termina de aparecer y desvanecerse, arranca la lluvia (mismo estado que
  // ya usa la celebración de ahorro).
  const [wateredMessage, setWateredMessage] = useState<string | null>(null)
  const { socket } = useSocket()

  const celebrateWatered = (message: string) => {
    // El riego empieza de una vez, con el mensaje debajo del árbol
    setWateredMessage(message)
    setRiegosAmigo(n => n + 1)
    setTimeout(() => setWateredMessage(null), 4000)
  }

  // Si tienes a Don Gnomo riega él solo, con su regadera (la normal es para
  // cuando ahorras o riegas tú). Sin gnomo sale la regadera de siempre con la
  // lluvia. Se espera a saber quién vive en la isla.
  const [riegosAmigo, setRiegosAmigo] = useState(0)
  const islaLista = !!tienda.estado
  const conGnomo = habitantes.includes("gnomo") && !fallo3D
  useEffect(() => {
    if (!riegosAmigo || !islaLista) return
    if (conGnomo) avisarIsla("riegoAmigo")
    else {
      sacarRegadera()
      setShowRainCelebration(true)
      if (rainTimer.current) window.clearTimeout(rainTimer.current)
      rainTimer.current = window.setTimeout(() => setShowRainCelebration(false), 8000)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [riegosAmigo, islaLista])

  useEffect(() => {
    if (!socket) return
    const onWatered = (data: Record<string, unknown>) => {
      celebrateWatered(tr("{0} regó tu árbol", [(data.fromName as string) ?? tr("Un amigo")]))
    }
    socket.on(SOCKET_EVENTS.GARDEN_WATERED, onWatered)
    return () => { socket.off(SOCKET_EVENTS.GARDEN_WATERED, onWatered) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket])

  // Si te regaron hoy pero no tenías la app abierta en ese momento (el caso
  // más común), el aviso no se pierde: al entrar se muestra una sola vez por
  // día — justo el empujoncito para que vuelvas a revisar tu jardín aunque
  // te lo hayan perdido en vivo.
  useEffect(() => {
    connectionsApi.getFriendsGarden().then(({ data }) => {
      if (!data || data.friendsWhoWateredYouToday <= 0) return
      const LS_KEY = "kiri_garden_watered_seen"
      const today = new Date().toISOString().split("T")[0]
      if (localStorage.getItem(LS_KEY) === today) return
      localStorage.setItem(LS_KEY, today)
      const count = data.friendsWhoWateredYouToday
      celebrateWatered(count === 1 ? tr("Un amigo regó tu árbol hoy") : tr("{0} amigos regaron tu árbol hoy", [count]))
    }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Gasto hormiga: sale una hormiga por cada gasto, sube al tronco y baja
  //    cargándolo. Llega desde cualquier pantalla vía CustomEvent (ver
  //    impulseApi.create); si el Jardín no estaba abierto, se ve al entrar.
  //    No cambia el cielo: antes traía una tormenta de 4,5 s y al entrar parecía
  //    que había una deuda vencida. La tormenta es solo de obligaciones vencidas.
  const [mensajeHormiga, setMensajeHormiga] = useState<string | null>(null)
  const hormigaTimer = useRef<number | null>(null)
  const [gastosHormiga, setGastosHormiga] = useState<GastoHormigaCola[]>([])
  const gastoIdRef = useRef(0)
  const llegaronGastosHormiga = (lista: { nombre?: string; monto?: number }[]) => {
    if (!lista.length) return
    const ultimo = lista[lista.length - 1], nombre = ultimo.nombre ? nombreBaseGasto(ultimo.nombre) : undefined
    // Con la cerca completa el fondo de emergencia frena a las hormigas
    setMensajeHormiga(cercaCompletaRef.current
      ? nombre ? tr("Gasto hormiga: \"{0}\". Tu fondo de emergencia protegió el jardín", [nombre]) : tr("Gasto hormiga registrado. Tu fondo de emergencia protegió el jardín")
      : nombre ? tr("Gasto hormiga: \"{0}\". Una hormiga va camino a tu árbol", [nombre]) : tr("Gasto hormiga registrado. Una hormiga va camino a tu árbol"))
    if (hormigaTimer.current) window.clearTimeout(hormigaTimer.current)
    hormigaTimer.current = window.setTimeout(() => setMensajeHormiga(null), 4500)
    setGastosHormiga(prev => [...prev, ...lista.map(g => ({ id: ++gastoIdRef.current, nombre: nombreBaseGasto(g.nombre ?? "") || tr("Gasto"), monto: Number(g.monto) || 0 }))])
  }
  useEffect(() => {
    const pendientes = consumirHormigasPendientes()
    if (pendientes.length) window.setTimeout(() => llegaronGastosHormiga(pendientes), 1100)
    const onImpulse = (e: Event) => {
      consumirHormigasPendientes()
      const detalle = (e as CustomEvent<{ nombre?: string; monto?: number }>).detail
      llegaronGastosHormiga([detalle ?? {}])
    }
    window.addEventListener(GARDEN_EVENT_HORMIGA, onImpulse)
    return () => window.removeEventListener(GARDEN_EVENT_HORMIGA, onImpulse)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Préstamos sociales (solo ACTIVE donde soy borrower) — antes quedaban
  //    fuera de "deuda total" acá y en cualquier otro lugar que mostrara esta
  //    cifra: alguien con un préstamo activo con un amigo veía su jardín (y
  //    su % de libertad financiera) como si esa deuda no existiera.
  const [socialLoansOwed, setSocialLoansOwed] = useState<Loan[]>([])
  useEffect(() => {
    if (!authUser?.id) return
    loansApi.list().then(({ data }) => {
      if (data?.loans) {
        const active = (data.loans as unknown as Loan[]).filter(
          l => l.status === "ACTIVE" && l.borrowerId === authUser.id
        )
        setSocialLoansOwed(active)
      }
    }).catch(() => {})
  }, [authUser?.id])

  // ── Métricas del jardín ───────────────────────────────────────────────────
  const totalDeudaPrestamos = socialLoansOwed.reduce((a, l) => a + Number(l.remainingAmount), 0)
  const totalDeuda = debts.reduce((a, d) => a + Number(d.saldoRestante ?? d.montoTotal), 0) + totalDeudaPrestamos

  // Verificar si tiene categorías de presupuesto configuradas
  const hasBudgetCategories = budgetCategories.length > 0

  // Cada obligación vencida resta salud (hasta 45 puntos): el árbol no puede
  // verse sano con cuotas sin pagar.
  const gardenHealth = Math.max(5, getGardenHealth(
    streakActual,
    wallet.cashBalance > 0,
    totalAhorrado,
    totalDeuda,
    debts.length > 0,
    hasBudgetCategories,
  ) - (hayVencidas ? Math.min(45, 15 + 10 * clima.vencidas.length) : 0) - (semanaFallida ? 12 : 0))
  const healthLabel = getHealthLabel(gardenHealth, hayVencidas)
  const healthEmoji = getHealthEmoji(gardenHealth, hayVencidas)

  const gardenRecommendation = hayVencidas
    ? (clima.vencidas.length === 1
      ? tr("Tienes 1 obligación vencida por {0}. Toca las nubes para verla y ponte al día.", [formatAmount(clima.totalVencido)])
      : tr("Tienes {0} obligaciones vencidas por {1}. Toca las nubes para verlas y ponte al día.", [clima.vencidas.length, formatAmount(clima.totalVencido)]))
    : getGardenRecommendation(
      wallet.cashBalance > 0,
      totalAhorrado,
      totalDeuda,
      debts.length > 0,
      hasBudgetCategories,
      streakActual,
    )

  // Clima financiero — ver getGardenWeather.
  const gardenWeather = getGardenWeather(hayVencidas, clima.proximas.length > 0, showRainCelebration)
  // En el árbol 3D el ahorro y el riego no traen lluvia: sale la regadera.
  // El cielo solo depende de las obligaciones.
  const climaArbol: ClimaArbol = hayVencidas ? "tormenta" : clima.proximas.length > 0 ? "nubes" : "sol"
  const frase = useCyclePhrase(GARDEN_PHRASES[healthLabel] ?? [])
  const cloudBadge = hayVencidas
    ? tr("{0} vencida{1} · toca aquí", [clima.vencidas.length, clima.vencidas.length === 1 ? "" : "s"])
    : clima.proximas.length > 0 ? tr("{0} por vencer · toca aquí", [clima.proximas.length]) : null

  // Colchón: cuántos meses de obligaciones podrías cubrir solo con tus ahorros (Consejo Kiri)
  const deudasActivas = debts.filter(d => d.estado === "activa")
  const gastoMensualObligaciones = deudasActivas.reduce((a, d) => a + (d.cuotaBase ?? d.cuotaPeriodo) * (d.frecuenciaPago === "quincenal" ? 2 : 1), 0)
    + fixedExpenses.reduce((a, f) => a + Number(f.monto), 0)
  const mesesColchon = gastoMensualObligaciones > 0 ? totalAhorrado / gastoMensualObligaciones : null

  // ── Consejo Kiri ────────────────────────────────────────────────────────
  // Antes: una de 4 frases genéricas según el día del mes y un "Ver más
  // consejos" que solo llevaba a Gestión. Ahora primero van los consejos que
  // aplican a TU situación (con un botón para ir a resolverlo) y luego
  // generales; "Otro consejo" los recorre aquí mismo.
  const consejos = useMemo(() => {
    const lista: { texto: string; href?: string; cta?: string }[] = []
    const planHref = "/gestion?tab=billetera"
    if (planArbol?.ritmo === "pasado") lista.push({ texto: tr("Esta semana ya pasaste lo que planeaste gastar. Mira cuánto te queda para llegar al cobro."), href: planHref, cta: tr("Ver plan") })
    else if (planArbol?.ritmo === "rapido") lista.push({ texto: tr("Esta semana vas gastando más rápido de lo planeado. Baja el ritmo unos días y llegas tranquilo al cobro."), href: planHref, cta: tr("Ver plan") })
    if (semanaFallida) lista.push({ texto: tr("Unas hojas se secaron porque te pasaste en la semana {0} de tu plan. Logra la próxima y reverdecen.", [planArbol!.ultima!.indice]), href: planHref, cta: tr("Ver plan") })
    else if (planArbol?.ultima?.estado === "lograda") lista.push({ texto: tr("Lograste la semana {0} de tu plan: tu árbol ganó XP y tú monedas. Llevas {1} seguida(s).", [planArbol.ultima.indice, planArbol.racha]), href: planHref, cta: tr("Ver plan") })
    if (hayVencidas) lista.push({ texto: tr("Tienes {0} pago{1} vencido{2}. Empieza por el más antiguo: los atrasos suelen cobrar intereses de mora.", [clima.vencidas.length, clima.vencidas.length === 1 ? "" : "s", clima.vencidas.length === 1 ? "" : "s"]), href: "/obligaciones", cta: tr("Pagar") })
    if (clima.proximas.length > 0) lista.push({ texto: tr("{0} vence pronto ({1}). Separa ese dinero desde ya para no gastarlo.", [clima.proximas[0].nombre, clima.proximas[0].etiqueta.toLowerCase()]), href: "/obligaciones", cta: tr("Ver") })
    if (wallet.cashBalance <= 0) lista.push({ texto: tr("Registra tu sueldo real cuando lo recibas: es la base para que Kiri reparta tu dinero y veas el sol en tu jardín."), href: "/gestion?tab=billetera", cta: tr("Registrar") })
    if (totalAhorrado <= 0) lista.push({ texto: tr("Aún no tienes ahorros. Empieza con poco: un bolsillo con una meta pequeña ya riega tu jardín."), href: "/ahorro", cta: tr("Ahorrar") })
    if (mesesColchon !== null && mesesColchon < 1) lista.push({ texto: tr("Tu colchón de emergencia cubre menos de un mes de obligaciones. La meta sana son 3 meses."), href: "/ahorro", cta: tr("Ahorrar") })
    if (!hasBudgetCategories) lista.push({ texto: tr("Crea categorías de presupuesto y Kiri te avisará cuando estés cerca del límite en cada una."), href: "/gestion", cta: tr("Crear") })
    lista.push(
      { texto: tr("Cuando pagues una deuda, escribe el saldo que te muestra el banco: Kiri calcula el interés real que pagaste.") },
      { texto: tr("¿Le prestaste plata a alguien que no usa Kiri? Regístralo en Obligaciones → Me deben y recuérdale por WhatsApp."), href: "/obligaciones?tab=me_deben", cta: tr("Ver") },
      { texto: tr("Los gastos hormiga de $5.000 al día suman $150.000 al mes. Anótalos todos, así ves a dónde se va tu plata.") },
      { texto: tr("Invita a alguien con tu enlace: le regalas el árbol Cerezo y, cuando empiece a usar Kiri, los dos ganan más mensajes con Kiri Coach."), href: "/mi-plan#invita", cta: tr("Ver") },
      ...(currentLevelIdx >= 3 ? [{ texto: tr("Cada gasto, ingreso, pago o ahorro que registras hace caer un fruto de tu árbol. ¡Cosecha los 5 del día!") }] : []),
      { texto: tr("Completa tus misiones diarias: la racha de días es lo que más hace crecer tu árbol."), href: "/misiones", cta: tr("Misiones") },
    )
    return lista
  }, [hayVencidas, clima, wallet.cashBalance, totalAhorrado, mesesColchon, hasBudgetCategories, currentLevelIdx, planArbol, semanaFallida])
  const [consejoIdx, setConsejoIdx] = useState(0)
  const consejo = consejos[consejoIdx % consejos.length]

  return (
    <>
      {showTutorial && <TutorialSlider module="jardin" onClose={dismissTutorial} />}
    <div className="space-y-5 pb-8">

      {/* ═══ HEADER ═══ */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1">{tr("Tu jardín financiero")}</p>
          <h1 className="text-xl font-black mt-0.5">{tr("¡Hola, {0}!", [user.nombre?.split(" ")[0] || tr("Usuario")])}</h1>
          <p className="text-muted-foreground text-xs">{tr("Así va tu jardín financiero hoy, {0}", [new Date().toLocaleDateString(localeFecha(), { day: "numeric", month: "long", year: "numeric" })])}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setClimaOpen(true)}
            className={cn(
              "flex flex-1 sm:flex-none items-center gap-2 bg-card border rounded-2xl px-3 py-2 text-left hover:bg-muted/40 transition-colors",
              hayVencidas ? "border-red-500/40" : "border-border"
            )}
          >
            <IconoEmoji e={WEATHER_META[gardenWeather].icon} className="h-4 w-4" />
            <div className="text-right min-w-0">
              <p className="text-[8px] text-muted-foreground whitespace-nowrap">{tr("Clima financiero")}</p>
              <p className={cn("text-[11px] font-black whitespace-nowrap", hayVencidas && "text-red-500")}>{WEATHER_META[gardenWeather].label}</p>
            </div>
          </button>
          <RachaChip dias={streakActual} className="flex-1 sm:flex-none" />
        </div>
      </header>

      {/* ═══ PLAN EN UN BUEN MOMENTO ═══ prueba del Básico por terminar
          (la ventana del aviso la muestra <AccesoPlan>) o una buena racha. */}
      {plan?.acceso === "prueba" && (plan.pruebaBasico?.diasRestantes ?? 99) <= 3 ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3 rounded-2xl border border-kiri-emerald/30 bg-gradient-to-r from-emerald-50 to-sky-50 p-3 dark:from-emerald-500/10 dark:to-sky-500/5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white"><Sparkles className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-extrabold">{(plan.pruebaBasico?.diasRestantes ?? 0) <= 1 ? tr("Hoy es el último día de tu prueba") : tr("Quedan {0} días de tu prueba gratis", [plan.pruebaBasico?.diasRestantes ?? 0])}</p>
            <p className="text-[11px] text-muted-foreground">{plan.precioPrimerMes ? tr("Tu primer mes de KIRI BÁSICO vale {0}", ["$" + plan.precioPrimerMes.FREE.toLocaleString("es-CO")]) : tr("Elige tu plan para no perder el ritmo")}</p>
          </div>
          <Button size="sm" onClick={() => irAPlanes(router, "prueba_por_terminar")} className="shrink-0 bg-kiri-emerald text-white hover:bg-kiri-emerald/90">{tr("Elegir plan")}</Button>
        </motion.div>
      ) : limitado ? (
        <AvisoLimitada origen="limitada_jardin" />
      ) : streakActual >= 7 ? (
        <OfertaPlan origen="racha" icono={Flame} cerrable compacta
          titulo={tr("{0} días seguidos cuidando tu plata. Mira a dónde te lleva ese ritmo con tus proyecciones de KIRI PLUS", [streakActual])} />
      ) : null}

      {/* ═══ JARDÍN PRINCIPAL ═══
          Un solo árbol (antes había uno para móvil y otro para escritorio
          montados a la vez: los rayos y truenos sonaban doble) y solo lo
          esencial: estado, salud, árbol y dos acciones. El progreso va aparte. */}
      <Card className="border-none shadow-xl rounded-3xl overflow-hidden relative">
        <CardContent className="p-5 lg:p-8 relative">
          {/* Mismo diseño en celular y PC: estado → árbol grande al centro →
              salud → acciones (Regar a la izquierda, Invitar a la derecha). */}
          <div className="grid gap-4">
            <div>
              <h2 className={cn("text-2xl lg:text-3xl font-black flex items-center gap-2 whitespace-nowrap", hayVencidas ? "text-slate-600 dark:text-slate-300" : "text-emerald-600 dark:text-emerald-400")}>
                {tr(healthLabel)} <IconoEmoji e={healthEmoji} className="h-6 w-6" />
              </h2>
              <p className="text-[11px] lg:text-xs text-muted-foreground mt-1">{gardenRecommendation}</p>
            </div>

            {!fallo3D ? (
              <div className="space-y-2">
                {/* Frase con personalidad, encima del árbol */}
                <div className="flex items-center justify-center h-10">
                  {dataReady && frase && (
                    <div key={frase} className="max-w-[260px] text-center text-[11px] text-foreground bg-card border border-emerald-500/30 rounded-xl px-3 py-1.5 shadow-sm line-clamp-2" style={{ animation: "kiriBubblePop .4s ease" }}>
                      {frase}
                    </div>
                  )}
                </div>
                <ArbolKiri3D
                  datosListos={dataReady}
                  capullos={capullos.total}
                  capulloAbierto={capulloAbierto}
                  equipado={equipado}
                  habitantes={habitantes}
                  finanzas={finanzasIsla}
                  onHabitante={tocarHabitante}
                  cofre={cofreIsla}
                  onAbrirCofre={abrirCofre}
                  fondo={fondoPct}
                  nivel={currentLevelIdx + 1}
                  progreso={nivelXp.meta > 0 ? nivelXp.xp / nivelXp.meta : 1}
                  clima={climaArbol}
                  regando={regandoBoton || regadera}
                  regandoBoton={regandoBoton}
                  ingreso={showIncome}
                  salud={gardenHealth}
                  manzanasArbol={!!juego.estado && !juego.estado.sacudida}
                  sonido={sonidoOn}
                  frutos={juego.estado?.frutosDesbloqueados && currentLevelIdx >= 3 ? juego.estado.frutos : null}
                  sacudida={sacudidaKey}
                  premio={premioCae}
                  onPremioAbierto={(x, y) => premioCae && mostrarPremio({ ...premioCae, x, y })}
                  subioNivel={showLevelUpGlow}
                  gastosHormiga={gastosHormiga}
                  eventosIsla={eventosIsla}
                  formatAmount={formatAmount}
                  onTap={tocarArbol}
                  onNubes={() => setClimaOpen(true)}
                  onCosechar={cosecha.cosechar}
                  onFallo={() => setFallo3D(true)}
                >
                  {wateredMessage && (
                    <MensajeEscena key={wateredMessage} className={cn("bg-sky-500 text-white border-sky-300/40", mensajeHormiga || incomeMessage || rainMessage ? "bottom-14" : "bottom-3")} duracion={4}>
                      <Droplets className="inline h-3.5 w-3.5 -mt-0.5 mr-1" />{wateredMessage}
                    </MensajeEscena>
                  )}
                  {avisoIsla && !tienda.aviso && (
                    <MensajeEscena key={avisoIsla.id} className="top-14 text-white border-white/15" duracion={3.8}>
                      <Sparkles className="inline h-3.5 w-3.5 -mt-0.5 mr-1 text-emerald-300" />{avisoIsla.texto}
                    </MensajeEscena>
                  )}
                  {tienda.aviso && (
                    <MensajeEscena key={tienda.aviso.id} className="top-14 text-amber-100 border-amber-400/40" brillo="rgba(251,191,36,0.4)" duracion={3.6}>
                      <Coins className="inline h-3.5 w-3.5 -mt-0.5 mr-1 text-amber-300" />{tienda.aviso.texto}
                    </MensajeEscena>
                  )}
                  {mensajeHormiga ? (
                    <MensajeEscena key={mensajeHormiga} className="bottom-3 text-amber-200 border-amber-400/30" brillo="rgba(251,191,36,0.35)">{mensajeHormiga}</MensajeEscena>
                  ) : incomeMessage ? (
                    <MensajeEscena key={incomeMessage} className="bottom-3 text-amber-100 border-amber-400/40" brillo="rgba(251,191,36,0.4)">{incomeMessage}</MensajeEscena>
                  ) : rainMessage ? (
                    <MensajeEscena key={rainMessage} className="bottom-3 text-sky-100 border-sky-400/40" brillo="rgba(56,189,248,0.35)">{rainMessage}</MensajeEscena>
                  ) : avisoJuego ? (
                    <MensajeEscena key={avisoJuego} className="bottom-3 text-white border-white/10" duracion={2.6}>{avisoJuego}</MensajeEscena>
                  ) : null}
                  <div className="absolute inset-3 pointer-events-none">
                    <ComboBadge combo={combo.combo} sacudidaLista={!!juego.estado && !juego.estado.sacudida} />
                  </div>
                  <PremioSacudida premio={premio} onCerrar={() => setPremio(null)} />
                  {/* Saldo de monedas (abre la tienda) y cofres por abrir */}
                  <div className="absolute left-2.5 top-2.5 z-40 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => abrirTienda()}
                      className="flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/70 pl-2 pr-2.5 text-sm font-extrabold text-amber-200 backdrop-blur-sm hover:text-amber-100"
                      aria-label={tr("Abrir la tienda del jardín. Tienes {0} monedas", [tienda.estado?.monedas ?? 0])}
                    >
                      <Coins className="h-4 w-4 text-amber-300" />
                      {tienda.estado ? (tienda.estado.monedas).toLocaleString("es-CO") : "–"}
                      <Store className="ml-0.5 h-3.5 w-3.5 text-white/70" />
                    </button>
                    {cofresPendientes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => abrirTienda("cofres")}
                        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-amber-300/30 bg-slate-900/70 text-amber-300 backdrop-blur-sm hover:text-amber-200"
                        aria-label={tr("Tienes {0} cofres por abrir", [cofresPendientes.length])}
                        title={tr("Toca el cofre en la isla para abrirlo")}
                      >
                        <Gift className="h-4 w-4" />
                        <span className="absolute -right-1.5 -top-1.5 min-w-[18px] rounded-full bg-amber-500 px-1 text-center text-[10px] font-black leading-[18px] text-white">{cofresPendientes.length}</span>
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={toggleSonido}
                    className="absolute bottom-2.5 right-2.5 z-40 h-9 w-9 rounded-xl border border-white/10 bg-slate-900/70 text-white/90 backdrop-blur-sm flex items-center justify-center hover:text-white"
                    aria-label={sonidoOn ? tr("Silenciar el jardín") : tr("Activar sonido del jardín")}
                    title={sonidoOn ? tr("Silenciar el jardín") : tr("Activar sonido del jardín")}
                  >
                    {sonidoOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 opacity-70" />}
                  </button>
                </ArbolKiri3D>
                <TiendaSheet
                  abierta={tiendaAbierta}
                  onAbierta={setTiendaAbierta}
                  pestana={pestanaTienda}
                  onPestana={setPestanaTienda}
                  estado={tienda.estado}
                  onEstado={tienda.setEstado}
                  onVerCofre={verCofre}
                  onError={m => toast({ title: m, variant: "destructive" })}
                  onRecargar={() => tienda.recargar()}
                  onAviso={m => tienda.avisar(m)}
                />
                <PremioCofre premio={premioCofre} onCerrar={() => setPremioCofre(null)} />
                <VuelosXP vuelos={cosecha.vuelos} />
              </div>
            ) : (
            <div className="flex justify-center items-center">
              {dataReady ? (
                <GardenTreeVisual
                  currentLevelIdx={currentLevelIdx}
                  currentLevel={currentLevel}
                  gardenHealth={gardenHealth}
                  gardenWeather={gardenWeather}
                  showLevelUpGlow={showLevelUpGlow}
                  healthLabel={healthLabel}
                  sizeClass="w-[250px] h-[250px] lg:w-[320px] lg:h-[320px]"
                  wateredMessage={wateredMessage}
                  mensajeHormiga={mensajeHormiga}
                  rainMessage={rainMessage}
                  showIncome={showIncome}
                  incomeMessage={incomeMessage}
                  persistentStorm={gardenWeather === "tormenta"}
                  soundOn={sonidoOn}
                  onToggleSound={toggleSonido}
                  cloudBadge={cloudBadge}
                  onCloudsClick={() => setClimaOpen(true)}
                  onTap={tocarArbol}
                  sacudida={sacudidaKey}
                  extraEscena={<>
                    {/* Frutos caídos al pie del árbol: solo desde el nivel 4 */}
                    {juego.estado?.frutosDesbloqueados && currentLevelIdx >= 3 && (
                      <FrutosArbol frutos={juego.estado.frutos} sonido={sonidoOn} onCosechar={juego.cosechar} />
                    )}
                    <ComboBadge combo={combo.combo} sacudidaLista={!!juego.estado && !juego.estado.sacudida} />
                    <PremioSacudida premio={premio} conHojas onCerrar={() => setPremio(null)} />
                    {avisoJuego && (
                      <div key={avisoJuego} className="absolute -bottom-3 left-1/2 z-40 whitespace-nowrap pointer-events-none rounded-full bg-slate-900/90 px-3.5 py-1.5 text-[11px] font-bold text-white"
                        style={{ animation: "kiriToastPop 2.6s ease-out forwards" }}>{avisoJuego}</div>
                    )}
                  </>}
                />
              ) : (
                <div className="w-full aspect-[4/5] sm:aspect-[16/11] sm:max-h-[70vh] min-h-[300px] rounded-[18px] bg-muted/30 animate-pulse" />
              )}
            </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-bold">
                  <Heart className={cn("h-3.5 w-3.5", hayVencidas ? "text-slate-500" : "text-emerald-600 dark:text-emerald-400")} />{" "}{tr("Salud del jardín")}</span>
                <span className={cn("font-black", hayVencidas ? "text-slate-600 dark:text-slate-300" : "text-emerald-600 dark:text-emerald-400")}>{gardenHealth}%</span>
              </div>
              <Progress value={gardenHealth} className="h-1.5" indicatorClassName={hayVencidas ? "bg-slate-400" : "bg-emerald-500"} />
            </div>

            {juego.estado && <HoyEnTuJardin estado={juego.estado} toques={toquesDia.toques} />}

            <div className="grid grid-cols-[1fr_auto] gap-2">
              <BotonRegar
                regado={!!juego.estado?.regado}
                xp={juego.estado?.xpRiego ?? 5}
                sonido={sonidoOn}
                onRegado={regar}
                onYaRegado={() => router.push("/ahorro")}
                onRegando={setRegandoBoton}
              />
              <Button
                onClick={() => setInvitarOpen(true)}
                variant="outline"
                className="h-12 px-4 rounded-2xl gap-1.5 font-bold border-sky-500/40 text-sky-700 dark:text-sky-300 hover:bg-sky-500/10"
              >
                <UserPlus className="h-5 w-5" />{" "}{tr("Invitar")}</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ═══ XP + RECOMPENSAS ═══ */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-4">
        {/* XP Bar — los frutos cosechados vuelan hasta aquí */}
        <Card className="border-none bg-card shadow-sm rounded-2xl">
          <CardContent className="p-4 flex items-center gap-4">
            <motion.div
              key={xpPulso?.id ?? 0}
              className="h-12 w-12 rounded-2xl bg-amber-500/10 flex items-center justify-center shrink-0"
              animate={xpPulso ? { scale: [1, 1.25, 0.95, 1], rotate: [0, -10, 8, 0] } : {}}
              transition={{ duration: 0.5 }}
            >
              <Sparkles className="h-6 w-6 text-amber-600 dark:text-amber-400" />
            </motion.div>
            <div className="flex-1 space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold truncate">{nextLevel ? tr("Nivel {0} → Nivel {1}", [currentLevel.level, nextLevel.level]) : tr("Nivel máximo: {0}", [currentLevel.name])}</p>
                <span className="relative text-xs text-muted-foreground tabular-nums shrink-0">
                  {nextLevel ? <>{nivelXp.xp} / {nivelXp.meta}</> : nivelXp.xp}{" "}{tr("XP")}
                  {xpPulso && (
                    <span key={xpPulso.id} className="absolute -top-4 right-0 text-[11px] font-black text-amber-500" style={{ animation: "kiriFloatUp 1.1s ease-out forwards" }}>+{xpPulso.xp}</span>
                  )}
                </span>
              </div>
              <div id={ID_BARRA_XP} className="relative">
                <Progress value={xpProgress} className="h-2.5" indicatorClassName="bg-gradient-to-r from-amber-300 to-amber-500 transition-all duration-700" />
                {xpPulso && <span key={`b${xpPulso.id}`} className="absolute inset-0 rounded-full pointer-events-none" style={{ animation: "kiriGlowRing 0.9s ease-out 1 both", background: "radial-gradient(closest-side, rgba(251,191,36,.6), transparent)" }} />}
              </div>
              <p className="text-[9px] text-muted-foreground">{nextLevel ? tr("Te faltan {0} XP para llegar a {1}", [xpNeeded, nextLevel.name]) : tr("¡Tu árbol llegó a lo más alto! Sigue sumando XP")}</p>
            </div>
          </CardContent>
        </Card>

        {/* Recompensas */}
        <Link href="/misiones">
          <Card className="border-none bg-card shadow-sm rounded-2xl hover:bg-muted/30 transition-colors cursor-pointer">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center shrink-0">
                <Gift className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <p className="text-sm font-bold">{tr("Misiones")}</p>
                <p className="text-[10px] text-muted-foreground">{tr("Recompensas y cofre sorpresa")}</p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* ═══ INVITA Y GANA — progreso al siguiente premio, siempre a la vista ═══ */}
      {plan?.referidos?.niveles && <InvitaWidget referidos={plan.referidos} />}

      {/* ═══ ASÍ CRECE TU JARDÍN — Timeline de niveles ═══ */}
      <Card className="border-none bg-card shadow-sm rounded-2xl">
        <CardContent className="p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2">{tr("Así crece tu jardín")}</h3>
            <p className="text-[10px] text-muted-foreground">{tr("Cada paso cuenta. Tú decides hasta dónde puede llegar.")}</p>
          </div>

          {/* Niveles grid */}
          <div className="grid grid-cols-3 lg:grid-cols-6 gap-3">
            {GARDEN_LEVELS.map((level, i) => {
              const isCompleted = currentXP >= level.xpRequired && i < currentLevelIdx
              const isCurrent = i === currentLevelIdx
              const isNext = i === currentLevelIdx + 1
              const isLocked = i > currentLevelIdx + 1

              return (
                <div key={level.level} className="flex flex-col items-center gap-2">
                  {/* Imagen */}
                  <div className={cn(
                    "relative h-16 w-16 rounded-xl flex items-center justify-center overflow-hidden",
                    isCurrent && "ring-2 ring-emerald-500 ring-offset-2 ring-offset-background",
                    (isNext || isLocked) && "opacity-40 grayscale",
                  )}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={level.image} alt={level.name} className="h-14 w-14 object-contain" />
                  </div>
                  {/* Conectores */}
                  {i < GARDEN_LEVELS.length - 1 && (
                    <div className="hidden lg:block absolute" />
                  )}
                  {/* Label */}
                  <div className="text-center">
                    <p className="text-[9px] font-bold">{tr("Nivel {0}", [level.level])}</p>
                    <p className="text-[8px] text-muted-foreground">{level.name}</p>
                  </div>
                  {/* Badge */}
                  {isCompleted && (
                    <span className="text-[8px] font-bold bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded-full flex items-center gap-0.5">
                      <Check className="h-2.5 w-2.5" />{" "}{tr("Completado")}</span>
                  )}
                  {isCurrent && (
                    <span className="text-[8px] font-bold bg-emerald-500 text-white px-2 py-0.5 rounded-full">{tr("Actual")}</span>
                  )}
                  {isNext && (
                    <span className="text-[8px] font-bold bg-muted text-muted-foreground px-2 py-0.5 rounded-full">{tr("Próximo")}</span>
                  )}
                  {isLocked && (
                    <span className="text-[8px] font-bold bg-muted/50 text-muted-foreground px-2 py-0.5 rounded-full flex items-center gap-0.5">
                      <Lock className="h-2.5 w-2.5" />{" "}{tr("Bloqueado")}</span>
                  )}
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* ═══ CONSEJO KIRI ═══ */}
      <Card className="border-none bg-emerald-500/5 border border-emerald-500/20 rounded-2xl">
        <CardContent className="px-5 py-3 flex items-center gap-3">
          <Lightbulb className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <p key={consejoIdx} className="text-[11px] text-muted-foreground flex-1" style={{ animation: "kiriBubblePop .4s ease" }}>
            <span className="font-bold text-emerald-600 dark:text-emerald-400">{tr("Consejo Kiri:")}</span> {consejo.texto}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            {consejo.href && (
              <Link href={consejo.href} className="text-[10px] font-bold text-white bg-emerald-500 hover:bg-emerald-600 rounded-lg px-2.5 py-1">
                {consejo.cta}
              </Link>
            )}
            <button
              type="button"
              onClick={() => setConsejoIdx(i => i + 1)}
              className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5"
            >{tr("Otro consejo")}{" "}<ChevronRight className="h-3 w-3" />
            </button>
          </div>
        </CardContent>
      </Card>

      <ClimaObligacionesModal
        open={climaOpen}
        onClose={() => setClimaOpen(false)}
        vencidas={clima.vencidas}
        proximas={clima.proximas}
        formatAmount={formatAmount}
        onIr={() => { setClimaOpen(false); router.push("/obligaciones") }}
      />
      <InviteLinkModal open={invitarOpen} onClose={() => setInvitarOpen(false)} />
    </div>
    </>
  )
}

// ─── Modal del clima: qué está vencido y qué vence pronto ─────────────────────

function ClimaObligacionesModal({ open, onClose, vencidas, proximas, formatAmount, onIr }: {
  open: boolean
  onClose: () => void
  vencidas: ObligacionClima[]
  proximas: ObligacionClima[]
  formatAmount: (n: number) => string
  onIr: () => void
}) {
  const Fila = ({ o, color }: { o: ObligacionClima; color: string }) => (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/20 px-3 py-2.5">
      <IconoEmoji e={o.tipo === "deuda" ? "🏦" : "🏠"} className="h-4 w-4" />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold truncate">{o.nombre}</p>
        <p className={cn("text-[10px] font-semibold", color)}>{o.etiqueta}</p>
      </div>
      <p className="text-xs font-black shrink-0">{formatAmount(o.monto)}</p>
    </div>
  )
  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose() }}>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto overflow-x-hidden [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {vencidas.length > 0 ? <CloudLightning className="h-5 w-5 text-red-500" /> : <CalendarClock className="h-5 w-5 text-amber-500" />}{tr("El clima de tus obligaciones")}</DialogTitle>
          <DialogDescription>
            {vencidas.length > 0
              ? tr("La tormenta sigue mientras haya pagos vencidos. Ponte al día y vuelve el sol")
              : proximas.length > 0 ? tr("Nada vencido. Estos pagos se acercan:") : tr("¡Todo al día! No hay pagos vencidos ni próximos")}
          </DialogDescription>
        </DialogHeader>
        {vencidas.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wide text-red-500">{tr("Vencidas ({0})", [vencidas.length])}</p>
            {vencidas.map(o => <Fila key={o.key} o={o} color="text-red-500" />)}
          </div>
        )}
        {proximas.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wide text-amber-600">{tr("Próximas a vencer ({0})", [proximas.length])}</p>
            {proximas.map(o => <Fila key={o.key} o={o} color="text-amber-600" />)}
          </div>
        )}
        {(vencidas.length > 0 || proximas.length > 0) && (
          <Button onClick={onIr} className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold">{tr("Ir a pagar en Obligaciones")}</Button>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ─── Subcomponentes ───────────────────────────────────────────────────────────

/** Mensaje abajo del árbol 3D (tormenta, ahorro, ingreso, riego de un amigo). */
function MensajeEscena({ className, brillo, duracion = 4.3, children }: { className?: string; brillo?: string; duracion?: number; children: React.ReactNode }) {
  return (
    <div
      className={cn("absolute left-1/2 z-40 max-w-[calc(100%-6.5rem)] text-center pointer-events-none rounded-2xl border bg-slate-900/90 px-3.5 py-1.5 text-[11px] font-bold leading-snug", className)}
      style={{ animation: `kiriToastPop ${duracion}s ease-out forwards`, boxShadow: brillo ? `0 0 16px 2px ${brillo}` : undefined }}
    >
      {children}
    </div>
  )
}

/**
 * Sol del clima financiero — antes era un solo círculo de gradiente radial
 * parpadeando (se veía como una mancha amarilla borrosa, sin forma real, muy
 * por debajo del nivel de detalle de las nubes/lluvia que sí tienen capas e
 * ilustración). Ahora es un disco con degradado nítido + 8 rayos que giran
 * despacio alrededor (como un reloj de sol) + un resplandor suave detrás que
 * respira — sin necesitar ningún asset nuevo en /garden/.
 */
function GardenSun() {
  return (
    <div className="absolute -top-4 -right-1 z-10 w-20 h-20 pointer-events-none">
      {/* Resplandor ambiental, detrás de todo, respira suave */}
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(251,191,36,0.45) 0%, rgba(251,191,36,0) 70%)" }}
        animate={{ opacity: [0.55, 1, 0.55], scale: [0.92, 1.1, 0.92] }}
        transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Disco central — quieto, con volumen (degradado + brillo lateral) */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          className="w-9 h-9 rounded-full"
          style={{
            background: "radial-gradient(circle at 35% 30%, #fef3c7 0%, #fbbf24 45%, #f59e0b 100%)",
            boxShadow: "0 0 16px 3px rgba(251,191,36,0.55)",
          }}
        />
      </div>
    </div>
  )
}

/**
 * Destello de partículas anclado al punto exacto (x, y) donde se tocó el
 * árbol — no al centro. `special` (~30% de los toques, decidido por quien
 * llama) agrega más partículas y un emoji que sube y se desvanece.
 */
function TapBurst({ x, y, special, emoji }: { x: number; y: number; special: boolean; emoji: string }) {
  const particles = useMemo(() => {
    const count = special ? 10 : 5
    return Array.from({ length: count }, (_, i) => {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5
      const dist = 16 + Math.random() * (special ? 28 : 16)
      return {
        id: i,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        delay: Math.random() * 0.08,
        size: 3 + Math.random() * (special ? 4 : 2),
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="absolute z-40 pointer-events-none" style={{ left: x, top: y }}>
      {particles.map(p => (
        <motion.span
          key={p.id}
          className="absolute rounded-full"
          style={{
            width: p.size,
            height: p.size,
            background: special ? "#fbbf24" : "#6ee7b7",
            boxShadow: special ? "0 0 6px 1px rgba(251,191,36,0.8)" : "0 0 4px 1px rgba(110,231,183,0.7)",
          }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{ x: p.dx, y: p.dy, opacity: 0, scale: 0.4 }}
          transition={{ duration: 0.55, delay: p.delay, ease: "easeOut" }}
        />
      ))}
      {special && (
        <motion.span
          className="absolute text-lg"
          style={{ left: -8, top: -8 }}
          initial={{ y: 0, opacity: 1, scale: 0.6 }}
          animate={{ y: -34, opacity: 0, scale: 1.1 }}
          transition={{ duration: 0.9, ease: "easeOut" }}
        >
          <IconoEmoji e={emoji} className="h-5 w-5" />
        </motion.span>
      )}
    </div>
  )
}

/**
 * Envuelve tu <img>/<motion.img> real (sin tocar tus assets de /garden/) con:
 * - filtro de ánimo (moodFilter) según salud
 * - clima financiero (sol / lluvia / nubes) como capas superpuestas
 * - hojas cayendo si la salud es baja
 * - burbuja de frase con personalidad, encima del árbol
 *
 * Respaldo del árbol 3D (ArbolKiri3D): solo se usa si el dispositivo no
 * soporta WebGL.
 */
function GardenTreeVisual({
  currentLevelIdx,
  currentLevel,
  gardenHealth,
  gardenWeather,
  showLevelUpGlow,
  healthLabel,
  sizeClass,
  wateredMessage,
  mensajeHormiga,
  rainMessage,
  showIncome = false,
  incomeMessage,
  persistentStorm = false,
  soundOn = true,
  onToggleSound,
  cloudBadge,
  onCloudsClick,
  capaArbol,
  extraEscena,
  onTap,
  sacudida = 0,
}: {
  /** Encima del árbol y moviéndose con él (los frutos del minijuego) */
  capaArbol?: React.ReactNode
  /** Otras capas de la escena (flores de amigos, combo, premio) */
  extraEscena?: React.ReactNode
  /** Cada toque al árbol (para el combo de la sacudida) */
  onTap?: () => void
  /** Cambia → el árbol se sacude fuerte y suelta hojas */
  sacudida?: number
  currentLevelIdx: number
  currentLevel: GardenLevel
  gardenHealth: number
  gardenWeather: GardenWeather
  showLevelUpGlow: boolean
  healthLabel: string
  sizeClass: string
  /** "Fulano regó tu árbol" — null cuando no hay nada que mostrar. Se anima
   * una vez sola con `kiriWateredPop` (ver globals.css); el padre es quien
   * decide cuándo aparece y la quita después con un timeout. */
  wateredMessage?: string | null
  /** Reacción de tormenta al registrar un gasto hormiga — nubes oscuras,
   * rayo, vibración; el padre decide cuándo empieza/termina. */
  mensajeHormiga?: string | null
  /** "Ahorro registrado…" — abajo del árbol mientras dura la lluvia. */
  rainMessage?: string | null
  /** Ingreso registrado: sol dorado y monedas cayendo unos segundos. */
  showIncome?: boolean
  incomeMessage?: string | null
  /** Obligaciones vencidas: nubes oscuras y rayos cada pocos segundos. */
  persistentStorm?: boolean
  soundOn?: boolean
  onToggleSound?: () => void
  /** Texto de la píldora bajo las nubes ("2 vencidas · toca aquí"). */
  cloudBadge?: string | null
  /** Tocar las nubes abre el detalle de vencidas / próximas. */
  onCloudsClick?: () => void
}) {
  const [leaves, setLeaves] = useState<{ id: number; x: number; delay: number }[]>([])
  const leafIdRef = useRef(0)

  // ── Reacción al tocar/clicar el árbol — pura personalidad, no toca XP ni
  // salud del jardín. Rebote de resorte real (compresión + retorno
  // subamortiguado, no un keyframe fijo) más un destello de partículas en el
  // punto exacto de contacto; ~30% de las veces sale una reacción "especial"
  // (más partículas + un emoji que flota y se desvanece). Convive con la
  // lluvia/tormenta porque anima un elemento propio, independiente del clima.
  const tapControls = useAnimationControls()

  // ── Rayos ────────────────────────────────────────────────────────────────
  // Cada golpe: destello + rayo + sacudida de la escena + el árbol se tiñe
  // de color tormenta, y ~0.3-0.8 s después suena el trueno (como la luz
  // llega antes que el sonido). Con obligaciones vencidas caen cada 5-9 s
  // mientras la persona esté en el jardín; el gasto hormiga dispara dos.
  const shakeControls = useAnimationControls()
  const [bolt, setBolt] = useState<{ id: number; left: number } | null>(null)
  const boltIdRef = useRef(0)
  const soundRef = useRef(soundOn)
  soundRef.current = soundOn
  const strike = () => {
    const id = ++boltIdRef.current
    setBolt({ id, left: 30 + Math.random() * 40 })
    window.setTimeout(() => setBolt(b => (b?.id === id ? null : b)), 1100)
    shakeControls.start({ x: [0, -5, 5, -4, 4, -2, 2, 0] }, { duration: 0.55, ease: "easeInOut" })
    if (soundRef.current) window.setTimeout(() => tocarTrueno(0.7 + Math.random() * 0.3), 300 + Math.random() * 500)
  }
  const strikeRef = useRef(strike)
  strikeRef.current = strike

  useEffect(() => {
    if (!persistentStorm || gardenWeather !== "tormenta") return
    let timer: number
    const loop = (delay: number) => {
      timer = window.setTimeout(() => {
        if (!document.hidden) strikeRef.current()
        loop(5000 + Math.random() * 4000)
      }, delay)
    }
    loop(1400)
    return () => window.clearTimeout(timer)
  }, [persistentStorm, gardenWeather])


  // Monedas del ingreso — posiciones/tiempos al azar, una vez por montaje
  const coins = useMemo(() =>
    Array.from({ length: 14 }, () => ({
      left: 8 + Math.random() * 84,
      delay: Math.random() * 1.4,
      duration: 1.6 + Math.random() * 0.8,
      rotate: (Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 360),
      size: 14 + Math.random() * 8,
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  [])

  const [tapBursts, setTapBursts] = useState<{ id: number; x: number; y: number; special: boolean; emoji: string }[]>([])
  const tapIdRef = useRef(0)
  const TAP_EMOJIS = ["💚", "✨", "🌟"]

  const handleTreeTap = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const special = Math.random() < 0.3
    const id = tapIdRef.current++
    const emoji = TAP_EMOJIS[Math.floor(Math.random() * TAP_EMOJIS.length)]

    setTapBursts(prev => [...prev, { id, x, y, special, emoji }])
    window.setTimeout(() => {
      setTapBursts(prev => prev.filter(b => b.id !== id))
    }, special ? 950 : 550)

    // Resorte real: se fija instantáneamente en un estado "comprimido" y
    // luego se suelta con un spring subamortiguado — oscila un par de veces
    // con amplitud decreciente hasta reposar en 1, en vez de una animación
    // lineal de ida y vuelta.
    tapControls.set({ scale: special ? 0.82 : 0.9, rotate: special ? -4 : -2 })
    tapControls.start(
      { scale: 1, rotate: 0 },
      { type: "spring", stiffness: special ? 420 : 480, damping: special ? 7 : 9, mass: 0.55 }
    )
    onTap?.()
  }

  // Sacudida del minijuego: el árbol se bambolea fuerte y suelta una lluvia de hojas
  useEffect(() => {
    if (!sacudida) return
    tapControls.start({ rotate: [0, -9, 8, -7, 6, -4, 3, -1, 0], scale: [1, 0.96, 1.03, 0.98, 1] }, { duration: 0.9, ease: "easeInOut" })
    shakeControls.start({ x: [0, -6, 6, -5, 5, -2, 0] }, { duration: 0.6 })
    const nuevas = Array.from({ length: 9 }, () => ({ id: leafIdRef.current++, x: 15 + Math.random() * 70, delay: Math.random() * 0.4 }))
    setLeaves(prev => [...prev, ...nuevas])
    const t = window.setTimeout(() => setLeaves(prev => prev.filter(l => !nuevas.some(n => n.id === l.id))), 3600)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sacudida])
  // Solo nivel 3+ (Planta joven en adelante) tiene copa/follaje real de donde
  // puedan caer hojas — en Semilla/Brote no hay canopy, no tiene sentido mostrarlas.
  const showFallingLeaves = gardenHealth < 65 && currentLevelIdx >= 2
  const phrase = useCyclePhrase(GARDEN_PHRASES[healthLabel] ?? [])

  useEffect(() => {
    if (!showFallingLeaves) return
    const t = setInterval(() => {
      const id = leafIdRef.current++
      setLeaves((prev) => [...prev, { id, x: 20 + Math.random() * 65, delay: Math.random() * 0.5 }])
      setTimeout(() => setLeaves((prev) => prev.filter((l) => l.id !== id)), 3200)
    }, 2600)
    return () => clearInterval(t)
  }, [showFallingLeaves])

  // Gotas de lluvia — antes eran 6 gotas repartidas en línea con `justify-between`
  // y un delay proporcional a su índice (i * 0.18s). Como el índice también fija
  // la posición horizontal, todas terminaban encendiéndose en el mismo orden
  // izquierda→derecha en cada ciclo: se veía como una ola/zigzag barriendo la
  // pantalla, no como lluvia real. Ahora son más gotas, cada una con su propia
  // posición y temporización sorteadas al azar (una sola vez por montaje), sin
  // ninguna relación entre índice y posición — no hay patrón que seguir.
  const rainDrops = useMemo(() =>
    Array.from({ length: 22 }, () => ({
      left: Math.random() * 100,
      delay: Math.random() * 1.6,
      duration: 0.85 + Math.random() * 0.55,
      height: 8 + Math.random() * 7,
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  [])

  // Chispas del aura de level-up — 8 puntos repartidos en círculo (no al azar
  // puro) para que la ráfaga se vea pareja en todas direcciones, con un poco
  // de jitter en distancia/retraso para que no se vea mecánica.
  const levelUpSparkles = useMemo(() =>
    Array.from({ length: 8 }, (_, i) => {
      const angle = (i * 360) / 8 + (Math.random() * 20 - 10)
      const dist = 55 + Math.random() * 25
      return {
        dx: Math.cos((angle * Math.PI) / 180) * dist,
        dy: Math.sin((angle * Math.PI) / 180) * dist,
        delay: (i / 8) * 1.4,
      }
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  [])

  // Gotas de lluvia oscuras de la tormenta — mismo patrón que rainDrops pero
  // más numerosas y con color de tormenta, generadas una sola vez.
  const stormRainDrops = useMemo(() =>
    Array.from({ length: 28 }, () => ({
      left: Math.random() * 100,
      delay: Math.random() * 1.2,
      duration: 0.6 + Math.random() * 0.4,
      height: 10 + Math.random() * 8,
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  [])

  const stormVisual = persistentStorm && gardenWeather === "tormenta"
  const filterStyle = moodFilter(gardenHealth)
    + (bolt ? " sepia(.35) saturate(1.3) hue-rotate(-8deg) brightness(.82)" : showIncome ? " brightness(1.12) saturate(1.15)" : stormVisual ? " saturate(.85) brightness(.9)" : "")
  const imgClass = cn(sizeClass, "object-contain")

  return (
    <div className="flex flex-col items-center gap-1.5">
      {/* Altura reservada fija: la frase cambia de largo (1-2 líneas) pero el
          árbol de abajo nunca se mueve, sin importar qué tan corta o larga sea. */}
      {/* (Ya no hay píldora fija sobre las nubes: el detalle se abre al tocarlas,
          y en tormenta la frase misma lo sugiere: "Toca las nubes…") */}
      <div className="flex items-center justify-center h-12">
        {phrase && (
          <div
            key={phrase}
            className="max-w-[190px] text-center text-[10px] text-foreground bg-card border border-emerald-500/30 rounded-xl px-3 py-1.5 shadow-sm backdrop-blur-sm line-clamp-2"
            style={{ animation: "kiriBubblePop .4s ease" }}
          >
            {phrase}
          </div>
        )}
      </div>

      {/* pt-6 baja el árbol un poco y le da aire arriba para que las nubes
          asomen sin quedar cortadas por el overflow-hidden de la Card.
          La vibración de la tormenta va acá (mueve toda la escena, no solo
          una capa) para que se sienta como un temblor real. */}
      <div style={{ perspective: 1000 }}>
      <div className="kiri-scene-tilt" style={{ animation: "kiriSceneTilt 9s ease-in-out infinite" }}>
      <motion.div
        className="relative flex items-center justify-center pt-6"
        animate={shakeControls}
      >
        {/* "Fulano regó tu árbol" — debajo del árbol (antes salía arriba,
            tapado por las nubes), mientras cae la lluvia. */}
        {wateredMessage && (
          <div
            key={wateredMessage}
            className={cn("absolute left-1/2 z-20 whitespace-nowrap pointer-events-none flex items-center gap-1.5 bg-sky-500 text-white text-[11px] font-bold px-3 py-1.5 rounded-full shadow-lg shadow-sky-500/30", mensajeHormiga || incomeMessage ? "bottom-8" : "bottom-0")}
            style={{ animation: "kiriWateredPop 4s ease-out forwards" }}
          >
            <Droplets className="h-3.5 w-3.5 shrink-0" />
            {wateredMessage}
          </div>
        )}
        {/* Aura dorada de level-up + ráfaga de destellos radiales — antes era
            solo un círculo de gradiente pulsando sin forma; ahora respira un
            resplandor suave de fondo y además dispara chispas doradas hacia
            afuera en bucle mientras dura la celebración. */}
        {showLevelUpGlow && (
          <>
            <motion.div
              className="absolute inset-0 rounded-full z-0"
              style={{
                background: "radial-gradient(circle, rgba(255,215,0,0.3) 0%, rgba(255,215,0,0.1) 40%, transparent 70%)",
                filter: "blur(20px)",
              }}
              animate={{ scale: [1, 1.2, 1], opacity: [0.8, 1, 0.8] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            />
            {levelUpSparkles.map((s, i) => (
              <motion.span
                key={i}
                className="absolute left-1/2 top-1/2 z-30 w-1.5 h-1.5 rounded-full bg-amber-300 pointer-events-none"
                style={{ boxShadow: "0 0 8px 3px rgba(253,224,71,0.85)" }}
                animate={{ x: [0, s.dx], y: [0, s.dy], opacity: [0, 1, 0], scale: [0.4, 1, 0.4] }}
                transition={{ duration: 1.4, repeat: Infinity, delay: s.delay, ease: "easeOut" }}
              />
            ))}
          </>
        )}

        {/* Tierra/base del jardín — solo niveles 3+ (Planta joven en adelante), para que
            el árbol parezca crecer desde ahí. Detrás del tronco (z-[5], entre el aura y
            el árbol) para que el tronco quede al frente y no tape la base. */}
        {currentLevelIdx >= 2 && (
          <img
            src="/garden/tierra_arbol.png"
            alt=""
            aria-hidden="true"
            className="absolute -bottom-3 lg:-bottom-4 left-1/2 -translate-x-1/2 z-[5] w-[130%] h-20 lg:h-28 object-cover object-bottom pointer-events-none"
          />
        )}

        {/* Sombra simple para Semilla/Brote (niveles 1-2) — todavía no tienen
            la tierra ilustrada de arriba, sin esto se ven flotando sin peso. */}
        {currentLevelIdx < 2 && (
          <div
            className="absolute -bottom-1 left-1/2 -translate-x-1/2 z-[5] w-16 h-3 rounded-full pointer-events-none"
            style={{ background: "radial-gradient(ellipse, rgba(0,0,0,0.18) 0%, transparent 75%)" }}
          />
        )}

        {/* Clima financiero — capa sol/lluvia/nubes, siempre detrás del árbol (z-10, mismo
            nivel, el árbol pinta después y queda al frente). */}
        {((gardenWeather === "sol" && !stormVisual) || showIncome) && <GardenSun />}
        {/* Ahorro: aro verde que se expande desde la base + destellos */}
        {gardenWeather === "lluvia" && (
          <>
            {[0, 1].map(i => (
              <div
                key={`ring-${i}`}
                className="absolute bottom-2 left-1/2 z-[6] w-3/5 h-10 rounded-full pointer-events-none"
                style={{
                  background: "radial-gradient(closest-side, rgba(51,209,122,.55), rgba(51,209,122,0))",
                  animation: `kiriGlowRing 2.2s ease-out ${i * 1.1}s 2 both`,
                }}
              />
            ))}
            {levelUpSparkles.map((sp, i) => (
              <motion.span
                key={`sav-${i}`}
                className="absolute left-1/2 top-1/2 z-30 w-1.5 h-1.5 rounded-full bg-emerald-300 pointer-events-none"
                style={{ boxShadow: "0 0 8px 3px rgba(110,231,183,0.85)" }}
                initial={{ x: 0, y: 0, opacity: 0 }}
                animate={{ x: [0, sp.dx], y: [0, sp.dy], opacity: [0, 1, 0], scale: [0.4, 1, 0.4] }}
                transition={{ duration: 1.2, delay: 0.3 + (i % 4) * 0.08, ease: "easeOut" }}
              />
            ))}
          </>
        )}
        {gardenWeather === "lluvia" && (
          <div className="absolute top-1 inset-x-0 h-24 overflow-hidden z-10 pointer-events-none">
            {rainDrops.map((d, i) => (
              <span
                key={i}
                className="absolute top-0 block w-[2px] rounded-full bg-sky-400"
                style={{
                  left: `${d.left}%`,
                  height: `${d.height}px`,
                  opacity: 0,
                  animation: `kiriRainFall ${d.duration}s linear ${d.delay}s infinite`,
                }}
              />
            ))}
          </div>
        )}
        {(gardenWeather === "nubes" || (gardenWeather === "lluvia" && cloudBadge)) && (
          <div
            className="absolute -top-4 inset-x-0 z-20 flex justify-center items-start gap-1 cursor-pointer"
            onClick={onCloudsClick}
            role="button"
            aria-label={tr("Ver obligaciones próximas")}
          >
            {[
              { w: "w-14", top: "mt-1", opacity: "opacity-70" },
              { w: "w-20", top: "mt-0", opacity: "opacity-90" },
              { w: "w-12", top: "mt-2", opacity: "opacity-60" },
            ].map((c, i) => (
              <img
                key={i}
                src="/garden/nubes.png"
                alt=""
                aria-hidden="true"
                className={cn(c.w, c.top, c.opacity, "-mx-2 drop-shadow-md")}
                style={{ animation: `kiriCloudDrift ${3 + i}s ease-in-out infinite alternate` }}
              />
            ))}
          </div>
        )}

        {/* ── Tormenta de gasto hormiga — nubes oscurecidas + rayo + flash +
            lluvia oscura. Reemplaza cualquier clima normal mientras dura (4.5s),
            sin hormigas dibujadas: el mensaje de abajo ya dice qué pasó. */}
        {stormVisual && (
          <>
            <div
              className="absolute -top-4 inset-x-0 z-20 flex justify-center items-start gap-1 cursor-pointer"
              onClick={onCloudsClick}
              role="button"
              aria-label={tr("Ver obligaciones vencidas")}
            >
              {[
                { w: "w-16", top: "mt-1" },
                { w: "w-24", top: "-mt-1" },
                { w: "w-14", top: "mt-2" },
              ].map((c, i) => (
                <img
                  key={i}
                  src="/garden/nubes.png"
                  alt=""
                  aria-hidden="true"
                  className={cn(c.w, c.top, "-mx-2 drop-shadow-lg")}
                  style={{
                    animation: `kiriCloudDrift ${2 + i}s ease-in-out infinite alternate`,
                    filter: "brightness(0.55) saturate(0.7) contrast(1.15)",
                  }}
                />
              ))}
            </div>
            <div
              className="absolute top-1 inset-x-0 h-28 overflow-hidden z-10 pointer-events-none"
            >
              {stormRainDrops.map((d, i) => (
                <span
                  key={i}
                  className="absolute top-0 block w-[2px] rounded-full bg-slate-400"
                  style={{
                    left: `${d.left}%`,
                    height: `${d.height}px`,
                    opacity: 0,
                    animation: `kiriStormRainFall ${d.duration}s linear ${d.delay}s infinite`,
                  }}
                />
              ))}
            </div>
          </>
        )}

        {/* Un rayo por golpe (ver strike) */}
        {bolt && (
          <>
            <svg
              key={`bolt-${bolt.id}`}
              viewBox="0 0 24 60"
              className="absolute top-2 z-30 h-24 w-10 pointer-events-none"
              style={{ left: `${bolt.left}%`, animation: "kiriBoltStrike 1.1s ease-out forwards", filter: "drop-shadow(0 0 8px rgba(253,224,71,.9))" }}
              aria-hidden="true"
            >
              <path d="M14 0 L4 30 L12 30 L6 60 L22 22 L13 22 L20 0 Z" fill="#fde047" stroke="#fef9c3" strokeWidth="1" />
            </svg>
            <div
              key={`flash-${bolt.id}`}
              className="absolute -inset-6 z-40 rounded-3xl bg-slate-100 pointer-events-none"
              style={{ animation: "kiriLightningFlash 1.1s ease-out 1" }}
            />
          </>
        )}


        {/* Ingreso: resplandor dorado detrás del árbol + monedas que caen */}
        {showIncome && (
          <>
            <motion.div
              className="absolute inset-0 z-[4] rounded-full pointer-events-none"
              style={{ background: "radial-gradient(circle, rgba(251,191,36,0.45) 0%, rgba(251,191,36,0.12) 45%, transparent 70%)", filter: "blur(14px)" }}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: [0, 1, 0.8, 1, 0], scale: [0.6, 1.15, 1, 1.1, 1.2] }}
              transition={{ duration: 5.5, ease: "easeInOut" }}
            />
            <div className="absolute inset-x-0 top-0 h-full overflow-hidden z-30 pointer-events-none">
              {coins.map((c, i) => (
                <motion.span
                  key={`coin-${i}`}
                  className="absolute top-0 flex items-center justify-center rounded-full font-black text-amber-900"
                  style={{
                    left: `${c.left}%`, width: c.size, height: c.size, fontSize: c.size * 0.55,
                    background: "radial-gradient(circle at 35% 30%, #fef3c7 0%, #fbbf24 55%, #d97706 100%)",
                    boxShadow: "0 0 6px rgba(251,191,36,.7)",
                  }}
                  initial={{ y: -24, opacity: 0, rotateY: 0 }}
                  animate={{ y: [-24, 240], opacity: [0, 1, 1, 0], rotateY: c.rotate }}
                  transition={{ duration: c.duration, delay: c.delay, ease: "easeIn", repeat: 1 }}
                >
                  $
                </motion.span>
              ))}
            </div>
          </>
        )}

        {/* Árbol real — mismas 3 variantes de animación que ya tenías. z-10: va
            delante del clima (sol/lluvia/nubes) pero detrás de las hojas.
            El wrapper usa margin (no transform) para no chocar con el transform
            inline que Framer Motion ya aplica en el árbol animado. */}
        <div
          key={currentLevelIdx}
          className="relative z-10 -ml-4 lg:-ml-6 cursor-pointer select-none"
          style={{ animation: "kiriTreeBounceIn .95s cubic-bezier(.34,1.56,.64,1) both", transformOrigin: "bottom center" }}
          onPointerDown={handleTreeTap}
        >
          {/* Rebote de resorte al tocar — elemento propio, no interfiere con
              la animación de reposo (idle sway) del árbol de adentro. */}
          <motion.div animate={tapControls} className="relative" style={{ transformOrigin: "bottom center" }}>
            {currentLevelIdx === 0 ? (
              <motion.img
                src={currentLevel.image}
                alt={currentLevel.name}
                className={imgClass}
                style={{ filter: filterStyle, transition: "filter .6s ease" }}
                animate={{ rotate: [0, -7, 6, -5, 4, -2, 0], y: [0, -3, 0, -2, 0] }}
                transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 0.8, ease: "easeInOut" }}
              />
            ) : (
              /* Nivel 1 en adelante — antes el nivel 1 (retoño mediano) se
                 renderizaba como <img> plano, sin animación de reposo: se veía
                 congelado al lado de los demás niveles, que sí tienen su
                 propio sway. Misma brisa sutil que ya usan los niveles 2+. */
              <motion.img
                src={currentLevel.image}
                alt={currentLevel.name}
                className={imgClass}
                style={{ transformOrigin: "bottom center", filter: filterStyle, transition: "filter .6s ease" }}
                animate={{
                  rotate: [0, 0.4, -0.3, 0.2, -0.2, 0.1, 0],
                  skewX: [0, 0.2, -0.15, 0.1, -0.1, 0],
                }}
                transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
              />
            )}
            {capaArbol}
          </motion.div>

          {/* Destello de partículas en el punto exacto donde se tocó */}
          {tapBursts.map(b => (
            <TapBurst key={b.id} x={b.x} y={b.y} special={b.special} emoji={b.emoji} />
          ))}
        </div>

        {/* Hojas cayendo — salud < 65%, nivel 3+. Nacen a media altura (más o
            menos donde está el follaje), no desde arriba del todo (ahí está el
            clima/nubes, no tiene sentido que las hojas salgan de esa zona). */}
        {leaves.map((l) => (
          <span
            key={l.id}
            className="absolute top-1/2 z-20 text-sm pointer-events-none"
            style={{ left: `${l.x}%`, animation: `kiriLeafFall 3s ease-in ${l.delay}s forwards` }}
          >
            <Leaf className="h-3.5 w-3.5 text-amber-600/80" />
          </span>
        ))}

        {/* Mensaje inferior con brillo — feedback de la tormenta de gasto
            hormiga, siempre abajo del árbol para no chocar con la frase de
            personalidad ni con "fulano regó tu árbol" (esas van arriba). */}
        {mensajeHormiga && (
          <div
            key={mensajeHormiga}
            className="absolute -bottom-3 left-1/2 z-40 whitespace-nowrap pointer-events-none rounded-full border border-amber-400/30 bg-slate-900/90 px-3.5 py-1.5 text-[11px] font-bold text-amber-200"
            style={{
              animation: "kiriToastPop 4.3s ease-out forwards",
              boxShadow: "0 0 16px 2px rgba(251,191,36,0.35)",
            }}
          >
            {mensajeHormiga}
          </div>
        )}

        {/* Ahorro: mensaje abajo mientras llueve */}
        {incomeMessage && !mensajeHormiga && (
          <div
            key={incomeMessage}
            className="absolute -bottom-3 left-1/2 z-40 whitespace-nowrap pointer-events-none rounded-full border border-amber-400/40 bg-slate-900/90 px-3.5 py-1.5 text-[11px] font-bold text-amber-100"
            style={{ animation: "kiriToastPop 4.3s ease-out forwards", boxShadow: "0 0 16px 2px rgba(251,191,36,0.4)" }}
          >
            {incomeMessage}
          </div>
        )}
        {rainMessage && !mensajeHormiga && !incomeMessage && (
          <div
            key={rainMessage}
            className="absolute -bottom-3 left-1/2 z-40 whitespace-nowrap pointer-events-none rounded-full border border-sky-400/40 bg-slate-900/90 px-3.5 py-1.5 text-[11px] font-bold text-sky-100"
            style={{ animation: "kiriToastPop 4.3s ease-out forwards", boxShadow: "0 0 16px 2px rgba(56,189,248,0.35)" }}
          >
            {rainMessage}
          </div>
        )}

        {extraEscena}

        {/* Sonido del jardín (truenos, frutos, premios) */}
        {onToggleSound && (
          <button
            type="button"
            onClick={onToggleSound}
            className="absolute bottom-1 -right-2 z-40 h-7 w-7 rounded-full bg-card/80 border border-border/60 flex items-center justify-center text-muted-foreground/70 hover:text-foreground"
            aria-label={soundOn ? tr("Silenciar el jardín") : tr("Activar sonido del jardín")}
            title={soundOn ? tr("Silenciar el jardín") : tr("Activar sonido del jardín")}
          >
            {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
        )}
      </motion.div>
      </div>
      </div>
    </div>
  )
}
