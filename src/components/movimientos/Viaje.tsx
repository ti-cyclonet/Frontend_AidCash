"use client"

/**
 * De dónde sale la plata y a dónde llega, contado con un dibujo: dos puntos y
 * un billete que viaja entre ellos. Reemplaza los párrafos que lo explicaban.
 */
import { motion, useReducedMotion } from "framer-motion"
import { Banknote, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

export interface PuntoViaje { icono: LucideIcon; titulo: string; detalle: string; color: string; punteado?: boolean }

export function Viaje({ de, a, className }: { de: PuntoViaje; a: PuntoViaje; className?: string }) {
  const reducir = useReducedMotion()
  return (
    <div className={cn("flex items-start", className)}>
      <Punto {...de} />
      <div aria-hidden className="relative mt-[1.1rem] h-6 min-w-0 flex-1">
        <span className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-foreground/15" />
        <motion.span className="absolute top-1/2 -mt-3 flex h-6 w-8 items-center justify-center rounded-md bg-emerald-500 text-white shadow-md" initial={{ left: "50%", x: "-50%" }}
          animate={reducir ? undefined : { left: ["0%", "50%", "100%"], x: ["0%", "-50%", "-100%"], y: [4, -7, 4], rotate: [-8, 4, -4], opacity: [0, 1, 0], scale: [0.7, 1, 0.7] }}
          transition={{ duration: 1.9, repeat: Infinity, repeatDelay: 0.9, ease: "easeInOut" }}>
          <Banknote className="h-4 w-4" />
        </motion.span>
      </div>
      <Punto {...a} llega />
    </div>
  )
}

function Punto({ icono: Icono, titulo, detalle, color, punteado, llega }: PuntoViaje & { llega?: boolean }) {
  const reducir = useReducedMotion()
  return (
    <span className="flex w-[6.5rem] shrink-0 flex-col items-center text-center lg:w-32">
      <motion.span key={titulo} initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: reducir || !llega ? 1 : [1, 1, 1.1, 1], opacity: 1 }}
        transition={reducir || !llega ? { type: "spring", stiffness: 420, damping: 20 } : { scale: { duration: 2.8, times: [0, 0.62, 0.72, 0.85], repeat: Infinity }, opacity: { duration: 0.25 } }}
        className={cn("flex h-14 w-14 items-center justify-center rounded-[1.25rem]", punteado ? "border-2 border-dashed bg-transparent" : "text-white shadow-lg")}
        style={punteado ? { borderColor: color, color } : { background: `linear-gradient(145deg, color-mix(in srgb, ${color} 78%, white), ${color})`, boxShadow: `0 8px 18px -8px ${color}` }}>
        <Icono className="h-6 w-6" strokeWidth={2.25} />
      </motion.span>
      <span className="mt-1.5 line-clamp-2 w-full text-[12px] font-bold leading-tight">{titulo}</span>
      <span className="mt-0.5 text-[10.5px] leading-tight text-muted-foreground">{detalle}</span>
    </span>
  )
}

/** Botón principal con "peso": se hunde al tocarlo */
export const BOTON = "flex h-12 min-w-0 items-center justify-center gap-2 rounded-2xl bg-kiri-emerald px-4 text-[15px] font-black text-white shadow-[0_4px_0_0_#1b4332] transition-[transform,box-shadow] active:translate-y-1 active:shadow-[0_0_0_0_#1b4332] disabled:opacity-60"
/** El otro botón, en gris */
export const BOTON_SUAVE = "flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-2xl border-2 border-border bg-background px-3.5 text-[13px] font-bold text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
/** La tarjeta abierta, igual para un movimiento y para un traspaso */
export const TARJETA = "relative overflow-hidden rounded-[1.75rem] border border-border bg-card p-5 shadow-lg shadow-black/5 dark:shadow-black/30"
