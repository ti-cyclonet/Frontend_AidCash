"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useSearchParams } from "next/navigation"
import { Users, PiggyBank, Coins, HandCoins } from "lucide-react"
import { cn } from "@/lib/utils"
import { useAuth } from "@/lib/auth-context"
import { useSocket } from "@/lib/socket-context"
import { connectionsApi } from "@/lib/api-client"
import { ConnectionsTab } from "@/components/social/connections-tab"
import { SharedPocketsTab } from "@/components/social/shared-pockets-tab"
import { LoansTab } from "@/components/social/loans-tab"
import { SharedObligationsTab } from "@/components/social/SharedObligationsTab"
import type { Connection } from "@/lib/types"
import { TutorialSlider, useTutorialFirstTime } from "@/components/tutorial/TutorialSlider"
import { tr } from "@/lib/i18n"
import { motion } from "framer-motion"
import { TuBosque } from "@/components/social/TuBosque"
import { RachaGlobal } from "@/components/social/RachaGlobal"

// ─── Tabs ─────────────────────────────────────────────────────────────────────

const BASE_TABS = [
  { id: "connections",    label: tr("Conexiones"),  icon: Users },
  { id: "pockets",        label: tr("Ahorros"),     icon: PiggyBank },
  { id: "loans",          label: tr("Préstamos"),   icon: Coins },
] as const

// "Deudas" solo existe si el usuario tiene al menos una conexión de tipo
// pareja o familia — para amigos no aplica (ver SocialDebtsTab / POST /debts).
const DEBTS_TAB = { id: "debts", label: tr("Obligaciones"), icon: HandCoins } as const

type TabId = typeof BASE_TABS[number]["id"] | typeof DEBTS_TAB["id"]

// ─── Página ───────────────────────────────────────────────────────────────────

export default function SocialPage() {
  return (
    // Social viene en todos los planes (los límites se avisan en cada acción)
    <SocialContent />
  )
}

function SocialContent() {
  const { showTutorial, dismissTutorial } = useTutorialFirstTime("social")
  const { user: authUser } = useAuth()
  // Solo notificaciones de Social (antes contaba también avisos de pagos y
  // misiones, y entrar aquí no marcaba nada como leído: el "1" no se iba).
  const { socialUnreadCount: unreadCount, markSocialRead } = useSocket()
  const searchParams = useSearchParams()

  const [acceptedConnections, setAcceptedConnections] = useState<Connection[]>([])
  const [pendientes, setPendientes] = useState(0)
  const [showInviteModal, setShowInviteModal] = useState(false)

  // "Deudas" solo aparece si hay al menos una conexión pareja/familia aceptada
  const hasPartnerOrFamily = acceptedConnections.some(c => c.role === "PARTNER" || c.role === "FAMILY")
  const TABS = useMemo(
    () => hasPartnerOrFamily ? [...BASE_TABS, DEBTS_TAB] : BASE_TABS,
    [hasPartnerOrFamily]
  )

  // "Deudas" se acepta en el enlace aunque las conexiones aún no hayan cargado
  // (si al cargar no hay pareja/familia, el efecto de abajo vuelve a Conexiones).
  const tabParam = searchParams.get("tab")
  const initialTab = ([...BASE_TABS, DEBTS_TAB].find(t => t.id === tabParam)?.id ?? "connections") as TabId
  const [activeTab, setActiveTab] = useState<TabId>(initialTab)
  // Elemento a enfocar (préstamo, ahorro o deuda) al llegar desde otro módulo
  const focoId = searchParams.get("id")
  // Persona a abrir (Obligaciones → "Le debo a…" lleva a sus préstamos)
  const focoPersona = searchParams.get("persona")
  const [conexionesCargadas, setConexionesCargadas] = useState(false)
  // Ya dentro de Social, un enlace nuevo (p. ej. una notificación) cambia de pestaña
  useEffect(() => {
    const t = [...BASE_TABS, DEBTS_TAB].find(x => x.id === tabParam)?.id
    if (t) setActiveTab(t)
  }, [tabParam, focoId, focoPersona])

  // Al ver Conexiones se dan por vistas las notificaciones de Social
  useEffect(() => {
    if (activeTab !== "connections" || unreadCount === 0) return
    const t = window.setTimeout(markSocialRead, 1200)
    return () => window.clearTimeout(t)
  }, [activeTab, unreadCount, markSocialRead])

  // Cargar conexiones aceptadas para pasarlas a sub-tabs
  const loadAccepted = useCallback(async () => {
    const { data } = await connectionsApi.list()
    if (data) {
      setAcceptedConnections(data.accepted as unknown as Connection[])
      setPendientes(data.pendingReceived?.length ?? 0)
    }
    setConexionesCargadas(true)
  }, [])

  useEffect(() => { loadAccepted() }, [loadAccepted])

  // Cuando el usuario cambia de tab, refrescar conexiones aceptadas
  useEffect(() => {
    if (activeTab !== "connections") loadAccepted()
  }, [activeTab, loadAccepted])

  // Si la pestaña activa deja de existir (ej. se elimina la única conexión
  // pareja/familia mientras se está viendo "Deudas"), volver a Conexiones.
  useEffect(() => {
    if (conexionesCargadas && !TABS.some(t => t.id === activeTab)) setActiveTab("connections")
  }, [TABS, activeTab, conexionesCargadas])

  const myId = authUser?.id ?? ""

  return (
    <>
      {showTutorial && <TutorialSlider module="social" onClose={dismissTutorial} />}
    <div className="space-y-6 pb-8">

      {/* ── Header ── */}
      <header>
        <h1 className="text-3xl font-black text-cyclon-lavender">{tr("Social")}</h1>
        <p className="text-muted-foreground text-sm font-medium">{tr("Finanzas compartidas con las personas que importan.")}</p>
      </header>

      {/* ── Tu bosque: tus conexiones alrededor de tu árbol ── */}
      {/* El modal vive en Conexiones: desde otra pestaña antes no abría nada */}
      <TuBosque conexiones={acceptedConnections} myId={authUser?.id ?? ""} pendientes={pendientes}
        onInvitar={() => { setActiveTab("connections"); setShowInviteModal(true) }} />

      {/* ── Tabs ── */}
      <div className={cn("grid gap-1.5 bg-muted/50 p-1.5 rounded-2xl", TABS.length === 4 ? "grid-cols-4" : "grid-cols-3")}>
        {TABS.map(tab => {
          const isActive = activeTab === tab.id
          const showBadge = tab.id === "connections" && unreadCount > 0

          return (
            <motion.button
              key={tab.id}
              whileTap={{ scale: 0.95 }}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "relative z-10 flex items-center justify-center rounded-xl font-semibold transition-colors",
                TABS.length === 4
                  // 4 pestañas (aparece "Deudas") no caben en una fila horizontal
                  // en pantallas chicas — ícono arriba, texto abajo, como un tab
                  // bar de fondo, en vez de truncar "Conexiones"/"Préstamos" a
                  // una o dos letras.
                  ? "flex-col gap-0.5 h-14 px-1 text-[10px]"
                  // Con 3 también se truncaba en el celular ("Conex…", "Présta…"):
                  // apiladas hasta sm, en fila desde ahí
                  : "flex-col gap-0.5 h-14 px-1 text-[11px] sm:flex-row sm:gap-1.5 sm:h-10 sm:px-3 sm:text-sm",
                isActive
                  ? "text-cyclon-lavender"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {isActive && <motion.span layoutId="social-tab" className="absolute inset-0 -z-10 rounded-xl bg-card shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
              <tab.icon className="h-4 w-4 shrink-0" strokeWidth={isActive ? 2.5 : 2} />
              <span className="truncate max-w-full">{tab.label}</span>
              {showBadge && (
                <span className="absolute -top-1 -right-1 h-4 w-4 bg-cyclon-pink rounded-full flex items-center justify-center text-[8px] font-black text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </motion.button>
          )
        })}
      </div>

      {/* ── Contenido del tab ── */}
      <motion.div key={activeTab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        {activeTab === "connections" && (
          <div className="space-y-6">
          {/* Racha global: toda la comunidad Kiri (la de amigos sigue más abajo) */}
          <RachaGlobal />
          <ConnectionsTab myId={myId} showInviteModal={showInviteModal} onCloseInviteModal={() => setShowInviteModal(false)} />
          </div>
        )}
        {activeTab === "pockets" && (
          <SharedPocketsTab myId={myId} acceptedConnections={acceptedConnections} focoId={activeTab === tabParam ? focoId : null} />
        )}
        {activeTab === "loans" && (
          <LoansTab myId={myId} acceptedConnections={acceptedConnections} focoId={activeTab === tabParam ? focoId : null} focoPersona={activeTab === tabParam ? focoPersona : null} />
        )}
        {activeTab === "debts" && (
          <SharedObligationsTab myId={myId} acceptedConnections={acceptedConnections} focoId={activeTab === tabParam ? focoId : null} />
        )}
      </motion.div>
    </div>
    </>
  )
}
