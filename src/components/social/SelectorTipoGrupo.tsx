"use client"

import { HandHeart, Heart, Home } from "lucide-react"
import { cn } from "@/lib/utils"
import type { TipoGrupo } from "@/lib/grupos"
import { tr } from "@/lib/i18n"

const META: Record<TipoGrupo, { label: string; desc: string; icon: typeof Heart; on: string; glow: string }> = {
  AMIGOS: { label: tr("Entre amigos"), desc: tr("Amigos, familia y tu pareja"), icon: HandHeart, on: "text-blue-600 dark:text-blue-400", glow: "bg-blue-500/10 border-blue-500/50" },
  FAMILIA: { label: tr("Familiar"), desc: tr("Solo familia y tu pareja"), icon: Home, on: "text-amber-600 dark:text-amber-400", glow: "bg-amber-500/10 border-amber-500/50" },
  PAREJA: { label: tr("En pareja"), desc: tr("Solo tú y tu pareja"), icon: Heart, on: "text-pink-600 dark:text-pink-400", glow: "bg-pink-500/10 border-pink-500/50" },
}

/**
 * Primer paso de todo lo que se arma entre varios: ¿es entre amigos, familiar
 * o en pareja? Eso decide a quién se puede escoger después. La pastilla de
 * color se desliza a la opción elegida.
 */
export function SelectorTipoGrupo({ value, onChange, tipos = ["AMIGOS", "FAMILIA", "PAREJA"], deshabilitados = [] }: {
  value: TipoGrupo
  onChange: (t: TipoGrupo) => void
  tipos?: TipoGrupo[]
  /** Tipos sin nadie que escoger (ej. sin pareja conectada) */
  deshabilitados?: TipoGrupo[]
}) {
  const idx = Math.max(0, tipos.indexOf(value))
  return (
    <div className="space-y-1.5">
      <div className="relative grid gap-1 rounded-2xl bg-muted/50 p-1" style={{ gridTemplateColumns: `repeat(${tipos.length}, minmax(0, 1fr))` }}>
        {/* Pastilla que se desliza */}
        <span
          aria-hidden
          className={cn("absolute top-1 bottom-1 rounded-xl border shadow-sm transition-all duration-300 ease-[cubic-bezier(.34,1.56,.64,1)]", META[value].glow)}
          style={{ width: `calc((100% - 0.5rem - ${(tipos.length - 1) * 0.25}rem) / ${tipos.length})`, left: `calc(0.25rem + ${idx} * ((100% - 0.5rem - ${(tipos.length - 1) * 0.25}rem) / ${tipos.length} + 0.25rem))` }}
        />
        {tipos.map(t => {
          const m = META[t]
          const activo = t === value
          const off = deshabilitados.includes(t)
          return (
            <button
              key={t}
              type="button"
              disabled={off}
              onClick={() => onChange(t)}
              className={cn(
                "relative z-10 flex flex-col items-center gap-0.5 rounded-xl px-1 py-2 text-[11px] font-bold transition-colors",
                activo ? m.on : "text-muted-foreground hover:text-foreground",
                off && "opacity-40 cursor-not-allowed"
              )}
            >
              <m.icon className={cn("h-4 w-4 transition-transform duration-300", activo && "scale-125")} />
              {m.label}
            </button>
          )
        })}
      </div>
      <p key={value} className="text-[10px] text-muted-foreground text-center animate-in fade-in slide-in-from-top-1 duration-200">{META[value].desc}</p>
    </div>
  )
}

export const ETIQUETA_GRUPO: Record<TipoGrupo, string> = {
  AMIGOS: tr("Entre amigos"),
  FAMILIA: tr("Familiar"),
  PAREJA: tr("En pareja"),
}
