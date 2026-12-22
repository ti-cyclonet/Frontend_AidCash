"use client"

/**
 * Lo que sale del cofre, en grande: el cofre abierto con su diseño (el mismo
 * modelo de la isla), un destello que se expande desde el centro,
 * rayos de luz girando y el premio que sube y crece hasta llenar la pantalla
 * (el accesorio armado con los mismos modelos de la isla, o el ícono del árbol,
 * color o habitante) con las monedas contando. Se cierra al tocar.
 */
import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Bird, Palette, TreeDeciduous } from "lucide-react"
import type { TipoCosmetico } from "@/lib/api-client"
import { COFRE_INFO, esGrupo, nombreArticulo, VistaAccesorio, type TipoCofre } from "@/components/jardin/tienda/TiendaSheet"
import { VistaCofre } from "@/components/jardin/VistaCofre"
import { MonedaKiri } from "@/components/iconos/MonedaKiri"
import { tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export interface PremioDeCofre {
  tipo: TipoCofre
  monedas: number
  articulo: { tipo: TipoCosmetico; clave: string } | null
}

const LUZ: Record<TipoCofre, { centro: string; rayo: string; texto: string; fondo: string }> = {
  comun: { centro: "rgba(253,224,140,0.95)", rayo: "rgba(253,211,77,0.35)", texto: "text-amber-200", fondo: "from-[#5a3413]/95 via-[#24150a]/95 to-[#0d0906]/95" },
  raro: { centro: "rgba(125,195,255,0.95)", rayo: "rgba(125,180,255,0.35)", texto: "text-sky-200", fondo: "from-[#16409c]/95 via-[#0b1c4a]/95 to-[#060b1c]/95" },
  legendario: { centro: "rgba(255,236,140,1)", rayo: "rgba(255,200,60,0.45)", texto: "text-yellow-200", fondo: "from-[#5a24ad]/95 via-[#24104d]/95 to-[#0c0618]/95" },
}

const ICONO: Partial<Record<TipoCosmetico, typeof Bird>> = { especie: TreeDeciduous, color: Palette, habitante: Bird }

export function PremioCofre({ premio, onCerrar }: { premio: PremioDeCofre | null; onCerrar: () => void }) {
  const reducir = useReducedMotion()
  const [cuenta, setCuenta] = useState(0)

  useEffect(() => {
    if (!premio) return
    if (reducir) { setCuenta(premio.monedas); return }
    setCuenta(0)
    const t0 = performance.now() + 700, dur = 900
    let raf = 0
    const paso = (t: number) => {
      const p = Math.max(0, Math.min(1, (t - t0) / dur))
      setCuenta(Math.round(premio.monedas * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(paso)
    }
    raf = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(raf)
  }, [premio, reducir])

  // Fuera de la página: así tapa toda la pantalla aunque un contenedor tenga transform
  if (typeof document === "undefined") return null
  return createPortal(
    <AnimatePresence>
      {premio && (() => {
        const luz = LUZ[premio.tipo]
        const art = premio.articulo
        const Icono = art ? ICONO[art.tipo] : undefined
        return (
          <motion.div key="premio-cofre" role="dialog" aria-label={tr("Premio del cofre")} onClick={onCerrar}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}
            className={cn("fixed inset-0 z-[95] flex flex-col items-center justify-center overflow-hidden bg-gradient-to-b px-6 cursor-pointer", luz.fondo)}>
            {/* destello que se expande */}
            <motion.div className="absolute left-1/2 top-1/2 h-40 w-40 -ml-20 -mt-20 rounded-full"
              style={{ background: `radial-gradient(circle, ${luz.centro} 0%, transparent 70%)` }}
              initial={{ scale: 0, opacity: 1 }} animate={{ scale: reducir ? 3 : [0, 7, 4.5], opacity: [1, 0.9, 0.55] }}
              transition={{ duration: 0.9, ease: "easeOut" }} />
            {/* rayos de luz */}
            {!reducir && (
              <motion.div className="absolute left-1/2 top-1/2 h-[140vmax] w-[140vmax]"
                style={{ x: "-50%", y: "-50%", background: `repeating-conic-gradient(from 0deg, transparent 0deg, ${luz.rayo} 7deg, transparent 14deg, transparent 24deg)`, maskImage: "radial-gradient(circle, black 0%, transparent 45%)", WebkitMaskImage: "radial-gradient(circle, black 0%, transparent 45%)" }}
                initial={{ opacity: 0, rotate: 0 }} animate={{ opacity: 1, rotate: 360 }}
                transition={{ opacity: { delay: 0.3, duration: 0.6 }, rotate: { duration: 30, repeat: Infinity, ease: "linear" } }} />
            )}

            <motion.p initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}
              className={cn("relative text-[12px] font-black uppercase tracking-[0.2em]", luz.texto)}>
              {tr(COFRE_INFO[premio.tipo].nombre)}
            </motion.p>

            {/* el premio sale del cofre (abajo) y crece */}
            <motion.div className="relative z-10 mt-4"
              initial={{ y: 260, scale: 0.15, rotate: -12, opacity: 0 }} animate={{ y: 0, scale: 1, rotate: 0, opacity: 1 }}
              transition={{ delay: 0.2, type: "spring", stiffness: 140, damping: 13 }}>
              {art ? (
                <div className="h-44 w-44 rounded-[32px] bg-white/95 dark:bg-zinc-900/95 p-3 shadow-[0_0_60px_rgba(255,255,255,0.35)]">
                  {esGrupo(art.tipo)
                    ? <VistaAccesorio grande tipo={art.tipo} clave={art.clave} className="h-full w-full rounded-[24px]" />
                    : <div className="h-full w-full rounded-[28px] bg-gradient-to-b from-emerald-100 to-emerald-300/60 flex items-center justify-center">
                        {Icono && <Icono className="h-24 w-24 text-emerald-700" strokeWidth={1.4} />}
                      </div>}
                </div>
              ) : (
                <motion.div animate={reducir ? undefined : { rotateY: [0, 360] }} transition={{ delay: 0.5, duration: 1.2 }} style={{ transformStyle: "preserve-3d" }}>
                  <MonedaKiri className="h-36 w-36 drop-shadow-[0_0_40px_rgba(251,191,36,0.6)]" />
                </motion.div>
              )}
            </motion.div>

            {/* el cofre abierto, de donde salió */}
            <motion.div className="relative -mt-10"
              initial={{ y: 40, scale: 0.6, opacity: 0 }} animate={{ y: 0, scale: [0.6, 1.08, 1], opacity: 1 }} transition={{ duration: 0.45, ease: "easeOut" }}>
              <VistaCofre tipo={premio.tipo} abierto grande className="h-60 w-60 drop-shadow-[0_16px_20px_rgba(0,0,0,.45)]" />
            </motion.div>

            <motion.div className="relative mt-1 text-center" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
              {art && <p className="text-2xl font-black text-white">{nombreArticulo(art.tipo, art.clave)}</p>}
              {art && <p className="text-[12px] text-white/70">{tr("Ya está en tu inventario de la tienda")}</p>}
              {premio.monedas > 0 && (
                <p className={cn("mt-2 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 font-black text-white", art ? "text-lg" : "text-4xl")}>
                  <MonedaKiri className={art ? "h-5 w-5" : "h-8 w-8"} brillo={false} />+{cuenta}
                  <span className="text-[12px] font-bold text-white/70">{tr("monedas")}</span>
                </p>
              )}
            </motion.div>

            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4 }} className="relative mt-6 text-[12px] text-white/60">
              {tr("Toca para seguir")}
            </motion.p>
          </motion.div>
        )
      })()}
    </AnimatePresence>,
    document.body,
  )
}
