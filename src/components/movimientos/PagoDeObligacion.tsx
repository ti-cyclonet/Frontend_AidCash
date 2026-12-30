"use client"

/**
 * "Con esa plata pagué…": el movimiento del banco fue el pago de una deuda (de
 * Obligaciones o de alguien que le prestó en Social) o de un gasto fijo. Aquí
 * se elige cuál y se ve cómo queda la cuota, sin contarla como un gasto nuevo.
 */
import { motion, useReducedMotion } from "framer-motion"
import { CalendarClock, Check, CreditCard, HandCoins, Users, type LucideIcon } from "lucide-react"
import type { MovimientoBanco } from "@/lib/api-client"
import type { Debt, FixedExpense, Loan } from "@/lib/types"
import { isCreditCard } from "@/lib/debt-utils"
import { getDisplayAmount } from "@/lib/distribucion-billetera"
import { diasParaVencer } from "@/lib/obligaciones-periodo"
import { diasDeLaObligacion, etiqueta } from "@/lib/obligaciones-pendientes"
import { Segmentado } from "@/components/formularios/Campos"
import { tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { Borrador } from "./TarjetaMovimiento"

/** De dónde salen las obligaciones del usuario */
export interface Fuentes { deudas: Debt[]; fijos: FixedExpense[]; prestamos: Loan[] }

export interface Obligacion {
  id: string
  /** "prestamo": se lo debe a alguien en Social */
  tipo: "deuda" | "fijo" | "prestamo"
  nombre: string
  icono: LucideIcon
  color: string
  /** Cuota a la que iría este pago y lo que le falta (0 si ya está pagada) */
  cuota: number
  falta: number
  estado: "pendiente" | "atrasada" | "pagada" | "proxima"
  /** A qué cuota va: omitido = la de este periodo */
  periodo?: string
  /** Lo que queda debiendo en total (los gastos fijos no tienen) */
  saldo: number | null
  /** Lo máximo que se le puede pagar (null = sin tope) */
  maximo: number | null
  /** El último pago que ya anotó en este periodo */
  ultimoMonto: number | null
  esLinea: boolean
  tarjetaVinculadaId: string | null
}

const VIOLETA = "#7c3aed", NARANJA = "#ea580c", AZUL = "#0ea5e9"

/** La cuota a la que corresponde un pago hecho en esa fecha */
function cuotaDe(item: Debt | FixedExpense, fecha: Date): Pick<Obligacion, "cuota" | "falta" | "estado" | "periodo"> {
  const cuota = getDisplayAmount(item)
  const frecuencia = "frecuenciaPago" in item ? item.frecuenciaPago : item.frecuencia
  // Se pagó el mes pasado y esa cuota sale atrasada: es esa
  const suya = item.atrasos?.find(a => a.periodo === etiqueta(frecuencia, diasDeLaObligacion(item), fecha))
  const pendiente = item.pendienteProximoPeriodo || item.pagadoEstePeriodo ? 0 : Math.max(0, cuota - (item.montoPagadoEstePeriodo ?? 0))
  const atraso = suya ?? (pendiente > 0 ? undefined : item.atrasos?.[0])
  if (atraso) return { cuota: atraso.cuota, falta: atraso.falta, estado: "atrasada", periodo: atraso.periodo }
  if (pendiente > 0) return { cuota, falta: pendiente, estado: "pendiente" }
  return { cuota, falta: 0, estado: item.pendienteProximoPeriodo ? "proxima" : "pagada" }
}

const deDeuda = (d: Debt, fecha: Date): Obligacion => {
  const c = cuotaDe(d, fecha), esLinea = !!d.esLineaCredito || isCreditCard(d)
  return {
    ...c, id: d.id, tipo: "deuda", nombre: d.nombre, icono: esLinea ? CreditCard : HandCoins, color: VIOLETA,
    periodo: c.periodo ?? (c.estado === "proxima" && !esLinea ? "siguiente" : undefined),
    saldo: d.saldoRestante, maximo: esLinea ? null : Math.max(d.pagoTotal ?? 0, d.saldoRestante), ultimoMonto: d.pagosPeriodo?.ultimoMonto ?? null, esLinea, tarjetaVinculadaId: null,
  }
}
const deFijo = (f: FixedExpense, fecha: Date): Obligacion => {
  const c = cuotaDe(f, fecha)
  return {
    ...c, id: f.id, tipo: "fijo", nombre: f.nombre, icono: CalendarClock, color: NARANJA, periodo: c.periodo ?? (c.falta > 0 ? undefined : "siguiente"),
    saldo: null, maximo: null, ultimoMonto: f.pagosPeriodo?.ultimoMonto ?? null, esLinea: false, tarjetaVinculadaId: f.tarjetaVinculadaId ?? null,
  }
}
const dePrestamo = (l: Loan): Obligacion => ({
  id: l.id, tipo: "prestamo", nombre: l.lender?.nombre ?? tr("Otra persona"), icono: Users, color: AZUL,
  cuota: l.proximaCuota?.monto ?? l.remainingAmount, falta: l.proximaCuota?.monto ?? l.remainingAmount, estado: "pendiente",
  saldo: l.remainingAmount, maximo: l.remainingAmount, ultimoMonto: null, esLinea: false, tarjetaVinculadaId: null,
})

/** La que eligió en este movimiento (o la que Kiri propuso) */
export function obligacionElegida(b: Borrador, f: Fuentes): Obligacion | null {
  const fecha = new Date(b.fecha)
  if (b.modo === "pago") { const d = f.deudas.find(x => x.id === b.creditoId); return d ? deDeuda(d, fecha) : null }
  if (b.modo === "fijo") { const x = f.fijos.find(x => x.id === b.fijoId); return x ? deFijo(x, fecha) : null }
  if (b.modo === "prestamo") { const l = f.prestamos.find(x => x.id === b.prestamoId); return l ? dePrestamo(l) : null }
  return null
}

const cerca = (a: number, b: number) => Math.abs(a - b) < 1

/** Cómo se registra: si ya estaba anotado y si con esto queda pagada la cuota */
export function resolverPago(m: MovimientoBanco, b: Borrador, o: Obligacion) {
  const igual = o.ultimoMonto != null && cerca(o.ultimoMonto, m.monto)
  const puedeEstarAnotado = o.ultimoMonto != null && (igual || o.estado === "pagada")
  const yaAnotado = puedeEstarAnotado && (b.yaAnotado ?? igual)
  // El recibo puede llegar por menos de lo que tenía puesto
  const porMenos = !yaAnotado && o.tipo !== "prestamo" && o.falta - m.monto >= 1 && (o.tipo === "fijo" || o.estado === "pendiente")
  const cuotaCompleta = porMenos && (b.cuotaCompleta ?? (o.tipo === "fijo" && m.monto >= o.falta * 0.8))
  const seExcede = !yaAnotado && o.maximo != null && m.monto > o.maximo + 1
  return { puedeEstarAnotado, yaAnotado, porMenos, cuotaCompleta, seExcede }
}

const plano = (t: string) => t.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]+/g, "")

/** Las de una pestaña, primero las que más se parecen a este movimiento */
function ordenadas(m: MovimientoBanco, tab: "deuda" | "fijo", f: Fuentes, fecha: Date): { o: Obligacion; cuadra: boolean }[] {
  const texto = plano(`${m.comercio} ${m.nombreSugerido ?? ""}`)
  const filas = tab === "fijo"
    ? f.fijos.map(x => ({ o: deFijo(x, fecha), dias: diasParaVencer(x) }))
    : [...f.deudas.filter(d => d.estado !== "saldada").map(x => ({ o: deDeuda(x, fecha), dias: diasParaVencer(x) })), ...f.prestamos.map(x => ({ o: dePrestamo(x), dias: x.diasParaCompromiso ?? 999 }))]
  return filas.map(({ o, dias }) => {
    const cuadra = o.falta > 0 && Math.abs(o.falta - m.monto) <= o.falta * 0.02
    const nombre = plano(o.nombre).split(" ").some(p => p.length >= 4 && texto.includes(p))
    return { o, cuadra, puntos: Number(nombre) * 2 + Number(cuadra), dias }
  }).sort((a, b) => b.puntos - a.puntos || Number(b.o.falta > 0) - Number(a.o.falta > 0) || (a.dias === b.dias ? 0 : a.dias - b.dias))
}

/** ¿Qué pagaste? Deudas o gastos fijos */
export function ElegirObligacion({ m, b, fuentes, tab, onTab, conDeudas, elegida, onElegir, formatAmount }: {
  m: MovimientoBanco
  b: Borrador
  fuentes: Fuentes
  tab: "deuda" | "fijo"
  onTab: (t: "deuda" | "fijo") => void
  /** Lo que se cargó a una tarjeta no paga una deuda */
  conDeudas: boolean
  elegida: Obligacion | null
  onElegir: (o: Obligacion) => void
  formatAmount: (n: number) => string
}) {
  const filas = ordenadas(m, tab, fuentes, new Date(b.fecha))
  const linea = (o: Obligacion) => o.tipo === "prestamo" ? tr("Le debes {0}", [formatAmount(o.saldo ?? 0)])
    : o.estado === "atrasada" ? tr("Atrasada: {0}", [formatAmount(o.falta)])
    : o.falta > 0 ? tr("Te falta {0}", [formatAmount(o.falta)])
    : o.estado === "proxima" ? tr("Empieza el próximo periodo")
    : o.cuota > 0 ? tr("Ya pagada este periodo") : tr("Debes {0}", [formatAmount(o.saldo ?? 0)])
  return (
    <>
      {conDeudas && <Segmentado valor={tab} onChange={onTab} opciones={[{ v: "deuda", t: tr("Mis deudas"), icono: HandCoins }, { v: "fijo", t: tr("Gastos fijos"), icono: CalendarClock }]} />}
      {filas.length === 0 ? (
        <p className="py-2 text-[12.5px] text-muted-foreground">{tab === "fijo" ? tr("Todavía no tienes gastos fijos en Kiri. Agrégalos en Obligaciones.") : tr("No tienes deudas activas en Kiri. Agrégalas en Obligaciones.")}</p>
      ) : (
        <div className="grid max-h-64 gap-1.5 overflow-y-auto" role="radiogroup" aria-label={tr("¿Qué pagaste?")}>
          {filas.map(({ o, cuadra }) => {
            const activo = o.id === elegida?.id
            return (
              <button key={o.id} type="button" role="radio" aria-checked={activo} onClick={() => onElegir(o)}
                className={cn("flex min-h-12 items-center gap-2.5 rounded-xl border-2 bg-background px-2.5 py-1.5 text-left transition-colors", activo ? "border-kiri-emerald" : "border-transparent hover:border-kiri-emerald/40")}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white" style={{ backgroundColor: o.color }}><o.icono className="h-4.5 w-4.5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-bold">{o.nombre}</span>
                  <span className={cn("block truncate text-[11.5px]", o.estado === "atrasada" ? "font-semibold text-red-600 dark:text-red-400" : "text-muted-foreground")}>{linea(o)}{o.tipo === "prestamo" && ` · ${tr("Social")}`}</span>
                </span>
                {cuadra && !activo && <span className="shrink-0 rounded-full bg-kiri-emerald/15 px-2 py-0.5 text-[10.5px] font-bold text-kiri-emerald dark:text-emerald-400">{tr("Cuadra")}</span>}
                {activo && <Check className="h-4 w-4 shrink-0 text-kiri-emerald" strokeWidth={3} />}
              </button>
            )
          })}
        </div>
      )}
    </>
  )
}

/** Cómo queda la cuota con este pago, y lo único que hay que aclarar si no es obvio */
export function AsiQueda({ m, b, o, onCambio, formatAmount }: { m: MovimientoBanco; b: Borrador; o: Obligacion; onCambio: (c: Partial<Borrador>) => void; formatAmount: (n: number) => string }) {
  const reducir = useReducedMotion()
  const { puedeEstarAnotado, yaAnotado, porMenos, cuotaCompleta, seExcede } = resolverPago(m, b, o)
  const social = o.tipo === "prestamo"
  // En Social se cuenta sobre lo que debe; en lo demás, sobre la cuota
  const total = social ? o.saldo ?? 0 : o.cuota, antes = social ? total : o.falta
  const queda = cuotaCompleta ? 0 : Math.max(0, antes - m.monto)
  const pct = (falta: number) => `${Math.min(100, Math.max(0, total > 0 ? ((total - falta) / total) * 100 : 100))}%`
  if (seExcede) return <p className="rounded-2xl bg-amber-500/15 p-3.5 text-[12.5px] font-semibold leading-snug">{tr("Ahí solo debes {0}, menos que este pago. Actualiza el saldo en Obligaciones o elige otra.", [formatAmount(o.maximo ?? 0)])}</p>
  return (
    <div className="space-y-3 rounded-2xl p-3.5" style={{ backgroundColor: `color-mix(in srgb, ${o.color} 10%, transparent)` }}>
      {puedeEstarAnotado && (
        <div className="space-y-2">
          <p className="text-[12.5px] font-semibold leading-snug">{tr("Ya habías anotado un pago de {0} aquí. ¿Es este mismo?", [formatAmount(o.ultimoMonto ?? 0)])}</p>
          <Segmentado valor={yaAnotado ? "si" : "no"} onChange={v => onCambio({ yaAnotado: v === "si" })} opciones={[{ v: "si", t: tr("Sí, es el mismo") }, { v: "no", t: tr("Es otro pago") }]} />
        </div>
      )}
      {yaAnotado ? <p className="text-[12px] text-muted-foreground">{tr("No sale otra vez de tu billetera.")}</p>
        : antes > 0 ? (
          <div className="space-y-2">
            <div className="flex items-end justify-between gap-3">
              <span className="min-w-0"><span className="block text-[11px] text-muted-foreground">{social ? tr("Le debías") : o.estado === "atrasada" ? tr("Cuota atrasada") : tr("Te faltaba")}</span><span className="block truncate text-[14px] font-bold tabular-nums">{formatAmount(antes)}</span></span>
              <span className="min-w-0 text-right"><span className="block text-[11px] text-muted-foreground">{social || queda > 0 ? tr("Queda") : tr("La cuota queda")}</span>
                <span className={cn("block truncate text-[17px] font-black tabular-nums", queda <= 0 && "text-kiri-emerald dark:text-emerald-400")}>{queda > 0 ? formatAmount(queda) : social ? tr("A paz y salvo") : tr("Pagada")}</span></span>
            </div>
            <div aria-hidden className="h-2.5 overflow-hidden rounded-full bg-background">
              <motion.div key={o.id} className="h-full rounded-full" style={{ backgroundColor: queda > 0 ? o.color : "#10b981" }} initial={{ width: reducir ? pct(queda) : pct(antes) }} animate={{ width: pct(queda) }} transition={{ delay: 0.3, duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} />
            </div>
          </div>
        ) : <p className="text-[12.5px] font-semibold leading-snug">{o.periodo === "siguiente" ? tr("Queda como adelanto de la próxima cuota.") : tr("Baja lo que debes: {0}.", [formatAmount(o.saldo ?? 0)])}</p>}
      {porMenos && (
        <button type="button" role="switch" aria-checked={cuotaCompleta} onClick={() => onCambio({ cuotaCompleta: !cuotaCompleta })} className="flex w-full items-center justify-between gap-3 text-left">
          <span className="text-[13px] font-semibold leading-tight">{tr("Con esto quedó pagada la cuota")}</span>
          <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", cuotaCompleta ? "bg-kiri-emerald" : "bg-muted-foreground/25")}>
            <span className={cn("absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform", cuotaCompleta && "translate-x-5")} />
          </span>
        </button>
      )}
      {social && <p className="text-[12px] text-muted-foreground">{tr("Le avisamos a {0}. Sale de tu billetera cuando lo confirme en Social.", [o.nombre.split(" ")[0]])}</p>}
    </div>
  )
}
