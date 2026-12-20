"use client"

import { useState, useCallback, useEffect } from "react"
import * as React from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MoneyInput } from "@/components/ui/money-input"
import {
  Dialog, DialogContent, DialogHeader,
  DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog"
import {
  PiggyBank, History, TrendingUp, TrendingDown,
  XCircle, Pencil, Target, ShieldCheck,
  Plus, Trash2, Star, Wallet, Plane, Home, GraduationCap,
  Car, Heart, Sparkles, Minus, Eye, EyeOff, AlertTriangle, Users, Droplets, Sprout,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useAppContext } from "@/lib/app-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import { EmergencyFundSection } from "@/components/recommendations/emergency-fund"
import { emergencyFundApi, userApi, sharedPocketsApi, savingsPocketsApi, type SavingsPocket as ApiSavingsPocket } from "@/lib/api-client"
import { marcarLluviaDeAhorro } from "@/lib/garden-events"
import { useAuth } from "@/lib/auth-context"
import { TutorialSlider, useTutorialFirstTime } from "@/components/tutorial/TutorialSlider"
import { useToast } from "@/hooks/use-toast"
import { useRouter } from "next/navigation"
import { usePeriodBudget } from "@/hooks/use-period-budget"
import { AnimatedBalance } from "@/components/ui/animated-balance"
import { CelebrationModal } from "@/components/ui/celebration-modal"
import { SavingsSimulator } from "@/components/recommendations/savings-simulator"
import type { SharedPocket } from "@/lib/types"
import { tr } from "@/lib/i18n"
import { celebrarLogro } from "@/components/referidos/CompartirLogro"
import { IconoEmoji } from "@/components/iconos/IconoKiri"
import { Atajos, MasOpciones, MontoGrande, Segmentado, type Atajo } from "@/components/formularios/Campos"
import { EscenaRiego, PlantaBolsillo, LluviaAporte } from "@/components/ahorro/AhorroVivo"
import { OdometerAmount } from "@/components/ui/odometer-amount"
import { motion } from "framer-motion"
import Link from "next/link"
import { ShieldCheck as IcoEscudo, Gift as IcoRegalo, Smartphone as IcoCelular } from "lucide-react"

// ─── Tipos de bolsillos ───────────────────────────────────────────────────────
type PocketIcon = "piggybank" | "plane" | "home" | "education" | "car" | "health" | "star" | "wallet"
type PocketColor = "mint" | "sky" | "lavender" | "pink" | "periwinkle" | "amber" | "rose" | "cyan" | "orange" | "teal"

interface SavingPocket {
  id: string
  nombre: string
  meta: number
  acumulado: number
  icono: PocketIcon
  color: PocketColor
  descripcion?: string
  pagoAutomatico?: boolean
  createdAt: string
  /** Tipo de meta: libre (sin fecha) o con fecha límite */
  tipoMeta?: 'libre' | 'fecha'
  /** Fecha límite para alcanzar la meta (ISO string, solo mes/año) */
  fechaLimite?: string
}

const POCKET_ICONS: { value: PocketIcon; icon: React.ReactNode; label: string }[] = [
  { value: "piggybank",  icon: <PiggyBank className="h-5 w-5" />,      label: tr("Ahorro") },
  { value: "plane",      icon: <Plane className="h-5 w-5" />,           label: tr("Viaje") },
  { value: "home",       icon: <Home className="h-5 w-5" />,            label: tr("Casa") },
  { value: "education",  icon: <GraduationCap className="h-5 w-5" />,   label: tr("Educación") },
  { value: "car",        icon: <Car className="h-5 w-5" />,             label: tr("Vehículo") },
  { value: "health",     icon: <Heart className="h-5 w-5" />,           label: tr("Salud") },
  { value: "star",       icon: <Star className="h-5 w-5" />,            label: tr("Meta") },
  { value: "wallet",     icon: <Wallet className="h-5 w-5" />,          label: tr("General") },
]

/** Metas comunes: un toque pone nombre, ícono y color */
const ATAJOS_BOLSILLO: { atajo: Atajo; icono: PocketIcon; color: PocketColor }[] = [
  { atajo: { t: tr("Viaje"), icono: Plane, color: "#0ea5e9" }, icono: "plane", color: "sky" },
  { atajo: { t: tr("Emergencias"), icono: IcoEscudo, color: "#f43f5e" }, icono: "health", color: "rose" },
  { atajo: { t: tr("Casa"), icono: Home, color: "#8b5cf6" }, icono: "home", color: "lavender" },
  { atajo: { t: tr("Estudio"), icono: GraduationCap, color: "#6366f1" }, icono: "education", color: "periwinkle" },
  { atajo: { t: tr("Vehículo"), icono: Car, color: "#f59e0b" }, icono: "car", color: "amber" },
  { atajo: { t: tr("Regalos"), icono: IcoRegalo, color: "#f97316" }, icono: "star", color: "orange" },
  { atajo: { t: tr("Tecnología"), icono: IcoCelular, color: "#14b8a6" }, icono: "wallet", color: "teal" },
  { atajo: { t: tr("Salud"), icono: Heart, color: "#ec4899" }, icono: "health", color: "pink" },
]

const POCKET_COLORS: { value: PocketColor; bg: string; text: string; bar: string; ring: string }[] = [
  { value: "mint",       bg: "bg-emerald-500/20",       text: "text-emerald-600 dark:text-emerald-400",       bar: "bg-emerald-500",       ring: "ring-emerald-500/30" },
  { value: "sky",        bg: "bg-sky-500/20",        text: "text-sky-600 dark:text-sky-400",        bar: "bg-sky-500",        ring: "ring-sky-500/30" },
  { value: "lavender",   bg: "bg-violet-500/20",   text: "text-violet-600 dark:text-violet-400",   bar: "bg-violet-500",   ring: "ring-violet-500/30" },
  { value: "pink",       bg: "bg-pink-500/20",       text: "text-pink-600 dark:text-pink-400",       bar: "bg-pink-500",       ring: "ring-pink-500/30" },
  { value: "periwinkle", bg: "bg-indigo-500/20", text: "text-indigo-600 dark:text-indigo-400", bar: "bg-indigo-500", ring: "ring-indigo-500/30" },
  { value: "amber",      bg: "bg-amber-500/20",      text: "text-amber-600 dark:text-amber-400",      bar: "bg-amber-500",      ring: "ring-amber-500/30" },
  { value: "rose",       bg: "bg-rose-500/20",       text: "text-rose-600 dark:text-rose-400",       bar: "bg-rose-500",       ring: "ring-rose-500/30" },
  { value: "cyan",       bg: "bg-cyan-500/20",       text: "text-cyan-600 dark:text-cyan-400",       bar: "bg-cyan-500",       ring: "ring-cyan-500/30" },
  { value: "orange",     bg: "bg-orange-500/20",     text: "text-orange-600 dark:text-orange-400",     bar: "bg-orange-500",     ring: "ring-orange-500/30" },
  { value: "teal",       bg: "bg-teal-500/20",       text: "text-teal-600 dark:text-teal-400",       bar: "bg-teal-500",       ring: "ring-teal-500/30" },
]

/** Color de la maceta de cada bolsillo */
const POCKET_HEX: Record<PocketColor, string> = {
  mint: "#10b981", sky: "#0ea5e9", lavender: "#8b5cf6", pink: "#ec4899", periwinkle: "#6366f1",
  amber: "#f59e0b", rose: "#f43f5e", cyan: "#06b6d4", orange: "#f97316", teal: "#14b8a6",
}

/** El backend guarda icono/color como texto libre y no tiene "acumulado" ni
 * "descripcion"/"tipoMeta" garantizados — este mapeo es el único lugar que
 * traduce la forma de la API a la forma que usa esta pantalla. */
function mapApiPocket(p: ApiSavingsPocket): SavingPocket {
  return {
    id: p.id,
    nombre: p.nombre,
    meta: Number(p.meta),
    acumulado: Number(p.montoActual),
    icono: (p.icono as PocketIcon) || "piggybank",
    color: (p.color as PocketColor) || "mint",
    descripcion: p.descripcion ?? undefined,
    pagoAutomatico: p.pagoAutomatico,
    tipoMeta: p.tipoMeta,
    fechaLimite: p.fechaLimite ?? undefined,
    createdAt: p.createdAt,
  }
}

function getPocketIcon(icon: PocketIcon, className = "h-5 w-5") {
  const found = POCKET_ICONS.find(i => i.value === icon)
  if (!found) return <PiggyBank className={className} />
  const cloned = found.icon as React.ReactElement<{ className?: string }>
  return React.cloneElement(cloned, { className })
}

function getPocketColor(color: PocketColor) {
  return POCKET_COLORS.find(c => c.value === color) ?? POCKET_COLORS[0]
}

// ─── Cálculo de cuota mensual para metas con fecha ────────────────────────────

/**
 * Calcula cuántos meses completos hay entre hoy y una fecha objetivo.
 * La lógica: compara año y mes. Si la fecha objetivo es el mismo mes, retorna 0.
 *
 * Ejemplo: hoy = julio 2026, objetivo = diciembre 2026 → 5 meses
 * Fórmula: (añoObjetivo - añoHoy) * 12 + (mesObjetivo - mesHoy)
 */
function calcularMesesRestantes(fechaLimite: string): number {
  const hoy = new Date()
  const objetivo = new Date(fechaLimite)

  const meses = (objetivo.getFullYear() - hoy.getFullYear()) * 12
    + (objetivo.getMonth() - hoy.getMonth())

  // Si la fecha es pasada o es el mismo mes, retornamos 0
  return Math.max(0, meses)
}

/**
 * Calcula la cuota mensual necesaria para alcanzar una meta de ahorro.
 *
 * @param meta - Monto objetivo total
 * @param acumulado - Cuánto ya se tiene ahorrado
 * @param fechaLimite - Fecha límite (ISO string)
 * @returns La cuota mensual, o null si no se puede calcular (meta alcanzada, fecha pasada, etc.)
 */
function calcularCuotaMensual(meta: number, acumulado: number, fechaLimite: string): number | null {
  // Si ya se alcanzó la meta, no hay cuota
  const faltante = meta - acumulado
  if (faltante <= 0) return null

  const meses = calcularMesesRestantes(fechaLimite)

  // Si no hay meses restantes (fecha pasada o es el mes actual), no se puede dividir
  if (meses <= 0) return null

  // Cuota mensual = monto faltante / meses restantes
  return Math.ceil(faltante / meses)
}

export default function AhorroPage() {
  return (
    // Los bolsillos vienen en todos los planes (los límites se avisan al crear)
    <AhorroContent />
  )
}

function AhorroContent() {
  const { showTutorial, dismissTutorial } = useTutorialFirstTime("ahorro")
  const { formatAmount, savingsAmount, metaAhorro, incomeFrequency } = useAppContext()
  const { savingsHistory, fixedExpenses, loading, refetch } = useFinanceData()
  const { user: authUser } = useAuth()
  const { allocation } = usePeriodBudget()
  const { toast } = useToast()

  const [activeTab, setActiveTab] = useState<"ahorro" | "emergencia">("ahorro")

  // Festejo al alcanzar la meta de un bolsillo — ver handleTx.
  const [celebration, setCelebration] = useState<{ icon: string; title: string; subtitle: string } | null>(null)

  // Sub-tab dentro de Ahorro
  const [ahorroSubTab, setAhorroSubTab] = useState<"bolsillos" | "historial">("bolsillos")

  // ── Wallet state para badge de saldo ──
  const [wallet, setWallet] = useState({ cashBalance: 0 })
  useEffect(() => {
    userApi.getWallet().then(({ data }) => { if (data) setWallet({ cashBalance: data.wallet.cashBalance }) })
    const refresh = () => { userApi.getWallet().then(({ data }) => { if (data) setWallet({ cashBalance: data.wallet.cashBalance }) }) }
    window.addEventListener("kiri:wallet-updated", refresh)
    return () => window.removeEventListener("kiri:wallet-updated", refresh)
  }, [])

  // ── Fondo emergencia ──────────────────────────────────────────────────────
  const [fondoActual, setFondoActual] = useState(0)
  const totalGastosFijos = fixedExpenses.reduce((acc, f) => acc + f.monto, 0)
  const [fondoLoaded, setFondoLoaded] = useState(false)
  useEffect(() => {
    if (!fondoLoaded && authUser?.id) {
      setFondoLoaded(true)
      emergencyFundApi.get().then(({ data }) => { if (data?.fondoActual != null) setFondoActual(data.fondoActual) })
    }
  }, [fondoLoaded, authUser?.id])
  const handleAporte = useCallback(async (monto: number) => {
    if (!authUser?.id) return
    // Verificar saldo disponible antes de aportar
    const { data: walletData } = await userApi.getWallet()
    const available = walletData?.wallet?.cashBalance ?? 0
      setWallet({ cashBalance: available }) // el aviso de saldo insuficiente muestra este valor
    if (available <= 0 || monto > available) {
      setInsufficientSavingsOpen(true)
      return
    }
    // El backend descuenta la billetera y suma al fondo en una sola transacción
    const { data, error } = await emergencyFundApi.transaction(monto, "aporte")
    if (error || !data) {
      toast({ title: tr("No se pudo registrar el aporte"), description: error ?? tr("Tu saldo no se descontó. Intenta de nuevo."), variant: "destructive" })
      return
    }
    setFondoActual(data.fondoActual)
    marcarLluviaDeAhorro(monto)
    // Disparar evento para refrescar wallet en otros componentes
    window.dispatchEvent(new Event("kiri:wallet-updated"))
  }, [authUser?.id, toast])

  const handleRetiro = useCallback(async (monto: number) => {
    if (!authUser?.id) return
    if (monto > fondoActual) return
    // El backend resta del fondo y devuelve a la billetera en una sola transacción
    const { data, error } = await emergencyFundApi.transaction(monto, "retiro")
    if (error || !data) {
      toast({ title: tr("No se pudo registrar el retiro"), description: error ?? tr("Intenta de nuevo."), variant: "destructive" })
      return
    }
    setFondoActual(data.fondoActual)
    window.dispatchEvent(new Event("kiri:wallet-updated"))
  }, [authUser?.id, fondoActual, toast])

  // ── Bolsillos (persistidos en el backend — ver savingsPocketsApi) ───────────
  // Antes vivían solo en localStorage: el dinero se descontaba de verdad de la
  // billetera pero el bolsillo que "lo contenía" desaparecía al cambiar de
  // dispositivo o limpiar datos del sitio. Ahora el servidor es la única
  // fuente de verdad (la migración de datos viejos de localStorage la hace
  // DataSyncInitializer al iniciar sesión).
  const [pockets, setPockets] = useState<SavingPocket[]>([])
  const [pocketsLoading, setPocketsLoading] = useState(true)
  useEffect(() => {
    if (!authUser?.id) return
    const cargar = () => savingsPocketsApi.list().then(({ data }) => {
      if (data?.pockets) setPockets(data.pockets.map(mapApiPocket))
      setPocketsLoading(false)
    }).catch(() => setPocketsLoading(false))
    cargar()
    // El simulador (aquí o desde Kiri Coach) puede crear un bolsillo
    window.addEventListener("kiri:bolsillos-actualizados", cargar)
    return () => window.removeEventListener("kiri:bolsillos-actualizados", cargar)
  }, [authUser?.id])

  // ── Modal: nuevo bolsillo ─────────────────────────────────────────────────
  const [newPocketOpen, setNewPocketOpen] = useState(false)
  const [pocketForm, setPocketForm] = useState({ nombre: "", meta: "", descripcion: "", icono: "piggybank" as PocketIcon, color: "mint" as PocketColor, acumuladoInicial: "", tipoMeta: "libre" as 'libre' | 'fecha', fechaLimite: "" })
  const [savingPocket, setSavingPocket] = useState(false)

  // ── Modal: aportar/retirar bolsillo ───────────────────────────────────────
  const [txPocket, setTxPocket] = useState<SavingPocket | null>(null)
  const [txType, setTxType] = useState<"aporte" | "retiro">("aporte")
  const [txAmount, setTxAmount] = useState("")
  const [savingTx, setSavingTx] = useState(false)
  // Gotas sobre el bolsillo (y la regadera de arriba) justo después de aportar
  const [regandoId, setRegandoId] = useState<string | null>(null)
  const [elegirBolsillo, setElegirBolsillo] = useState(false)

  // ── Ocultar bolsillos (ojo) — persistente en localStorage ───────────────
  const [hiddenPockets, setHiddenPockets] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set()
    try { return new Set(JSON.parse(localStorage.getItem("kiri_hidden_pockets") ?? "[]")) }
    catch { return new Set() }
  })
  const toggleHidden = (id: string) => setHiddenPockets(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id); else next.add(id)
    localStorage.setItem("kiri_hidden_pockets", JSON.stringify([...next]))
    return next
  })

  // ── Modal: editar bolsillo ────────────────────────────────────────────────
  const [editPocket, setEditPocket] = useState<SavingPocket | null>(null)
  const [editForm, setEditForm] = useState({ nombre: "", meta: "", descripcion: "" })

  // ── Bolsillos compartidos (Social) ────────────────────────────────────────
  const router = useRouter()
  const [sharedPockets, setSharedPockets] = useState<SharedPocket[]>([])
  useEffect(() => {
    sharedPocketsApi.list().then(({ data }) => {
      if (data?.pockets) setSharedPockets(data.pockets as unknown as SharedPocket[])
    }).catch(() => {})
  }, [])

  // ── Métricas globales ─────────────────────────────────────────────────────
  const totalAcumuladoBolsillos = pockets.reduce((a, p) => a + p.acumulado, 0)
  const progress = metaAhorro > 0 ? Math.min((totalAcumuladoBolsillos / metaAhorro) * 100, 100) : 0
  const lastSaving = savingsHistory.find(e => e.tipo === "ahorro")
  const streakCount = savingsHistory.filter(e => e.tipo === "ahorro").length

  // Cuánto le corresponde a cada bolsillo de la distribución de ahorro
  // Usa el ahorro REAL del periodo (con obligaciones descontadas), no el ideal
  const realSavingsForPeriod = allocation?.savingsAmount ?? savingsAmount
  const sugerenciaPorBolsillo = pockets.length > 0 && realSavingsForPeriod > 0
    ? Math.round(realSavingsForPeriod / pockets.length)
    : 0

  // ── Handlers bolsillos ────────────────────────────────────────────────────
  const handleCreatePocket = async () => {
    setSavingPocket(true)
    const { data, error } = await savingsPocketsApi.create({
      nombre: pocketForm.nombre,
      meta: Number(pocketForm.meta) || 0,
      color: pocketForm.color,
      icono: pocketForm.icono,
      descripcion: pocketForm.descripcion || undefined,
      tipoMeta: pocketForm.tipoMeta,
      fechaLimite: pocketForm.tipoMeta === 'fecha' && pocketForm.fechaLimite ? pocketForm.fechaLimite : undefined,
    })
    if (error || !data?.pocket) {
      setSavingPocket(false)
      toast({ title: tr("No se pudo crear el bolsillo"), description: tr("Intenta de nuevo."), variant: "destructive" })
      return
    }
    let pocket = mapApiPocket(data.pocket)

    // Saldo inicial: sale de verdad de la billetera disponible, no aparece de
    // la nada — se aplica con el mismo endpoint atómico que un aporte normal.
    const inicial = Number(pocketForm.acumuladoInicial) || 0
    if (inicial > 0) {
      const dep = await savingsPocketsApi.deposit(pocket.id, inicial)
      if (dep.data?.pocket) {
        pocket = mapApiPocket(dep.data.pocket)
        window.dispatchEvent(new Event("kiri:wallet-updated"))
      } else {
        toast({ title: tr("Bolsillo creado sin saldo inicial"), description: tr("No tenías saldo suficiente para aplicarlo — puedes aportarlo después."), variant: "destructive" })
      }
    }

    setPockets(p => [...p, pocket])
    setSavingPocket(false)
    setNewPocketOpen(false)
    setPocketForm({ nombre: "", meta: "", descripcion: "", icono: "piggybank", color: "mint", acumuladoInicial: "", tipoMeta: "libre", fechaLimite: "" })
  }

  const handleDeletePocket = async (id: string) => {
    const { data, error } = await savingsPocketsApi.delete(id)
    if (error) {
      toast({ title: tr("No se pudo eliminar el bolsillo"), description: tr("Intenta de nuevo."), variant: "destructive" })
      return
    }
    setPockets(p => p.filter(x => x.id !== id))
    // Si el bolsillo tenía saldo, el backend ya lo devolvió a la billetera.
    if (data?.devuelto) window.dispatchEvent(new Event("kiri:wallet-updated"))
  }

  const openEditPocket = (pocket: SavingPocket) => {
    setEditPocket(pocket)
    setEditForm({ nombre: pocket.nombre, meta: String(pocket.meta || ""), descripcion: pocket.descripcion || "" })
  }

  const handleSaveEditPocket = async () => {
    if (!editPocket) return
    const patch = {
      nombre: editForm.nombre || editPocket.nombre,
      meta: editForm.meta === "" ? 0 : Number(editForm.meta),
      descripcion: editForm.descripcion || undefined,
    }
    const { data, error } = await savingsPocketsApi.update(editPocket.id, patch)
    if (error || !data?.pocket) {
      toast({ title: tr("No se pudo guardar el bolsillo"), description: tr("Intenta de nuevo."), variant: "destructive" })
      return
    }
    const updated = mapApiPocket(data.pocket)
    setPockets(p => p.map(x => x.id === editPocket.id ? updated : x))
    setEditPocket(null)
  }

  const openTx = (pocket: SavingPocket, type: "aporte" | "retiro") => {
    setTxPocket(pocket); setTxType(type); setTxAmount(""); 
  }

  const handleTx = async () => {
    if (!txPocket || !txAmount || Number(txAmount) <= 0) return
    setSavingTx(true)
    const amt = Number(txAmount)

    if (txType === "aporte") {
      // Verificar que hay saldo disponible antes de intentar el aporte
      const { data: walletData } = await userApi.getWallet()
      const available = walletData?.wallet?.cashBalance ?? 0
      setWallet({ cashBalance: available }) // el aviso de saldo insuficiente muestra este valor
      if (available <= 0 || amt > available) {
        setSavingTx(false)
        setInsufficientSavingsOpen(true)
        return
      }
      // Aportar: el backend descuenta la billetera Y suma el bolsillo en una
      // sola transacción atómica — si algo falla, ninguno de los dos cambia.
      const { data, error } = await savingsPocketsApi.deposit(txPocket.id, amt)
      if (error || !data?.pocket) {
        setSavingTx(false)
        toast({ title: tr("No se pudo registrar el aporte"), description: error ?? tr("Tu saldo no se descontó. Intenta de nuevo."), variant: "destructive" })
        return
      }
      const updatedPocket = mapApiPocket(data.pocket)
      setPockets(p => p.map(x => x.id === txPocket.id ? updatedPocket : x))
      setRegandoId(updatedPocket.id)
      window.setTimeout(() => setRegandoId(null), 2600)
      refetch() // el historial muestra el aporte de una vez
      // El backend ya registró el historial (SavingsHistory) dentro de la
      // misma transacción del depósito — no hace falta una segunda llamada
      // aquí (antes SÍ hacía falta porque el endpoint no dejaba ningún rastro).

      // Festejar el momento exacto en que este aporte hace que se cruce la
      // meta — antes esto pasaba en silencio, solo quedaba un "🎉 ¡Meta
      // alcanzada!" estático que se veía nada más si volvías a entrar al
      // bolsillo, sin ningún festejo en el momento real en que pasó.
      if (updatedPocket.meta > 0 && txPocket.acumulado < txPocket.meta && updatedPocket.acumulado >= updatedPocket.meta) {
        setCelebration({
          icon: "meta",
          title: tr("¡Alcanzaste tu meta de \"{0}\"!", [updatedPocket.nombre]),
          subtitle: tr("Ahorraste {0}. ¡Bien hecho!", [formatAmount(updatedPocket.meta)]),
        })
        // Después del festejo: compartir el logro e invitar a un amigo
        window.setTimeout(() => celebrarLogro({
          clave: `meta_${updatedPocket.id}`, icono: "meta",
          titulo: tr("Cumplí mi meta de ahorro: {0}", [updatedPocket.nombre]),
          detalle: tr("Ahorrando poco a poco con Kiri, lo logré."),
        }), 3500)
      }
    } else {
      // Retirar: mismo principio — el backend devuelve el dinero a la
      // billetera Y resta del bolsillo en una sola transacción.
      const { data, error } = await savingsPocketsApi.withdraw(txPocket.id, amt)
      if (error || !data?.pocket) {
        setSavingTx(false)
        toast({ title: tr("No se pudo registrar el retiro"), description: error ?? tr("Intenta de nuevo."), variant: "destructive" })
        return
      }
      setPockets(p => p.map(x => x.id === txPocket.id ? mapApiPocket(data.pocket) : x))
    }

    setSavingTx(false)
    setTxPocket(null)
    setTxAmount("")
    window.dispatchEvent(new Event("kiri:wallet-updated"))
  }

  // ── Handlers ahorro historial ─────────────────────────────────────────────
  const [insufficientSavingsOpen, setInsufficientSavingsOpen] = useState(false)

  const progresoArbol = metaAhorro > 0 ? progress / 100 : Math.min(1, pockets.reduce((a, x) => a + (x.meta > 0 ? Math.min(1, x.acumulado / x.meta) : 0), 0) / Math.max(1, pockets.filter(x => x.meta > 0).length))
  const aportarDesdeArriba = () => {
    if (pockets.length === 0) { setNewPocketOpen(true); return }
    if (pockets.length === 1) { openTx(pockets[0], "aporte"); return }
    setElegirBolsillo(true)
  }

  return (
    <>
      {showTutorial && <TutorialSlider module="ahorro" onClose={dismissTutorial} />}
    <div className="space-y-5 pb-8">
      <header className="flex justify-between items-start gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{tr("Ahorro")}</h1>
          <p className="text-muted-foreground text-sm">{tr("Cada peso que guardas riega tu árbol.")}</p>
        </div>
        <AnimatedBalance value={wallet.cashBalance} formatAmount={formatAmount} label={tr("Saldo disponible")} />
      </header>

      {/* ── Ahorro / Emergencia ── */}
      <Segmentado valor={activeTab} onChange={setActiveTab} color={activeTab === "ahorro" ? "bg-emerald-500" : "bg-indigo-500"} opciones={[
        { v: "ahorro", t: tr("Ahorro"), d: tr("Riega tu árbol"), icono: PiggyBank },
        { v: "emergencia", t: tr("Emergencia"), d: tr("La cerca que lo protege"), icono: ShieldCheck },
      ]} />

      {/* ════ TAB: AHORRO — escena + bolsillos + historial ════ */}
      {activeTab === "ahorro" && (
        <div className="space-y-5">

          {/* ── El árbol que se riega con lo ahorrado ── */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            className="relative overflow-hidden rounded-[28px] text-white shadow-xl shadow-emerald-900/20"
            style={{ background: "linear-gradient(160deg, #40916C 0%, #2D6A4F 45%, #1B4332 100%)" }}>
            <div aria-hidden className="absolute -top-16 -right-10 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
            <div className="relative grid grid-cols-[1fr_auto] items-end gap-2 p-5 pb-4">
              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-white/70">{tr("Total ahorrado")}</p>
                <OdometerAmount value={totalAcumuladoBolsillos} formatAmount={formatAmount} className="text-[34px] leading-none font-black" />
                <p className="text-[12px] text-white/75">
                  {pockets.length === 0 ? tr("Siembra tu primer bolsillo") : pockets.length === 1 ? tr("En 1 bolsillo") : tr("En {0} bolsillos", [pockets.length])}
                  {metaAhorro > 0 && <> · {tr("{0}% de tu meta", [Math.round(progress)])}</>}
                </p>
              </div>
              <EscenaRiego progreso={progresoArbol} regando={!!regandoId} className="w-36 -mr-2 -mb-2" />
            </div>
            <div className="relative flex flex-wrap gap-1.5 px-5 pb-4">
              {realSavingsForPeriod > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
                  <Target className="h-3 w-3" />{tr("Sugerido este periodo: {0}", [formatAmount(realSavingsForPeriod)])}
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-300/25 px-2.5 py-1 text-[11px] font-semibold text-amber-100">
                <IconoEmoji e="🪙" className="h-3 w-3" sinColor />{tr("+10 monedas al ahorrar")}
              </span>
            </div>
            <div className="relative grid grid-cols-2 gap-2 px-4 pb-4">
              <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={aportarDesdeArriba}
                className="h-11 rounded-2xl bg-white text-emerald-800 text-sm font-black flex items-center justify-center gap-1.5 shadow-lg">
                <Droplets className="h-4 w-4" />{pockets.length ? tr("Regar (aportar)") : tr("Crear bolsillo")}
              </motion.button>
              <Link href="/jardin" className="h-11 rounded-2xl bg-white/15 text-white text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-white/20">
                <Sprout className="h-4 w-4" />{tr("Ver mi árbol")}
              </Link>
            </div>
          </motion.div>

          {/* ── Bolsillos / Historial ── */}
          <div className="flex items-center gap-2">
            <Segmentado className="flex-1" valor={ahorroSubTab} onChange={setAhorroSubTab} opciones={[
              { v: "bolsillos", t: tr("Bolsillos"), icono: Sparkles },
              { v: "historial", t: tr("Historial"), icono: History },
            ]} />
            {ahorroSubTab === "bolsillos" && (
              <motion.button type="button" whileTap={{ scale: 0.9 }} whileHover={{ scale: 1.05 }} onClick={() => setNewPocketOpen(true)}
                aria-label={tr("Nuevo bolsillo de ahorro")}
                className="h-12 w-12 shrink-0 rounded-2xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 flex items-center justify-center">
                <Plus className="h-6 w-6" />
              </motion.button>
            )}
          </div>

          {/* ── Sub-tab: Bolsillos ── */}
          {ahorroSubTab === "bolsillos" && (
            <div className="space-y-3">
              {pocketsLoading ? (
                <div className="space-y-3">
                  {[0, 1].map(k => <div key={k} className="h-40 rounded-3xl bg-muted/40 animate-pulse" />)}
                </div>
              ) : pockets.length === 0 ? (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  className="text-center py-8 px-4 space-y-3 rounded-3xl border-2 border-dashed border-emerald-500/25">
                  <PlantaBolsillo pct={0} className="h-16 w-16 mx-auto" />
                  <p className="text-sm font-black">{tr("Siembra tu primer bolsillo")}</p>
                  <p className="text-xs text-muted-foreground">{tr("Un viaje, una moto o tu colchón: cada bolsillo es una planta que crece con tus aportes.")}</p>
                  {realSavingsForPeriod > 0 && (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-bold">{tr("Tienes {0} sugerido para ahorrar este periodo", [formatAmount(realSavingsForPeriod)])}</p>
                  )}
                  <Button onClick={() => setNewPocketOpen(true)} className="rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white gap-1.5"><Plus className="h-4 w-4" />{tr("Crear bolsillo")}</Button>
                </motion.div>
              ) : (
                <>
                  {pockets.map((pocket, idx) => {
                    const c = getPocketColor(pocket.color)
                    const pct = pocket.meta > 0 ? Math.min((pocket.acumulado / pocket.meta) * 100, 100) : 0
                    const done = pct >= 100
                    const oculto = hiddenPockets.has(pocket.id)
                    return (
                      <motion.div key={pocket.id} layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(idx, 6) * 0.06, type: "spring", stiffness: 300, damping: 28 }}>
                      <Card className={cn("relative overflow-hidden border-none shadow-sm bg-card ring-1 rounded-3xl transition-all", c.ring, done && "ring-2 ring-amber-400/60")}>
                        <LluviaAporte activa={regandoId === pocket.id} />
                        <CardContent className="p-4 space-y-3">
                          <div className="flex items-start gap-3">
                            <div className={cn("relative h-14 w-14 rounded-2xl flex items-center justify-center shrink-0", c.bg)}>
                              <PlantaBolsillo pct={pocket.meta > 0 ? pct : pocket.acumulado > 0 ? 45 : 0} color={POCKET_HEX[pocket.color] ?? "#52B788"} className="h-12 w-12" />
                              <span className={cn("absolute -bottom-1 -right-1 h-6 w-6 rounded-lg bg-card shadow flex items-center justify-center", c.text)}>
                                {getPocketIcon(pocket.icono, "h-3.5 w-3.5")}
                              </span>
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex justify-between items-start gap-2">
                                <div className="min-w-0">
                                  <p className="font-black text-sm truncate">{oculto ? "••••••" : pocket.nombre}</p>
                                  {!oculto && pocket.descripcion && <p className="text-[10px] text-muted-foreground truncate">{pocket.descripcion}</p>}
                                </div>
                                <div className="flex gap-0.5 shrink-0">
                                  <button onClick={() => {
                                    const next = !pocket.pagoAutomatico
                                    setPockets(p => p.map(x => x.id === pocket.id ? { ...x, pagoAutomatico: next } : x))
                                    savingsPocketsApi.update(pocket.id, { pagoAutomatico: next }).then(({ error }) => {
                                      if (error) setPockets(p => p.map(x => x.id === pocket.id ? { ...x, pagoAutomatico: !next } : x))
                                    })
                                  }} title={pocket.pagoAutomatico ? tr("Desactivar pago automático") : tr("Activar pago automático")}
                                    className={cn("h-7 w-7 rounded-lg flex items-center justify-center transition-colors",
                                      pocket.pagoAutomatico ? "text-amber-500 bg-amber-500/10" : "text-muted-foreground/50 hover:text-amber-500 hover:bg-amber-500/10")}>
                                    <IconoEmoji e="⚡" className="h-3 w-3" sinColor />
                                  </button>
                                  <button onClick={() => toggleHidden(pocket.id)} aria-label={oculto ? tr("Mostrar") : tr("Ocultar")}
                                    className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground/50 hover:text-foreground hover:bg-muted/50 transition-colors">
                                    {oculto ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                  </button>
                                  <button onClick={() => openEditPocket(pocket)} aria-label={tr("Editar")}
                                    className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground/50 hover:text-violet-600 dark:hover:text-violet-400 hover:bg-violet-500/10 transition-colors">
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button onClick={() => handleDeletePocket(pocket.id)} aria-label={tr("Eliminar")}
                                    className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground/50 hover:text-red-500 hover:bg-red-500/10 transition-colors">
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                              <div className="flex items-baseline gap-1.5 mt-0.5">
                                {oculto ? (
                                  <span className="text-xl font-black text-muted-foreground">••••••</span>
                                ) : (
                                  <>
                                    <OdometerAmount value={pocket.acumulado} formatAmount={formatAmount} className={cn("text-xl font-black", c.text)} />
                                    {pocket.meta > 0 && <span className="text-[10px] text-muted-foreground">{tr("de")}{" "}{formatAmount(pocket.meta)}</span>}
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {pocket.meta > 0 && (
                            <div className="space-y-1">
                              <div className="relative h-2.5 rounded-full bg-muted overflow-hidden">
                                <motion.div className={cn("absolute inset-y-0 left-0 rounded-full", c.bar)} initial={{ width: 0 }} animate={{ width: `${pct}%` }}
                                  transition={{ duration: 1, ease: [0.22, 1, 0.36, 1], delay: 0.15 + Math.min(idx, 6) * 0.06 }} />
                                {!done && pct > 4 && (
                                  <motion.div aria-hidden className="absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                                    animate={{ left: ["-10%", "110%"] }} transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 2, ease: "easeInOut" }} />
                                )}
                              </div>
                              <div className="flex justify-between text-[10px] font-bold">
                                <span className="text-muted-foreground">{done ? tr("¡Meta alcanzada! Dio frutos") : pct >= 60 ? tr("Ya es un arbolito · {0}%", [Math.round(pct)]) : pct >= 30 ? tr("Está creciendo · {0}%", [Math.round(pct)]) : pct > 0 ? tr("Ya brotó · {0}%", [Math.round(pct)]) : tr("Semilla lista para regar")}</span>
                                {!done && <span className="text-muted-foreground">{tr("Faltan {0}", [formatAmount(Math.max(0, pocket.meta - pocket.acumulado))])}</span>}
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap gap-1.5">
                            {sugerenciaPorBolsillo > 0 && !done && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                <TrendingUp className="h-3 w-3" />{tr("Sugerido: {0}", [formatAmount(sugerenciaPorBolsillo)])}
                              </span>
                            )}
                            {pocket.tipoMeta === 'fecha' && pocket.fechaLimite && pocket.meta > 0 && !done && (() => {
                              const cuota = calcularCuotaMensual(pocket.meta, pocket.acumulado, pocket.fechaLimite)
                              const meses = calcularMesesRestantes(pocket.fechaLimite)
                              if (!cuota || meses <= 0) return null
                              return (
                                <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                                  <Target className="h-3 w-3" />{tr("{0}/mes · {1} {2}", [formatAmount(cuota), meses, meses === 1 ? tr("mes") : tr("meses")])}
                                </span>
                              )
                            })()}
                          </div>

                          <div className="grid grid-cols-[1fr_auto] gap-2">
                            <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={() => openTx(pocket, "aporte")}
                              className={cn("h-10 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 text-white shadow-md", c.bar)}>
                              <Droplets className="h-3.5 w-3.5" />{tr("Aportar")}
                            </motion.button>
                            <Button size="sm" variant="outline" onClick={() => openTx(pocket, "retiro")} disabled={pocket.acumulado <= 0}
                              className="h-10 rounded-xl font-bold gap-1.5 text-xs border-2 border-dashed px-4">
                              <Minus className="h-3.5 w-3.5" />{tr("Retirar")}
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                      </motion.div>
                    )
                  })}
                </>
              )}

              {/* ── Bolsillos compartidos (Social) ── */}
              {sharedPockets.length > 0 && (
                <div className="space-y-2 pt-3 border-t border-border/50">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="h-3 w-3" />{" "}{tr("Bolsillos compartidos")}</p>
                  {sharedPockets.map(sp => {
                    const partnerName = sp.userA?.id === authUser?.id ? sp.userB?.nombre : sp.userA?.nombre
                    const pct = sp.meta > 0 ? Math.min((sp.balance / sp.meta) * 100, 100) : 0
                    return (
                      <motion.button key={sp.id} type="button" whileTap={{ scale: 0.98 }} onClick={() => router.push(`/social?tab=pockets&id=${sp.id}`)}
                        className="w-full text-left rounded-2xl bg-card shadow-sm p-4 space-y-2 hover:ring-2 hover:ring-violet-500/30 transition-all">
                        <div className="flex items-center gap-3">
                          <div className="h-11 w-11 rounded-2xl bg-violet-500/15 flex items-center justify-center shrink-0">
                            <PlantaBolsillo pct={sp.meta > 0 ? pct : 45} color="#8B5CF6" className="h-9 w-9" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-sm truncate">{sp.nombre}</p>
                            <p className="text-[10px] text-muted-foreground">{tr("Con {0}", [partnerName ?? tr("compañero")])}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-black">{formatAmount(sp.balance)}</p>
                            {sp.meta > 0 && <p className="text-[9px] text-muted-foreground">{tr("meta:")}{" "}{formatAmount(sp.meta)}</p>}
                          </div>
                        </div>
                        {sp.meta > 0 && <Progress value={pct} className="h-1.5" indicatorClassName="bg-violet-500" />}
                      </motion.button>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* ── Sub-tab: Historial ── */}
          {ahorroSubTab === "historial" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-emerald-500/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{tr("Veces que regaste")}</p>
                  <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{streakCount}</p>
                </div>
                <div className="rounded-2xl bg-sky-500/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{tr("Último aporte")}</p>
                  <p className="text-2xl font-black text-sky-600 dark:text-sky-400 truncate">{lastSaving ? formatAmount(lastSaving.monto) : "—"}</p>
                </div>
              </div>
              {loading ? (
                <div className="space-y-2">{[0, 1, 2].map(k => <div key={k} className="h-14 rounded-2xl bg-muted/40 animate-pulse" />)}</div>
              ) : savingsHistory.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">{tr("Aún no hay registros.")}</p>
              ) : (
                <div className="relative space-y-2 pl-4">
                  <span aria-hidden className="absolute left-[7px] top-2 bottom-2 w-0.5 rounded-full bg-gradient-to-b from-emerald-500/50 to-transparent" />
                  {savingsHistory.map((item, k) => (
                    <motion.div key={item.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(k, 10) * 0.04 }}
                      className="relative flex justify-between items-center bg-card rounded-2xl px-4 py-3 shadow-sm">
                      <span aria-hidden className={cn("absolute -left-[13px] h-2.5 w-2.5 rounded-full ring-4 ring-background", item.tipo === "ahorro" ? "bg-emerald-500" : "bg-pink-400")} />
                      <div className="flex items-center gap-3">
                        <div className={cn("h-8 w-8 rounded-xl flex items-center justify-center shrink-0",
                          item.tipo === "ahorro" ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-pink-500/15 text-pink-600 dark:text-pink-400")}>
                          {item.tipo === "ahorro" ? <Droplets className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                        </div>
                        <div>
                          <p className="font-bold text-xs capitalize">{item.periodo}</p>
                          <p className="text-[9px] text-muted-foreground uppercase tracking-wider">{item.tipo === "ahorro" ? tr("Regaste tu árbol") : tr("Sin ahorro")}</p>
                        </div>
                      </div>
                      <div className={cn("text-sm font-black", item.tipo === "ahorro" ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                        {item.tipo === "ahorro" ? `+${formatAmount(item.monto)}` : "—"}
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Simulador de ahorro ── */}
          <SavingsSimulator
            ahorroSugerido={Math.max(0, realSavingsForPeriod)}
            margenLibre={Math.max(0, allocation?.debtCapacityAmount ?? 0)}
            incomeFrequency={incomeFrequency}
          />
        </div>
      )}

      {/* ════ TAB: EMERGENCIA ════ */}
      {activeTab === "emergencia" && (
        <EmergencyFundSection
          totalGastosFijos={totalGastosFijos}
          fondoActual={fondoActual}
          aporteMensual={savingsAmount}
          onAporte={handleAporte}
          onRetiro={handleRetiro}
        />
      )}

      {/* ════ MODALES ════ */}

      {/* ¿A qué bolsillo aportas? */}
      <Dialog open={elegirBolsillo} onOpenChange={setElegirBolsillo}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("¿Qué planta riegas hoy?")}</DialogTitle>
            <DialogDescription>{tr("Elige el bolsillo al que va tu aporte.")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {pockets.map((pk, k) => {
              const pct = pk.meta > 0 ? Math.min((pk.acumulado / pk.meta) * 100, 100) : 0
              return (
                <motion.button key={pk.id} type="button" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: k * 0.05 }}
                  whileTap={{ scale: 0.98 }} onClick={() => { setElegirBolsillo(false); openTx(pk, "aporte") }}
                  className="w-full flex items-center gap-3 rounded-2xl border border-border p-3 text-left hover:bg-muted/40">
                  <PlantaBolsillo pct={pk.meta > 0 ? pct : 45} color={POCKET_HEX[pk.color] ?? "#52B788"} className="h-10 w-10" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold truncate">{pk.nombre}</span>
                    <span className="block text-[11px] text-muted-foreground">{formatAmount(pk.acumulado)}{pk.meta > 0 ? ` ${tr("de")} ${formatAmount(pk.meta)}` : ""}</span>
                  </span>
                  <Droplets className="h-4 w-4 text-sky-500" />
                </motion.button>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>

      {/* Nuevo bolsillo */}
      <Dialog open={newPocketOpen} onOpenChange={v => !v && setNewPocketOpen(false)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />{" "}{tr("Nuevo bolsillo de ahorro")}</DialogTitle>
            <DialogDescription>{tr("Define tu meta y personaliza tu bolsillo.")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label className="text-xs font-bold">{tr("¿Para qué vas a ahorrar?")}</Label>
              <Atajos items={ATAJOS_BOLSILLO.map(x => x.atajo)} activo={pocketForm.nombre}
                onPick={at => { const x = ATAJOS_BOLSILLO.find(y => y.atajo.t === at.t); if (x) setPocketForm(f => ({ ...f, nombre: at.t, icono: x.icono, color: x.color })) }} />
              <Input placeholder={tr("Ej: Viaje a Cartagena")} value={pocketForm.nombre}
                onChange={e => setPocketForm(f => ({ ...f, nombre: e.target.value }))} className="h-11 rounded-xl" />
            </div>
            <MontoGrande valor={pocketForm.meta} onChange={v => setPocketForm(f => ({ ...f, meta: v }))}
              etiqueta={tr("Meta (opcional)")} montos={[500000, 1000000, 2000000, 5000000, 10000000]} color="text-emerald-600 dark:text-emerald-400" />

            {/* ═══ SELECTOR: Tipo de meta (libre vs con fecha) ═══ */}
            {Number(pocketForm.meta) > 0 && (
              <div className="space-y-2">
                <Label className="text-xs font-bold">{tr("Tipo de meta")}</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPocketForm(f => ({ ...f, tipoMeta: 'libre', fechaLimite: '' }))}
                    className={cn(
                      "flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all",
                      pocketForm.tipoMeta === 'libre'
                        ? "border-emerald-500 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400"
                        : "border-muted text-muted-foreground hover:border-emerald-500/30"
                    )}
                  >
                    <PiggyBank className="h-5 w-5" />
                    <span className="text-[10px] font-bold">{tr("Ahorro libre")}</span>
                    <span className="text-[8px] text-muted-foreground">{tr("Sin fecha límite")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPocketForm(f => ({ ...f, tipoMeta: 'fecha' }))}
                    className={cn(
                      "flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all",
                      pocketForm.tipoMeta === 'fecha'
                        ? "border-emerald-500 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400"
                        : "border-muted text-muted-foreground hover:border-emerald-500/30"
                    )}
                  >
                    <Target className="h-5 w-5" />
                    <span className="text-[10px] font-bold">{tr("Con fecha límite")}</span>
                    <span className="text-[8px] text-muted-foreground">{tr("Meta con plazo")}</span>
                  </button>
                </div>

                {/* Date picker (mes/año) */}
                {pocketForm.tipoMeta === 'fecha' && (
                  <div className="space-y-1.5 pt-1">
                    <Label className="text-xs font-bold">{tr("¿Para cuándo necesitas esta meta?")}</Label>
                    <Input
                      type="month"
                      value={pocketForm.fechaLimite}
                      onChange={e => setPocketForm(f => ({ ...f, fechaLimite: e.target.value }))}
                      min={(() => {
                        const d = new Date()
                        d.setMonth(d.getMonth() + 1)
                        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
                      })()}
                      className="h-11 rounded-xl"
                    />
                  </div>
                )}

                {/* ═══ BLOQUE VISUAL: Cuota mensual calculada ═══ */}
                {pocketForm.tipoMeta === 'fecha' && pocketForm.fechaLimite && Number(pocketForm.meta) > 0 && (() => {
                  const cuota = calcularCuotaMensual(
                    Number(pocketForm.meta),
                    Number(pocketForm.acumuladoInicial) || 0,
                    pocketForm.fechaLimite + '-01' // Convertir "2027-03" a fecha ISO
                  )
                  const meses = calcularMesesRestantes(pocketForm.fechaLimite + '-01')
                  const faltante = Number(pocketForm.meta) - (Number(pocketForm.acumuladoInicial) || 0)

                  if (faltante <= 0) {
                    return (
                      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 text-center space-y-1">
                        <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{tr("¡Ya alcanzaste tu meta!")}</p>
                        <p className="text-[10px] text-muted-foreground">{tr("El monto ahorrado ya cubre tu objetivo.")}</p>
                      </div>
                    )
                  }

                  if (meses <= 0) {
                    return (
                      <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-center space-y-1">
                        <p className="text-xs font-bold text-amber-500">{tr("Fecha muy cercana")}</p>
                        <p className="text-[10px] text-muted-foreground">{tr("Selecciona al menos el próximo mes para calcular tu cuota.")}</p>
                      </div>
                    )
                  }

                  return (
                    <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 space-y-2">
                      <div className="flex items-center gap-2 justify-center">
                        <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <p className="text-xs font-bold text-center">{tr("Para lograr esta meta, necesitas ahorrar:")}</p>
                      </div>
                      <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 text-center">
                        {formatAmount(cuota!)} <span className="text-sm font-bold text-muted-foreground">{tr("/ mes")}</span>
                      </p>
                      <div className="flex justify-center gap-4 pt-1 border-t border-emerald-500/20">
                        <div className="text-center">
                          <p className="text-[9px] text-muted-foreground">{tr("Faltan")}</p>
                          <p className="text-xs font-bold">{formatAmount(faltante)}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-[9px] text-muted-foreground">{tr("Plazo")}</p>
                          <p className="text-xs font-bold">{meses} {meses === 1 ? 'mes' : 'meses'}</p>
                        </div>
                      </div>
                    </div>
                  )
                })()}
              </div>
            )}

            <MasOpciones titulo={tr("Personalizar")} resumen={tr("Lo que ya llevas, descripción, ícono y color")}>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("¿Ya llevas algo ahorrado?")}{" "}<span className="font-normal text-muted-foreground">{tr("(opcional)")}</span></Label>
              <MoneyInput value={pocketForm.acumuladoInicial} onChange={v => setPocketForm(f => ({ ...f, acumuladoInicial: v }))}
                className="h-11 rounded-xl" placeholder="0" />
              <p className="text-[9px] text-muted-foreground">{tr("Si ya tenías dinero ahorrado para esto, regístralo aquí para que tu progreso se refleje desde el inicio.")}</p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Descripción")}{" "}<span className="font-normal text-muted-foreground">{tr("(opcional)")}</span></Label>
              <Input placeholder={tr("Para qué es este ahorro...")} value={pocketForm.descripcion}
                onChange={e => setPocketForm(f => ({ ...f, descripcion: e.target.value }))} className="h-10 rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Ícono")}</Label>
              <div className="grid grid-cols-4 gap-2">
                {POCKET_ICONS.map(i => (
                  <button key={i.value} onClick={() => setPocketForm(f => ({ ...f, icono: i.value }))}
                    className={cn("flex flex-col items-center gap-1 p-2 rounded-xl border-2 transition-colors",
                      pocketForm.icono === i.value ? "border-emerald-500 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400" : "border-muted text-muted-foreground hover:border-emerald-500/30")}>
                    {i.icon}
                    <span className="text-[9px] font-bold">{i.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Color")}</Label>
              <div className="flex gap-2 flex-wrap">
                {POCKET_COLORS.map(c => (
                  <button key={c.value} onClick={() => setPocketForm(f => ({ ...f, color: c.value }))}
                    className={cn("h-8 w-8 rounded-full transition-all", c.bar,
                      pocketForm.color === c.value ? "scale-125 ring-2 ring-offset-2 ring-current" : "opacity-60 hover:opacity-100")} />
                ))}
              </div>
            </div>
            </MasOpciones>
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button variant="ghost" onClick={() => setNewPocketOpen(false)}>{tr("Cancelar")}</Button>
            <Button onClick={handleCreatePocket} disabled={savingPocket || !pocketForm.nombre}
              className="bg-emerald-500 text-white font-bold rounded-xl px-8 hover:bg-emerald-500/80">
              {savingPocket ? "Creando..." : tr("Crear bolsillo")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Aportar/Retirar bolsillo */}
      <Dialog open={!!txPocket} onOpenChange={v => !v && setTxPocket(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {txType === "aporte" ? <TrendingUp className="h-5 w-5 text-emerald-600 dark:text-emerald-400" /> : <TrendingDown className="h-5 w-5 text-pink-600 dark:text-pink-400" />}
              {txType === "aporte" ? tr("Aportar a") : tr("Retirar de")} {txPocket?.nombre}
            </DialogTitle>
            <DialogDescription>
              {txType === "aporte" ? tr("Agrega dinero a este bolsillo.") : tr("Retira fondos de este bolsillo.")}
              {/* Al aportar, lo disponible es la billetera (antes mostraba el saldo del
                  bolsillo: "Disponible: $0" con $1,6M en la billetera) */}
              {txPocket && <span className="block font-bold mt-1">{tr("Disponible: {0}", [formatAmount(txType === "aporte" ? wallet.cashBalance : txPocket.acumulado)])}</span>}
            </DialogDescription>
          </DialogHeader>
          <div className="py-3 space-y-3">
            <MoneyInput value={txAmount} onChange={setTxAmount} className="h-14 text-2xl font-bold rounded-2xl" placeholder="0" />
            {txType === "retiro" && txPocket && Number(txAmount) > txPocket.acumulado && (
              <p className="text-xs text-destructive font-bold">{tr("No puedes retirar más de lo que tienes.")}</p>
            )}
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button variant="ghost" onClick={() => setTxPocket(null)}>{tr("Cancelar")}</Button>
            <Button onClick={handleTx}
              disabled={savingTx || !txAmount || Number(txAmount) <= 0 || (txType === "retiro" && txPocket !== null && Number(txAmount) > txPocket.acumulado)}
              className={cn("font-bold rounded-xl px-8", txType === "aporte" ? "bg-emerald-500 text-white" : "bg-pink-500 text-white")}>
              {savingTx ? "Guardando..." : txType === "aporte" ? tr("Aportar") : tr("Retirar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Editar bolsillo */}
      <Dialog open={!!editPocket} onOpenChange={v => !v && setEditPocket(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-5 w-5 text-violet-600 dark:text-violet-400" />{" "}{tr("Editar bolsillo")}</DialogTitle>
            <DialogDescription>{tr("Modifica los datos de \"{0}\".", [editPocket?.nombre])}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Nombre")}</Label>
              <Input value={editForm.nombre} onChange={e => setEditForm(f => ({ ...f, nombre: e.target.value }))} className="h-10 rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Meta")}</Label>
              <MoneyInput value={editForm.meta} onChange={v => setEditForm(f => ({ ...f, meta: v }))} className="h-12 text-xl font-bold rounded-xl" placeholder="0" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Descripción")}</Label>
              <Input value={editForm.descripcion} onChange={e => setEditForm(f => ({ ...f, descripcion: e.target.value }))} className="h-10 rounded-xl" placeholder={tr("Para qué es...")} />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setEditPocket(null)}>{tr("Cancelar")}</Button>
            <Button onClick={handleSaveEditPocket} disabled={!editForm.nombre} className="bg-violet-500 text-white font-bold rounded-xl px-8">{tr("Guardar")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Saldo insuficiente para ahorrar */}
      <Dialog open={insufficientSavingsOpen} onOpenChange={setInsufficientSavingsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-500">
              <AlertTriangle className="h-5 w-5" />{" "}{tr("Saldo insuficiente")}</DialogTitle>
            {/* Antes decía siempre "$0 · registra un ingreso primero", aunque el
                problema fuera aportar más de lo que hay (ej. $5M con $1,6M) */}
            <DialogDescription>{wallet.cashBalance > 0
              ? tr("Ese valor es mayor que lo que tienes disponible. Puedes ahorrar hasta {0}.", [formatAmount(wallet.cashBalance)])
              : tr("No tienes saldo disponible para registrar este ahorro. Primero registra tu sueldo real en la Billetera.")}</DialogDescription>
          </DialogHeader>
          <div className="py-3">
            <Card className="border-none bg-red-500/5 rounded-2xl">
              <CardContent className="p-4 text-center space-y-1">
                <p className="text-xs text-muted-foreground">{tr("Tu saldo disponible actual")}</p>
                <p className="text-lg font-black">{formatAmount(Math.max(0, wallet.cashBalance))}</p>
                {wallet.cashBalance <= 0 && <p className="text-xs text-red-500 font-bold">{tr("Registra un ingreso primero")}</p>}
              </CardContent>
            </Card>
          </div>
          <DialogFooter className="flex flex-col gap-2 pt-2">
            <Button onClick={() => { setInsufficientSavingsOpen(false); window.location.href = '/gestion' }} className="w-full bg-kiri-emerald text-white font-bold rounded-xl h-12">{tr("Ir a Billetera")}</Button>
            <Button variant="ghost" onClick={() => setInsufficientSavingsOpen(false)} className="w-full text-muted-foreground">{tr("Cancelar")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CelebrationModal
        open={!!celebration}
        onClose={() => setCelebration(null)}
        icon={celebration?.icon ?? "meta"}
        title={celebration?.title ?? ""}
        subtitle={celebration?.subtitle ?? ""}
      />
    </div>
    </>
  )
}
