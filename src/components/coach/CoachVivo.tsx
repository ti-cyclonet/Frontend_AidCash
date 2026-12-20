"use client"

/**
 * Kiri Coach con vida: el botón flotante es la mascota de Kiri (la maceta con
 * el brote) que respira, parpadea y de vez en cuando te habla; en el chat la
 * mascota piensa mientras la IA responde, se alegra cuando contesta y escucha
 * cuando dictas. Todo respeta "reducir movimiento".
 */
import { useEffect, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { MascotaKiri, type EstadoMascota } from "@/components/coach/VozYEscaner"
import { tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** Frases cortas que Kiri suelta de vez en cuando desde el botón */
const FRASES_BOTON = () => [
  tr("¿Te ayudo con algo?"),
  tr("Dime un gasto y lo anoto"),
  tr("¿Quieres saber cómo vas?"),
  tr("Puedo leer tus recibos"),
  tr("Pregúntame lo que sea"),
]

/**
 * El botón flotante: la mascota sobre una burbuja clara con un halo que
 * respira. Cada cierto tiempo (pocas veces por sesión) dice algo en un globo.
 */
export function BotonCoach({ onClick, hover, className }: { onClick: () => void; hover: boolean; className?: string }) {
  const reducir = useReducedMotion()
  const [frase, setFrase] = useState<string | null>(null)

  useEffect(() => {
    if (reducir) return
    let veces = 0
    let ocultar: number | undefined
    const decir = () => {
      if (veces >= 3 || document.hidden) return
      const lista = FRASES_BOTON()
      setFrase(lista[(Math.floor(Date.now() / 1000) + veces) % lista.length])
      veces++
      ocultar = window.setTimeout(() => setFrase(null), 4200)
    }
    const primera = window.setTimeout(decir, 9000)
    const cada = window.setInterval(decir, 75000)
    return () => { window.clearTimeout(primera); window.clearInterval(cada); window.clearTimeout(ocultar) }
  }, [reducir])

  const estado: EstadoMascota = hover ? "feliz" : "quieto"
  return (
    <div className={cn("relative", className)}>
      <AnimatePresence>
        {frase && !hover && (
          <motion.button type="button" onClick={onClick}
            initial={{ opacity: 0, x: 10, scale: 0.85 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 8, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
            className="absolute right-[calc(100%+10px)] top-1/2 -translate-y-1/2 whitespace-nowrap rounded-2xl rounded-br-md bg-card px-3 py-2 text-[12px] font-bold text-foreground shadow-xl ring-1 ring-border">
            {frase}
          </motion.button>
        )}
      </AnimatePresence>

      {/* Halo que respira */}
      {!reducir && (
        <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-full bg-kiri-spring/40"
          animate={{ scale: [1, 1.35], opacity: [0.55, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeOut" }} />
      )}
      <motion.button type="button" onClick={onClick} aria-label={tr("Abrir Kiri Coach")}
        whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.9 }}
        className="relative h-14 w-14 lg:h-16 lg:w-16 rounded-full flex items-end justify-center overflow-hidden shadow-lg shadow-kiri-emerald/30 ring-2 ring-kiri-emerald/70"
        style={{ background: "radial-gradient(circle at 50% 30%, #F1FBF4 0%, #D8F3DC 55%, #B7E4C7 100%)" }}>
        <MascotaKiri estado={estado} className="h-[118%] w-[118%] -mb-[14%] drop-shadow-md" />
      </motion.button>
    </div>
  )
}

/** Burbuja de "Kiri está pensando" con la mascota y frases que cambian */
export function KiriPensando() {
  const frases = [tr("Revisando tus números…"), tr("Buscando en tu historial…"), tr("Pensando la mejor respuesta…")]
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setI(n => (n + 1) % frases.length), 1800)
    return () => window.clearInterval(t)
  }, [frases.length])
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-end gap-2">
      <div className="h-9 w-9 shrink-0 rounded-full bg-kiri-mint/40 flex items-end justify-center overflow-hidden">
        <MascotaKiri estado="piensa" className="h-11 w-11 -mb-1" />
      </div>
      <div className="bg-muted px-3.5 py-2.5 rounded-2xl rounded-bl-md">
        <div className="flex items-center gap-1">
          {[0, 1, 2].map(k => (
            <motion.span key={k} className="h-1.5 w-1.5 rounded-full bg-kiri-emerald"
              animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }} transition={{ duration: 0.9, repeat: Infinity, delay: k * 0.15 }} />
          ))}
        </div>
        <AnimatePresence mode="wait">
          <motion.p key={i} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
            className="mt-1 text-[11px] text-muted-foreground">{frases[i]}</motion.p>
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

/** Avatar pequeño de Kiri junto a sus mensajes */
export function AvatarKiri({ estado = "quieto" }: { estado?: EstadoMascota }) {
  return (
    <div className="h-7 w-7 shrink-0 rounded-full bg-kiri-mint/40 flex items-end justify-center overflow-hidden">
      <MascotaKiri estado={estado} className="h-9 w-9 -mb-1 drop-shadow-none" />
    </div>
  )
}
