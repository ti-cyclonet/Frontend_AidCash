"use client"

/**
 * El contenido del panel de la campana (celular y computador lo comparten).
 *  - Filtros: Todas / Plata / Social / Jardín, con cuántas hay de cada una
 *  - Agrupadas por Hoy, Ayer, Esta semana y Antes
 *  - Cada aviso con su ícono de color, hace cuánto y una acción directa
 *    ("Pagar", "Responder", "Ver árbol"…); tocarlo lleva a donde corresponde
 *  - Las nuevas se resaltan mientras el panel está abierto y quedan leídas al
 *    cerrarlo (antes se marcaban leídas al abrir y nunca se veía cuáles eran)
 */
import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Bell, CheckCheck, ChevronRight, Sprout, Trash2, X } from "lucide-react"
import { formatDistanceToNow } from "date-fns"
import { es, enUS } from "date-fns/locale"
import { cn } from "@/lib/utils"
import { useSocket, SOCKET_EVENTS, type KiriNotification } from "@/lib/socket-context"
import { notifIcon, notifTitle, notifRoute } from "@/lib/notification-display"
import { useAppContext } from "@/lib/app-context"
import { tr } from "@/lib/i18n"

type Filtro = "todas" | "plata" | "social" | "jardin"

function categoria(n: KiriNotification): Exclude<Filtro, "todas"> {
  const e = n.event
  // Los avisos de Kiri se clasifican por a dónde llevan (cofres y misiones → jardín)
  if (e === SOCKET_EVENTS.AVISO) {
    const r = typeof n.data.route === "string" ? n.data.route : ""
    if (/^\/(jardin|misiones|racha)/.test(r)) return "jardin"
    if (r.startsWith("/social")) return "social"
    return "plata"
  }
  if (e.startsWith("alert:")) return "plata"
  if (e === SOCKET_EVENTS.GARDEN_WATERED || e === SOCKET_EVENTS.MISSION_REMINDER) return "jardin"
  return "social"
}

const TONO: Record<Exclude<Filtro, "todas">, string> = {
  plata: "bg-amber-500/15",
  social: "bg-violet-500/15",
  jardin: "bg-emerald-500/15",
}

function accion(n: KiriNotification): string {
  if (String(n.data.tipo ?? "").startsWith("movimiento-")) return n.read ? tr("Ver") : tr("Registrar")
  switch (n.event) {
    case SOCKET_EVENTS.ALERT_PAYMENT_PROXIMITY: return tr("Pagar")
    case SOCKET_EVENTS.ALERT_INCOME_REMINDER: return tr("Registrar")
    case SOCKET_EVENTS.NEW_INVITE:
    case SOCKET_EVENTS.LOAN_REQUESTED:
    case SOCKET_EVENTS.LOAN_PAYMENT:
    case SOCKET_EVENTS.ROLE_CHANGE_REQUESTED: return tr("Responder")
    case SOCKET_EVENTS.GARDEN_WATERED: return tr("Ver árbol")
    case SOCKET_EVENTS.MISSION_REMINDER: return tr("Ver misiones")
    default: return tr("Ver")
  }
}

function grupoDe(fecha: Date, ahora: Date): string {
  const dia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const dias = Math.round((dia(ahora) - dia(fecha)) / 86_400_000)
  if (dias <= 0) return tr("Hoy")
  if (dias === 1) return tr("Ayer")
  if (dias < 7) return tr("Esta semana")
  return tr("Antes")
}

export function PanelNotificaciones({ onClose, compacto }: { onClose: () => void; compacto?: boolean }) {
  const router = useRouter()
  const reducir = useReducedMotion()
  const { idioma } = useAppContext()
  const { notifications, unreadCount, markAllRead, clearNotifications, connected } = useSocket()
  const [filtro, setFiltro] = useState<Filtro>("todas")
  const [confirmarBorrar, setConfirmarBorrar] = useState(false)

  // Quedan leídas al cerrar el panel, no al abrirlo
  const marcar = useRef(markAllRead)
  marcar.current = markAllRead
  const habiaNuevas = useRef(unreadCount > 0)
  if (unreadCount > 0) habiaNuevas.current = true
  useEffect(() => () => { if (habiaNuevas.current) marcar.current() }, [])

  const cuenta = useMemo(() => {
    const c: Record<Filtro, number> = { todas: notifications.length, plata: 0, social: 0, jardin: 0 }
    for (const n of notifications) c[categoria(n)]++
    return c
  }, [notifications])

  const grupos = useMemo(() => {
    const ahora = new Date()
    const lista = filtro === "todas" ? notifications : notifications.filter(n => categoria(n) === filtro)
    const out: { titulo: string; items: KiriNotification[] }[] = []
    for (const n of lista) {
      const g = grupoDe(new Date(n.createdAt), ahora)
      const ultimo = out[out.length - 1]
      if (ultimo && ultimo.titulo === g) ultimo.items.push(n)
      else out.push({ titulo: g, items: [n] })
    }
    return out
  }, [notifications, filtro])

  const ir = (n: KiriNotification) => { onClose(); router.push(notifRoute(n)) }
  const locale = idioma === "en" ? enUS : es

  const FILTROS: { v: Filtro; t: string }[] = [
    { v: "todas", t: tr("Todas") },
    { v: "plata", t: tr("Plata") },
    { v: "social", t: tr("Social") },
    { v: "jardin", t: tr("Jardín") },
  ]

  return (
    <div className="flex flex-col">
      {/* Encabezado */}
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <motion.span animate={reducir || unreadCount === 0 ? undefined : { rotate: [0, -14, 12, -8, 0] }}
            transition={{ duration: 0.9, repeat: Infinity, repeatDelay: 3 }}
            className="h-8 w-8 rounded-xl bg-cyclon-lavender/15 text-cyclon-lavender flex items-center justify-center shrink-0">
            <Bell className="h-4 w-4" />
          </motion.span>
          <div className="min-w-0">
            <p className="font-black text-sm leading-tight flex items-center gap-1.5">
              {tr("Notificaciones")}
              <span title={connected ? tr("Conectado") : tr("Sin conexión")} className={cn("h-1.5 w-1.5 rounded-full", connected ? "bg-kiri-emerald" : "bg-muted-foreground")} />
            </p>
            <p className="text-[11px] text-muted-foreground">
              {unreadCount > 0 ? (unreadCount === 1 ? tr("1 nueva") : tr("{0} nuevas", [unreadCount])) : tr("Estás al día")}
            </p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label={tr("Cerrar")}
          className="h-8 w-8 rounded-xl flex items-center justify-center text-muted-foreground hover:bg-muted/60"><X className="h-4 w-4" /></button>
      </div>

      {/* Filtros */}
      {notifications.length > 0 && (
        <div className="flex gap-1.5 px-4 pb-2 overflow-x-auto scrollbar-none">
          {FILTROS.map(f => {
            const activo = filtro === f.v
            return (
              <button key={f.v} type="button" onClick={() => setFiltro(f.v)} disabled={f.v !== "todas" && cuenta[f.v] === 0}
                className={cn("relative shrink-0 rounded-full px-3 h-7 text-[11.5px] font-bold transition-colors disabled:opacity-40",
                  activo ? "text-white" : "text-muted-foreground bg-muted/50 hover:text-foreground")}>
                {activo && <motion.span layoutId={compacto ? "notif-filtro-pc" : "notif-filtro"} className="absolute inset-0 -z-0 rounded-full bg-kiri-emerald" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                <span className="relative">{f.t}{cuenta[f.v] > 0 && <span className="ml-1 opacity-75">{cuenta[f.v]}</span>}</span>
              </button>
            )
          })}
        </div>
      )}

      {/* Lista */}
      <div className={cn("overflow-y-auto overscroll-contain", compacto ? "max-h-[360px]" : "max-h-[58vh]")}>
        {notifications.length === 0 ? (
          <div className="py-10 px-6 flex flex-col items-center text-center gap-2">
            <div className="relative h-16 w-16">
              <motion.span animate={reducir ? undefined : { rotate: [0, -10, 10, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                className="absolute inset-0 rounded-3xl bg-muted/60 flex items-center justify-center text-muted-foreground">
                <Bell className="h-7 w-7" />
              </motion.span>
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3, type: "spring" }}
                className="absolute -top-1 -right-1 h-7 w-7 rounded-full bg-kiri-emerald text-white flex items-center justify-center ring-4 ring-card">
                <Sprout className="h-3.5 w-3.5" />
              </motion.span>
            </div>
            <p className="text-sm font-black mt-1">{tr("Todo tranquilo por aquí")}</p>
            <p className="text-[12px] text-muted-foreground leading-snug">{tr("Aquí te avisamos cuando se acerque un pago, cuando alguien te escriba en Social o riegue tu árbol.")}</p>
          </div>
        ) : (
          <div className="pb-2">
            <AnimatePresence initial={false} mode="popLayout">
              {grupos.map(g => (
                <motion.section key={`${filtro}-${g.titulo}`} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <p className="px-4 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{g.titulo}</p>
                  <ul className="px-2 space-y-1">
                    {g.items.map((n, i) => {
                      const cat = categoria(n)
                      return (
                        <motion.li key={n.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }}>
                          <button type="button" onClick={() => ir(n)}
                            className={cn("relative w-full flex items-start gap-3 rounded-2xl px-2.5 py-2.5 text-left transition-colors active:scale-[0.99]",
                              n.read ? "hover:bg-muted/50" : "bg-cyclon-lavender/10 hover:bg-cyclon-lavender/15")}>
                            {!n.read && <span className="absolute left-0 top-3 bottom-3 w-1 rounded-r-full bg-cyclon-lavender" />}
                            <span className={cn("h-9 w-9 rounded-xl flex items-center justify-center shrink-0", TONO[cat])}>
                              {notifIcon(n.event, n.data as Record<string, unknown> | undefined)}
                            </span>
                            <span className="flex-1 min-w-0">
                              <span className={cn("block text-[12.5px] leading-snug", n.read ? "text-foreground/85" : "font-bold")}>{notifTitle(n)}</span>
                              {typeof n.data.detalle === "string" && n.data.detalle && (
                                <span className="block text-[11px] leading-snug text-muted-foreground line-clamp-2 mt-0.5">{n.data.detalle}</span>
                              )}
                              <span className="mt-1 flex items-center gap-2">
                                <span className="text-[10.5px] text-muted-foreground">{formatDistanceToNow(new Date(n.createdAt), { addSuffix: true, locale })}</span>
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-muted/70 px-2 py-0.5 text-[10.5px] font-bold text-foreground/80">
                                  {accion(n)}<ChevronRight className="h-3 w-3" />
                                </span>
                              </span>
                            </span>
                          </button>
                        </motion.li>
                      )
                    })}
                  </ul>
                </motion.section>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Pie: marcar leídas y borrar (con confirmación) */}
      {notifications.length > 0 && (
        <div className="flex items-center gap-2 border-t border-border/60 px-3 py-2.5">
          <AnimatePresence mode="wait" initial={false}>
            {confirmarBorrar ? (
              <motion.div key="conf" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex w-full items-center gap-2">
                <p className="flex-1 text-[12px] font-semibold">{tr("¿Borrar todas las notificaciones?")}</p>
                <button type="button" onClick={() => setConfirmarBorrar(false)} className="h-8 rounded-xl px-3 text-[12px] font-bold bg-muted/70">{tr("No")}</button>
                <button type="button" onClick={() => { clearNotifications(); setConfirmarBorrar(false) }} className="h-8 rounded-xl px-3 text-[12px] font-bold bg-destructive text-white">{tr("Sí, borrar")}</button>
              </motion.div>
            ) : (
              <motion.div key="acc" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex w-full items-center gap-2">
                <button type="button" onClick={markAllRead} disabled={unreadCount === 0}
                  className="flex-1 h-9 rounded-xl bg-muted/60 text-[12px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-40">
                  <CheckCheck className="h-3.5 w-3.5" />{tr("Marcar leídas")}
                </button>
                <button type="button" onClick={() => setConfirmarBorrar(true)}
                  className="h-9 rounded-xl px-3 text-[12px] font-bold text-destructive hover:bg-destructive/10 flex items-center gap-1.5">
                  <Trash2 className="h-3.5 w-3.5" />{tr("Borrar")}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
