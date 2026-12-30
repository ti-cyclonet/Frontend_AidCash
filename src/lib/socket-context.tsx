"use client"

/**
 * Kiri Finance — Socket.io Client Context
 *
 * Provee la instancia del socket autenticada a toda la app.
 * El socket se conecta solo cuando el usuario está autenticado
 * y se desconecta automáticamente al cerrar sesión.
 */

import {
  createContext, useContext, useEffect, useRef,
  useState, useCallback, ReactNode,
} from "react"
import { io, Socket } from "socket.io-client"
import { getAccessToken, notificationsApi } from "@/lib/api-client"
import { useAuth } from "@/lib/auth-context"
import { esSoloRefresco } from "@/lib/miembros-bolsillo"

// ─── Nombres de eventos (espejo del backend) ──────────────────────────────────

export const SOCKET_EVENTS = {
  NEW_INVITE:              "notification:new_invite",
  INVITE_ACCEPTED:         "notification:invite_accepted",
  INVITE_REJECTED:         "notification:invite_rejected",
  SHARED_DEPOSIT:          "social:shared_deposit",
  GARDEN_WATERED:          "social:garden_watered",
  REFERRAL_JOINED:         "social:referral_joined",
  HOGAR_GASTO:             "social:hogar_gasto",
  MISSION_REMINDER:        "mission:daily_reminder",
  AVISO:                   "kiri:aviso",
  LOAN_REQUESTED:          "loan:requested",
  LOAN_APPROVED:           "loan:approved",
  LOAN_REJECTED:           "loan:rejected",
  LOAN_PAYMENT:            "loan:payment_submitted",
  LOAN_PAYMENT_CONFIRMED:  "loan:payment_confirmed",
  LOAN_PAYMENT_REJECTED:   "loan:payment_rejected",
  ROLE_CHANGE_REQUESTED:   "connection:role_change_requested",
  ROLE_CHANGE_ACCEPTED:    "connection:role_change_accepted",
  ROLE_CHANGE_REJECTED:    "connection:role_change_rejected",
  // Alertas inteligentes (locales, no vienen del socket)
  ALERT_PAYMENT_PROXIMITY: "alert:payment_proximity",
  ALERT_INCOME_REMINDER:   "alert:income_reminder",
  ALERT_PERIOD_ASSIGNED:   "alert:period_assigned",
} as const

export type SocketEvent = typeof SOCKET_EVENTS[keyof typeof SOCKET_EVENTS]

// ─── Tipos de notificaciones ──────────────────────────────────────────────────

export interface KiriNotification {
  id:        string
  event:     SocketEvent
  data:      Record<string, unknown>
  read:      boolean
  createdAt: Date
}

// ─── Contexto ─────────────────────────────────────────────────────────────────

interface SocketContextValue {
  socket:        Socket | null
  connected:     boolean
  notifications: KiriNotification[]
  unreadCount:   number
  socialUnreadCount: number
  markAllRead:   () => void
  /** Marca leídas solo las de Social (al abrir esa pantalla). */
  markSocialRead: () => void
  clearNotifications: () => void
  addNotification: (event: SocketEvent, data: Record<string, unknown>) => void
}

const SocketContext = createContext<SocketContextValue>({
  socket:        null,
  connected:     false,
  notifications: [],
  unreadCount:   0,
  socialUnreadCount: 0,
  markAllRead:   () => {},
  markSocialRead: () => {},
  clearNotifications: () => {},
  addNotification: () => {},
})

// ─── Provider ─────────────────────────────────────────────────────────────────

function getSocketConfig(): { url: string; path?: string } {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api"
  try {
    const url = new URL(apiUrl)
    const origin = url.origin
    // Si la API tiene un path más allá de /api (ej: /api/kiri),
    // el socket necesita ese path como base
    const basePath = url.pathname.replace(/\/api\/?$/, "").replace(/\/$/, "")
    if (basePath && basePath !== "") {
      // Proxy con sub-path: socket.io path debe incluirlo
      return { url: origin, path: `${basePath}/socket.io/` }
    }
    return { url: origin }
  } catch {
    return { url: apiUrl.replace(/\/api.*$/, "") || "http://localhost:4000" }
  }
}

const socketConfig = getSocketConfig()

// Eventos que generan notificaciones persistentes en la UI — todos genuinamente
// de Social (invitaciones, préstamos, cambios de rol, jardines compartidos).
// Exportado para que el ícono de Social cuente SOLO estos, no alertas locales
// no-sociales (ALERT_PAYMENT_PROXIMITY, ALERT_PERIOD_ASSIGNED) que comparten
// el mismo arreglo `notifications` — ver `socialUnreadCount` más abajo.
export const NOTIFICATION_EVENTS: SocketEvent[] = [
  SOCKET_EVENTS.NEW_INVITE,
  SOCKET_EVENTS.INVITE_ACCEPTED,
  SOCKET_EVENTS.INVITE_REJECTED,
  SOCKET_EVENTS.SHARED_DEPOSIT,
  SOCKET_EVENTS.LOAN_REQUESTED,
  SOCKET_EVENTS.LOAN_APPROVED,
  SOCKET_EVENTS.LOAN_REJECTED,
  SOCKET_EVENTS.LOAN_PAYMENT,
  SOCKET_EVENTS.LOAN_PAYMENT_CONFIRMED,
  SOCKET_EVENTS.LOAN_PAYMENT_REJECTED,
  SOCKET_EVENTS.ROLE_CHANGE_REQUESTED,
  SOCKET_EVENTS.ROLE_CHANGE_ACCEPTED,
  SOCKET_EVENTS.ROLE_CHANGE_REJECTED,
  SOCKET_EVENTS.GARDEN_WATERED,
  SOCKET_EVENTS.REFERRAL_JOINED,
  SOCKET_EVENTS.HOGAR_GASTO,
]

// Eventos persistidos que llegan por socket pero NO son de Social (no
// encienden el ícono de Social, sí la campana).
const OTHER_LIVE_EVENTS: SocketEvent[] = [SOCKET_EVENTS.MISSION_REMINDER, SOCKET_EVENTS.AVISO]

export function SocketProvider({ children }: { children: ReactNode }) {
  const { user: authUser } = useAuth()
  const socketRef = useRef<Socket | null>(null)
  const [socket, setSocket] = useState<Socket | null>(null)
  const [connected, setConnected] = useState(false)
  const [notifications, setNotifications] = useState<KiriNotification[]>([])

  // ── Cargar notificaciones persistidas al iniciar sesión ────────────────────
  // Antes esto arrancaba siempre vacío: un refresh o volver a abrir la pestaña
  // borraba todo lo que hubiera en la campana, aunque el evento real (una
  // invitación, un préstamo) sí hubiera ocurrido mientras tanto.
  useEffect(() => {
    if (!authUser) { setNotifications([]); return }
    notificationsApi.list().then(({ data }) => {
      if (data?.notifications) {
        setNotifications(data.notifications.filter(n => !esSoloRefresco(n.data)).map(n => ({
          id: n.id,
          event: n.event as SocketEvent,
          data: n.data,
          read: n.read,
          createdAt: new Date(n.createdAt),
        })))
      }
    }).catch(() => {})
  }, [authUser])

  // ── Conectar / desconectar según sesión ────────────────────────────────────
  useEffect(() => {
    if (!authUser) {
      socketRef.current?.disconnect()
      socketRef.current = null
      setSocket(null)
      setConnected(false)
      return
    }

    const token = getAccessToken()
    if (!token) return

    const sock = io(socketConfig.url, {
      auth:       { token },
      ...(socketConfig.path ? { path: socketConfig.path } : {}),
      // Polling primero y luego upgrade a websocket (el default de
      // socket.io): con ["websocket", "polling"] el cliente NO cae a polling
      // si el websocket falla (proxy, red corporativa, origen no permitido) —
      // solo reintentaba websocket 5 veces y llenaba la consola de errores.
      transports: ["polling", "websocket"],
      reconnectionAttempts: 5,
      reconnectionDelay:    2000,
    })

    sock.on("connect", () => {
      setConnected(true)
    })

    sock.on("disconnect", () => {
      setConnected(false)
    })

    sock.on("connect_error", (err) => {
      console.warn("[Socket] Error de conexión:", err.message)
    })

    // Registrar listeners para todos los eventos de notificación
    ;[...NOTIFICATION_EVENTS, ...OTHER_LIVE_EVENTS].forEach((event) => {
      sock.on(event, (data: Record<string, unknown>) => {
        if (event === SOCKET_EVENTS.SHARED_DEPOSIT && esSoloRefresco(data)) return
        const notif: KiriNotification = {
          id:        `${Date.now()}-${Math.random()}`,
          event,
          data,
          read:      false,
          createdAt: new Date(),
        }
        setNotifications(prev => [notif, ...prev].slice(0, 50)) // máx 50

        // Un premio de "Invita y gana" puede cambiar el plan (días o meses
        // ganados) y siempre cambia el conteo de amigos: refrescar Mi plan
        if (event === SOCKET_EVENTS.REFERRAL_JOINED || data?.tipo === "referidos") {
          window.dispatchEvent(new Event("kiri:plan-cambio"))
        }

        // Llegó un movimiento del banco: lo escuchan la pantalla y el aviso de arriba
        if (typeof data?.route === "string" && data.route.startsWith("/movimientos")) {
          window.dispatchEvent(new CustomEvent("kiri:movimiento-nuevo", { detail: data }))
        }

        // Disparar sonido + notificación nativa del navegador
        import("@/lib/notifications").then(({ handleSocketNotification }) => {
          handleSocketNotification(event, data)
        })
      })
    })

    socketRef.current = sock
    setSocket(sock)

    return () => {
      sock.disconnect()
      socketRef.current = null
      setSocket(null)
      setConnected(false)
    }
  }, [authUser])

  // Ya lo registró o descartó: su aviso no sigue como nuevo (el servidor también lo marca)
  useEffect(() => {
    const h = (e: Event) => {
      const ids = (e as CustomEvent<string[]>).detail.map(id => `movimiento-${id}`)
      setNotifications(prev => prev.map(n => !n.read && ids.includes(String(n.data?.tipo)) ? { ...n, read: true } : n))
    }
    window.addEventListener("kiri:movimiento-resuelto", h)
    return () => window.removeEventListener("kiri:movimiento-resuelto", h)
  }, [])

  const markAllRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
    notificationsApi.markAllRead().catch(() => {})
  }, [])

  const markSocialRead = useCallback(() => {
    setNotifications(prev => {
      if (!prev.some(n => !n.read && NOTIFICATION_EVENTS.includes(n.event))) return prev
      notificationsApi.markRead(NOTIFICATION_EVENTS).catch(() => {})
      return prev.map(n => NOTIFICATION_EVENTS.includes(n.event) ? { ...n, read: true } : n)
    })
  }, [])

  const clearNotifications = useCallback(() => {
    setNotifications([])
    notificationsApi.clear().catch(() => {})
  }, [])

  const addNotification = useCallback((event: SocketEvent, data: Record<string, unknown>) => {
    const notif: KiriNotification = {
      id: `local-${Date.now()}-${Math.random()}`,
      event,
      data,
      read: false,
      createdAt: new Date(),
    }
    setNotifications(prev => [notif, ...prev].slice(0, 50))
  }, [])

  const unreadCount = notifications.filter(n => !n.read).length
  // Solo eventos de Social/conexiones — así el ícono de Social no se enciende
  // por un recordatorio de pago u otra alerta que no tiene nada que ver con él.
  const socialUnreadCount = notifications.filter(n => !n.read && NOTIFICATION_EVENTS.includes(n.event)).length

  return (
    <SocketContext.Provider value={{
      socket,
      connected,
      notifications,
      unreadCount,
      socialUnreadCount,
      markAllRead,
      markSocialRead,
      clearNotifications,
      addNotification,
    }}>
      {children}
    </SocketContext.Provider>
  )
}

// ─── Hook público ─────────────────────────────────────────────────────────────

export function useSocket() {
  return useContext(SocketContext)
}
