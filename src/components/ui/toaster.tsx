"use client"

/**
 * Avisos de Kiri: en vez de la caja blanca plana de siempre, cada aviso baja
 * desde arriba como una pastilla con su ícono animado según lo que pasó
 * (ahorro, monedas, árbol, regalo, insignia, error...), suelta unas hojitas
 * cuando es algo bueno, tiembla cuando es un error y se va solo con una barra
 * que se va gastando. Se cierra tocándolo o arrastrándolo hacia arriba.
 *
 * El tono se adivina por el texto del aviso, así que todos los toast() que ya
 * existen en la app quedan con el nuevo estilo sin tocarlos; si hace falta se
 * puede forzar con toast({ tono: "monedas", ... }).
 */
import { useEffect, useRef } from "react"
import { AnimatePresence, motion } from "framer-motion"
import {
  Check, AlertCircle, Droplet, Gift, PiggyBank, Wallet, Send, Copy, Trash2, Award, ChevronRight, type LucideIcon,
} from "lucide-react"
import { useToast, type TonoAviso } from "@/hooks/use-toast"
import { MonedaKiri } from "@/components/iconos/MonedaKiri"
import { vibrar } from "@/lib/nativo"
import { cn } from "@/lib/utils"

type Estilo = {
  icono?: LucideIcon
  /** Burbuja del ícono */
  burbuja: string
  /** Barra de tiempo y borde */
  acento: string
  anillo: string
  /** Color de las hojitas */
  hoja: string
}

const ESTILOS: Record<TonoAviso, Estilo> = {
  exito: { icono: Check, burbuja: "from-emerald-400 to-emerald-600", acento: "bg-emerald-500", anillo: "ring-emerald-500/25", hoja: "#10b981" },
  error: { icono: AlertCircle, burbuja: "from-rose-400 to-rose-600", acento: "bg-rose-500", anillo: "ring-rose-500/30", hoja: "#f43f5e" },
  monedas: { burbuja: "from-amber-200 to-amber-400", acento: "bg-amber-500", anillo: "ring-amber-500/30", hoja: "#f59e0b" },
  arbol: { icono: Droplet, burbuja: "from-sky-400 to-emerald-500", acento: "bg-sky-500", anillo: "ring-sky-500/25", hoja: "#22c55e" },
  regalo: { icono: Gift, burbuja: "from-pink-400 to-rose-500", acento: "bg-pink-500", anillo: "ring-pink-500/25", hoja: "#ec4899" },
  insignia: { icono: Award, burbuja: "from-orange-400 to-amber-500", acento: "bg-orange-500", anillo: "ring-orange-500/25", hoja: "#f97316" },
  ahorro: { icono: PiggyBank, burbuja: "from-teal-400 to-emerald-600", acento: "bg-teal-500", anillo: "ring-teal-500/25", hoja: "#14b8a6" },
  dinero: { icono: Wallet, burbuja: "from-emerald-400 to-teal-600", acento: "bg-emerald-500", anillo: "ring-emerald-500/25", hoja: "#10b981" },
  enviado: { icono: Send, burbuja: "from-violet-400 to-indigo-500", acento: "bg-violet-500", anillo: "ring-violet-500/25", hoja: "#8b5cf6" },
  copiado: { icono: Copy, burbuja: "from-slate-400 to-slate-600", acento: "bg-slate-500", anillo: "ring-slate-500/25", hoja: "#64748b" },
  quitado: { icono: Trash2, burbuja: "from-slate-400 to-slate-600", acento: "bg-slate-500", anillo: "ring-slate-500/25", hoja: "#94a3b8" },
}

/** Adivina qué tipo de aviso es por su texto */
function tonoDe(texto: string, destructivo: boolean): TonoAviso {
  const t = texto.toLowerCase()
  if (destructivo || /^(no se pud|error|faltan|saldo insuficiente)|no se pudo|insuficiente|te pasaste/.test(t)) return "error"
  if (/moneda/.test(t)) return "monedas"
  if (/insignia|tarjeta/.test(t)) return "insignia"
  if (/regal|cofre/.test(t)) return "regalo"
  if (/\bxp\b|árbol|riego|regad|jard[ií]n/.test(t)) return "arbol"
  if (/copiad/.test(t)) return "copiado"
  if (/elimin|retirad|cancelad|rechaz|quitad/.test(t)) return "quitado"
  if (/ahorro|bolsillo|aporte|meta|fondo/.test(t)) return "ahorro"
  if (/pago|abono|préstamo|prestamo|ingreso|gasto|movimiento|deuda|saldo|factura/.test(t)) return "dinero"
  if (/enviad|recordatorio|solicitud|invitaci/.test(t)) return "enviado"
  return "exito"
}

/** Quita el ✓ suelto del texto: el ícono ya lo dice */
function limpiar(n: React.ReactNode) {
  return typeof n === "string" ? n.replace(/\s*✓\s*/g, " ").replace(/\s+—\s*$/, "").trim() : n
}

function textoPlano(n: React.ReactNode): string {
  return typeof n === "string" || typeof n === "number" ? String(n) : ""
}

/** Hojitas que salen de la burbuja cuando el aviso es bueno */
function Hojitas({ color }: { color: string }) {
  const hojas = [
    { x: -30, y: -18, r: -40 }, { x: 26, y: -22, r: 30 }, { x: -24, y: 20, r: -120 },
    { x: 30, y: 16, r: 140 }, { x: 2, y: -30, r: 10 },
  ]
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {hojas.map((h, i) => (
        <motion.svg key={i} viewBox="0 0 12 12" className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -ml-[5px] -mt-[5px]"
          initial={{ x: 0, y: 0, scale: 0, rotate: 0, opacity: 1 }}
          animate={{ x: h.x, y: h.y, scale: [0, 1.1, 0.8], rotate: h.r, opacity: [1, 1, 0] }}
          transition={{ duration: 0.75, delay: 0.18 + i * 0.03, ease: "easeOut" }}>
          <path d="M6 0 C10 2 11 7 6 12 C1 7 2 2 6 0 Z" fill={color} />
        </motion.svg>
      ))}
    </span>
  )
}

function Aviso({ id, titulo, descripcion, tono, duracion, alCerrar, alTocar }: {
  id: string; titulo: React.ReactNode; descripcion: React.ReactNode; tono: TonoAviso; duracion: number; alCerrar: (id: string) => void; alTocar?: () => void
}) {
  const e = ESTILOS[tono]
  const Icono = e.icono
  const esError = tono === "error"

  useEffect(() => {
    vibrar(esError ? "fuerte" : "toque")
    const t = setTimeout(() => alCerrar(id), duracion)
    return () => clearTimeout(t)
  }, [id, duracion, esError, alCerrar])

  return (
    <motion.div
      layout
      role={esError ? "alert" : "status"}
      initial={{ y: -80, scale: 0.85, opacity: 0 }}
      animate={esError
        ? { y: 0, scale: 1, opacity: 1, x: [0, -7, 7, -5, 5, -2, 0] }
        : { y: 0, scale: 1, opacity: 1 }}
      exit={{ y: -60, scale: 0.9, opacity: 0, transition: { duration: 0.22 } }}
      transition={{ type: "spring", stiffness: 420, damping: 28, x: { duration: 0.45, delay: 0.15 } }}
      drag="y"
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0.6, bottom: 0.1 }}
      onDragEnd={(_, info) => { if (info.offset.y < -24 || info.velocity.y < -300) alCerrar(id) }}
      onClick={() => { alCerrar(id); alTocar?.() }}
      className={cn(
        "pointer-events-auto relative w-full cursor-pointer select-none overflow-hidden rounded-[22px] bg-card/95 shadow-xl shadow-black/10 ring-1 backdrop-blur-xl dark:shadow-black/40",
        e.anillo,
      )}
    >
      <div className="flex items-center gap-3 px-3 py-2.5 pr-4">
        <div className="relative h-10 w-10 shrink-0">
          <motion.div
            className={cn("flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br shadow-md", e.burbuja)}
            initial={{ scale: 0, rotate: -90 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 500, damping: 18, delay: 0.08 }}
          >
            {tono === "monedas"
              ? <motion.span initial={{ rotateY: 0 }} animate={{ rotateY: 360 }} transition={{ duration: 0.8, delay: 0.2 }}><MonedaKiri className="h-8 w-8" /></motion.span>
              : Icono && (
                <motion.span initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 600, damping: 14, delay: 0.2 }}>
                  <Icono className="h-5 w-5 text-white" strokeWidth={2.75} />
                </motion.span>
              )}
          </motion.div>
          {!esError && <Hojitas color={e.hoja} />}
        </div>
        <div className="min-w-0 flex-1">
          {titulo && <p className="text-[13px] font-extrabold leading-snug text-foreground">{titulo}</p>}
          {descripcion && <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{descripcion}</p>}
        </div>
        {alTocar && <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white", e.acento)}><ChevronRight className="h-4 w-4" strokeWidth={3} /></span>}
      </div>
      {/* Tiempo que le queda al aviso */}
      <motion.div
        aria-hidden
        className={cn("absolute bottom-0 left-0 h-[3px] rounded-full opacity-70", e.acento)}
        initial={{ width: "100%" }}
        animate={{ width: "0%" }}
        transition={{ duration: duracion / 1000, ease: "linear" }}
      />
    </motion.div>
  )
}

export function Toaster() {
  const { toasts, dismiss } = useToast()
  const cerrar = useRef((id: string) => dismiss(id)).current

  const abiertos = toasts.filter(t => t.open !== false)

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex flex-col items-center gap-2 px-4 pt-[calc(0.75rem+env(safe-area-inset-top,0px))]">
      <div className="w-full max-w-[380px]">
        <AnimatePresence mode="popLayout" initial={false}>
          {abiertos.map(t => {
            const titulo = limpiar(t.title)
            const descripcion = limpiar(t.description)
            const tono = t.tono ?? tonoDe(`${textoPlano(titulo)} ${textoPlano(descripcion)}`, t.variant === "destructive")
            const duracion = t.duration ?? (tono === "error" ? 4500 : descripcion ? 3600 : 2800)
            return (
              <Aviso key={t.id} id={t.id} titulo={titulo} descripcion={descripcion} tono={tono} duracion={duracion} alCerrar={cerrar} alTocar={t.alTocar} />
            )
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}
