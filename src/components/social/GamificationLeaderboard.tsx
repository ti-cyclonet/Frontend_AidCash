"use client"

import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { Trophy, Flame, Medal, Crown } from "lucide-react"
import { UserAvatar } from "@/components/social/UserAvatar"
import { tr } from "@/lib/i18n"

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * GamificationLeaderboard — Tabla de clasificación entre amigos
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Muestra un ranking comparando rachas (streaks) e insignias entre conexiones.
 * NO expone valores de dinero — solo hábitos y logros.
 *
 * Props:
 *   - connections: array de usuarios conectados con sus stats de gamificación
 *   - currentUser: datos del usuario actual para posicionarlo en el ranking
 */

export interface LeaderboardEntry {
  id: string
  nombre: string
  avatarUrl?: string | null
  streakActual: number
  streakMejor: number
  badgesCount: number
  /** Salud del jardín (0-100). Opcional — si no se pasa, no se muestra la fila de abajo del nombre. */
  health?: number
  isCurrentUser?: boolean
}

interface Props {
  entries: LeaderboardEntry[]
}

export function GamificationLeaderboard({ entries }: Props) {
  // Ordenar por streak actual (desc), luego por insignias (desc)
  const sorted = [...entries].sort((a, b) => {
    if (b.streakActual !== a.streakActual) return b.streakActual - a.streakActual
    return b.badgesCount - a.badgesCount
  })

  if (sorted.length === 0) {
    return (
      <Card className="border-none bg-card shadow-sm rounded-2xl">
        <CardContent className="p-6 text-center">
          <Trophy className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">{tr("Conecta con amigos para ver el ranking.")}</p>
        </CardContent>
      </Card>
    )
  }

  // Antes era una tabla de 5 columnas (#, usuario, racha, mejor, insignias) que
  // en el celular quedaba amontonada. Ahora cada fila dice lo esencial: la
  // racha grande a la derecha y lo demás en una línea corta bajo el nombre.
  return (
    <Card className="border-none bg-card shadow-sm rounded-2xl overflow-hidden">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-500" />{tr("Ranking de hábitos")}</h3>
          <span className="text-[10px] text-muted-foreground">{tr("por racha")}</span>
        </div>

        <ol className="space-y-1.5">
          {sorted.map((entry, idx) => {
            const position = idx + 1
            const extra = [
              entry.streakMejor > 0 ? tr("Mejor {0}", [entry.streakMejor]) : null,
              entry.badgesCount > 0 ? (entry.badgesCount === 1 ? tr("1 insignia") : tr("{0} insignias", [entry.badgesCount])) : null,
            ].filter(Boolean).join(" · ")

            return (
              <li
                key={entry.id}
                className={cn(
                  "flex items-center gap-2.5 py-2 px-2.5 rounded-xl",
                  entry.isCurrentUser ? "bg-kiri-emerald/5 ring-1 ring-kiri-emerald/20" : "bg-muted/20"
                )}
              >
                <div className="w-5 flex items-center justify-center shrink-0">
                  {position === 1 ? <Crown className="h-4 w-4 text-amber-500" /> :
                   position === 2 ? <Medal className="h-4 w-4 text-gray-400" /> :
                   position === 3 ? <Medal className="h-4 w-4 text-amber-700" /> :
                   <span className="text-xs font-bold text-muted-foreground">{position}</span>}
                </div>

                <UserAvatar nombre={entry.nombre} avatarUrl={entry.avatarUrl} className="h-8 w-8 shrink-0" fallbackClassName="text-[10px]" />

                <div className="flex-1 min-w-0">
                  <p className={cn("text-xs font-bold truncate", entry.isCurrentUser && "text-kiri-emerald")}>
                    {entry.isCurrentUser ? tr("Tú") : entry.nombre.split(" ")[0]}
                  </p>
                  {extra && <p className="text-[10px] text-muted-foreground truncate">{extra}</p>}
                </div>

                <span className={cn(
                  "shrink-0 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-black tabular-nums",
                  entry.streakActual >= 7 ? "bg-amber-500/15 text-amber-600" : entry.streakActual > 0 ? "bg-orange-500/10 text-orange-500" : "bg-muted text-muted-foreground"
                )}>
                  <Flame className="h-3.5 w-3.5" />
                  {entry.streakActual === 1 ? tr("1 día") : tr("{0} días", [entry.streakActual])}
                </span>
              </li>
            )
          })}
        </ol>
      </CardContent>
    </Card>
  )
}
