import { BottomNav } from "@/components/navigation/bottom-nav"
import { Sidebar } from "@/components/navigation/sidebar"
import { TopBar } from "@/components/navigation/top-bar"
import { CoachFab } from "@/components/navigation/coach-fab"
import { InactivityGuard } from "@/components/auth/InactivityGuard"
import { SmartAlertsProvider } from "@/components/providers/smart-alerts-provider"
import { NotificationInitializer } from "@/components/notifications/NotificationInitializer"
import { DataSyncInitializer } from "@/components/providers/DataSyncInitializer"
import { OfflineSyncProvider } from "@/components/providers/OfflineSyncProvider"
import { PlanWelcomeModal } from "@/components/providers/PlanWelcomeModal"
import { ForcePasswordChange } from "@/components/auth/ForcePasswordChange"
import { ConsentGate } from "@/components/legal/ConsentGate"
import { LimitePlanDialog } from "@/components/plan/LimitePlanDialog"
import { AccesoPlan } from "@/components/plan/AccesoPlan"
import { LogroCompartible } from "@/components/referidos/CompartirLogro"
import { CofreRegaloBienvenida } from "@/components/jardin/CofreRegaloBienvenida"
import { RachaDiaria } from "@/components/providers/RachaDiaria"
import { EscuchaMovimientos } from "@/components/movimientos/EscuchaMovimientos"
import { AvisoMonedas } from "@/components/providers/AvisoMonedas"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-background lg:flex">
      {/* Sidebar — solo desktop */}
      <Sidebar />

      {/* TopBar — solo móvil */}
      <TopBar />

      <div className="flex-1 min-w-0">
        <main className="min-h-screen">
          <div className="max-w-4xl mx-auto px-5 pt-[calc(5rem+env(safe-area-inset-top,0px))] pb-28 lg:pt-8 lg:px-8 lg:pb-8">
            {children}
          </div>
        </main>
      </div>

      {/* BottomNav — solo móvil */}
      <div className="lg:hidden">
        <BottomNav />
      </div>

      <CoachFab />
      <InactivityGuard />
      <SmartAlertsProvider />
      <NotificationInitializer />
      <DataSyncInitializer />
      <OfflineSyncProvider />
      <PlanWelcomeModal />
      <ForcePasswordChange />
      <ConsentGate />
      <LimitePlanDialog />
      <AccesoPlan />
      <LogroCompartible />
      <CofreRegaloBienvenida />
      <RachaDiaria />
      <AvisoMonedas />
      <EscuchaMovimientos />
    </div>
  )
}
