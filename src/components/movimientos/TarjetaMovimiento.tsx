"use client"

/**
 * Un movimiento del banco por confirmar. Kiri ya propone qué fue (nombre,
 * categoría y si es gasto hormiga) leyendo el comercio de la alerta; aquí se
 * corrige lo que haga falta antes de registrarlo. Lo que se cambie se recuerda
 * para la próxima compra en ese mismo comercio.
 *
 * Lo que se pagó a crédito (tarjeta, Addi, RappiCard…) no sale de la billetera:
 * va a la tarjeta o crédito que tenga en Kiri. También reconoce los avances y
 * el pago de la tarjeta, y sugiere como sueldo lo que se parece al sueldo base.
 */
import { useEffect, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "framer-motion"
import {
  ArrowDownLeft, Banknote, Bike, Bug, Building2, Bus, CalendarDays, Car, Check, ChevronDown, Clapperboard, Coffee, CreditCard, Dumbbell, Fuel,
  GraduationCap, HandCoins, HeartPulse, Home, Landmark, Laptop, Lightbulb, Loader2, Minus, ParkingCircle, PawPrint, Pencil, Pill, Plane, Plus,
  Scissors, Shirt, ShoppingBag, ShoppingCart, Sparkles, Tv, User, UtensilsCrossed, Wallet, Wine, Wrench, X, type LucideIcon,
} from "lucide-react"
import type { BudgetCategory, MovimientoBanco } from "@/lib/api-client"
import type { Debt } from "@/lib/types"
import { isCreditCard } from "@/lib/debt-utils"
import { Atajos, Segmentado, TiraFlechas, type Atajo } from "@/components/formularios/Campos"
import { IconoCategoria } from "@/components/iconos/IconoKiri"
import { useCategoriaSugerida } from "@/hooks/use-budget-categories"
import { esGastoHormiga } from "@/lib/hormiga"
import { vibrar } from "@/lib/nativo"
import { localeFecha, tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** Una compra, un avance (entra plata y queda la deuda) o el pago de una tarjeta o crédito */
export type ModoMovimiento = "compra" | "avance" | "pago"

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
  tipoIngreso: "salario" | "extra"
  /** Cuándo pasó de verdad (ISO): con esa fecha queda en el historial */
  fecha: string
}

/** En cuáles de sus deudas se puede registrar, según lo que fue */
export function creditosPara(modo: ModoMovimiento, deudas: Debt[]): Debt[] {
  const vivas = deudas.filter(d => d.estado !== "saldada")
  if (modo === "avance") return vivas.filter(d => d.tipoDeuda === "TARJETA_CREDITO")
  if (modo === "compra") return vivas.filter(isCreditCard)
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
    tipoIngreso: m.nomina ? "salario" : "extra",
    fecha: m.fecha,
  }
}

/** Qué falta para poder registrarlo (null = está listo) */
export function loQueFalta(m: MovimientoBanco, b: Borrador): "nombre" | "credito" | null {
  if (m.tipo !== "gasto") return null
  if (b.modo === "compra" && !b.nombre.trim()) return "nombre"
  return (b.modo !== "compra" || b.aCredito) && !b.creditoId ? "credito" : null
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
function haceCuanto(fecha: Date): string {
  const dia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const n = Math.round((dia(new Date()) - dia(fecha)) / 864e5)
  return n <= 0 ? tr("hoy") : n === 1 ? tr("ayer") : tr("hace {0} días", [n])
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

export function TarjetaMovimiento({ m, b, onCambio, categorias, deudas, formatAmount, onRegistrar, onDescartar, onCrearCredito, onEntreMisCuentas }: {
  m: MovimientoBanco
  b: Borrador
  onCambio: (cambio: Partial<Borrador>) => void
  categorias: BudgetCategory[]
  deudas: Debt[]
  formatAmount: (n: number) => string
  onRegistrar: (m: MovimientoBanco) => Promise<boolean>
  onDescartar: (m: MovimientoBanco) => Promise<void>
  /** Agrega a Kiri la tarjeta con la que se pagó y la deja elegida */
  onCrearCredito: (m: MovimientoBanco) => Promise<void>
  /** No fue gasto ni ingreso: pasó de una cuenta suya a otra */
  onEntreMisCuentas: (m: MovimientoBanco) => Promise<void>
}) {
  const esGasto = m.tipo === "gasto"
  const esCompra = esGasto && b.modo === "compra"
  const [ocupado, setOcupado] = useState<"si" | "no" | null>(null)
  const [verTexto, setVerTexto] = useState(false)
  const [faltaNombre, setFaltaNombre] = useState(false)
  const [faltaCredito, setFaltaCredito] = useState(false)
  const [creando, setCreando] = useState(false)
  const nombreRef = useRef<HTMLInputElement>(null)
  const fechaRef = useRef<HTMLInputElement>(null)
  const cuando = new Date(b.fecha)
  const creditos = esGasto ? creditosPara(b.modo, deudas) : []
  const elegido = creditos.find(c => c.id === b.creditoId)
  const conCredito = esGasto && (b.modo !== "compra" || b.aCredito)
  const [Icono, rubro] = esGasto && b.modo === "avance" ? [Banknote, tr("Avance de tarjeta")] as const
    : esGasto && b.modo === "pago" ? [HandCoins, tr("Pago de crédito")] as const
    : RUBROS()[m.rubro ?? ""] ?? [esGasto ? ShoppingBag : ArrowDownLeft, null]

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
    setFaltaCredito(false)
    onCambio({ modo, aCredito, creditoId: sirven.some(c => c.id === b.creditoId) ? b.creditoId : sirven.length === 1 ? sirven[0].id : null })
  }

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
    setFaltaNombre(false)
    // Si el rubro ya dijo que no es hormiga (gasolina, mercado…), se respeta
    onCambio({ nombre, ...(!aMano.current.hormiga && !m.rubro ? { esHormiga: esGastoHormiga(nombre, m.monto) } : {}) })
  }
  const elegirCategoria = (id: string | null, crear = false) => {
    aMano.current.categoria = true
    onCambio({ categoriaId: id, crearCategoria: crear })
  }

  const registrar = async () => {
    const falta = loQueFalta(m, b)
    if (falta === "nombre") { setFaltaNombre(true); nombreRef.current?.focus(); return }
    if (falta === "credito") { setFaltaCredito(true); return }
    setOcupado("si")
    vibrar("toque")
    if (!(await onRegistrar(m))) setOcupado(null)
  }

  const chip = (activo: boolean) => cn("shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors flex items-center gap-1.5",
    activo ? "border-kiri-emerald bg-kiri-emerald text-white" : "border-border hover:bg-muted")

  return (
    <motion.li layout="position" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40, height: 0, marginTop: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className="rounded-3xl border border-border bg-card p-4 lg:p-5 overflow-hidden space-y-3 xl:space-y-0 xl:grid xl:grid-cols-2 xl:gap-6">
      <div className="min-w-0 space-y-3">
      {/* Qué fue y cuánto */}
      <div className="flex items-start gap-3">
        <div className={cn("h-11 w-11 rounded-2xl flex items-center justify-center shrink-0",
          esGasto ? "bg-rose-500/10 text-rose-600 dark:text-rose-400" : "bg-kiri-emerald/10 text-kiri-emerald")}>
          <Icono className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className={cn("text-xl font-black tabular-nums leading-tight", !esGasto && "text-kiri-emerald")}>{esGasto ? "-" : "+"}{formatAmount(m.monto)}</p>
          <p className="text-[11px] text-muted-foreground truncate">{[rubro, m.banco].filter(Boolean).join(" · ")}{m.ultimos4 ? ` · *${m.ultimos4}` : ""}</p>
        </div>
      </div>

      {/* Cuándo pasó de verdad: con esa fecha queda en el historial */}
      <button type="button" onClick={() => { const i = fechaRef.current; if (!i) return; try { i.showPicker() } catch { i.focus() } }}
        aria-label={tr("Cambiar la fecha")}
        className="relative w-full flex items-center gap-2.5 rounded-2xl bg-kiri-emerald/[0.07] px-3 py-2 text-left hover:bg-kiri-emerald/[0.12] transition-colors">
        <CalendarDays className="h-4 w-4 shrink-0 text-kiri-emerald" />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-bold leading-tight first-letter:uppercase">
            {cuando.toLocaleDateString(localeFecha(), { weekday: "long", day: "numeric", month: "long", ...(cuando.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) })}
          </span>
          <span className="block text-[11px] text-muted-foreground">{haceCuanto(cuando)} · {cuando.toLocaleTimeString(localeFecha(), { hour: "numeric", minute: "2-digit" })}</span>
        </span>
        <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <input ref={fechaRef} type="date" tabIndex={-1} aria-hidden value={ymd(cuando)} max={ymd(new Date())} onChange={e => cambiarFecha(e.target.value)}
          className="pointer-events-none absolute bottom-0 left-3 h-px w-px opacity-0" />
      </button>

      {/* Nombre: lo que Kiri leyó, editable */}
      {(esCompra || !esGasto) && <div className="space-y-1.5">
        <label className={cn("flex items-center gap-2 rounded-2xl border px-3 h-12 transition-colors focus-within:border-kiri-emerald",
          faltaNombre ? "border-rose-500 bg-rose-500/5" : "border-border bg-muted/30")}>
          <input ref={nombreRef} value={b.nombre} onChange={e => cambiarNombre(e.target.value)} maxLength={80} autoComplete="off"
            onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur() }}
            aria-label={tr("Nombre del movimiento")} placeholder={esGasto ? tr("¿En qué fue este gasto?") : tr("¿De quién o de qué llegó?")}
            className="min-w-0 flex-1 bg-transparent text-base font-bold outline-none placeholder:font-medium placeholder:text-muted-foreground" />
          <Pencil className="h-4 w-4 shrink-0 text-muted-foreground" />
        </label>
        {faltaNombre && <p className="px-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">{tr("Ponle un nombre para que sepas qué fue.")}</p>}
        {esGasto && !m.nombreSugerido && <Atajos items={ATAJOS()} activo={b.nombre} onPick={a => cambiarNombre(a.t)} />}
      </div>}

      {esCompra && (categorias.length > 0 || m.categoriaNueva) && (
        <TiraFlechas>
          {m.categoriaNueva && (
            <button type="button" onClick={() => elegirCategoria(null, !b.crearCategoria)} className={chip(b.crearCategoria)}>
              <Plus className="h-3.5 w-3.5" />{tr("Crear {0}", [m.categoriaNueva.nombre])}
            </button>
          )}
          {/* La elegida va de primera: así se ve sin deslizar */}
          {[...categorias].sort((x, y) => Number(y.id === m.budgetCategoryId) - Number(x.id === m.budgetCategoryId)).map(c => (
            <button key={c.id} type="button" onClick={() => elegirCategoria(b.categoriaId === c.id ? null : c.id)} className={chip(b.categoriaId === c.id)}>
              <IconoCategoria icono={c.icono} className="h-3.5 w-3.5" color={b.categoriaId === c.id ? "#fff" : c.color} />{c.nombre}
            </button>
          ))}
        </TiraFlechas>
      )}

      {esCompra && (
        <button type="button" role="switch" aria-checked={b.esHormiga} onClick={() => { aMano.current.hormiga = true; onCambio({ esHormiga: !b.esHormiga }) }}
          className="w-full flex items-center justify-between gap-3 px-1 py-0.5 text-left">
          <span className="flex items-center gap-2 text-[13px] font-semibold"><Bug className="h-4 w-4 text-amber-700 dark:text-amber-400" />{tr("Gasto hormiga")}</span>
          <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", b.esHormiga ? "bg-cyclon-pink" : "bg-muted")}>
            <span className={cn("absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform", b.esHormiga && "translate-x-5")} />
          </span>
        </button>
      )}
      </div>

      <div className="min-w-0 space-y-3 xl:flex xl:flex-col">
      {/* Un ingreso: si se parece al sueldo, Kiri lo sugiere */}
      {!esGasto && (
        <div className="space-y-2">
          <Segmentado valor={b.tipoIngreso} onChange={v => onCambio({ tipoIngreso: v })} opciones={[
            { v: "salario", t: tr("Sueldo"), icono: Wallet }, { v: "extra", t: tr("Ingreso extra"), icono: Plus },
          ]} />
          {m.nomina && (
            <Pista>{b.tipoIngreso === "extra" ? tr("Quedará como ingreso extra, no como tu sueldo.")
              : m.nomina === "texto" ? tr("El banco dice que es tu nómina. Si no es, cámbialo.") : tr("Se parece a tu sueldo base. Si no es tu nómina, cámbialo.")}</Pista>
          )}
        </div>
      )}

      {/* De dónde salió: su plata o un crédito */}
      {esCompra && (
        <div className="space-y-1.5">
          <p className="px-1 text-[12px] font-bold">{tr("¿Con qué pagaste?")}</p>
          <Segmentado valor={b.aCredito ? "credito" : "propio"} onChange={v => cambiarModo("compra", v === "credito")} opciones={[
            { v: "propio", t: tr("De mi plata"), icono: Wallet }, { v: "credito", t: tr("A crédito"), icono: CreditCard },
          ]} />
        </div>
      )}
      {conCredito && (
        <div className={cn("space-y-2.5 rounded-2xl border p-3 transition-colors", faltaCredito && !b.creditoId ? "border-rose-500 bg-rose-500/5" : "border-border bg-muted/30")}>
          <p className="text-[12px] font-bold">
            {b.modo === "avance" ? tr("¿Con qué tarjeta hiciste el avance?") : b.modo === "pago" ? tr("¿Cuál pagaste?") : tr("¿A cuál tarjeta o crédito va?")}
          </p>
          {creditos.length > 0 && (
            <TiraFlechas>
              {[...creditos].sort((x, y) => Number(y.id === m.creditoSugeridoId) - Number(x.id === m.creditoSugeridoId)).map(c => (
                <button key={c.id} type="button" onClick={() => { setFaltaCredito(false); onCambio({ creditoId: c.id }) }} className={cn(chip(b.creditoId === c.id), b.creditoId !== c.id && "bg-background")}>
                  <CreditCard className="h-3.5 w-3.5" />{c.nombre}
                </button>
              ))}
            </TiraFlechas>
          )}
          {/* La tarjeta de la alerta no está en Kiri: se agrega de un toque */}
          {!m.creditoSugeridoId && !elegido && b.modo !== "pago" && m.medio === "tarjeta_credito" && (
            <button type="button" disabled={creando} onClick={async () => { setCreando(true); await onCrearCredito(m); setCreando(false); setFaltaCredito(false) }}
              className="flex w-full items-center gap-2 rounded-xl border border-dashed border-kiri-emerald/50 px-3 py-2 text-left text-[12px] font-bold text-kiri-emerald hover:bg-kiri-emerald/10 disabled:opacity-60">
              {creando ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Plus className="h-4 w-4 shrink-0" />}
              <span className="min-w-0">{tr("Agregar {0} a Kiri", [nombreDeCredito(m)])}</span>
            </button>
          )}
          {!creditos.length && b.modo === "pago" && <p className="text-[12px] text-muted-foreground">{tr("Todavía no tienes créditos en Kiri. Anótalo como un gasto.")}</p>}
          {!creditos.length && b.modo !== "pago" && m.medio !== "tarjeta_credito" && <p className="text-[12px] text-muted-foreground">{tr("Todavía no tienes tarjetas ni créditos en Kiri. Agrégalos en Obligaciones.")}</p>}
          {faltaCredito && !b.creditoId && <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">{tr("Elige a cuál va para poder registrarlo.")}</p>}

          {b.modo !== "pago" && elegido && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-bold">{tr("Cuotas")}{b.cuotas > 1 && <span className="ml-1.5 font-medium text-muted-foreground">{tr("de {0}", [formatAmount(Math.round(m.monto / b.cuotas))])}</span>}</span>
              <span className="flex items-center gap-1 rounded-full border border-border bg-background p-0.5">
                <button type="button" aria-label={tr("Una cuota menos")} disabled={b.cuotas <= 1} onClick={() => onCambio({ cuotas: b.cuotas - 1 })} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-muted disabled:opacity-30"><Minus className="h-3.5 w-3.5" /></button>
                <span className="w-7 text-center text-sm font-black tabular-nums">{b.cuotas}</span>
                <button type="button" aria-label={tr("Una cuota más")} disabled={b.cuotas >= 48} onClick={() => onCambio({ cuotas: b.cuotas + 1 })} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-muted disabled:opacity-30"><Plus className="h-3.5 w-3.5" /></button>
              </span>
            </div>
          )}
          {elegido && (
            <Pista>{b.modo === "avance" ? tr("La plata entra a tu billetera y queda como deuda en {0}.", [elegido.nombre])
              : b.modo === "pago" ? tr("Baja lo que debes en {0} y sale de tu billetera.", [elegido.nombre])
              : tr("No sale de tu billetera: se suma a lo que debes en {0}.", [elegido.nombre])}</Pista>
          )}
        </div>
      )}
      {/* Por si Kiri entendió mal lo que fue */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 px-1">
        {(!esGasto || (b.modo === "compra" && !b.aCredito)) && <Enlace onClick={() => onEntreMisCuentas(m)}>{tr("Fue entre mis cuentas")}</Enlace>}
        {esGasto && b.modo !== "compra" && <Enlace onClick={() => cambiarModo("compra", b.modo === "avance")}>{b.modo === "avance" ? tr("No fue un avance, fue una compra") : tr("Anotarlo como un gasto")}</Enlace>}
        {esCompra && b.aCredito && !SOLO_CREDITO.has(m.banco) && (m.operacion === "avance" || creditosPara("avance", deudas).length > 0) && <Enlace onClick={() => cambiarModo("avance")}>{tr("Fue un avance en efectivo")}</Enlace>}
        {esCompra && !b.aCredito && deudas.some(d => d.estado !== "saldada") && <Enlace onClick={() => cambiarModo("pago")}>{tr("Fue el pago de una tarjeta o crédito")}</Enlace>}
      </div>

      {/* Lo que escribió el banco, por si no lo reconoce */}
      {m.texto && (
        <div>
          <button type="button" aria-expanded={verTexto} onClick={() => setVerTexto(v => !v)} className="flex items-center gap-1 px-1 text-[12px] font-medium text-muted-foreground">
            <Landmark className="h-3.5 w-3.5" />{tr("Ver lo que dijo el banco")}<ChevronDown className={cn("h-3.5 w-3.5 transition-transform", verTexto && "rotate-180")} />
          </button>
          <AnimatePresence initial={false}>
            {verTexto && (
              <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden text-[12px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                <span className="mt-1.5 block rounded-2xl bg-muted/50 p-3">{m.texto}</span>
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      )}

      <div className="flex gap-2 xl:mt-auto">
        <button type="button" disabled={!!ocupado} onClick={async () => { setOcupado("no"); await onDescartar(m); setOcupado(null) }}
          className="h-11 px-3 rounded-xl border border-border text-[13px] font-medium whitespace-nowrap flex items-center gap-1.5 disabled:opacity-50">
          {ocupado === "no" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}{tr("No lo anotes")}
        </button>
        <button type="button" disabled={!!ocupado} onClick={registrar}
          className="flex-1 min-w-0 h-11 rounded-xl bg-kiri-emerald text-white text-[13px] font-semibold whitespace-nowrap flex items-center justify-center gap-1.5 disabled:opacity-60">
          {ocupado === "si" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{tr("Registrar")}
        </button>
      </div>
      </div>
    </motion.li>
  )
}

/** Cómo se llamaría en Kiri la tarjeta de esta alerta: "Tarjeta Bancolombia 1234", "Addi" */
export function nombreDeCredito(m: MovimientoBanco): string {
  if (SOLO_CREDITO.has(m.banco)) return m.banco
  return ["Tarjeta", m.banco === "Tu banco" ? "" : m.banco, m.ultimos4 ?? ""].filter(Boolean).join(" ")
}
/** Entidades que solo dan crédito (soloCredito en movimientos-correo/bancos.ts del backend) */
const SOLO_CREDITO = new Set(["Addi", "Sistecrédito", "Tuya", "RappiCard"])

function Pista({ children }: { children: ReactNode }) {
  return <p className="flex items-start gap-1.5 text-[12px] leading-snug text-muted-foreground"><Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-kiri-emerald" /><span>{children}</span></p>
}

function Enlace({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return <button type="button" onClick={onClick} className="text-[12px] font-semibold text-muted-foreground underline decoration-dotted underline-offset-4 hover:text-foreground">{children}</button>
}
