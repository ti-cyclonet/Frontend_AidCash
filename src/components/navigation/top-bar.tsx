"use client"

import { useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion } from "framer-motion"
import { Bell, Sprout, Users } from "lucide-react"
import { useSocket } from "@/lib/socket-context"
import { PanelNotificaciones } from "@/components/notifications/PanelNotificaciones"
import { useAppContext } from "@/lib/app-context"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { tr } from "@/lib/i18n"

export function TopBar() {
  const [notifsOpen, setNotifsOpen] = useState(false)
  const { unreadCount, socialUnreadCount } = useSocket()
  const { user } = useAppContext()

  const initials = user.nombre
    ? user.nombre.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()
    : "KF"

  return (
    <>
      {/* Barra superior móvil */}
      <header className="lg:hidden fixed top-0 left-0 right-0 z-50 glass-nav border-b border-border/50 safe-top">
        <div className="flex items-center justify-between h-14 px-4">
          {/* Botón Social (icono de personas) */}
          <Link href="/social"
            className="h-9 w-9 rounded-xl flex items-center justify-center text-foreground hover:bg-muted/50 transition-colors relative">
            <Users className="h-5 w-5" />
            {socialUnreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-0.5 bg-cyclon-pink rounded-full flex items-center justify-center text-[8px] font-black text-white">
                {socialUnreadCount > 9 ? "9+" : socialUnreadCount}
              </span>
            )}
          </Link>

          {/* Logo */}
          <Link href="/dashboard" className="flex items-center gap-2">
            <div className="h-8 w-8 bg-kiri-emerald rounded-xl flex items-center justify-center">
              <Sprout className="h-4 w-4 text-white" strokeWidth={2} />
            </div>
            <span className="text-sm font-bold text-foreground">{tr("Kiri")}</span>
          </Link>

          {/* Derecha: Notificaciones + Avatar */}
          <div className="flex items-center gap-2">
            {/* Notificaciones dropdown */}
            <button onClick={() => setNotifsOpen(v => !v)} aria-label={tr("Notificaciones")} aria-expanded={notifsOpen}
              className="relative h-9 w-9 rounded-xl flex items-center justify-center text-muted-foreground hover:bg-muted/50 transition-colors">
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 h-4 min-w-4 px-0.5 bg-cyclon-pink rounded-full flex items-center justify-center text-[8px] font-black text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>
            <Link href="/perfil">
              <Avatar className="h-8 w-8">
                <AvatarImage src={user.avatarUrl} />
                <AvatarFallback className="bg-kiri-mint text-kiri-emerald text-[10px] font-bold">{initials}</AvatarFallback>
              </Avatar>
            </Link>
          </div>
        </div>
      </header>

      {/* Panel de notificaciones: baja desde la campana (las nuevas quedan leídas al cerrarlo) */}
      <AnimatePresence>
        {notifsOpen && (
          <div className="lg:hidden fixed inset-0 z-[60] pt-14">
            <motion.div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={() => setNotifsOpen(false)}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <motion.div initial={{ opacity: 0, y: -14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }} style={{ originX: 0.9, originY: 0 }}
              className="relative bg-card border border-border rounded-3xl shadow-2xl mx-3 mt-2 overflow-hidden">
              <PanelNotificaciones onClose={() => setNotifsOpen(false)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </>
  )
}
