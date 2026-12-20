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
  XCircle, CheckCircle2, Pencil, Target, ShieldCheck,
  Plus, Trash2, Star, Wallet, Plane, Home, GraduationCap,
  Car, Heart, Sparkles, Minus, Eye, EyeOff, AlertTriangle, Users,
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
import { Atajos, MasOpciones, MontoGrande, type Atajo } from "@/components/formularios/Campos"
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
  const { formatAmount, savingsAmount, metaAhorro, setMetaAhorro, incomeFrequency } = useAppContext()
  const { savingsHistory, addSavingsEntry, fixedExpenses, loading } = useFinanceData()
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

  // ── Modal: editar meta global ─────────────────────────────────────────────
  const [isMetaOpen, setIsMetaOpen] = useState(false)
  const [metaInput, setMetaInput] = useState("")
  const [savingMeta, setSavingMeta] = useState(false)

  // ── Modal: registrar ahorro (historial) ───────────────────────────────────
  const [isAhorroOpen, setIsAhorroOpen] = useState(false)
  const [isCustomMode, setIsCustomMode] = useState(false)
  const [customAmount, setCustomAmount] = useState("")
  const [savingAhorro, setSavingAhorro] = useState(false)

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

  const handleSaveAhorro = async (monto: number) => {
    // Verificar disponible antes de ahorrar
    const { data: walletData } = await userApi.getWallet()
    const available = walletData?.wallet?.cashBalance ?? 0
      setWallet({ cashBalance: available }) // el aviso de saldo insuficiente muestra este valor
    if (available <= 0 || monto > available) {
      setInsufficientSavingsOpen(true)
      return
    }
    setSavingAhorro(true)
    await addSavingsEntry(monto, "ahorro")
    setSavingAhorro(false)
    setIsAhorroOpen(false)
    setIsCustomMode(false)
    setCustomAmount("")
  }
  const handleSkipAhorro = async () => {
    setSavingAhorro(true)
    await addSavingsEntry(0, "sin_ahorro")
    setSavingAhorro(false)
    setIsAhorroOpen(false)
  }
  const handleSaveMeta = async () => {
    const parsed = Number(metaInput)
    if (!parsed || parsed <= 0) return
    setSavingMeta(true)
    await setMetaAhorro(parsed)
    setSavingMeta(false)
    setIsMetaOpen(false)
  }

  return (
    <>
      {showTutorial && <TutorialSlider module="ahorro" onClose={dismissTutorial} />}
    <div className="space-y-6 pb-8">
      <header className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{tr("Ahorro")}</h1>
          <p className="text-muted-foreground text-sm">{tr("Tu banco personal, a tu ritmo.")}</p>
        </div>
        {/* Acciones a la izquierda y el saldo siempre en el extremo derecho
            (mismo orden que Obligaciones). */}
        <div className="flex items-center gap-2">
          {activeTab === "ahorro" && ahorroSubTab === "bolsillos" && (
            <Button
              size="icon"
              className="rounded-2xl bg-emerald-500 shadow-lg shadow-emerald-500/30 text-white"
              onClick={() => setNewPocketOpen(true)}
              aria-label={tr("Nuevo bolsillo de ahorro")}
            >
              <Plus className="h-6 w-6" />
            </Button>
          )}
          {/* Saldo en tiempo real con efecto */}
          <AnimatedBalance value={wallet.cashBalance} formatAmount={formatAmount} label={tr("Saldo disponible")} />
        </div>
      </header>

      {/* ── Tabs principales: Ahorro / Emergencia ── */}
      <div className="grid grid-cols-2 gap-2">
        {([
          { key: "ahorro",     label: tr("Ahorro"),     icon: <PiggyBank className="h-3.5 w-3.5 inline mr-1.5" /> },
          { key: "emergencia", label: tr("Emergencia"), icon: <ShieldCheck className="h-3.5 w-3.5 inline mr-1.5" /> },
        ] as const).map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              "h-11 rounded-2xl text-sm font-bold border-2 transition-colors",
              activeTab === tab.key
                ? tab.key === "ahorro"
                  ? "bg-emerald-500 text-white border-emerald-500"
                  : "bg-indigo-500 text-white border-indigo-500"
                : "border-muted text-muted-foreground hover:border-emerald-500/40"
            )}
          >
            {tab.icon}{tab.label}
          </button>
        ))}
      </div>

      {/* ════ TAB: AHORRO — resumen + bolsillos + historial ════ */}
      {activeTab === "ahorro" && (
        <div className="space-y-5">

          {/* ── Cuadro resumen (como emergencia) ── */}
          <Card className="border-none bg-emerald-500/10 rounded-3xl overflow-hidden relative shadow-none">
            <div className="absolute top-[-20px] right-[-20px] h-32 w-32 bg-white/20 rounded-full blur-2xl" />
            <CardContent className="p-8 flex flex-col items-center text-center space-y-4">
              <div className="h-20 w-20 bg-card rounded-3xl shadow-xl shadow-emerald-500/10 flex items-center justify-center">
                <PiggyBank className="h-10 w-10 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <p className="text-muted-foreground text-sm font-medium tracking-wide">{tr("TOTAL AHORRADO")}</p>
                <h2 className="text-4xl font-black text-indigo-600 dark:text-indigo-400 mt-1">{formatAmount(totalAcumuladoBolsillos)}</h2>
                {pockets.length > 0 && (
                  <p className="text-[11px] text-muted-foreground mt-1">{tr("en")}{" "}{pockets.length} {pockets.length === 1 ? "bolsillo" : "bolsillos"}
                  </p>
                )}
              </div>
              {savingsAmount > 0 && (
                <div className="flex items-center gap-2 pt-1 border-t border-white/30 w-full justify-center">
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <p className="text-[11px] text-muted-foreground">{tr("Sugerido este periodo:{0}", [" "])}<span className="font-black text-emerald-600 dark:text-emerald-400">{formatAmount(realSavingsForPeriod)}</span>
                    {pockets.length > 1 && (
                      <span>{" "}{tr("({0} por bolsillo)", [formatAmount(sugerenciaPorBolsillo)])}</span>
                    )}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* ── Simulador de Ahorro (igual al de Obligaciones) ── */}
          <SavingsSimulator
            ahorroSugerido={Math.max(0, realSavingsForPeriod)}
            margenLibre={Math.max(0, allocation?.debtCapacityAmount ?? 0)}
            incomeFrequency={incomeFrequency}
          />

          {/* ── Sub-tabs: Bolsillos / Historial ── */}
          <div className="grid grid-cols-2 gap-2">
            {([
              { key: "bolsillos", label: tr("Bolsillos"),  icon: <Sparkles className="h-3.5 w-3.5 inline mr-1.5" /> },
              { key: "historial", label: tr("Historial"),  icon: <History className="h-3.5 w-3.5 inline mr-1.5" /> },
            ] as const).map(sub => (
              <button
                key={sub.key}
                onClick={() => setAhorroSubTab(sub.key)}
                className={cn(
                  "h-10 rounded-xl text-xs font-bold border-2 transition-colors",
                  ahorroSubTab === sub.key
                    ? "bg-emerald-500/20 text-indigo-600 dark:text-indigo-400 border-emerald-500"
                    : "border-muted text-muted-foreground hover:border-emerald-500/40"
                )}
              >
                {sub.icon}{sub.label}
              </button>
            ))}
          </div>

          {/* ── Sub-tab: Bolsillos ── */}
          {ahorroSubTab === "bolsillos" && (
            <div className="space-y-3">
              {pocketsLoading ? (
                <div className="text-center py-8">
                  <p className="text-xs text-muted-foreground">{tr("Cargando tus bolsillos...")}</p>
                </div>
              ) : pockets.length === 0 ? (
                <div className="text-center py-8 space-y-3">
                  <div className="h-16 w-16 bg-emerald-500/10 rounded-2xl flex items-center justify-center mx-auto">
                    <PiggyBank className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <p className="text-sm font-bold">{tr("Sin bolsillos aún")}</p>
                  <p className="text-xs text-muted-foreground">{tr("Crea tu primer bolsillo con el botón")}{" "}<strong>+</strong></p>
                  {realSavingsForPeriod > 0 && (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-bold">{tr("Tienes {0} sugerido para ahorrar este periodo", [formatAmount(realSavingsForPeriod)])}</p>
                  )}
                </div>
              ) : (
                <>
                  {pockets.map(pocket => {
                    const c = getPocketColor(pocket.color)
                    const pct = pocket.meta > 0 ? Math.min((pocket.acumulado / pocket.meta) * 100, 100) : 0
                    const done = pct >= 100
                    return (
                      <Card key={pocket.id} className={cn("border-none shadow-sm bg-card ring-1 transition-all", c.ring)}>
                        <CardContent className="p-5 space-y-3">
                          <div className="flex items-start gap-3">
                            <div className={cn("h-12 w-12 rounded-2xl flex items-center justify-center shrink-0", c.bg, c.text)}>
                              {getPocketIcon(pocket.icono)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex justify-between items-start">
                                <div>
                                  <p className="font-bold text-sm truncate">
                                    {hiddenPockets.has(pocket.id) ? "••••••" : pocket.nombre}
                                  </p>
                                  {!hiddenPockets.has(pocket.id) && pocket.descripcion && (
                                    <p className="text-[10px] text-muted-foreground truncate">{pocket.descripcion}</p>
                                  )}
                                </div>
                                <div className="flex gap-1 shrink-0">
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
                                  <button onClick={() => toggleHidden(pocket.id)}
                                    className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground/50 hover:text-foreground hover:bg-muted/50 transition-colors">
                                    {hiddenPockets.has(pocket.id) ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                  </button>
                                  <button onClick={() => openEditPocket(pocket)}
                                    className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground/50 hover:text-violet-600 dark:hover:text-violet-400 hover:bg-violet-500/10 transition-colors">
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button onClick={() => handleDeletePocket(pocket.id)}
                                    className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground/50 hover:text-red-500 hover:bg-red-500/10 transition-colors">
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                              <div className="flex items-baseline gap-1.5 mt-1">
                                {hiddenPockets.has(pocket.id) ? (
                                  <span className="text-xl font-black text-muted-foreground">••••••</span>
                                ) : (
                                  <>
                                    <span className={cn("text-xl font-black", c.text)}>{formatAmount(pocket.acumulado)}</span>
                                    {pocket.meta > 0 && (
                                      <span className="text-[10px] text-muted-foreground">{tr("de")}{" "}{formatAmount(pocket.meta)}</span>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                          {sugerenciaPorBolsillo > 0 && (
                            <div className="flex items-center gap-1.5 px-1">
                              <TrendingUp className="h-3 w-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <p className="text-[10px] text-muted-foreground">{tr("Sugerido este periodo:{0}", [" "])}<span className="font-bold text-emerald-600 dark:text-emerald-400">{formatAmount(sugerenciaPorBolsillo)}</span>
                              </p>
                            </div>
                          )}
                          {/* Cuota mensual para bolsillos con fecha límite */}
                          {pocket.tipoMeta === 'fecha' && pocket.fechaLimite && pocket.meta > 0 && !done && (() => {
                            const cuota = calcularCuotaMensual(pocket.meta, pocket.acumulado, pocket.fechaLimite)
                            const meses = calcularMesesRestantes(pocket.fechaLimite)
                            if (!cuota || meses <= 0) return null
                            return (
                              <div className="flex items-center gap-1.5 px-1">
                                <Target className="h-3 w-3 text-violet-600 dark:text-violet-400 shrink-0" />
                                <p className="text-[10px] text-muted-foreground">{tr("Necesitas")}{" "}<span className="font-bold text-violet-600 dark:text-violet-400">{formatAmount(cuota)}{tr("/mes")}</span>
                                  {" "}· {meses} {meses === 1 ? 'mes' : 'meses'}{" "}{tr("restantes")}</p>
                              </div>
                            )
                          })()}
                          {pocket.meta > 0 && (
                            <div className="space-y-1">
                              <Progress value={pct} className="h-2" indicatorClassName={cn(c.bar, done && "animate-pulse")} />
                              <div className="flex justify-between text-[10px] text-muted-foreground font-bold">
                                <span>{tr("{0}% completado", [Math.round(pct)])}</span>
                                {done && <span className="text-emerald-600 dark:text-emerald-400">{tr("¡Meta alcanzada!")}</span>}
                              </div>
                            </div>
                          )}
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <Button
                              size="sm"
                              onClick={() => openTx(pocket, "aporte")}
                              className={cn("h-9 rounded-xl font-bold gap-1.5 text-xs border-none hover:opacity-90", c.bg, c.text)}
                            >
                              <TrendingUp className="h-3.5 w-3.5" />{" "}{tr("Aportar")}</Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openTx(pocket, "retiro")}
                              disabled={pocket.acumulado <= 0}
                              className="h-9 rounded-xl font-bold gap-1.5 text-xs border-2 border-dashed"
                            >
                              <Minus className="h-3.5 w-3.5" />{" "}{tr("Retirar")}</Button>
                          </div>
                        </CardContent>
                      </Card>
                    )
                  })}
                </>
              )}

              {/* ── Bolsillos Compartidos (Social) ── */}
              {sharedPockets.length > 0 && (
                <div className="space-y-2 pt-3 border-t border-border/50">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="h-3 w-3" />{" "}{tr("Bolsillos compartidos")}</p>
                  {sharedPockets.map(sp => {
                    const partnerName = sp.userA?.id === authUser?.id ? sp.userB?.nombre : sp.userA?.nombre
                    const pct = sp.meta > 0 ? Math.min((sp.balance / sp.meta) * 100, 100) : 0
                    return (
                      <Card
                        key={sp.id}
                        className="border-none bg-card shadow-sm rounded-2xl cursor-pointer hover:ring-2 hover:ring-violet-500/30 transition-all"
                        onClick={() => router.push(`/social?tab=pockets&id=${sp.id}`)}
                      >
                        <CardContent className="p-4 space-y-2">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-2xl bg-violet-500/20 flex items-center justify-center shrink-0">
                              <Users className="h-5 w-5 text-violet-600 dark:text-violet-400" />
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
                          {sp.meta > 0 && (
                            <Progress value={pct} className="h-1.5" indicatorClassName="bg-violet-500" />
                          )}
                          <p className="text-[8px] text-violet-600 dark:text-violet-400 font-bold text-center">{tr("Toca para gestionar en Social →")}</p>
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* ── Sub-tab: Historial ── */}
          {ahorroSubTab === "historial" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                  <History className="h-3.5 w-3.5" />{" "}{tr("Historial de periodos")}</h3>
                <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
                  <span>{tr("Racha:")}{" "}<strong>{streakCount}</strong></span>
                  {lastSaving && <span>{tr("Último:")}{" "}<strong>{formatAmount(lastSaving.monto)}</strong></span>}
                </div>
              </div>
              {loading ? (
                <p className="text-sm text-muted-foreground text-center py-4">{tr("Cargando...")}</p>
              ) : savingsHistory.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">{tr("Aún no hay registros.")}</p>
              ) : (
                <div className="space-y-2">
                  {savingsHistory.map(item => (
                    <div key={item.id} className="flex justify-between items-center bg-card rounded-2xl px-4 py-3 shadow-sm">
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          "h-8 w-8 rounded-xl flex items-center justify-center shrink-0",
                          item.tipo === "ahorro" ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400" : "bg-pink-500/20 text-pink-600 dark:text-pink-400"
                        )}>
                          {item.tipo === "ahorro" ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                        </div>
                        <div>
                          <p className="font-bold text-xs capitalize">{item.periodo}</p>
                          <p className="text-[9px] text-muted-foreground uppercase tracking-wider">
                            {item.tipo === "ahorro" ? tr("Aporte realizado") : tr("Sin ahorro")}
                          </p>
                        </div>
                      </div>
                      <div className={cn("text-sm font-black", item.tipo === "ahorro" ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                        {item.tipo === "ahorro" ? `+${formatAmount(item.monto)}` : "—"}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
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

      {/* Registrar ahorro / retirar global */}
      <Dialog open={isAhorroOpen} onOpenChange={setIsAhorroOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isCustomMode ? tr("Retirar del ahorro") : tr("Registrar Ahorro")}</DialogTitle>
            <DialogDescription>{isCustomMode ? tr("¿Cuánto estás retirando?") : tr("¿Cuánto vas a ahorrar este periodo?")}</DialogDescription>
          </DialogHeader>
          <div className="py-4 flex flex-col gap-3">
            {!isCustomMode ? (
              <>
                <Button onClick={() => handleSaveAhorro(savingsAmount)} disabled={savingAhorro || savingsAmount === 0}
                  className="h-16 rounded-2xl bg-emerald-500 text-white hover:bg-emerald-500/80 font-bold text-base flex flex-col gap-0.5">
                  <span className="text-xs opacity-70">{tr("Monto sugerido")}</span>
                  <span className="text-xl font-black">{formatAmount(realSavingsForPeriod)}</span>
                </Button>
                <Button variant="outline" onClick={() => setIsCustomMode(true)}
                  className="h-12 rounded-2xl border-dashed border-2 font-bold flex items-center gap-2">
                  <Pencil className="h-4 w-4" />{" "}{tr("Otro monto")}</Button>
                <Button variant="ghost" onClick={handleSkipAhorro} disabled={savingAhorro}
                  className="h-11 rounded-2xl text-muted-foreground hover:text-pink-600 dark:hover:text-pink-400 font-medium flex items-center gap-2">
                  <XCircle className="h-4 w-4" />{" "}{tr("No ahorré este periodo")}</Button>
              </>
            ) : (
              <div className="space-y-4">
                <MoneyInput value={customAmount} onChange={setCustomAmount}
                  className="h-14 text-2xl font-bold rounded-2xl" placeholder="0" />
                <div className="flex gap-2">
                  <Button variant="ghost" onClick={() => setIsCustomMode(false)} className="flex-1">{tr("Volver")}</Button>
                  <Button onClick={() => handleSaveAhorro(Number(customAmount))}
                    disabled={savingAhorro || !customAmount || Number(customAmount) <= 0}
                    className="flex-1 bg-emerald-500 text-white font-bold h-12 rounded-xl">
                    {savingAhorro ? "Guardando..." : tr("Confirmar")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Editar meta global */}
      <Dialog open={isMetaOpen} onOpenChange={setIsMetaOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Target className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />{" "}{tr("Editar meta de ahorro")}</DialogTitle>
            <DialogDescription>{tr("Actualmente vas {0}% del camino.", [Math.round(progress)])}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-muted-foreground">$</span>
              <Input type="number" placeholder="5000"
                className="pl-10 h-14 text-2xl font-bold bg-muted/30 border-none rounded-2xl"
                value={metaInput} onChange={e => setMetaInput(e.target.value)} autoFocus />
            </div>
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button variant="ghost" onClick={() => setIsMetaOpen(false)}>{tr("Cancelar")}</Button>
            <Button onClick={handleSaveMeta} disabled={savingMeta || !metaInput || Number(metaInput) <= 0}
              className="bg-emerald-500 text-white font-bold rounded-xl px-8 hover:bg-emerald-500/80">
              {savingMeta ? "Guardando..." : tr("Guardar")}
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
