"use client"

/**
 * Un movimiento del banco por confirmar. Cuenta qué pasó con un dibujo y una
 * frase, y deja lo que Kiri entendió (categoría, con qué pagó, fecha) en fichas
 * que se tocan solo para corregirlas, de a una. Si falta un dato, esa pregunta
 * ya sale abierta. Lo que se cambie se recuerda para ese mismo comercio.
 *
 * Lo que se pagó a crédito (tarjeta, Addi, RappiCard…) no sale de la billetera:
 * va a la tarjeta o crédito que tenga en Kiri. También reconoce los avances y
 * el pago de una deuda o de un gasto fijo (que se elige de los suyos), sugiere como sueldo lo que se parece al sueldo base y,
 * si lo mandó alguien que le debía plata, se lo descuenta de ese préstamo.
 */
import { useEffect, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "framer-motion"
import {
  ArrowDownLeft, ArrowLeftRight, Banknote, Bike, Bug, Building2, Bus, CalendarClock, CalendarDays, Car, Check, ChevronDown, Clapperboard, Coffee, CreditCard, Dumbbell, Fuel,
  GraduationCap, HandCoins, HeartPulse, HelpCircle, Home, Landmark, Laptop, Lightbulb, Loader2, Minus, ParkingCircle, PawPrint, Pencil, Pill, Plane, Plus,
  Scissors, Shirt, ShoppingBag, ShoppingCart, Sparkles, Tv, User, UtensilsCrossed, Wallet, Wine, Wrench, X, type LucideIcon,
} from "lucide-react"
import type { BudgetCategory, Deudor, MovimientoBanco } from "@/lib/api-client"
import type { Debt } from "@/lib/types"
import { isCreditCard } from "@/lib/debt-utils"
import { Segmentado, type Atajo } from "@/components/formularios/Campos"
import { IconoCategoria } from "@/components/iconos/IconoKiri"
import { useCategoriaSugerida } from "@/hooks/use-budget-categories"
import { esGastoHormiga } from "@/lib/hormiga"
import { vibrar } from "@/lib/nativo"
import { localeFecha, tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { AsiQueda, ElegirObligacion, obligacionElegida, resolverPago, type Fuentes, type Obligacion } from "./PagoDeObligacion"
import { BajaLoQueDebe, ElegirDeudor } from "./PagoDePrestamo"
import { BOTON, BOTON_SUAVE, TARJETA, Viaje, type PuntoViaje } from "./Viaje"

/** Una compra, un avance (entra plata y queda la deuda) o el pago de una deuda, de un gasto fijo o de lo que le prestaron en Social */
export type ModoMovimiento = "compra" | "avance" | "pago" | "fijo" | "prestamo"

/** Lo que el usuario va a registrar (empieza con lo que propone Kiri) */
export interface Borrador {
  nombre: string
  categoriaId: string | null
  /** Registrar creando la categoría que propone Kiri (m.categoriaNueva) */
  crearCategoria: boolean
  esHormiga: boolean
  modo: ModoMovimiento
  /** La compra fue a crédito: no sale de la billetera */
  aCredito: boolean
  /** Tarjeta o crédito de la compra o el avance, o la deuda que se pagó */
  creditoId: string | null
  cuotas: number
  /** El gasto fijo o el préstamo de Social que se pagó */
  fijoId: string | null
  prestamoId: string | null
  /** Ese pago ya estaba en Kiri / con esto quedó pagada la cuota (null = lo que proponga Kiri) */
  yaAnotado: boolean | null
  cuotaCompleta: boolean | null
  /** "prestamo": le pagaron algo que había prestado */
  tipoIngreso: "salario" | "extra" | "prestamo"
  /** Quién le pagó (Deudor.clave) */
  deudorClave: string | null
  /** Cuándo pasó de verdad (ISO): con esa fecha queda en el historial */
  fecha: string
}

/** En cuáles de sus deudas se puede registrar, según lo que fue */
export function creditosPara(modo: ModoMovimiento, deudas: Debt[]): Debt[] {
  const vivas = deudas.filter(d => d.estado !== "saldada")
  if (modo === "avance") return vivas.filter(d => d.tipoDeuda === "TARJETA_CREDITO")
  if (modo === "compra" || modo === "fijo") return vivas.filter(isCreditCard)
  return [...vivas].sort((a, b) => Number(isCreditCard(b)) - Number(isCreditCard(a)))
}

export function borradorInicial(m: MovimientoBanco): Borrador {
  return {
    nombre: m.nombreSugerido ?? "",
    categoriaId: m.budgetCategoryId,
    crearCategoria: !m.budgetCategoryId && !!m.categoriaNueva,
    esHormiga: m.esHormiga ?? (m.tipo === "gasto" && esGastoHormiga(m.nombreSugerido ?? "", m.monto)),
    modo: m.operacion === "avance" ? "avance" : m.operacion === "pago_credito" ? "pago" : "compra",
    aCredito: m.tipo === "gasto" && (m.medio === "tarjeta_credito" || !!m.creditoSugeridoId),
    creditoId: m.creditoSugeridoId ?? null,
    cuotas: m.cuotas ?? 1,
    fijoId: null, prestamoId: null, yaAnotado: null, cuotaCompleta: null,
    tipoIngreso: m.prestamo ? "prestamo" : m.nomina ? "salario" : "extra",
    deudorClave: m.prestamo?.clave ?? null,
    fecha: m.fecha,
  }
}

/** El pago que Kiri sugiere ya estaba registrado (y no se eligió a otra persona) */
export const pagoYaAnotado = (m: MovimientoBanco, b: Borrador): string | null => b.tipoIngreso === "prestamo" && b.deudorClave === m.prestamo?.clave ? m.prestamo.yaAnotadoId : null

/** Qué falta para poder registrarlo (null = está listo) */
export function loQueFalta(m: MovimientoBanco, b: Borrador): "nombre" | "credito" | "obligacion" | "persona" | null {
  if (m.tipo !== "gasto") return b.tipoIngreso === "prestamo" && !b.deudorClave ? "persona" : null
  if (b.modo === "compra" && !b.nombre.trim()) return "nombre"
  if (!(b.modo === "pago" ? b.creditoId : b.modo === "fijo" ? b.fijoId : b.modo === "prestamo" ? b.prestamoId : true)) return "obligacion"
  return (b.modo === "avance" || (b.modo !== "pago" && b.modo !== "prestamo" && b.aCredito)) && !b.creditoId ? "credito" : null
}

/** Mismas claves que RUBROS en Backend_AidCash/src/lib/movimientos-correo/comercios.ts */
const RUBROS = (): Record<string, [LucideIcon, string]> => ({
  restaurante: [UtensilsCrossed, tr("Restaurante")], cafe: [Coffee, tr("Café y panadería")], domicilio: [Bike, tr("Domicilio")],
  mercado: [ShoppingCart, tr("Mercado")], licores: [Wine, tr("Bar o licores")], gasolina: [Fuel, tr("Gasolina")], transporte: [Bus, tr("Transporte")],
  parqueadero: [ParkingCircle, tr("Parqueadero")], peaje: [Car, tr("Peaje")], taller: [Wrench, tr("Taller y repuestos")], farmacia: [Pill, tr("Droguería")],
  salud: [HeartPulse, tr("Salud")], ropa: [Shirt, tr("Ropa y calzado")], compras: [ShoppingBag, tr("Compras")], tecnologia: [Laptop, tr("Tecnología")],
  hogar: [Home, tr("Casa y ferretería")], arriendo: [Building2, tr("Arriendo")], servicios: [Lightbulb, tr("Servicios")], entretenimiento: [Clapperboard, tr("Entretenimiento")],
  suscripcion: [Tv, tr("Suscripción")], educacion: [GraduationCap, tr("Educación")], mascotas: [PawPrint, tr("Mascotas")], deporte: [Dumbbell, tr("Deporte")],
  viajes: [Plane, tr("Viajes")], belleza: [Scissors, tr("Cuidado personal")], deuda: [HandCoins, tr("Pago de deuda")], retiro: [Banknote, tr("Retiro en cajero")],
  persona: [User, tr("Envío a una persona")],
})

const ATAJOS = (): Atajo[] => [
  { t: tr("Almuerzo"), icono: UtensilsCrossed, color: "#f97316" }, { t: tr("Mercado"), icono: ShoppingCart, color: "#10b981" },
  { t: tr("Gasolina"), icono: Fuel, color: "#64748b" }, { t: tr("Transporte"), icono: Bus, color: "#3b82f6" },
  { t: tr("Café"), icono: Coffee, color: "#a16207" }, { t: tr("Domicilio"), icono: Bike, color: "#ef4444" },
  { t: tr("Farmacia"), icono: Pill, color: "#ec4899" }, { t: tr("Ropa"), icono: Shirt, color: "#8b5cf6" },
]

/** "hoy", "ayer", "hace 6 días" */
export function haceCuanto(fecha: Date): string {
  const dia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const n = Math.round((dia(new Date()) - dia(fecha)) / 864e5)
  return n <= 0 ? tr("hoy") : n === 1 ? tr("ayer") : tr("hace {0} días", [n])
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

type Panel = "persona" | "nombre" | "categoria" | "pago" | "obligacion" | "otra"

export function TarjetaMovimiento({ m, b, onCambio, categorias, fuentes, deudores, formatAmount, onRegistrar, onDescartar, onCrearCredito, onEntreMisCuentas }: {
  m: MovimientoBanco
  b: Borrador
  onCambio: (cambio: Partial<Borrador>) => void
  categorias: BudgetCategory[]
  /** Sus deudas, gastos fijos y lo que debe en Social */
  fuentes: Fuentes
  /** A quiénes les prestó y cuánto le deben */
  deudores: Deudor[]
  formatAmount: (n: number) => string
  onRegistrar: (m: MovimientoBanco) => Promise<boolean>
  onDescartar: (m: MovimientoBanco) => Promise<void>
  /** Agrega a Kiri la tarjeta con la que se pagó y la deja elegida */
  onCrearCredito: (m: MovimientoBanco) => Promise<void>
  /** No fue gasto ni ingreso: pasó de una cuenta suya a otra */
  onEntreMisCuentas: (m: MovimientoBanco) => Promise<void>
}) {
  const { deudas } = fuentes
  const esGasto = m.tipo === "gasto"
  const esCompra = esGasto && b.modo === "compra"
  // Pagó algo que ya tenía en Obligaciones o en Social: no es un gasto nuevo
  const esPago = esGasto && b.modo !== "compra" && b.modo !== "avance"
  const obligacion = esPago ? obligacionElegida(b, fuentes) : null
  const pagoAnotado = !!obligacion && resolverPago(m, b, obligacion).yaAnotado
  // Con qué se pagó solo se pregunta en una compra o un gasto fijo
  const conQuePago = esCompra || (b.modo === "fijo" && esGasto && !pagoAnotado)
  const conCredito = esGasto && (b.modo === "avance" || (conQuePago && b.aCredito))
  const falta = loQueFalta(m, b)
  const esPrestamo = !esGasto && b.tipoIngreso === "prestamo"
  const deudor = esPrestamo ? deudores.find(d => d.clave === b.deudorClave) ?? null : null
  const yaAnotado = !!pagoYaAnotado(m, b)
  const quien = deudor?.persona ?? (yaAnotado ? m.prestamo!.persona : "")

  // Una sola cosa abierta a la vez; si le falta un dato, arranca justo ahí
  const [panel, setPanel] = useState<Panel | null>(falta === "credito" ? "pago" : falta)
  const [tabPago, setTabPago] = useState<"deuda" | "fijo">(b.modo === "fijo" ? "fijo" : "deuda")
  const [verTexto, setVerTexto] = useState(false)
  const abrir = (p: Panel) => { vibrar("toque"); setPanel(x => x === p ? null : p) }
  const [ocupado, setOcupado] = useState<"si" | "no" | null>(null)
  const [aviso, setAviso] = useState(0)
  const [creando, setCreando] = useState(false)
  const fechaRef = useRef<HTMLInputElement>(null)
  const cuando = new Date(b.fecha)
  const creditos = esGasto ? creditosPara(b.modo, deudas) : []
  const elegido = creditos.find(c => c.id === b.creditoId)
  const categoria = categorias.find(c => c.id === b.categoriaId)
  const [Icono, rubro] = RUBROS()[m.rubro ?? ""] ?? [ShoppingBag, null]

  const cambiarFecha = (v: string) => {
    const [a, mes, d] = v.split("-").map(Number)
    if (!a || !mes || !d) return
    const nueva = new Date(cuando)
    nueva.setFullYear(a, mes - 1, d)
    onCambio({ fecha: (nueva > new Date() ? new Date() : nueva).toISOString() })
  }
  /** Pasa a otro modo conservando el crédito solo si también sirve ahí */
  const cambiarModo = (modo: ModoMovimiento, aCredito = b.aCredito) => {
    const sirven = creditosPara(modo, deudas)
    // Viene de pagar una deuda: esa no es con la que se pagó
    const creditoId = sirven.some(c => c.id === b.creditoId) ? b.creditoId : sirven.length === 1 ? sirven[0].id : null
    onCambio({ modo, aCredito, creditoId: b.modo === "pago" && !aCredito ? null : creditoId })
    setPanel(modo !== "avance" && !aCredito && modo === "compra" && !b.nombre.trim() ? "nombre" : "pago")
  }
  /** Fue el pago de esta deuda o gasto fijo */
  const elegirObligacion = (o: Obligacion) => {
    vibrar("toque")
    const limpio = { fijoId: null, prestamoId: null, yaAnotado: null, cuotaCompleta: null }
    if (o.tipo === "deuda") onCambio({ ...limpio, modo: "pago", aCredito: false, creditoId: o.id })
    else if (o.tipo === "prestamo") onCambio({ ...limpio, modo: "prestamo", aCredito: false, creditoId: null, prestamoId: o.id })
    else {
      // Si el banco no dijo con qué, se propone la tarjeta que tiene vinculada
      const conTarjeta = b.modo !== "pago" && b.aCredito ? b.creditoId : null
      const tarjeta = conTarjeta ?? (!m.medio && !b.aCredito ? deudas.find(d => d.id === o.tarjetaVinculadaId && d.estado !== "saldada")?.id ?? null : null)
      onCambio({ ...limpio, modo: "fijo", fijoId: o.id, aCredito: (b.modo !== "pago" && b.aCredito) || !!tarjeta, creditoId: tarjeta })
    }
    setPanel(null)
  }
  const verObligaciones = (tab: "deuda" | "fijo") => { vibrar("toque"); setTabPago(tab); setPanel("obligacion") }

  // Al escribir otro nombre, la categoría y lo de hormiga se ajustan solos
  // mientras no los haya tocado a mano
  const [editado, setEditado] = useState(false)
  const aMano = useRef({ categoria: false, hormiga: false })
  const sugerida = useCategoriaSugerida(esGasto && editado ? b.nombre : "")
  useEffect(() => {
    if (sugerida && !aMano.current.categoria) onCambio({ categoriaId: sugerida.categoryId, crearCategoria: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sugerida])

  const cambiarNombre = (nombre: string) => {
    setEditado(true)
    // Si el rubro ya dijo que no es hormiga (gasolina, mercado…), se respeta
    onCambio({ nombre, ...(!aMano.current.hormiga && !m.rubro ? { esHormiga: esGastoHormiga(nombre, m.monto) } : {}) })
  }
  const elegirCategoria = (id: string | null, crear = false) => {
    aMano.current.categoria = true
    onCambio({ categoriaId: id, crearCategoria: crear })
  }

  const registrar = async () => {
    // Le falta algo: se abre esa pregunta y se sacude para que la vea
    if (falta) { setPanel(falta === "credito" ? "pago" : falta); setAviso(n => n + 1); vibrar("fuerte"); return }
    setOcupado("si")
    vibrar("toque")
    if (!(await onRegistrar(m))) setOcupado(null)
  }

  // ── El viaje de la plata ──
  const VERDE = "#2d6a4f", MORADO = "#7c3aed"
  const billetera = (detalle: string): PuntoViaje => ({ icono: Wallet, titulo: tr("Tu billetera"), detalle, color: VERDE })
  const deuda = (detalle: string): PuntoViaje => elegido
    ? { icono: CreditCard, titulo: elegido.nombre, detalle, color: MORADO }
    : { icono: CreditCard, titulo: tr("¿Cuál tarjeta?"), detalle: tr("Elígela abajo"), color: MORADO, punteado: true }
  const lugar: PuntoViaje = b.nombre.trim()
    ? { icono: Icono, titulo: rubro ?? tr("Gasto"), detalle: categoria && categoria.nombre !== rubro ? categoria.nombre : m.banco, color: categoria?.color ?? "#e11d48" }
    : { icono: HelpCircle, titulo: tr("¿En qué fue?"), detalle: m.banco, color: "#e11d48", punteado: true }
  const persona: PuntoViaje = quien
    ? { icono: User, titulo: quien, detalle: m.banco, color: "#0ea5e9" }
    : { icono: HelpCircle, titulo: tr("¿Quién te pagó?"), detalle: tr("Elígelo abajo"), color: "#0ea5e9", punteado: true }
  const loPagado: PuntoViaje = !obligacion
    ? { icono: HelpCircle, titulo: tr("¿Qué pagaste?"), detalle: tr("Elígelo abajo"), color: MORADO, punteado: true }
    : { icono: obligacion.icono, titulo: obligacion.nombre, detalle: obligacion.tipo === "fijo" ? tr("Gasto fijo") : tr("Baja tu deuda"), color: obligacion.color }
  const [de, a] = esPrestamo ? [persona, billetera(tr("Vuelve a ti"))] : !esGasto ? [{ icono: Landmark, titulo: m.banco, detalle: m.ultimos4 ? `*${m.ultimos4}` : tr("Te llegó"), color: "#0ea5e9" }, billetera(tr("Entra"))]
    : b.modo === "avance" ? [deuda(tr("Queda como deuda")), billetera(tr("Entra"))]
    : esPago ? [conCredito ? deuda(tr("Se suma a tu deuda")) : billetera(pagoAnotado ? tr("Ya había salido") : tr("Sale")), loPagado]
    : [b.aCredito ? deuda(tr("Se suma a tu deuda")) : billetera(tr("Sale")), lugar]

  const frase = esPrestamo ? tr("Te pagó lo que le prestaste") : !esGasto ? tr("Te llegó de")
    : b.modo === "avance" ? tr("Sacaste un avance en efectivo")
    : b.modo === "fijo" ? tr("Pagaste tu gasto fijo")
    : b.modo === "prestamo" ? tr("Le pagaste lo que te prestó")
    : b.modo === "pago" ? (!obligacion || obligacion.esLinea ? tr("Pagaste tu tarjeta o crédito") : tr("Pagaste tu deuda")) : tr("Gastaste en")

  const pago = !elegido ? tr("¿Cuál tarjeta?") : b.cuotas > 1 ? tr("{0} · {1} cuotas", [elegido.nombre, b.cuotas]) : elegido.nombre

  return (
    <div className={cn(TARJETA, "space-y-4")}>
      <Viaje de={de} a={a} />

      {/* Qué pasó, en una frase */}
      <div className="text-center">
        <p className={cn("text-3xl font-black tabular-nums leading-tight", !esGasto && "text-kiri-emerald dark:text-emerald-400")}>{!esGasto && "+"}{formatAmount(m.monto)}</p>
        <p className="mt-0.5 text-[14px] text-muted-foreground">{frase}</p>
        {esPrestamo && (
          <button type="button" onClick={() => abrir("persona")} aria-expanded={panel === "persona"}
            className="mx-auto mt-0.5 flex max-w-full items-center justify-center gap-1.5 rounded-xl px-2 py-0.5 text-lg font-black leading-tight transition-colors hover:bg-muted/60">
            <span className={cn("truncate", !quien && "text-rose-600 dark:text-rose-400")}>{quien || tr("¿Quién te pagó?")}</span>
            <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </button>
        )}
        {esPago && (
          <button type="button" onClick={() => { if (panel !== "obligacion") setTabPago(b.modo === "fijo" ? "fijo" : "deuda"); abrir("obligacion") }} aria-expanded={panel === "obligacion"}
            className="mx-auto mt-0.5 flex max-w-full items-center justify-center gap-1.5 rounded-xl px-2 py-0.5 text-lg font-black leading-tight transition-colors hover:bg-muted/60">
            <span className={cn("truncate", !obligacion && "text-rose-600 dark:text-rose-400")}>{obligacion?.nombre ?? tr("¿Qué pagaste?")}</span>
            <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </button>
        )}
        {(esCompra || (!esGasto && !esPrestamo)) && (
          <button type="button" onClick={() => abrir("nombre")} aria-expanded={panel === "nombre"}
            className="mx-auto mt-0.5 flex max-w-full items-center justify-center gap-1.5 rounded-xl px-2 py-0.5 text-lg font-black leading-tight transition-colors hover:bg-muted/60">
            <span className={cn("truncate", !b.nombre.trim() && "text-rose-600 dark:text-rose-400")}>{b.nombre.trim() || (esGasto ? tr("¿En qué fue?") : tr("¿De quién?"))}</span>
            <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </button>
        )}
      </div>

      {/* Un ingreso solo pregunta esto */}
      {!esGasto && (
        <div className="space-y-1.5">
          {/* "Me pagaron" solo si le prestó a alguien */}
          <Segmentado className="[&_button]:px-1 [&_span]:whitespace-nowrap" valor={b.tipoIngreso} onChange={v => {
            onCambio({ tipoIngreso: v, ...(v === "prestamo" && !b.deudorClave && deudores.length === 1 ? { deudorClave: deudores[0].clave } : {}) })
            setPanel(v === "prestamo" && !b.deudorClave && deudores.length > 1 ? "persona" : null)
          }} opciones={deudores.length || m.prestamo ? [
            { v: "salario", t: tr("Mi sueldo") }, { v: "extra", t: tr("Plata extra") }, { v: "prestamo", t: tr("Me pagaron") },
          ] : [
            { v: "salario", t: tr("Es mi sueldo"), icono: Wallet }, { v: "extra", t: tr("Es plata extra"), icono: Sparkles },
          ]} />
          {m.nomina && b.tipoIngreso === "salario" && <p className="text-center text-[11.5px] text-muted-foreground">{m.nomina === "texto" ? tr("Tu banco dice que es la nómina.") : tr("Se parece a tu sueldo. Si no es, cámbialo.")}</p>}
        </div>
      )}
      {esPrestamo && <BajaLoQueDebe m={m} deudor={deudor} yaAnotado={yaAnotado} formatAmount={formatAmount} />}

      {obligacion && <AsiQueda m={m} b={b} o={obligacion} onCambio={onCambio} formatAmount={formatAmount} />}

      {/* Lo que Kiri entendió: se toca solo lo que haya que corregir */}
      <div className="flex flex-wrap justify-center gap-2">
        {esCompra && (
          <Ficha icono={<IconoCategoria icono={categoria?.icono ?? "tag"} className="h-4 w-4" color={categoria?.color ?? "#94a3b8"} />}
            texto={b.crearCategoria && m.categoriaNueva ? m.categoriaNueva.nombre : categoria?.nombre ?? tr("Sin categoría")} abierta={panel === "categoria"} onClick={() => abrir("categoria")}
            extra={b.esHormiga ? <Bug className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" /> : undefined} />
        )}
        {conQuePago && !b.aCredito && <Ficha icono={<Wallet className="h-4 w-4 text-kiri-emerald" />} texto={tr("De mi plata")} abierta={panel === "pago"} onClick={() => abrir("pago")} />}
        {conCredito && <Ficha icono={<CreditCard className="h-4 w-4 text-violet-600 dark:text-violet-400" />} texto={pago} falta={!elegido} abierta={panel === "pago"} onClick={() => abrir("pago")} />}
        <span className="relative">
          <Ficha icono={<CalendarDays className="h-4 w-4 text-sky-600 dark:text-sky-400" />} etiqueta={tr("Cambiar la fecha")}
            texto={`${cuando.toLocaleDateString(localeFecha(), { weekday: "short", day: "numeric", month: "short", ...(cuando.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) })} · ${haceCuanto(cuando)}`}
            onClick={() => { const i = fechaRef.current; if (!i) return; try { i.showPicker() } catch { i.focus() } }} />
          <input ref={fechaRef} type="date" tabIndex={-1} aria-hidden value={ymd(cuando)} max={ymd(new Date())} onChange={e => cambiarFecha(e.target.value)}
            className="pointer-events-none absolute bottom-0 left-3 h-px w-px opacity-0" />
        </span>
      </div>

      {/* La pregunta abierta (una a la vez) */}
      <AnimatePresence initial={false} mode="wait">
        {panel && (
          <motion.div key={panel} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }} className="overflow-hidden">
            <motion.div key={aviso} animate={aviso ? { x: [0, -7, 7, -4, 4, 0] } : undefined} transition={{ duration: 0.4 }}
              className={cn("relative space-y-3 rounded-2xl p-3.5 [&>*:nth-child(2)]:!mt-0", aviso && falta ? "bg-rose-500/10" : "bg-muted/40")}>
              <button type="button" onClick={() => { vibrar("toque"); setPanel(null) }} aria-label={tr("Cerrar")}
                className="absolute right-1.5 top-1.5 z-10 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground"><X className="h-4 w-4" /></button>
              {panel === "obligacion" && (
                <>
                  <Pregunta>{tr("¿Qué pagaste?")}</Pregunta>
                  <ElegirObligacion m={m} b={b} fuentes={fuentes} tab={b.aCredito && b.modo !== "pago" ? "fijo" : tabPago} onTab={setTabPago} conDeudas={!b.aCredito || b.modo === "pago"}
                    elegida={obligacion} onElegir={elegirObligacion} formatAmount={formatAmount} />
                </>
              )}

              {panel === "persona" && (
                <>
                  <Pregunta>{tr("¿Quién te pagó?")}</Pregunta>
                  <ElegirDeudor deudores={deudores} clave={b.deudorClave} formatAmount={formatAmount} onElegir={clave => { vibrar("toque"); onCambio({ deudorClave: clave }); setPanel(null) }} />
                </>
              )}

              {panel === "nombre" && (
                <>
                  <Pregunta>{esGasto ? tr("¿En qué fue este gasto?") : tr("¿De quién o de qué llegó?")}</Pregunta>
                  {esGasto && !m.nombreSugerido && (
                    <div className="grid grid-cols-4 gap-2">
                      {ATAJOS().map((x, i) => (
                        <motion.button key={x.t} type="button" onClick={() => cambiarNombre(x.t)} whileTap={{ scale: 0.9 }}
                          initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.05 + i * 0.03, type: "spring", stiffness: 420, damping: 20 }}
                          className={cn("flex flex-col items-center gap-1 rounded-2xl p-1.5 text-[10.5px] font-bold transition-colors", b.nombre === x.t ? "bg-kiri-emerald/15 text-kiri-emerald ring-2 ring-kiri-emerald" : "hover:bg-muted")}>
                          <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-sm" style={{ backgroundColor: x.color }}><x.icono className="h-5 w-5" /></span>
                          <span className="w-full truncate text-center">{x.t}</span>
                        </motion.button>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input value={b.nombre} onChange={e => cambiarNombre(e.target.value)} maxLength={80} autoComplete="off" aria-label={tr("Nombre del movimiento")}
                      onKeyDown={e => { if (e.key === "Enter" && b.nombre.trim()) setPanel(null) }} placeholder={esGasto ? tr("O escríbelo aquí") : tr("Escríbelo aquí")}
                      className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-base font-bold outline-none placeholder:font-medium placeholder:text-muted-foreground focus:border-kiri-emerald" />
                    <Listo activo={!!b.nombre.trim()} onClick={() => setPanel(null)} />
                  </div>
                </>
              )}

              {panel === "categoria" && (
                <>
                  <Pregunta>{tr("¿En qué categoría va?")}</Pregunta>
                  <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
                    {m.categoriaNueva && (
                      <button type="button" onClick={() => { elegirCategoria(null, !b.crearCategoria); setPanel(null) }} className={chip(b.crearCategoria)}>
                        <Plus className="h-3.5 w-3.5" />{tr("Crear {0}", [m.categoriaNueva.nombre])}
                      </button>
                    )}
                    {categorias.map(c => (
                      <button key={c.id} type="button" onClick={() => { elegirCategoria(b.categoriaId === c.id ? null : c.id); setPanel(null) }} className={chip(b.categoriaId === c.id)}>
                        <IconoCategoria icono={c.icono} className="h-3.5 w-3.5" color={b.categoriaId === c.id ? "#fff" : c.color} />{c.nombre}
                      </button>
                    ))}
                  </div>
                  <button type="button" role="switch" aria-checked={b.esHormiga} onClick={() => { aMano.current.hormiga = true; onCambio({ esHormiga: !b.esHormiga }) }}
                    className="flex w-full items-center justify-between gap-3 text-left">
                    <span className="flex items-center gap-2 text-[13px] font-semibold"><Bug className="h-4 w-4 text-amber-700 dark:text-amber-400" />{tr("Gasto hormiga")}</span>
                    <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", b.esHormiga ? "bg-cyclon-pink" : "bg-muted-foreground/25")}>
                      <span className={cn("absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform", b.esHormiga && "translate-x-5")} />
                    </span>
                  </button>
                </>
              )}

              {panel === "pago" && (
                <>
                  <Pregunta>{b.modo === "avance" ? tr("¿Con qué tarjeta hiciste el avance?") : tr("¿Con qué pagaste?")}</Pregunta>
                  {conQuePago && (
                    <Segmentado valor={b.aCredito ? "credito" : "propio"} onChange={v => cambiarModo(b.modo, v === "credito")} opciones={[
                      { v: "propio", t: tr("De mi plata"), icono: Wallet }, { v: "credito", t: tr("A crédito"), icono: CreditCard },
                    ]} />
                  )}
                  {conCredito && creditos.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {[...creditos].sort((x, y) => Number(y.id === m.creditoSugeridoId) - Number(x.id === m.creditoSugeridoId)).map(c => (
                        <button key={c.id} type="button" onClick={() => onCambio({ creditoId: c.id })} className={chip(b.creditoId === c.id)}><CreditCard className="h-3.5 w-3.5" />{c.nombre}</button>
                      ))}
                    </div>
                  )}
                  {/* La tarjeta de la alerta no está en Kiri: se agrega de un toque */}
                  {conCredito && !m.creditoSugeridoId && !elegido && m.medio === "tarjeta_credito" && (
                    <button type="button" disabled={creando} onClick={async () => { setCreando(true); await onCrearCredito(m); setCreando(false) }}
                      className="flex w-full items-center gap-2 rounded-xl border-2 border-dashed border-kiri-emerald/50 px-3 py-2.5 text-left text-[12.5px] font-bold text-kiri-emerald hover:bg-kiri-emerald/10 disabled:opacity-60">
                      {creando ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Plus className="h-4 w-4 shrink-0" />}<span className="min-w-0">{tr("Agregar {0} a Kiri", [nombreDeCredito(m)])}</span>
                    </button>
                  )}
                  {conCredito && !creditos.length && m.medio !== "tarjeta_credito" && <p className="text-[12px] text-muted-foreground">{tr("Todavía no tienes tarjetas ni créditos en Kiri. Agrégalos en Obligaciones.")}</p>}
                  {conCredito && elegido && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-bold">{tr("Cuotas")}{b.cuotas > 1 && <span className="ml-1.5 font-medium text-muted-foreground">{tr("de {0}", [formatAmount(Math.round(m.monto / b.cuotas))])}</span>}</span>
                      <span className="flex items-center gap-1 rounded-full border border-border bg-background p-0.5">
                        <button type="button" aria-label={tr("Una cuota menos")} disabled={b.cuotas <= 1} onClick={() => onCambio({ cuotas: b.cuotas - 1 })} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-muted disabled:opacity-30"><Minus className="h-4 w-4" /></button>
                        <span className="w-7 text-center text-sm font-black tabular-nums">{b.cuotas}</span>
                        <button type="button" aria-label={tr("Una cuota más")} disabled={b.cuotas >= 48} onClick={() => onCambio({ cuotas: b.cuotas + 1 })} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-muted disabled:opacity-30"><Plus className="h-4 w-4" /></button>
                      </span>
                    </div>
                  )}
                </>
              )}

              {panel === "otra" && (
                <>
                  <Pregunta>{tr("¿Qué fue entonces?")}</Pregunta>
                  <div className="grid gap-1.5">
                    {esGasto && b.modo !== "compra" && <Opcion icono={ShoppingBag} onClick={() => cambiarModo("compra", b.modo === "avance" || (b.modo === "fijo" && b.aCredito))}>{b.modo === "avance" ? tr("Fue una compra") : tr("Anotarlo como un gasto")}</Opcion>}
                    {esGasto && b.modo !== "avance" && !(b.aCredito && b.modo !== "pago") && <Opcion icono={HandCoins} onClick={() => verObligaciones("deuda")}>{esPago && b.modo !== "fijo" ? tr("Pagué otra deuda") : tr("Pagué una deuda")}</Opcion>}
                    {esGasto && b.modo !== "avance" && <Opcion icono={CalendarClock} onClick={() => verObligaciones("fijo")}>{b.modo === "fijo" ? tr("Pagué otro gasto fijo") : tr("Pagué un gasto fijo")}</Opcion>}
                    {(!esGasto || (esCompra && !b.aCredito)) && <Opcion icono={ArrowLeftRight} onClick={() => onEntreMisCuentas(m)}>{tr("Fue entre mis cuentas")}</Opcion>}
                    {esCompra && b.aCredito && !SOLO_CREDITO.has(m.banco) && (m.operacion === "avance" || creditosPara("avance", deudas).length > 0) && <Opcion icono={Banknote} onClick={() => cambiarModo("avance")}>{tr("Fue un avance en efectivo")}</Opcion>}
                    <Opcion icono={X} ocupado={ocupado === "no"} onClick={async () => { setOcupado("no"); await onDescartar(m); setOcupado(null) }}>{tr("No lo anotes")}</Opcion>
                  </div>
                  {m.texto && (
                    <div>
                      <button type="button" aria-expanded={verTexto} onClick={() => { vibrar("toque"); setVerTexto(v => !v) }}
                        className="flex min-h-10 w-full items-center gap-1.5 rounded-xl px-1 text-left text-[12px] font-bold text-foreground/80 transition-colors hover:bg-background">
                        <Landmark className="h-3.5 w-3.5 shrink-0" /><span className="flex-1">{tr("Esto dijo tu banco")}</span>
                        <span className="text-[11.5px] text-muted-foreground">{verTexto ? tr("Ocultar") : tr("Ver")}</span>
                        <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", verTexto && "rotate-180")} />
                      </button>
                      {verTexto && <p className="px-1 pb-1 text-[11.5px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{m.texto}</p>}
                    </div>
                  )}
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex gap-2.5 pb-1">
        <button type="button" disabled={!!ocupado} aria-expanded={panel === "otra"} onClick={() => abrir("otra")} className={cn(BOTON_SUAVE, panel === "otra" && "border-kiri-emerald text-foreground")}>
          {tr("No es eso")}
        </button>
        <button type="button" disabled={!!ocupado} onClick={registrar} className={cn(BOTON, "flex-1")}>
          {ocupado === "si" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" strokeWidth={3} />}{yaAnotado || pagoAnotado ? tr("Confirmar") : tr("Registrar")}
        </button>
      </div>
    </div>
  )
}

const chip = (activo: boolean) => cn("flex items-center gap-1.5 rounded-full border px-3 py-2 text-[12.5px] font-semibold transition-colors",
  activo ? "border-kiri-emerald bg-kiri-emerald text-white" : "border-border bg-background hover:bg-muted")

/** Un dato que Kiri entendió: ícono y valor; se toca para corregirlo */
function Ficha({ icono, texto, etiqueta, abierta, falta, extra, onClick }: { icono: ReactNode; texto: string; etiqueta?: string; abierta?: boolean; falta?: boolean; extra?: ReactNode; onClick: () => void }) {
  return (
    <motion.button type="button" onClick={onClick} aria-expanded={abierta} aria-label={etiqueta} whileTap={{ scale: 0.94 }}
      className={cn("flex h-10 max-w-full items-center gap-1.5 rounded-full border-2 px-3 text-[12.5px] font-bold transition-colors",
        falta ? "border-dashed border-rose-500/60 text-rose-600 dark:text-rose-400" : abierta ? "border-kiri-emerald bg-kiri-emerald/10" : "border-border bg-background hover:border-kiri-emerald/40")}>
      {icono}<span className="min-w-0 truncate first-letter:uppercase">{texto}</span>{extra}
      <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform", abierta && "rotate-180")} />
    </motion.button>
  )
}

function Pregunta({ children }: { children: ReactNode }) {
  return <p className="pr-8 text-[13.5px] font-black">{children}</p>
}

function Listo({ activo, onClick }: { activo: boolean; onClick: () => void }) {
  return <button type="button" disabled={!activo} onClick={onClick} aria-label={tr("Listo")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-kiri-emerald text-white disabled:opacity-30"><Check className="h-5 w-5" strokeWidth={3} /></button>
}

function Opcion({ icono: Icono, ocupado, onClick, children }: { icono: LucideIcon; ocupado?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={ocupado} className="flex min-h-11 items-center gap-2.5 rounded-xl bg-background px-3 py-2 text-left text-[13px] font-bold transition-colors hover:bg-kiri-emerald/10 disabled:opacity-50">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">{ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icono className="h-4 w-4" />}</span>{children}
    </button>
  )
}

/** Ícono y color con que sale en la fila de "Siguen" */
export function caraDe(m: MovimientoBanco, b: Borrador, categorias: BudgetCategory[], deudores: Deudor[], fuentes: Fuentes): { icono: LucideIcon; color: string; titulo: string } {
  const cat = categorias.find(c => c.id === b.categoriaId)
  if (m.tipo === "ingreso" && b.tipoIngreso === "prestamo") return { icono: HandCoins, color: "#0ea5e9", titulo: deudores.find(d => d.clave === b.deudorClave)?.persona ?? (b.deudorClave ? m.prestamo?.persona : null) ?? tr("¿Quién te pagó?") }
  if (m.tipo === "ingreso") return { icono: ArrowDownLeft, color: "#2d6a4f", titulo: b.nombre.trim() || (b.tipoIngreso === "salario" ? tr("Sueldo") : tr("Ingreso")) }
  if (b.modo === "avance") return { icono: Banknote, color: "#7c3aed", titulo: tr("Avance de tarjeta") }
  if (b.modo !== "compra") {
    const o = obligacionElegida(b, fuentes)
    return o ? { icono: o.icono, color: o.color, titulo: o.nombre } : { icono: HandCoins, color: "#7c3aed", titulo: b.nombre.trim() || tr("Pago de crédito") }
  }
  return { icono: RUBROS()[m.rubro ?? ""]?.[0] ?? ShoppingBag, color: cat?.color ?? "#e11d48", titulo: b.nombre.trim() || tr("¿En qué fue?") }
}

/** Cómo se llamaría en Kiri la tarjeta de esta alerta: "Tarjeta Bancolombia 1234", "Addi" */
export function nombreDeCredito(m: MovimientoBanco): string {
  if (SOLO_CREDITO.has(m.banco)) return m.banco
  return ["Tarjeta", m.banco === "Tu banco" ? "" : m.banco, m.ultimos4 ?? ""].filter(Boolean).join(" ")
}
/** Entidades que solo dan crédito (soloCredito en movimientos-correo/bancos.ts del backend) */
const SOLO_CREDITO = new Set(["Addi", "Sistecrédito", "Tuya", "RappiCard"])

