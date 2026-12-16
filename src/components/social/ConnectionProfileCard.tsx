"use client"

import { useState, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import {
  X, PiggyBank, Coins, Loader2, ChevronRight, 
  Heart, Users, Home, Sparkles, ArrowRightLeft, Check, Gift, Droplet, Eye, Sprout, Handshake,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { VistaArbol, nivelDe, colorSalud } from "@/components/social/NeighborGardens"
import { RegalarCofre } from "@/components/jardin/tienda/RegalarCofre"
import { InsigniaKiri } from "@/components/iconos/InsigniaKiri"
import { BADGES } from "@/hooks/use-streaks"
import { cn } from "@/lib/utils"
import { connectionsApi } from "@/lib/api-client"
import { useAppContext } from "@/lib/app-context"
import { useToast } from "@/hooks/use-toast"
import { UserAvatar } from "@/components/social/UserAvatar"
import type { ConnectionSharedResponse, ConnectionRole, FriendGardenEntry } from "@/lib/types"
import { tr, localeFecha } from "@/lib/i18n"

const ROLE_LABEL: Record<ConnectionRole, string> = { FRIEND: tr("Amigo"), FAMILY: tr("Familia"), PARTNER: tr("Pareja") }

// Colores de la tarjeta según el rol, con exactamente el mismo estilo: azul
// para amigos, ámbar para familia y rosa para la pareja (los mismos colores
// de los chips de rol en Social). Verde Kiri mientras carga.
const TEMA = {
  base: {
    header: "from-kiri-emerald/20", sparkle: "text-kiri-emerald/30",
    avatar: "border-kiri-emerald/30 shadow-kiri-emerald/20", avatarFallback: "bg-kiri-mint text-kiri-emerald",
    text: "text-kiri-emerald", softBg: "bg-kiri-emerald/10", barra: "bg-kiri-emerald",
    activo: "bg-kiri-emerald text-white border-kiri-emerald shadow-sm shadow-kiri-emerald/20", hoverBorde: "hover:border-kiri-emerald/30",
    creciendo: "from-kiri-emerald/5 to-emerald-900/5 border-kiri-emerald/10", anillo: "#10b981",
    icono: Sprout, equipo: tr("Equipo Kiri"),
  },
  amigo: {
    header: "from-blue-500/20", sparkle: "text-blue-500/30",
    avatar: "border-blue-500/30 shadow-blue-500/20", avatarFallback: "bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400",
    text: "text-blue-600 dark:text-blue-400", softBg: "bg-blue-500/10", barra: "bg-blue-500",
    activo: "bg-blue-500 text-white border-blue-500 shadow-sm shadow-blue-500/20", hoverBorde: "hover:border-blue-500/30",
    creciendo: "from-blue-500/5 to-blue-900/5 border-blue-500/10", anillo: "#3b82f6",
    icono: Handshake, equipo: tr("Amigos Kiri"),
  },
  familia: {
    header: "from-amber-500/20", sparkle: "text-amber-500/30",
    avatar: "border-amber-500/30 shadow-amber-500/20", avatarFallback: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
    text: "text-amber-600 dark:text-amber-400", softBg: "bg-amber-500/10", barra: "bg-amber-500",
    activo: "bg-amber-500 text-white border-amber-500 shadow-sm shadow-amber-500/20", hoverBorde: "hover:border-amber-500/30",
    creciendo: "from-amber-500/5 to-amber-900/5 border-amber-500/10", anillo: "#f59e0b",
    icono: Home, equipo: tr("Familia Kiri"),
  },
  pareja: {
    header: "from-pink-500/20", sparkle: "text-pink-500/30",
    avatar: "border-pink-500/30 shadow-pink-500/20", avatarFallback: "bg-pink-100 text-pink-600 dark:bg-pink-500/15 dark:text-pink-400",
    text: "text-pink-600 dark:text-pink-400", softBg: "bg-pink-500/10", barra: "bg-pink-500",
    activo: "bg-pink-500 text-white border-pink-500 shadow-sm shadow-pink-500/20", hoverBorde: "hover:border-pink-500/30",
    creciendo: "from-pink-500/5 to-pink-900/5 border-pink-500/10", anillo: "#ec4899",
    icono: Heart, equipo: tr("Pareja Kiri"),
  },
} as const

/**
 * ConnectionProfileCard — Tarjeta de presentación completa de una conexión
 * Diseño inspirado en la referencia visual con:
 *   - Avatar grande centrado + nombre + fecha de conexión
 *   - Selector de rol (Amigo/Pareja/Familia)
 *   - Bolsillos compartidos con progreso
 *   - Préstamos entre ambos con estado
 *   - Sección "Creciendo juntos" motivacional
 */

interface Props {
  connectionId: string
  /** Id del usuario actual — necesario para saber si la solicitud de cambio
   * de rol pendiente (si hay una) la mandé yo o la mandó la otra persona. */
  myId: string
  open: boolean
  onClose: () => void
  /** Se llama después de pedir/responder un cambio de rol, para que la lista
   * de conexiones que abrió esta tarjeta también se refresque. */
  onChanged?: () => void
  /** Su jardín (de "Jardines vecinos"), para la vista previa de su árbol */
  jardin?: FriendGardenEntry | null
  onRegar?: (connectionId: string) => Promise<number | null>
}

export function ConnectionProfileCard({ connectionId, myId, open, onClose, onChanged, jardin, onRegar }: Props) {
  const { formatAmount } = useAppContext()
  const router = useRouter()
  const [regando, setRegando] = useState(false)
  const { toast } = useToast()
  const [loading, setLoading] = useState(true)
  const [updatingRole, setUpdatingRole] = useState(false)
  const [data, setData] = useState<ConnectionSharedResponse | null>(null)
  // El cambio de rol nunca es instantáneo: elegir una opción abre esta modal
  // de confirmación primero — es la que realmente manda la solicitud.
  const [roleConfirmTarget, setRoleConfirmTarget] = useState<ConnectionRole | null>(null)
  /* Regalarle un cofre del jardín (se paga con monedas) */
  const [regalarAbierto, setRegalarAbierto] = useState(false)

  const load = () => {
    setLoading(true)
    connectionsApi.getShared(connectionId).then(({ data: res }) => {
      if (res) setData(res)
    }).catch(() => {}).finally(() => setLoading(false))
  }

  useEffect(() => {
    if (!open || !connectionId) return
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, connectionId])

  const confirmRoleRequest = async () => {
    if (!roleConfirmTarget) return
    setUpdatingRole(true)
    const { error } = await connectionsApi.requestRole(connectionId, roleConfirmTarget)
    setUpdatingRole(false)
    if (error) {
      toast({ title: error, variant: "destructive" })
    } else {
      toast({ title: tr("Solicitud enviada — {0} debe aprobarla", [data?.peer.nombre]) })
      setRoleConfirmTarget(null)
      load()
      onChanged?.()
    }
  }

  const handleRoleRespond = async (accept: boolean) => {
    setUpdatingRole(true)
    const { error } = await connectionsApi.respondRole(connectionId, accept)
    setUpdatingRole(false)
    if (error) {
      toast({ title: error, variant: "destructive" })
    } else {
      toast({ title: accept ? tr("Cambio de rol aceptado ✓") : tr("Cambio de rol rechazado") })
      load()
      onChanged?.()
    }
  }

  function formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleDateString(localeFecha(), { month: "long", year: "numeric" })
  }

  if (!open) return null

  // Cálculo de "nivel de conexión" basado en ahorros reales y actividad
  const connectionLevel = data ? (() => {
    const totalSaved = data.pockets.reduce((a, p) => a + p.balance, 0)
    const totalMeta = data.pockets.reduce((a, p) => a + p.meta, 0)
    const paidLoans = data.loans.filter(l => l.status === 'PAID').length

    if (totalMeta === 0 && data.pockets.length === 0 && data.loans.length === 0) return 0

    let score = 0
    // Progreso en metas de ahorro (hasta 50%)
    if (totalMeta > 0) score += Math.round((totalSaved / totalMeta) * 50)
    else if (data.pockets.length > 0) score += 20
    // Préstamos pagados (hasta 30%)
    if (data.loans.length > 0) score += Math.round((paidLoans / data.loans.length) * 30)
    // Tener actividad compartida (20% base)
    if (data.pockets.length > 0 || data.loans.length > 0) score += 20

    return Math.min(100, score)
  })() : 0

  // La misma tarjeta, con el color de su rol
  const rol = data?.connection.role
  const t = rol === "PARTNER" ? TEMA.pareja : rol === "FAMILY" ? TEMA.familia : rol === "FRIEND" ? TEMA.amigo : TEMA.base

  return (
    <>
    <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="w-full max-w-md lg:max-w-xl max-h-[90vh] overflow-y-auto bg-card rounded-3xl shadow-2xl">
        {/* Header con fondo */}
        <div className={cn("relative bg-gradient-to-b to-transparent pb-16 pt-4 px-4 rounded-t-3xl", t.header)}>
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute top-8 left-1/2 -translate-x-1/2">
              <Sparkles className={cn("h-5 w-5", t.sparkle)} />
            </div>
          </div>
          <div className="flex items-center justify-between relative z-10">
            <div />
            <button onClick={onClose} className="h-8 w-8 rounded-full bg-muted/50 flex items-center justify-center text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-10 w-10 animate-spin text-kiri-emerald" />
        </div>
      ) : data ? (
        <div className="px-4 -mt-12 pb-6 space-y-4 max-w-lg mx-auto">
          {/* Avatar + Nombre */}
          <div className="flex flex-col items-center gap-3">
            <UserAvatar
              nombre={data.peer.nombre}
              avatarUrl={data.peer.avatarUrl}
              className={cn("h-24 w-24 border-4 shadow-lg", t.avatar)}
              fallbackClassName={cn("font-black text-3xl", t.avatarFallback)}
            />
            <div className="text-center">
              <h2 className="text-xl font-black flex items-center gap-1.5 justify-center">
                {data.peer.nombre}
                <t.icono className={cn("h-4 w-4", t.text)} />
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">{tr("Conectados desde {0}", [formatDate(data.connection.createdAt)])}</p>
            </div>
            {/* Las insignias que eligió mostrar (máximo 3) */}
            {(data.insignias?.length ?? 0) > 0 && (
              <div className="flex items-start justify-center gap-3">
                {data.insignias!.slice(0, 3).map((id, i) => (
                  <motion.div key={id} className="flex w-20 flex-col items-center gap-0.5"
                    initial={{ opacity: 0, scale: 0.5, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.1, type: "spring", stiffness: 300, damping: 16 }}>
                    <InsigniaKiri id={id} animada className="h-14 w-14" />
                    <span className="text-[10px] font-bold text-center leading-tight line-clamp-2">{BADGES.find(b => b.id === id)?.nombre}</span>
                  </motion.div>
                ))}
              </div>
            )}
            <button type="button" onClick={() => setRegalarAbierto(true)}
              className="flex items-center gap-1.5 rounded-full bg-rose-500 px-4 py-2 text-xs font-extrabold text-white shadow-md shadow-rose-500/25 transition-transform hover:scale-105 active:scale-95">
              <Gift className="h-4 w-4" />{tr("Regalarle un cofre")}
            </button>
            <RegalarCofre encima abierto={regalarAbierto} onAbierto={setRegalarAbierto} amigo={{ id: data.peer.id, nombre: data.peer.nombre }} />
          </div>

          {/* Rol en tu vida — cambiar de opción NUNCA aplica al instante: abre
              la modal de confirmación, que es la que manda la solicitud. La
              otra persona tiene que aprobarla antes de que el rol cambie de
              verdad (mismo patrón que la tasa de interés de un préstamo). */}
          <Card className="border-none bg-card rounded-2xl shadow-sm">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className={cn("h-9 w-9 rounded-xl flex items-center justify-center", t.softBg)}>
                  <Users className={cn("h-4 w-4", t.text)} />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-bold">{tr("Rol en tu vida")}</p>
                  <p className="text-[9px] text-muted-foreground">{tr("Define cómo es tu relación")}</p>
                </div>
              </div>

              {data.connection.pendingRole && data.connection.roleChangeRequestedBy === myId && (
                <div className="flex items-center gap-2 bg-muted/40 rounded-xl px-3 py-2">
                  <ArrowRightLeft className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <p className="text-[11px] text-muted-foreground">{tr("Esperando que {0} apruebe el cambio a", [data.peer.nombre])}{" "}<strong>{ROLE_LABEL[data.connection.pendingRole]}</strong>
                  </p>
                </div>
              )}
              {data.connection.pendingRole && data.connection.roleChangeRequestedBy && data.connection.roleChangeRequestedBy !== myId && (
                <div className="flex items-center justify-between gap-2 bg-cyclon-lavender/5 border border-cyclon-lavender/20 rounded-xl px-3 py-2">
                  <p className="text-[11px] text-cyclon-lavender font-medium">{tr("{0} propone cambiar a", [data.peer.nombre])}{" "}<strong>{ROLE_LABEL[data.connection.pendingRole]}</strong>
                  </p>
                  <div className="flex gap-1.5 shrink-0">
                    <Button size="icon" disabled={updatingRole} onClick={() => handleRoleRespond(true)} className="h-7 w-7 rounded-lg bg-kiri-emerald text-white">
                      {updatingRole ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                    </Button>
                    <Button size="icon" variant="ghost" disabled={updatingRole} onClick={() => handleRoleRespond(false)} className="h-7 w-7 rounded-lg text-destructive hover:bg-destructive/10">
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                {([
                  { value: 'FRIEND', label: tr("Amigo"), icon: <Users className="h-3.5 w-3.5" /> },
                  { value: 'PARTNER', label: tr("Pareja"), icon: <Heart className="h-3.5 w-3.5" /> },
                  { value: 'FAMILY', label: tr("Familia"), icon: <Home className="h-3.5 w-3.5" /> },
                ] as const).map(r => {
                  const isActive = data.connection.role === r.value
                  return (
                    <button
                      key={r.value}
                      onClick={() => { if (r.value !== data.connection.role) setRoleConfirmTarget(r.value) }}
                      disabled={updatingRole || !!data.connection.pendingRole}
                      className={cn(
                        "flex items-center justify-center gap-1.5 h-10 rounded-xl text-xs font-bold border-2 transition-all disabled:opacity-50",
                        isActive
                          ? t.activo
                          : cn("border-muted text-muted-foreground", t.hoverBorde)
                      )}
                    >
                      {r.icon} {r.label}
                    </button>
                  )
                })}
              </div>

              <p className="text-[8px] text-muted-foreground">{tr("Cambiar el rol le manda una solicitud a {0} — solo se aplica si la acepta.", [data.peer.nombre])}</p>
            </CardContent>
          </Card>

          {/* Lo que comparten: solo cuántos hay; el detalle vive en su pestaña */}
          {(() => {
            const prestamosActivos = data.loans.filter(l => l.status !== "PAID" && l.status !== "REJECTED").length
            const ir = (href: string) => { onClose(); router.push(href) }
            const items = [
              { icon: PiggyBank, label: tr("Ahorros"), n: data.pockets.length, href: "/social?tab=pockets", color: t.text },
              { icon: Coins, label: tr("Préstamos"), n: prestamosActivos, href: `/social?tab=loans&persona=${data.peer.id}`, color: "text-amber-500" },
            ]
            return (
              <div className="grid grid-cols-2 gap-2">
                {items.map(it => (
                  <button key={it.label} type="button" onClick={() => ir(it.href)}
                    className="flex items-center gap-2 rounded-2xl bg-muted/40 hover:bg-muted/60 px-3 py-3 text-left transition-colors">
                    <it.icon className={cn("h-4 w-4 shrink-0", it.color)} />
                    <span className={cn("text-base font-black tabular-nums leading-none", it.color)}>{it.n}</span>
                    <span className="flex-1 min-w-0 text-xs font-bold">{it.label}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  </button>
                ))}
              </div>
            )
          })()}

          {/* Su árbol (vista previa, solo para mirar) */}
          {jardin && (
            <Card className="border-none bg-card rounded-2xl shadow-sm overflow-hidden">
              <CardContent className="p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold">{tr("El árbol de {0}", [data.peer.nombre.split(" ")[0]])}</p>
                  <span className="text-[10px] text-muted-foreground flex items-center gap-1"><Eye className="h-3 w-3" />{tr("Solo para mirar")}</span>
                </div>
                <VistaArbol f={jardin} grande />
                <div className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold truncate">{tr("Nivel {0} · {1}", [Math.max(1, jardin.nivel ?? 1), nivelDe(jardin.nivel).nombre])}</p>
                    <div className="mt-1 h-1.5 rounded-full bg-muted overflow-hidden">
                      <div className={cn("h-full rounded-full", colorSalud(jardin.health))} style={{ width: `${Math.max(4, jardin.health)}%` }} />
                    </div>
                    <p className="text-[9px] text-muted-foreground mt-0.5">{tr("Salud {0}%", [jardin.health])}</p>
                  </div>
                  {onRegar && (
                    <Button size="sm" disabled={jardin.wateredByMeToday || regando}
                      onClick={async () => {
                        setRegando(true)
                        const xp = await onRegar(jardin.connectionId)
                        setRegando(false)
                        if (xp != null) toast({ title: tr("Le diste +{0} XP al árbol de {1}", [xp, data.peer.nombre]) })
                      }}
                      className="gap-1 rounded-lg font-bold bg-emerald-500 hover:bg-emerald-600 text-white disabled:bg-transparent disabled:text-muted-foreground disabled:border disabled:border-border h-8 text-[11px] shrink-0">
                      <Droplet className="h-3 w-3" /> {jardin.wateredByMeToday ? tr("Regado hoy") : regando ? "..." : tr("Regar")}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Creciendo juntos — con datos reales y recomendaciones */}
          <Card className={cn("bg-gradient-to-r rounded-2xl shadow-sm border", t.creciendo)}>
            <CardContent className="p-5">
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <h4 className="text-sm font-bold flex items-center gap-1">{tr("Creciendo juntos")}</h4>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    {(() => {
                      const totalSaved = data.pockets.reduce((a, p) => a + p.balance, 0)
                      const totalMeta = data.pockets.reduce((a, p) => a + p.meta, 0)
                      const activeLoans = data.loans.filter(l => l.status === 'ACTIVE').length
                      
                      if (totalSaved === 0 && data.pockets.length === 0 && data.loans.length === 0) {
                        return tr("¡Empiecen creando un ahorro compartido! Juntos pueden lograr más.")
                      }
                      if (activeLoans > 0 && totalSaved === 0) {
                        return tr("Tienen préstamos activos pero sin ahorros juntos. Consideren crear una meta compartida.")
                      }
                      if (totalMeta > 0 && totalSaved / totalMeta < 0.3) {
                        return tr("Van por buen camino. Intenten aportar regularmente para alcanzar sus metas más rápido.")
                      }
                      if (totalMeta > 0 && totalSaved / totalMeta >= 0.7) {
                        return tr("¡Excelente progreso! Están muy cerca de cumplir sus metas juntos.")
                      }
                      return tr("Sigan trabajando en equipo para alcanzar todas sus metas.")
                    })()}
                  </p>
                  {data.pockets.length > 0 && (
                    <p className={cn("text-[9px] font-bold mt-2", t.text)}>{tr("Total ahorrado juntos:")}{" "}{formatAmount(data.pockets.reduce((a, p) => a + p.balance, 0))}
                    </p>
                  )}
                </div>
                <div className="shrink-0 text-center">
                  <div className="relative h-16 w-16">
                    <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                      <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" className="text-muted/20" strokeWidth="8" />
                      <circle cx="50" cy="50" r="42" fill="none" stroke={t.anillo} strokeWidth="8" strokeLinecap="round"
                        strokeDasharray={`${connectionLevel * 2.64} 264`} />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className={cn("text-sm font-black", t.text)}>{connectionLevel}%</span>
                    </div>
                  </div>
                  <p className="text-[8px] text-muted-foreground mt-1">{tr("Nivel de conexión")}</p>
                  <p className={cn("text-[8px] font-bold", t.text)}>{t.equipo}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="flex items-center justify-center py-20">
          <p className="text-sm text-muted-foreground">{tr("No se pudieron cargar los datos")}</p>
        </div>
      )}
      </div>
    </div>

      {/* ── Confirmar solicitud de cambio de rol ──
          Esta modal solo explica que se va a mandar una solicitud — el rol
          real no cambia hasta que {data?.peer.nombre} la aprueba. */}
      <Dialog open={!!roleConfirmTarget} onOpenChange={(v) => { if (!v) setRoleConfirmTarget(null) }}>
        {/* La tarjeta de perfil es su propio overlay a z-[80] — el Dialog
            comparte el mismo componente en toda la app con z-50 por defecto,
            así que sin este override quedaba abierto pero invisible y sin
            poder hacerle clic, detrás del backdrop de la tarjeta. */}
        <DialogContent className="max-w-sm z-[90]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowRightLeft className="h-5 w-5 text-cyclon-lavender" />{" "}{tr("Solicitar cambio de rol")}</DialogTitle>
          </DialogHeader>
          {roleConfirmTarget && data && (
            <div className="py-1 space-y-3">
              <p className="text-sm text-muted-foreground">{tr("Vas a proponerle a")}{" "}<strong className="text-foreground">{data.peer.nombre}</strong>{" "}{tr("cambiar esta conexión de")}{" "}<strong className="text-foreground">{ROLE_LABEL[data.connection.role]}</strong> a{" "}
                <strong className="text-foreground">{ROLE_LABEL[roleConfirmTarget]}</strong>.
              </p>
              <p className="text-xs text-muted-foreground bg-muted/50 rounded-xl p-3">{tr("Le enviaremos una solicitud — el rol de la conexión solo cambiará si {0} la acepta.", [data.peer.nombre])}</p>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setRoleConfirmTarget(null)} className="rounded-xl">{tr("Cancelar")}</Button>
            <Button
              disabled={updatingRole}
              onClick={confirmRoleRequest}
              className="rounded-xl bg-cyclon-lavender text-white font-bold px-6"
            >
              {updatingRole ? <Loader2 className="h-4 w-4 animate-spin" /> : tr("Enviar solicitud")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
