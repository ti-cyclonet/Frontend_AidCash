"use client"

/**
 * Apertura de Kiri. El logo se arma solo: la insignia aparece, el brote se
 * dibuja trazo a trazo (la tierra, el tallo y las dos hojas) y le brota una
 * gota dorada; luego el logo se corre a la izquierda y entra el nombre "Kiri
 * Finance" letra por letra y el brote da un saltico. Se queda unos segundos
 * para que se alcance a ver (unos 4,6 s en total); tocar la pantalla la salta. Con "reducir movimiento" se muestra quieto y pasa rápido.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { motion, useReducedMotion } from "framer-motion"
import { tr } from "@/lib/i18n"

// El brote de Kiri (mismo dibujo del ícono Sprout), en trazos para dibujarlo
const TIERRA = "M7 20h10"
const TALLO = "M10 20c5.5-2.5.8-6.4 3-10"
const HOJA_IZQ = "M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"
const HOJA_DER = "M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z"

// Tiempos (segundos)
const T = { insignia: 0.05, tierra: 0.35, tallo: 0.55, hojaIzq: 0.85, hojaDer: 1.0, rocio: 1.4, nombre: 1.55, finance: 1.95, brillo: 2.25, eslogan: 2.35, salida: 4.6 }
const EASE = [0.65, 0, 0.35, 1] as const

export default function SplashScreen() {
  const router = useRouter()
  const reducir = useReducedMotion()
  const [saliendo, setSaliendo] = useState(false)
  const palabraRef = useRef<HTMLDivElement>(null)
  const [anchoPalabra, setAnchoPalabra] = useState(0)
  const irRef = useRef(false)

  const ir = () => {
    if (irRef.current) return
    irRef.current = true
    setSaliendo(true)
    setTimeout(() => router.replace("/login"), 320)
  }

  useLayoutEffect(() => {
    if (palabraRef.current) setAnchoPalabra(palabraRef.current.scrollWidth)
  }, [])

  useEffect(() => {
    router.prefetch("/login")
    const t = setTimeout(ir, (reducir ? 1.1 : T.salida) * 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, reducir])

  // Trazo que se dibuja (o quieto si se reduce el movimiento)
  const dibujar = (retraso: number, duracion = 0.45) => reducir ? {} : {
    initial: { pathLength: 0, opacity: 0 },
    animate: { pathLength: 1, opacity: 1 },
    transition: { pathLength: { duration: duracion, delay: retraso, ease: EASE }, opacity: { duration: 0.01, delay: retraso } },
  }
  // La hoja se rellena apenas termina de dibujarse
  const rellenar = (retraso: number) => reducir ? { style: { fillOpacity: 0.3 } } : {
    initial: { pathLength: 0, opacity: 0, fillOpacity: 0 },
    animate: { pathLength: 1, opacity: 1, fillOpacity: 0.3 },
    transition: {
      pathLength: { duration: 0.45, delay: retraso, ease: EASE },
      opacity: { duration: 0.01, delay: retraso },
      fillOpacity: { duration: 0.35, delay: retraso + 0.4 },
    },
  }
  const desde = (retraso: number) => reducir ? 0 : retraso

  return (
    <motion.div
      onClick={ir}
      className="relative flex h-[100dvh] cursor-pointer select-none flex-col items-center justify-center overflow-hidden bg-kiri-forest"
      animate={saliendo ? { opacity: 0 } : { opacity: 1 }}
      transition={{ duration: 0.3 }}
    >
      {/* Luz de fondo que respira detrás del logo */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -ml-[17rem] -mt-[17rem] rounded-full bg-[radial-gradient(circle,rgba(82,183,136,0.28),transparent_62%)]"
        initial={reducir ? false : { scale: 0.4, opacity: 0 }}
        animate={{ scale: [1, 1.08, 1], opacity: 1 }}
        transition={{ scale: { duration: 3.2, repeat: Infinity, ease: "easeInOut" }, opacity: { duration: 0.8 } }}
      />

      <motion.div
        className="relative flex flex-col items-center"
        animate={saliendo ? { scale: 1.05, y: -6 } : { scale: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeIn" }}
      >
        {/* Logo: insignia + nombre (el nombre se abre y empuja el logo a la izquierda) */}
        <div className="flex items-center" role="img" aria-label={tr("Kiri Finance")}>
          <motion.div
            className="relative h-[5.5rem] w-[5.5rem] shrink-0 rounded-[1.6rem] bg-kiri-sage/45 shadow-2xl shadow-black/25 ring-1 ring-white/10"
            initial={reducir ? false : { scale: 0, rotate: -14, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 320, damping: 17, delay: T.insignia }}
          >
            {/* Cuando el nombre termina de entrar, el brote da un saltico */}
            <motion.div
              className="absolute inset-0"
              initial={false}
              animate={reducir ? undefined : { scale: [1, 1.1, 0.97, 1], rotate: [0, -4, 2, 0] }}
              transition={{ duration: 0.55, delay: T.brillo, ease: "easeInOut" }}
            >
            <svg viewBox="0 0 24 24" className="absolute inset-0 m-auto h-[3.4rem] w-[3.4rem] overflow-visible text-kiri-cream" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <motion.path d={TIERRA} {...dibujar(desde(T.tierra), 0.3)} />
              <motion.path d={TALLO} {...dibujar(desde(T.tallo))} />
              <motion.path d={HOJA_IZQ} fill="currentColor" {...rellenar(desde(T.hojaIzq))} />
              <motion.path d={HOJA_DER} fill="currentColor" {...rellenar(desde(T.hojaDer))} />
              {/* Gota de rocío dorada (la moneda que da el brote) */}
              <motion.circle
                cx={21.4} cy={2.1} r={1.25} fill="#FFD166" stroke="none"
                style={{ transformOrigin: "21.4px 2.1px", transformBox: "view-box" }}
                initial={reducir ? false : { scale: 0, opacity: 0, y: -3 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 480, damping: 14, delay: T.rocio }}
              />
              {/* Destello de la gota */}
              {!reducir && (
                <motion.circle
                  cx={21.4} cy={2.1} r={1.25} fill="none" stroke="#FFD166" strokeWidth={0.5}
                  style={{ transformOrigin: "21.4px 2.1px", transformBox: "view-box" }}
                  initial={{ scale: 1, opacity: 0 }}
                  animate={{ scale: [1, 1, 3.2], opacity: [0, 0.9, 0] }}
                  transition={{ duration: 0.7, delay: T.brillo, ease: "easeOut", times: [0, 0.02, 1] }}
                />
              )}
            </svg>
            </motion.div>
          </motion.div>

          {/* El nombre: su caja crece de 0 a su ancho y así el logo se corre a la izquierda */}
          <motion.div
            className="overflow-hidden"
            initial={reducir ? false : { width: 0 }}
            animate={{ width: anchoPalabra || "auto" }}
            transition={{ duration: 0.6, delay: T.nombre, ease: EASE }}
          >
            <div ref={palabraRef} className="relative flex w-max items-baseline gap-2 whitespace-nowrap pl-4 pr-1">
              <span className="flex text-[2.6rem] font-black leading-none tracking-tight text-white">
                {"Kiri".split("").map((letra, i) => (
                  <motion.span
                    key={i}
                    className="inline-block"
                    initial={reducir ? false : { y: 26, opacity: 0, filter: "blur(6px)" }}
                    animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                    transition={{ type: "spring", stiffness: 380, damping: 22, delay: T.nombre + 0.12 + i * 0.07 }}
                  >
                    {letra}
                  </motion.span>
                ))}
              </span>
              <motion.span
                className="text-[1.55rem] font-semibold leading-none tracking-tight text-kiri-mint"
                initial={reducir ? false : { x: -14, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ duration: 0.45, delay: T.finance, ease: "easeOut" }}
              >
                {tr("Finance")}
              </motion.span>
            </div>
          </motion.div>
        </div>

        <motion.p
          className="mt-5 text-sm font-medium text-white/55"
          initial={reducir ? false : { y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.45, delay: T.eslogan }}
        >
          {tr("Tus finanzas, en orden.")}
        </motion.p>
      </motion.div>
    </motion.div>
  )
}
