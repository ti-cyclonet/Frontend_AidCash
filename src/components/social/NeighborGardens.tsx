"use client"

import { useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Users, Droplet, Flame, Heart, Award, Eye } from "lucide-react"
import { UserAvatar } from "@/components/social/UserAvatar"
import { useToast } from "@/hooks/use-toast"
import type { FriendGardenEntry } from "@/lib/types"
import { cn } from "@/lib/utils"
import { tr } from "@/lib/i18n"

interface NeighborGardensProps {
  friends: FriendGardenEntry[]
  friendsWhoWateredYouToday: number
  onWater: (connectionId: string) => Promise<number | null>
}

// Mismas imágenes y nombres que GARDEN_LEVELS en jardin/page.tsx. El backend
// manda solo el nivel (1-6), nunca la XP ni montos.
const NIVELES = [
  { nombre: tr("Semilla"),              img: "/garden/tierra.png" },
  { nombre: tr("Brote"),                img: "/garden/brote.png" },
  { nombre: tr("Planta joven"),         img: "/garden/arbol_pequeno.png" },
  { nombre: tr("Árbol en crecimiento"), img: "/garden/arbol_mediano.png" },
  { nombre: tr("Árbol floreciente"),    img: "/garden/arbol_grande.png" },
  { nombre: tr("Jardín próspero"),      img: "/garden/arbol_flores.png" },
]
export const nivelDe = (n?: number) => NIVELES[Math.min(NIVELES.length, Math.max(1, n ?? 1)) - 1]

/** Un árbol con poca salud se ve más seco (menos color, tono amarillento). */
const filtroSalud = (health: number) => {
  const h = Math.max(0, Math.min(100, health)) / 100
  return `saturate(${0.35 + h * 0.75}) sepia(${(1 - h) * 0.45}) brightness(${0.9 + h * 0.12})`
}

export const colorSalud = (health: number) => health >= 70 ? "bg-kiri-emerald" : health >= 40 ? "bg-amber-500" : "bg-cyclon-pink"

/** Cielo + suelo + árbol del nivel. Es una imagen fija: liviana, sin 3D. */
export function VistaArbol({ f, grande }: { f: Pick<FriendGardenEntry, "nivel" | "health">; grande?: boolean }) {
  const n = nivelDe(f.nivel)
  return (
    <div className={cn(
      "relative overflow-hidden rounded-2xl bg-gradient-to-b from-sky-200/70 via-sky-100/50 to-emerald-100/60 dark:from-sky-900/40 dark:via-sky-950/30 dark:to-emerald-950/40",
      grande ? "h-56" : "h-24",
    )}>
      <div className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-emerald-300/50 to-transparent dark:from-emerald-800/40" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={n.img} alt={n.nombre} loading="lazy" draggable={false}
        style={{ filter: filtroSalud(f.health) }}
        className={cn("absolute left-1/2 -translate-x-1/2 bottom-1 object-contain select-none", grande ? "h-[92%]" : "h-[88%]")} />
    </div>
  )
}

/**
 * "Jardines vecinos": cómo va el árbol de cada amigo/pareja/familia y regarlo
 * (un gesto social, nunca dinero; el riego sí suma XP real, ver
 * connections.routes.ts POST /:id/water).
 *
 * Cada tarjeta muestra el árbol del nivel de la otra persona con su salud
 * (más seco si está descuidado). Al tocarla se "visita": se ve en grande con
 * su nivel, salud, racha e insignias, solo para mirar. No se carga la escena
 * 3D del otro: sería pesado para una lista y no aporta para solo ver.
 */
export function NeighborGardens({ friends, friendsWhoWateredYouToday, onWater }: NeighborGardensProps) {
  const [watering, setWatering] = useState<string | null>(null)
  const [visitando, setVisitando] = useState<string | null>(null)
  const { toast } = useToast()

  if (friends.length === 0) return null

  const handleWater = async (connectionId: string) => {
    setWatering(connectionId)
    const xpGiven = await onWater(connectionId)
    setWatering(null)
    if (xpGiven != null) {
      const peer = friends.find(f => f.connectionId === connectionId)?.peer.nombre ?? tr("su jardín")
      toast({ title: tr("Le diste +{0} XP al árbol de {1}", [xpGiven, peer]) })
    }
  }

  const visita = friends.find(f => f.connectionId === visitando) ?? null
  const primerNombre = (nombre: string) => nombre.split(" ")[0]

  const BotonRegar = ({ f, className }: { f: FriendGardenEntry; className?: string }) => (
    <Button
      size="sm"
      variant={f.wateredByMeToday ? "outline" : "default"}
      disabled={f.wateredByMeToday || watering === f.connectionId}
      onClick={() => handleWater(f.connectionId)}
      className={cn("gap-1 rounded-lg font-bold bg-emerald-500 hover:bg-emerald-600 text-white disabled:bg-transparent disabled:text-muted-foreground", className)}
    >
      <Droplet className="h-3 w-3" /> {f.wateredByMeToday ? tr("Regado hoy") : watering === f.connectionId ? "..." : tr("Regar")}
    </Button>
  )

  return (
    <>
      {friendsWhoWateredYouToday > 0 && (
        <div className="flex items-center justify-center gap-1.5 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl px-4 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          <Droplet className="h-3.5 w-3.5" />
          {friendsWhoWateredYouToday === 1 ? tr("1 persona regó tu árbol hoy") : tr("{0} personas regaron tu árbol hoy", [friendsWhoWateredYouToday])}
        </div>
      )}

      <Card className="border-none bg-card shadow-sm rounded-2xl">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-0.5">
            <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-sm font-bold">{tr("Jardines vecinos")}</span>
          </div>
          <p className="text-[11px] text-muted-foreground mb-3">{tr("Toca un árbol para verlo. Riégalo una vez al día.")}</p>

          <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1 snap-x">
            {friends.map((f) => {
              const n = nivelDe(f.nivel)
              return (
                <div key={f.connectionId} className="w-[136px] shrink-0 snap-start bg-muted/30 border border-border/60 rounded-2xl p-2 space-y-2">
                  <button type="button" onClick={() => setVisitando(f.connectionId)} className="block w-full text-left" aria-label={tr("Ver el árbol de {0}", [f.peer.nombre])}>
                    <VistaArbol f={f} />
                    <div className="flex items-center gap-1.5 mt-2">
                      <UserAvatar nombre={f.peer.nombre} avatarUrl={f.peer.avatarUrl} className="h-5 w-5 shrink-0" fallbackClassName="text-[8px]" />
                      <p className="text-[11px] font-bold truncate">{primerNombre(f.peer.nombre)}</p>
                    </div>
                    <p className="text-[9px] text-muted-foreground truncate mt-0.5">{tr("Nivel {0} · {1}", [Math.max(1, f.nivel ?? 1), n.nombre])}</p>
                    <div className="mt-1.5 h-1 rounded-full bg-muted overflow-hidden">
                      <div className={cn("h-full rounded-full", colorSalud(f.health))} style={{ width: `${Math.max(4, f.health)}%` }} />
                    </div>
                  </button>
                  <BotonRegar f={f} className="h-7 w-full text-[10px] px-2" />
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Visita: solo para mirar el árbol del otro */}
      <Dialog open={!!visita} onOpenChange={v => { if (!v) setVisitando(null) }}>
        <DialogContent className="max-w-sm">
          {visita && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <UserAvatar nombre={visita.peer.nombre} avatarUrl={visita.peer.avatarUrl} className="h-7 w-7" fallbackClassName="text-[9px]" />
                  {tr("El árbol de {0}", [primerNombre(visita.peer.nombre)])}
                </DialogTitle>
                <DialogDescription className="flex items-center gap-1.5 text-[11px]">
                  <Eye className="h-3 w-3 shrink-0" />{tr("Solo para mirar. Puedes regarlo una vez al día.")}
                </DialogDescription>
              </DialogHeader>
              <VistaArbol f={visita} grande />
              <p className="text-center text-sm font-bold -mt-1">{tr("Nivel {0} · {1}", [Math.max(1, visita.nivel ?? 1), nivelDe(visita.nivel).nombre])}</p>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-muted/40 py-2">
                  <Heart className="h-3.5 w-3.5 mx-auto text-cyclon-pink" />
                  <p className="text-sm font-black mt-0.5">{visita.health}%</p>
                  <p className="text-[9px] text-muted-foreground">{tr("Salud")}</p>
                </div>
                <div className="rounded-xl bg-muted/40 py-2">
                  <Flame className="h-3.5 w-3.5 mx-auto text-orange-500" />
                  <p className="text-sm font-black mt-0.5">{visita.streak}</p>
                  <p className="text-[9px] text-muted-foreground">{tr("Días de racha")}</p>
                </div>
                <div className="rounded-xl bg-muted/40 py-2">
                  <Award className="h-3.5 w-3.5 mx-auto text-amber-500" />
                  <p className="text-sm font-black mt-0.5">{visita.badgesCount}</p>
                  <p className="text-[9px] text-muted-foreground">{tr("Insignias")}</p>
                </div>
              </div>
              <BotonRegar f={visita} className="h-10 w-full text-xs" />
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
