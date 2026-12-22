"use client"

/**
 * Árbol Kiri en 3D (Three.js) — reemplaza la parte visual del árbol del Jardín.
 *
 * Es solo la capa visual: nivel, progreso, clima, frutos y gastos hormiga llegan
 * por props desde la página, y todo lo que da XP sigue pasando por el minijuego
 * (useJardinJuego) y el servidor. El motor (./motor) se carga aparte para que
 * Three.js no pese en el resto de la app.
 */
import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { tocarGolpe, tocarHojas, tocarPop, tocarRiego, tocarTrueno, ponerLluvia } from "@/lib/thunder-sound"
import { tr } from "@/lib/i18n"
import type { ClaveHabitante, ClimaArbol, Equipado, EventoIsla, FinanzasIsla, FrutoArbol3D, MotorArbol3D, TipoCofre3D } from "./motor"

export type { ClaveHabitante, ClimaArbol, EventoIsla, FinanzasIsla, FrutoArbol3D, TipoCofre3D }
export interface EventoIslaCola { id: number; tipo: EventoIsla }
export interface GastoHormigaCola { id: number; nombre: string; monto: number }

interface Props {
  /** La página ya tiene el nivel y el clima reales: arranca la intro. La escena se construye antes, mientras cargan los datos. */
  datosListos: boolean
  nivel: number
  progreso: number
  clima: ClimaArbol
  /** Regadera echando agua (botón Regar, ahorro o un amigo que regó) */
  regando: boolean
  /** El riego viene del botón (ya suena por su cuenta) */
  regandoBoton: boolean
  ingreso: boolean
  salud: number
  manzanasArbol: boolean
  /** Avance del fondo de emergencia (0–100): levanta la cerca */
  fondo: number
  /** Ahorro del mes y racha: los habitantes de la isla lo muestran */
  finanzas: FinanzasIsla
  /** Habitantes que el usuario puso en su isla */
  habitantes: string[]
  onHabitante: (clave: ClaveHabitante) => void
  sonido: boolean
  frutos: FrutoArbol3D[] | null
  /** Cambia → sacudida fuerte del combo (tumba las manzanas) */
  sacudida: number
  /** Premio que acaba de dar el servidor: cae como un fruto dorado y se abre */
  premio: { id: number; grande: boolean } | null
  /** El fruto se abrió en este punto de la escena (0–1) */
  onPremioAbierto: (x: number, y: number) => void
  subioNivel: boolean
  gastosHormiga: GastoHormigaCola[]
  /** Cosas que pasaron en la app (ahorro, pago, riego de un amigo…): los habitantes las muestran una vez cada una */
  eventosIsla?: EventoIslaCola[]
  formatAmount: (n: number) => string
  onTap: () => void
  onNubes: () => void
  onCosechar: (indice: number, dorado: boolean, x: number, y: number) => void
  /** WebGL no disponible: la página vuelve al árbol en imágenes */
  onFallo: () => void
  /** Especie, color de hojas y accesorios puestos */
  equipado?: Partial<Equipado>
  /** Cofre pendiente que aparece en la isla (null = ninguno) */
  cofre: TipoCofre3D | null
  /** Tocaron el cofre: la página lo abre en el servidor. true = se abrió (la tapa se abre), false = vuelve a esperar */
  onAbrirCofre: (tipo: TipoCofre3D) => Promise<boolean>
  /** Capullos de la racha que cuelgan del árbol */
  capullos?: number
  /** Cambia → un capullo se abre y sale una mariposa (salvó la racha) */
  capulloAbierto?: number
  onCapullo?: () => void
  /** Capas encima del canvas (mensajes, combo, premio, sonido) */
  children?: ReactNode
}

/**
 * Solo en desarrollo (como "kiri_hora_prueba" del motor): permite revisar el
 * árbol en cualquier nivel, sano y con cualquier clima sin tocar datos.
 *   localStorage kiri_nivel_prueba = "3.5"   (nivel 3 a la mitad)
 *   localStorage kiri_salud_prueba = "100"
 *   localStorage kiri_clima_prueba = "sol" | "nubes" | "tormenta"
 *   localStorage kiri_fondo_prueba = "100"   (cerca del fondo de emergencia)
 *   localStorage kiri_manzanas_prueba = "1"  (frutos colgando aunque ya se sacudió hoy)
 *   localStorage kiri_racha_prueba = "5"     (días de racha: con 5 llegan las mariposas)
 * En producción no hace nada: el nivel sigue saliendo solo de la XP del servidor.
 */
function pruebasDesarrollo(p: Pick<Props, "nivel" | "progreso" | "clima" | "salud" | "fondo" | "manzanasArbol" | "finanzas">) {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") return p
  try {
    const nivelP = Number(localStorage.getItem("kiri_nivel_prueba")), saludP = Number(localStorage.getItem("kiri_salud_prueba"))
    const climaP = localStorage.getItem("kiri_clima_prueba") as ClimaArbol | null
    const nivel = localStorage.getItem("kiri_nivel_prueba") && nivelP >= 1 && nivelP <= 6.99 ? nivelP : null
    return {
      nivel: nivel ? Math.floor(nivel) : p.nivel,
      progreso: nivel ? nivel - Math.floor(nivel) : p.progreso,
      salud: localStorage.getItem("kiri_salud_prueba") && Number.isFinite(saludP) ? saludP : p.salud,
      clima: climaP === "sol" || climaP === "nubes" || climaP === "tormenta" ? climaP : p.clima,
      fondo: localStorage.getItem("kiri_fondo_prueba") ? Number(localStorage.getItem("kiri_fondo_prueba")) : p.fondo,
      manzanasArbol: localStorage.getItem("kiri_manzanas_prueba") === "1" ? true : p.manzanasArbol,
      finanzas: localStorage.getItem("kiri_racha_prueba") ? { ...p.finanzas, racha: Number(localStorage.getItem("kiri_racha_prueba")) } : p.finanzas,
    }
  } catch { return p }
}

function soportaWebGL() {
  try {
    const c = document.createElement("canvas")
    return !!(c.getContext("webgl2") || c.getContext("webgl"))
  } catch {
    return false
  }
}

export function ArbolKiri3D(props: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const motorRef = useRef<MotorArbol3D | null>(null)
  const propsRef = useRef(props)
  propsRef.current = props
  const [listo, setListo] = useState(false)
  const [aviso, setAviso] = useState<{ id: number; texto: string } | null>(null)
  const avisoTimer = useRef<number | null>(null)

  const mostrarAviso = (texto: string, ms: number) => {
    setAviso({ id: Date.now(), texto })
    if (avisoTimer.current) window.clearTimeout(avisoTimer.current)
    avisoTimer.current = window.setTimeout(() => setAviso(null), ms)
  }
  const mostrarAvisoRef = useRef(mostrarAviso)
  mostrarAvisoRef.current = mostrarAviso

  // ── Crear y destruir el motor ─────────────────────────────────────────────
  useEffect(() => {
    let cancelado = false
    let motor: MotorArbol3D | null = null
    const timers = new Set<number>()
    const despues = (ms: number, fn: () => void) => { const id = window.setTimeout(() => { timers.delete(id); fn() }, ms); timers.add(id) }
    if (!soportaWebGL()) { propsRef.current.onFallo(); return }
    import("./motor").then(async ({ crearMotorArbol }) => {
      if (cancelado || !canvasRef.current) return
      const p = propsRef.current
      const suena = () => propsRef.current.sonido
      try {
        motor = await crearMotorArbol(canvasRef.current, {
          equipado: p.equipado,
          habitantes: p.habitantes,
          estado: {
            nivel: p.nivel, progreso: p.progreso, clima: p.clima, 
            regando: p.regando, ingreso: p.ingreso, salud: p.salud, manzanasArbol: p.manzanasArbol, fondo: p.fondo, finanzas: p.finanzas,
          },
          sonidos: {
            hojas: () => { if (suena()) tocarHojas() },
            golpe: () => { if (suena()) tocarGolpe() },
            pop: () => { if (suena()) tocarPop() },
            riego: () => { if (suena() && !propsRef.current.regandoBoton) tocarRiego() },
            trueno: retraso => despues(retraso * 1000, () => { if (suena()) tocarTrueno(0.7 + Math.random() * 0.3) }),
            lluvia: v => ponerLluvia(suena() ? v : 0),
          },
          formatearMonto: n => propsRef.current.formatAmount(n),
          textoProtegido: tr("Protegido"),
          textoHola: tr("¡Hola!"),
          textoAlto: tr("¡Alto!"),
          alTocarArbol: () => propsRef.current.onTap(),
          alTocarNubes: () => propsRef.current.onNubes(),
          alCosechar: (i, dorado, x, y) => propsRef.current.onCosechar(i, dorado, x, y),
          alTocarHormiga: g => mostrarAvisoRef.current(g ? tr("{0} · -{1}", [g.nombre, propsRef.current.formatAmount(g.monto)]) : tr("De paseo"), 2200),
          alTerminarHormigas: (total, frenados) => mostrarAvisoRef.current(frenados > 0
            ? (frenados === 1 ? tr("Tu fondo de emergencia frenó 1 gasto hormiga") : tr("Tu fondo de emergencia frenó {0} gastos hormiga", [frenados]))
            : tr("Hoy se fueron {0} en gastos hormiga", [propsRef.current.formatAmount(total)]), 3200),
          alCompletarCerca: () => mostrarAvisoRef.current(tr("¡Cerca completa! Los gastos hormiga ya no alcanzan tu árbol"), 3200),
          alTocarHabitante: clave => propsRef.current.onHabitante(clave),
          alTocarCapullo: () => propsRef.current.onCapullo?.(),
          alTocarCofre: tipo => {
            propsRef.current.onAbrirCofre(tipo)
              .then(ok => { if (ok) motorRef.current?.abrirCofre(); else motorRef.current?.cancelarCofre() })
              .catch(() => motorRef.current?.cancelarCofre())
          },
        })
      } catch {
        if (!cancelado) propsRef.current.onFallo()
        return
      }
      if (cancelado) { motor.destruir(); motor = null; return }
      motorRef.current = motor
      /* solo en desarrollo: probar a los habitantes desde la consola, p. ej. __kiriIsla("riegoAmigo") */
      if (process.env.NODE_ENV !== "production") (window as unknown as Record<string, unknown>).__kiriIsla = (e: Parameters<MotorArbol3D["eventoIsla"]>[0]) => motorRef.current?.eventoIsla(e)
      setListo(true)
    }).catch(() => { if (!cancelado) propsRef.current.onFallo() })
    return () => {
      cancelado = true
      timers.forEach(id => window.clearTimeout(id))
      motor?.destruir()
      motorRef.current = null
      ponerLluvia(0)
      setListo(false)
    }
  }, [])

  // ── Estado → motor ────────────────────────────────────────────────────────
  const { datosListos, regando, ingreso, frutos, sacudida, subioNivel, gastosHormiga } = props
  const { nivel, progreso, clima, salud, fondo, manzanasArbol, finanzas } = pruebasDesarrollo(props)
  // las finanzas llegan como objeto nuevo en cada render: se comparan por valor
  const claveFinanzas = JSON.stringify(finanzas)
  useEffect(() => {
    motorRef.current?.actualizar({ nivel, progreso, clima, regando, ingreso, salud, manzanasArbol, fondo, finanzas })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, nivel, progreso, clima, regando, ingreso, salud, manzanasArbol, fondo, claveFinanzas])

  // La intro arranca cuando la escena está construida y la página tiene los datos reales
  useEffect(() => {
    if (!listo || !datosListos) return
    motorRef.current?.iniciar({ nivel, progreso, clima, regando, ingreso, salud, manzanasArbol, fondo, finanzas })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, datosListos])

  useEffect(() => { motorRef.current?.ponerFrutos(frutos) }, [listo, frutos])

  // Especie, color y accesorios: se aplican al momento (la clave evita reaplicar por identidad del objeto)
  const claveEquipado = JSON.stringify(props.equipado ?? {})
  useEffect(() => {
    if (props.equipado) motorRef.current?.equipar(props.equipado)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, claveEquipado])

  const { cofre } = props
  useEffect(() => { motorRef.current?.mostrarCofre(cofre) }, [listo, cofre])

  const capullos = props.capullos ?? 0
  useEffect(() => { motorRef.current?.ponerCapullos(capullos) }, [listo, capullos])
  const capulloVisto = useRef(0)
  useEffect(() => {
    if (!listo || !datosListos || !props.capulloAbierto || props.capulloAbierto === capulloVisto.current) return
    capulloVisto.current = props.capulloAbierto
    // después de que el árbol aparece, para que se vea
    const t = window.setTimeout(() => motorRef.current?.abrirCapullo(), 1200)
    return () => window.clearTimeout(t)
  }, [listo, datosListos, props.capulloAbierto])

  const claveHabitantes = props.habitantes.join(",")
  useEffect(() => {
    motorRef.current?.ponerHabitantes(props.habitantes)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, claveHabitantes])

  const sacudidaVista = useRef(sacudida)
  useEffect(() => {
    if (!listo || sacudida === sacudidaVista.current) return
    sacudidaVista.current = sacudida
    motorRef.current?.sacudir(true)
  }, [listo, sacudida])

  // Premio de la sacudida: el fruto dorado cae y, cuando se abre, la página muestra lo ganado
  const premioVisto = useRef(0)
  const { premio } = props
  useEffect(() => {
    if (!listo || !premio || premio.id === premioVisto.current) return
    premioVisto.current = premio.id
    motorRef.current?.premio(premio.grande, (x, y) => propsRef.current.onPremioAbierto(x, y))
  }, [listo, premio])

  useEffect(() => {
    if (!listo || !subioNivel) return
    motorRef.current?.subirNivel()
    const t = window.setTimeout(() => motorRef.current?.subirNivel(), 2600)
    return () => window.clearTimeout(t)
  }, [listo, subioNivel])

  // Cada gasto hormiga nuevo sale como una hormiga (en fila si son varios)
  const gastosVistos = useRef(new Set<number>())
  useEffect(() => {
    if (!listo) return
    const nuevos = gastosHormiga.filter(g => !gastosVistos.current.has(g.id))
    if (!nuevos.length) return
    nuevos.forEach(g => gastosVistos.current.add(g.id))
    motorRef.current?.gastoHormiga(nuevos.map(g => ({ nombre: g.nombre, monto: g.monto })))
  }, [listo, gastosHormiga])

  // Cada evento de la isla se muestra una sola vez (Don Gnomo barre, riega, lleva la moneda…)
  const eventosIsla = props.eventosIsla
  const eventosVistos = useRef(new Set<number>())
  useEffect(() => {
    if (!listo || !datosListos || !eventosIsla) return
    for (const e of eventosIsla) {
      if (eventosVistos.current.has(e.id)) continue
      eventosVistos.current.add(e.id)
      motorRef.current?.eventoIsla(e.tipo)
    }
  }, [listo, datosListos, eventosIsla])

  useEffect(() => () => { if (avisoTimer.current) window.clearTimeout(avisoTimer.current) }, [])

  return (
    <div className="relative w-full overflow-hidden rounded-[18px] bg-[#cfe6e4] dark:bg-[#0f1a14] aspect-[4/5] sm:aspect-[16/11] sm:max-h-[70vh] min-h-[300px]">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block h-full w-full cursor-pointer"
        style={{ touchAction: "pan-y" }}
        role="img"
        aria-label={tr("Tu árbol en 3D. Toca el árbol para sacudirlo; toca el hormiguero para que salga una hormiga; arrastra a los lados para girar.")}
      />
      {/* Mientras se arma la escena: el mismo cielo del canvas con una isla
          quieta (nada de destellos azules) que se desvanece al aparecer el árbol */}
      <div aria-hidden className={`pointer-events-none absolute inset-0 flex items-end justify-center bg-[#cfe6e4] dark:bg-[#0f1a14] transition-opacity duration-500 ${listo && datosListos ? "opacity-0" : "opacity-100"}`}>
        <div className="mb-[18%] flex flex-col items-center">
          <span className="block h-14 w-3 rounded-full bg-[#7a5a3a] dark:bg-[#5c4430]" />
          <span className="-mt-[86px] block h-20 w-20 rounded-full bg-[#5fa86f]/80 dark:bg-[#2f6b44]/80" style={{ animation: "kiriRespira 2.4s ease-in-out infinite" }} />
          <span className="mt-2 block h-5 w-44 rounded-[50%] bg-[#a7c98f] dark:bg-[#24402c]" />
        </div>
      </div>
      {aviso && (
        <div
          key={aviso.id}
          role="status"
          className="absolute left-1/2 top-3 z-40 max-w-[90%] -translate-x-1/2 truncate rounded-xl border border-white/10 bg-slate-900/85 px-3.5 py-1.5 text-center text-xs font-extrabold text-white pointer-events-none"
          style={{ animation: "kiriBubblePop .3s ease" }}
        >
          {aviso.texto}
        </div>
      )}
      {props.children}
    </div>
  )
}
