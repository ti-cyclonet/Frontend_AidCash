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

/** Fondo verde para la mascota: es blanca y sobre fondo claro casi no se ve */
export const FONDO_MASCOTA = "radial-gradient(circle at 50% 28%, #74C69D 0%, #40916C 58%, #2D6A4F 100%)"

/**
 * El botón flotante: la mascota sobre una burbuja verde con un halo que
 * respira. Pocas veces por sesión "piensa en voz alta" con una nube encima
 * que no se puede tocar (no tapa nada) y se va apenas tocas, escribes o te
 * mueves por la pantalla. Si estabas usando la app hace un momento, se calla.
 */
export function BotonCoach({ onClick, hover, className }: { onClick: () => void; hover: boolean; className?: string }) {
  const reducir = useReducedMotion()
  const [frase, setFrase] = useState<string | null>(null)

  useEffect(() => {
    if (reducir) return
    let veces = 0
    let ocultar: number | undefined
    let ultimoToque = Date.now()
    const callar = () => { ultimoToque = Date.now(); setFrase(null) }
    const eventos = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const
    eventos.forEach(e => window.addEventListener(e, callar, { passive: true, capture: true }))
    const decir = () => {
      // Solo si llevas un rato sin tocar nada: nunca en medio de lo que haces
      if (veces >= 3 || document.hidden || Date.now() - ultimoToque < 6000) return
      const lista = FRASES_BOTON()
      setFrase(lista[(Math.floor(Date.now() / 1000) + veces) % lista.length])
      veces++
      window.clearTimeout(ocultar)
      ocultar = window.setTimeout(() => setFrase(null), 4500)
    }
    const primera = window.setTimeout(decir, 12000)
    const cada = window.setInterval(decir, 60000)
    return () => {
      eventos.forEach(e => window.removeEventListener(e, callar, { capture: true }))
      window.clearTimeout(primera); window.clearInterval(cada); window.clearTimeout(ocultar)
    }
  }, [reducir])

  const estado: EstadoMascota = hover ? "feliz" : frase ? "piensa" : "quieto"
  return (
    <div className={cn("relative", className)}>
      {/* Nube de pensamiento encima del botón */}
      <AnimatePresence>
        {frase && !hover && (
          <motion.div aria-hidden className="pointer-events-none absolute bottom-[calc(100%+6px)] right-0 w-max max-w-[190px]"
            initial={{ opacity: 0, y: 8, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 4, scale: 0.9, transition: { duration: 0.15 } }}
            transition={{ type: "spring", stiffness: 380, damping: 24 }} style={{ transformOrigin: "bottom right" }}>
            <motion.div animate={{ y: [0, -2, 0] }} transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
              className="rounded-[18px] bg-card/95 backdrop-blur px-3 py-1.5 text-[11.5px] font-semibold leading-snug text-foreground shadow-lg ring-1 ring-kiri-emerald/25">
              {frase}
            </motion.div>
            {/* Burbujitas que bajan hasta la cabeza de Kiri */}
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.08 }}
              className="absolute -bottom-[7px] right-[22px] h-2.5 w-2.5 rounded-full bg-card/95 shadow ring-1 ring-kiri-emerald/25" />
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.16 }}
              className="absolute -bottom-[13px] right-[16px] h-1.5 w-1.5 rounded-full bg-card/95 shadow ring-1 ring-kiri-emerald/25" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Halo que respira */}
      {!reducir && (
        <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-full bg-kiri-emerald/35"
          animate={{ scale: [1, 1.35], opacity: [0.55, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeOut" }} />
      )}
      <motion.button type="button" onClick={onClick} aria-label={tr("Abrir Kiri Coach")}
        whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.9 }}
        className="relative h-14 w-14 lg:h-16 lg:w-16 rounded-full flex items-end justify-center overflow-hidden shadow-lg shadow-kiri-emerald/40 ring-2 ring-white/70 dark:ring-kiri-spring/50"
        style={{ background: FONDO_MASCOTA }}>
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
      <div className="h-9 w-9 shrink-0 rounded-full flex items-end justify-center overflow-hidden" style={{ background: FONDO_MASCOTA }}>
        <MascotaKiri estado="piensa" className="h-11 w-11 -mb-1" />
      </div>
      <div className="min-w-0 bg-muted px-3.5 py-2.5 rounded-2xl rounded-bl-md">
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
    <div className="h-7 w-7 shrink-0 rounded-full flex items-end justify-center overflow-hidden" style={{ background: FONDO_MASCOTA }}>
      <MascotaKiri estado={estado} className="h-9 w-9 -mb-1 drop-shadow-none" />
    </div>
  )
}
