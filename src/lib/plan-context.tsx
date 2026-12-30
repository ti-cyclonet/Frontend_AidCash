"use client"

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react"
import { api } from "@/lib/api-client"
import { useAuth } from "@/lib/auth-context"
import { tr } from "@/lib/i18n"

// ─── Types ────────────────────────────────────────────────────────────────────

/** "FREE" es KIRI BÁSICO (desde 2026-12-10 no hay plan gratis; la clave se conserva) */
export type PlanTier = "FREE" | "PLUS" | "PRO"
/** De dónde sale el plan: contrato pagado, suscripción de la tienda del celular, gratis, prestado (prueba de invitado o meses ganados invitando), acceso interno o sin conexión con Authoriza. */
export type PlanFuente = "contrato" | "tienda" | "gratis" | "prueba" | "acceso" | "sin_conexion"

export interface PlanData {
  planName: string
  tier?: PlanTier
  fuente?: PlanFuente
  contractId?: string | null
  isBillable?: boolean
  features: Record<string, boolean>
  limits: Record<string, { displayName: string; maxValue: number }>
  hasPlan: boolean
  /** Hasta cuándo dura el plan prestado (prueba de invitado o meses ganados invitando). */
  pruebaHasta?: string | null
  /** Con un plan ganado encima de uno pago: el plan que de verdad paga. */
  tierContrato?: PlanTier | null
  /** Cómo usa la app: plan pago, prueba del Básico, versión limitada (terminó la prueba y no eligió plan) o sin conexión */
  acceso?: AccesoPlan
  /** Prueba gratis de KIRI BÁSICO (30 días) */
  pruebaBasico?: { hasta: string; diasRestantes: number; diasTotales: number } | null
  /** Cuenta de antes del cambio de planes que aún no ve la ventana "Kiri se actualizó" */
  novedadesPendientes?: boolean
  /** Nunca ha pagado: precio del primer mes por plan { FREE: 3900, PLUS: 10400, PRO: 22400 } */
  precioPrimerMes?: Record<PlanTier, number> | null
  /** Pagó su primera factura con precio de bienvenida: se recuerda solo ese mes */
  primerMesInvitado?: { pct: number; hasta: string } | null
  /** Invita y gana (lib/referidos.ts del backend) */
  referidos?: ResumenReferidos
}

export type AccesoPlan = "pago" | "prueba" | "limitado" | "libre"

/** Lo que recibió al activar su plan (monedas y, en PLUS, una especie de árbol; en PRO, Don Gnomo). */
export interface BienvenidaPlan {
  tier: PlanTier
  regalo: { monedas: number; especie: string | null; gnomo: boolean } | null
  /** Próximo cobro del plan, como quedó en Obligaciones (lo anota el servidor) */
  cobro: { monto: number; fecha: string; despues: number; anual: boolean; parcial?: boolean } | null
}

export interface NivelReferido { clave: string; amigos: number; pagados: number; titulo: string; icono: string; logrado: boolean }
export interface ResumenReferidos {
  /** Amigos con cuenta activa que llegaron con tu enlace */
  invitados: number
  /** Los que ya usan Kiri (3 movimientos en 2 días) o pagan */
  activos: number
  /** Los que ya pagaron su primera factura */
  pagados: number
  suscritos: number
  niveles: NivelReferido[]
  siguiente: (Omit<NivelReferido, "logrado"> & { faltanAmigos: number; faltanPagados: number }) | null
  /** "Te falta 1 amigo para 1 mes gratis de tu plan." */
  falta: string
  premios: { clave: string; premio: string; pendiente: boolean; fecha: string; amigo: string | null }[]
  reglas: {
    pruebaAmigoDias: number; arbolAmigo?: string; bonoActivacion: { coach: number; dictado: number; escaneo: number }; activacion: { movimientos: number; dias: number }
    /** Lo que gana quien invita por cada amigo activo, en cualquier plan */
    porAmigo?: { monedas: number; cofre: string; capullos: number }
    /** Quien ya paga: % menos en su próxima factura por amigo, hasta el tope */
    descuentoPorAmigo?: { pct: number; tope: number }
    /** Quien ya paga: % en su próxima factura cuando un amigo se suscribe */
    descuentoPorSuscripcion?: { pct: number; tope: number }
    pagaPlan?: boolean
  }
}

/** Cantidades "sin límite" (Authoriza guarda 999999). */
export const ILIMITADO = 999999

export interface AvailablePlan {
  packageId: string
  displayName: string
  name: string
  description: string
  price: number
  isHighlighted: boolean
  displayOrder: number
  features: string[]
  ctaLabel: string
  ctaType: string
  images: string[]
}

interface PlanContextValue {
  plan: PlanData | null
  loading: boolean
  hasFeature: (featureName: string) => boolean
  /** Tope de una variable del plan (nCategorias, mesesProyeccion…); null si no se conoce. */
  limite: (variable: string) => number | null
  tier: PlanTier
  /** Terminó su prueba y no tiene plan: versión limitada (no es un plan) */
  limitado: boolean
  refreshPlan: () => Promise<void>
  welcomePackage: string | null
  bienvenida: BienvenidaPlan | null
  dismissWelcome: () => void
}

const PlanContext = createContext<PlanContextValue | null>(null)

// ─── Provider ─────────────────────────────────────────────────────────────────

export function PlanProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [plan, setPlan] = useState<PlanData | null>(null)
  const [loading, setLoading] = useState(true)

  // KIRI BÁSICO (si /plan no responde): lo mismo que la matriz del backend (lib/planes.ts)
  const FREE_FEATURES: Record<string, boolean> = {
    budgetManagement: true, impulseExpenses: true, debtsTracking: true, fixedExpenses: true,
    savingsPockets: true, emergencyFund: true, extraIncomes: true, gamification: true,
    basicReports: true, weeklyPlan: true, aiCoach: true, socialConnections: true,
    advancedReports: false, debtStrategies: false, p2pLoans: false, sharedDebts: false, sharedPockets: false,
    householdBudget: false, openBanking: false, receiptItems: false, savedScenarios: false,
    exclusiveBadges: false, prioritySupport: false, resumenSemanalCoach: false, cofreMensual: false,
  }
  const FREE_LIMITS: PlanData["limits"] = {
    nCategorias: { displayName: tr("categorías"), maxValue: 5 },
    nDeudas: { displayName: "deudas", maxValue: 999999 },
    nGastosFijos: { displayName: "gastos fijos", maxValue: 999999 },
    nBolsillos: { displayName: "bolsillos", maxValue: 3 },
    nMeDeben: { displayName: tr("personas que te deben"), maxValue: 1 },
    nIngresosExtra: { displayName: "ingresos extra", maxValue: 2 },
    nConexiones: { displayName: "conexiones", maxValue: 5 },
    mesesProyeccion: { displayName: tr("meses de proyección"), maxValue: 0 },
    mesesHistorial: { displayName: tr("meses de historial"), maxValue: 3 },
    capullosSemana: { displayName: tr("capullos por semana"), maxValue: 0 },
  }
  // Sin respuesta del servidor no se bloquea a nadie ("libre")
  const PLAN_FREE: PlanData = { planName: tr("KIRI BÁSICO"), tier: "FREE", fuente: "gratis", features: FREE_FEATURES, limits: FREE_LIMITS, hasPlan: false, acceso: "libre" }

  const [welcomePackage, setWelcomePackage] = useState<string | null>(null)

  const [bienvenida, setBienvenida] = useState<BienvenidaPlan | null>(null)

  const fetchPlan = useCallback(async () => {
    if (!user) {
      setPlan(null)
      setLoading(false)
      return
    }

    // Check for pending plan-upgrade welcome notification
    try {
      const { data: welcomeData } = await api<{ pendingWelcome: string | null } & Partial<BienvenidaPlan>>("/plan/welcome")
      if (welcomeData?.pendingWelcome) {
        setBienvenida({ tier: welcomeData.tier ?? "FREE", regalo: welcomeData.regalo ?? null, cobro: welcomeData.cobro ?? null })
        setWelcomePackage(welcomeData.pendingWelcome)
        // El servidor ya dejó el plan en Obligaciones: que las listas abiertas lo muestren
        window.dispatchEvent(new Event("kiri:wallet-updated"))
      }
    } catch {
      // ignore
    }

    try {
      const { data, error } = await api<PlanData>("/plan")
      if (error || !data || !data.hasPlan) {
        // No active plan — apply FREE features as defaults.
        // A PENDING upgrade (unsigned) also lands here, so the user stays on FREE.
        setPlan(PLAN_FREE)
      } else {
        setPlan(data)
      }
    } catch {
      setPlan(PLAN_FREE)
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    fetchPlan()
  }, [fetchPlan])

  const hasFeature = useCallback(
    (featureName: string): boolean => {
      if (!plan) return false
      // If no plan or feature not defined, default to false
      return plan.features[featureName] === true
    },
    [plan]
  )

  const limite = useCallback(
    (variable: string): number | null => plan?.limits?.[variable]?.maxValue ?? null,
    [plan]
  )
  const tier: PlanTier = plan?.tier ?? "FREE"

  // Al cambiar de plan (webhook de activación, prueba por invitar) se refresca solo
  useEffect(() => {
    const h = () => { fetchPlan() }
    window.addEventListener("kiri:plan-cambio", h)
    return () => window.removeEventListener("kiri:plan-cambio", h)
  }, [fetchPlan])

  const refreshPlan = useCallback(async () => {
    setLoading(true)
    await fetchPlan()
  }, [fetchPlan])

  const dismissWelcome = useCallback(() => { setWelcomePackage(null); api("/plan/welcome/visto", { method: "POST" }) }, [])

  return (
    <PlanContext.Provider value={{ plan, loading, hasFeature, limite, tier, limitado: plan?.acceso === "limitado", refreshPlan, welcomePackage, bienvenida, dismissWelcome }}>
      {children}
    </PlanContext.Provider>
  )
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function usePlan() {
  const ctx = useContext(PlanContext)
  if (!ctx) throw new Error("usePlan must be used inside PlanProvider")
  return ctx
}
