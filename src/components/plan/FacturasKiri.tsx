"use client"

/**
 * Tus facturas — vista previa con el diseño de Kiri de las facturas del plan.
 * Las facturas las emite Authoriza y se cobran en FactoNet: aquí se ve cada una
 * como un recibo de Kiri (plan, periodo, descuentos, impuestos, total, estado)
 * y "Ver en FactoNet" lleva al detalle completo, al contrato y al pago.
 *
 * En la app de las tiendas no se enlaza a FactoNet (allá se compra con la
 * tienda, regla 3.1.1 de Apple): las facturas se ven pero sin botón de pago.
 *
 * También salen los pagos hechos con App Store o Google Play (registrados en
 * Authoriza): esos los cobra y los factura Apple o Google, así que su recibo
 * dice dónde se pagó y dónde se administra la suscripción.
 */
import { useEffect, useState } from "react"
import { ChevronRight, Coins, ExternalLink, FileText, LogIn, Receipt, RefreshCw, Smartphone, Sprout } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { planApi, type EstadoFacturaKiri, type FacturaKiri, type PagoTiendaKiri } from "@/lib/api-client"
import { tr, localeFecha } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const formatCOP = (value: number) =>
  new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Math.round(value))

/** Valor en la moneda en que pagó en la tienda (casi siempre pesos) */
const formatMoneda = (value: number, moneda?: string | null) => {
  const m = moneda || "COP"
  try {
    return new Intl.NumberFormat("es-CO", { style: "currency", currency: m, maximumFractionDigits: m === "COP" ? 0 : 2 }).format(value)
  } catch {
    return `${m} ${value}`
  }
}

/** Fecha de un instante (ISO completo), no de un día suelto */
const fechaDe = (iso?: string | null, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) =>
  iso ? new Date(iso).toLocaleDateString(localeFecha(), opts) : null

const nombreTienda = (p: PagoTiendaKiri) => p.tienda === "app_store" ? "App Store" : p.tienda === "play_store" ? "Google Play" : tr("la tienda")

const fecha = (f?: string | null, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) =>
  f ? new Date(`${f}T12:00:00`).toLocaleDateString(localeFecha(), opts) : null

function periodoTexto(f: FacturaKiri): string | null {
  const { desde, hasta } = f.periodo
  if (!desde) return null
  const mes = fecha(desde, { month: "long", year: "numeric" })
  if (!hasta) return mes
  const a = new Date(`${desde}T12:00:00`), b = new Date(`${hasta}T12:00:00`)
  // Un solo mes calendario: "diciembre de 2026"; si no, el rango de fechas
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear() && a.getDate() === 1) return mes
  return `${fecha(desde, { day: "numeric", month: "short" })} – ${fecha(hasta)}`
}

const ESTADO: Record<EstadoFacturaKiri, { label: () => string; clase: string; punto: string }> = {
  por_pagar: { label: () => tr("Por pagar"), clase: "bg-amber-500/15 text-amber-700 dark:text-amber-300", punto: "bg-amber-500" },
  vence_hoy: { label: () => tr("Vence hoy"), clase: "bg-orange-500/15 text-orange-700 dark:text-orange-300", punto: "bg-orange-500" },
  vencida: { label: () => tr("Vencida"), clase: "bg-rose-500/15 text-rose-700 dark:text-rose-300", punto: "bg-rose-500" },
  suspendida: { label: () => tr("Plan suspendido"), clase: "bg-rose-500/15 text-rose-700 dark:text-rose-300", punto: "bg-rose-500" },
  en_revision: { label: () => tr("Pago en revisión"), clase: "bg-sky-500/15 text-sky-700 dark:text-sky-300", punto: "bg-sky-500" },
  pagada: { label: () => tr("Pagada"), clase: "bg-kiri-emerald/15 text-kiri-emerald", punto: "bg-kiri-emerald" },
}

const abierta = (f: FacturaKiri) => f.estado !== "pagada" && f.estado !== "en_revision"

function EstadoPill({ estado, className }: { estado: EstadoFacturaKiri; className?: string }) {
  const e = ESTADO[estado]
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap", e.clase, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", e.punto)} />
      {e.label()}
    </span>
  )
}

function nombrePlan(f: FacturaKiri): string {
  if (f.concepto) return f.concepto
  const modo = f.plan?.modo === "ANNUAL" ? tr("anual") : f.plan?.modo === "SEMIANNUAL" ? tr("semestral") : tr("mensual")
  return f.plan?.nombre ? tr("{0} · {1}", [f.plan.nombre, modo]) : tr("Plan Kiri")
}

function Linea({ label, valor, detalle, fuerte, verde }: { label: string; valor: string; detalle?: string | null; fuerte?: boolean; verde?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <div className="min-w-0">
        <p className={cn(fuerte ? "font-bold" : "text-foreground/90")}>{label}</p>
        {detalle && <p className="text-xs text-muted-foreground">{detalle}</p>}
      </div>
      <p className={cn("tabular-nums shrink-0", fuerte && "font-bold", verde && "text-kiri-emerald font-semibold")}>{valor}</p>
    </div>
  )
}

/** Recibo con el diseño de Kiri */
function VistaFactura({ f, nativo }: { f: FacturaKiri; nativo: boolean }) {
  const periodo = periodoTexto(f)
  const tipo = f.tipoDocumento === "factura" ? tr("Factura de venta") : tr("Cuenta de cobro")
  const estadoTexto = f.estado === "pagada"
    ? (f.pagada ? tr("Pagada el {0}", [fecha(f.pagada, { day: "numeric", month: "long", year: "numeric" })]) : tr("Pagada"))
    : f.estado === "en_revision" ? tr("Reportaste el pago: FactoNet lo está revisando.")
    : f.estado === "suspendida" ? tr("Paga esta factura para reactivar tu plan.")
    : f.vence ? tr("Vence el {0}", [fecha(f.vence, { day: "numeric", month: "long", year: "numeric" })]) : null

  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-card">
      {/* Encabezado */}
      <div className="relative bg-gradient-to-br from-kiri-emerald to-kiri-forest px-5 pt-5 pb-6 text-white">
        <div className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute right-10 top-16 h-14 w-14 rounded-full bg-white/5" />
        <div className="relative flex items-center justify-between gap-3 pr-9">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-white/15 flex items-center justify-center">
              <Sprout className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-black">{tr("Kiri")}</p>
              <p className="text-[11px] text-white/75">{tipo}</p>
            </div>
          </div>
          <EstadoPill estado={f.estado} className="bg-white/90 dark:bg-white/90" />
        </div>
        <div className="relative mt-5">
          <p className="text-xs text-white/75">{tr("Total")}</p>
          <p className="text-3xl font-black tabular-nums tracking-tight">{formatCOP(f.total)}</p>
          {estadoTexto && <p className="mt-1 text-xs text-white/85">{estadoTexto}</p>}
        </div>
      </div>

      <div className="px-5 pt-5 pb-5 space-y-4">
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <p className="text-muted-foreground">{tr("Número")}</p>
            <p className="font-bold break-all">{f.codigo}</p>
          </div>
          <div className="text-right">
            <p className="text-muted-foreground">{tr("Emitida")}</p>
            <p className="font-bold">{fecha(f.emitida) ?? "—"}</p>
          </div>
          {periodo && (
            <div>
              <p className="text-muted-foreground">{tr("Periodo")}</p>
              <p className="font-bold first-letter:uppercase">{periodo}</p>
            </div>
          )}
          {f.vence && (
            <div className={cn(!periodo && "col-start-2", "text-right")}>
              <p className="text-muted-foreground">{tr("Vence")}</p>
              <p className="font-bold">{fecha(f.vence)}</p>
            </div>
          )}
        </div>

        <div className="border-t border-dashed border-border" />

        <div className="space-y-2.5">
          {f.precioPlan != null ? (
            <>
              <Linea label={nombrePlan(f)} valor={formatCOP(f.precioPlan)} />
              <Linea label={tr("Descuentos y beneficios")} detalle={tr("Precio de bienvenida, meses gratis o premios por invitar amigos")} valor={`− ${formatCOP(f.descuento)}`} verde />
            </>
          ) : (
            <Linea label={nombrePlan(f)} valor={formatCOP(f.subtotal - f.complementos.reduce((s, c) => s + c.valor, 0))} />
          )}
          {f.complementos.map((c, i) => <Linea key={i} label={c.nombre} valor={formatCOP(c.valor)} />)}
          {(f.cargos.length > 0 || f.precioPlan != null || f.complementos.length > 0) && (
            <div className="border-t border-border pt-2.5">
              <Linea label={tr("Subtotal")} valor={formatCOP(f.subtotal)} />
            </div>
          )}
          {f.cargos.map(c => (
            <Linea key={c.codigo} label={c.porcentaje != null ? tr("{0} ({1}%)", [c.nombre, c.porcentaje]) : c.nombre}
              valor={`${c.resta ? "− " : ""}${formatCOP(c.valor)}`} />
          ))}
          <div className="rounded-2xl bg-kiri-emerald/10 px-3 py-2.5">
            <Linea label={f.estado === "pagada" ? tr("Total pagado") : tr("Total a pagar")} valor={formatCOP(f.total)} fuerte />
          </div>
        </div>

        <div className="space-y-1 text-[11px] text-muted-foreground">
          {f.notaIva && <p>{f.notaIva}</p>}
          {f.resolucion && (
            <p>{tr("Resolución DIAN {0}{1}", [f.resolucion.numero, f.resolucion.fecha ? ` (${fecha(f.resolucion.fecha)})` : ""])}
              {f.resolucion.desde != null && f.resolucion.hasta != null && <>{" · "}{tr("numeración {0}{1} a {0}{2}", [f.resolucion.prefijo ?? "", f.resolucion.desde, f.resolucion.hasta])}</>}
            </p>
          )}
          <p className="flex items-center gap-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logos/factonet.png" alt="" className="h-4 w-4 rounded object-cover shrink-0" />
            {tr("Emitida por CycloNet S.A.S. a través de FactoNet.")}
          </p>
        </div>

        {!nativo && (
          <Button asChild className={cn("w-full gap-2", !abierta(f) && "bg-transparent border border-kiri-emerald/40 text-kiri-emerald hover:bg-kiri-emerald/10")}>
            <a href={f.urlFactonet} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logos/factonet.png" alt="" className="h-5 w-5 rounded-md object-cover bg-white" />
              {abierta(f) ? tr("Pagar en FactoNet") : tr("Ver detalle en FactoNet")}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </Button>
        )}
      </div>
    </div>
  )
}

/** Recibo de un pago con la tienda (lo cobró y lo facturó Apple o Google) */
function VistaPagoTienda({ p }: { p: PagoTiendaKiri }) {
  const reembolsado = p.estado === "reembolsado"
  const largo: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }
  const renovacion = p.tipo !== "suscripcion" || reembolsado || !p.hasta ? null
    : p.renovacion === "activa" ? tr("Se renueva sola el {0}", [fechaDe(p.hasta, largo)])
    : p.renovacion === "cancelada" ? tr("Cancelaste la renovación: tu plan sigue hasta el {0}", [fechaDe(p.hasta, largo)])
    : p.renovacion === "vencida" ? tr("Terminó el {0}", [fechaDe(p.hasta, largo)])
    : p.renovacion === "renovada" ? tr("Cubrió hasta el {0} y luego se renovó", [fechaDe(p.hasta, largo)])
    : null
  const nota = p.tienda === "app_store"
    ? tr("Apple cobró este pago y te envió el recibo al correo de tu cuenta de Apple. Tu suscripción se administra o se cancela en Ajustes → tu nombre → Suscripciones.")
    : p.tienda === "play_store"
      ? tr("Google Play cobró este pago y te envió el recibo al correo de tu cuenta de Google. Tu suscripción se administra o se cancela en Google Play → Pagos y suscripciones.")
      : tr("La tienda de tu celular cobró este pago y te envió el recibo.")

  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-card">
      <div className="relative bg-gradient-to-br from-kiri-emerald to-kiri-forest px-5 pt-5 pb-6 text-white">
        <div className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10" />
        <div className="relative flex items-center justify-between gap-3 pr-9">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-white/15 flex items-center justify-center">
              <Sprout className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-black">{tr("Kiri")}</p>
              <p className="text-[11px] text-white/75">{tr("Pago en {0}", [nombreTienda(p)])}</p>
            </div>
          </div>
          <PagoPill p={p} className="bg-white/90 dark:bg-white/90" />
        </div>
        <div className="relative mt-5">
          <p className="text-xs text-white/75">{reembolsado ? tr("Reembolsado") : tr("Total pagado")}</p>
          <p className="text-3xl font-black tabular-nums tracking-tight">{p.valor != null ? formatMoneda(p.valor, p.moneda) : "—"}</p>
          <p className="mt-1 text-xs text-white/85">{tr("Pagado el {0}", [fechaDe(p.fecha, largo)])}</p>
        </div>
      </div>

      <div className="px-5 pt-5 pb-5 space-y-4">
        <div className="space-y-2.5">
          <Linea label={p.tipo === "monedas" ? p.descripcion : tr("{0} · mensual", [p.descripcion])}
            detalle={p.precioBienvenida ? tr("Precio de bienvenida del primer mes") : p.evento === "renovacion" ? tr("Renovación mensual") : null}
            valor={p.valor != null ? formatMoneda(p.valor, p.moneda) : "—"} />
          <div className="rounded-2xl bg-kiri-emerald/10 px-3 py-2.5">
            <Linea label={tr("Total pagado")} valor={p.valor != null ? formatMoneda(p.valor, p.moneda) : "—"} fuerte />
          </div>
          {renovacion && <p className="text-xs font-semibold text-foreground/80">{renovacion}</p>}
          {p.tipo === "monedas" && !reembolsado && <p className="text-xs font-semibold text-foreground/80">{tr("Las monedas ya están en tu jardín.")}</p>}
          {reembolsado && <p className="text-xs font-semibold text-rose-600">{tr("La tienda te devolvió este pago.")}</p>}
        </div>

        <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
          <Smartphone className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          {nota}
        </p>
      </div>
    </div>
  )
}

function PagoPill({ p, className }: { p: PagoTiendaKiri; className?: string }) {
  const reembolsado = p.estado === "reembolsado"
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap",
      reembolsado ? "bg-rose-500/15 text-rose-700 dark:text-rose-300" : "bg-kiri-emerald/15 text-kiri-emerald", className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", reembolsado ? "bg-rose-500" : "bg-kiri-emerald")} />
      {reembolsado ? tr("Reembolsado") : tr("Pagado")}
    </span>
  )
}

/** Una fila de la lista: factura de FactoNet o pago con la tienda */
type Item = { clave: string; cuando: number; factura?: FacturaKiri; pago?: PagoTiendaKiri }

export function FacturasKiri({ correo, urlFactonet, nativo, conPlanPago }: {
  correo?: string | null
  urlFactonet?: string | null
  nativo: boolean
  /** Tiene (o pidió) un plan pago o una factura avisada: FactoNet ya le sirve */
  conPlanPago: boolean
}) {
  const [estado, setEstado] = useState<{ cargando: boolean; disponible: boolean; facturas: FacturaKiri[]; pagos: PagoTiendaKiri[] }>({ cargando: true, disponible: true, facturas: [], pagos: [] })
  const [abiertaId, setAbiertaId] = useState<string | null>(null)
  const [verTodas, setVerTodas] = useState(false)

  const cargar = () => {
    setEstado(e => ({ ...e, cargando: true }))
    planApi.facturas().then(({ data }) => {
      setEstado({ cargando: false, disponible: data?.disponible ?? false, facturas: data?.facturas ?? [], pagos: data?.pagosTienda ?? [] })
    })
  }
  useEffect(cargar, [])

  const { cargando, disponible, facturas, pagos } = estado
  // Facturas y pagos con la tienda juntos, del más reciente al más antiguo
  const items: Item[] = [
    ...facturas.map(f => ({ clave: `f-${f.id}`, cuando: f.emitida ? new Date(`${f.emitida}T12:00:00`).getTime() : 0, factura: f })),
    ...pagos.map(p => ({ clave: `t-${p.id}`, cuando: new Date(p.fecha).getTime(), pago: p })),
  ].sort((a, b) => b.cuando - a.cuando)
  const seleccionado = items.find(i => i.clave === abiertaId) ?? null
  const visibles = verTodas ? items : items.slice(0, 4)
  const porPagar = facturas.filter(abierta)
  const totalPendiente = porPagar.reduce((s, f) => s + f.total, 0)
  // FactoNet solo sirve a quien tiene (o pidió) un plan pago o ya tiene facturas
  const enlaceFactonet = urlFactonet && (conPlanPago || facturas.length > 0) ? urlFactonet : null

  return (
    <>
      <div className="flex items-start gap-3">
        <div className="h-12 w-12 rounded-2xl bg-sky-500/10 overflow-hidden shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logos/factonet.png" alt="FactoNet" className="h-full w-full object-cover" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-bold">{tr("Tus facturas")}</h2>
          <p className="text-sm text-muted-foreground">{nativo
            ? tr("Lo que has pagado por tu plan de Kiri. Toca un pago para verlo.")
            : tr("Toca una factura para verla. El detalle completo, tu contrato y el pago están en FactoNet, la plataforma de facturación de Cyclonet.")}</p>
        </div>
      </div>

      {porPagar.length > 0 && !nativo && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-muted-foreground">{porPagar.length === 1 ? tr("Tienes 1 factura por pagar") : tr("Tienes {0} facturas por pagar", [porPagar.length])}</p>
            <p className="text-xl font-black tabular-nums">{formatCOP(totalPendiente)}</p>
          </div>
          <Button size="sm" onClick={() => setAbiertaId(`f-${porPagar[0].id}`)} className="shrink-0">{tr("Ver factura")}</Button>
        </div>
      )}

      {cargando ? (
        <div className="space-y-2">
          {[0, 1].map(i => <div key={i} className="h-[68px] rounded-2xl bg-muted/50 animate-pulse" />)}
        </div>
      ) : !disponible ? (
        <div className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground flex items-center justify-between gap-3">
          <p>{tr("No pudimos traer tus facturas en este momento.")}</p>
          <Button size="sm" variant="outline" onClick={cargar} className="gap-1.5 shrink-0"><RefreshCw className="h-3.5 w-3.5" />{tr("Reintentar")}</Button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-5 text-center">
          <FileText className="h-8 w-8 text-muted-foreground/60 mx-auto mb-2" />
          <p className="text-sm font-semibold">{tr("Aún no tienes facturas")}</p>
          <p className="text-xs text-muted-foreground mt-1">
            {conPlanPago
              ? tr("Tu primera factura llega al empezar tu periodo de cobro y aquí la verás con todo su detalle.")
              : tr("Cuando te suscribas a un plan, aquí verás cada factura con su detalle.")}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {visibles.map(({ clave, factura: f, pago: p }) => (
            <li key={clave}>
              <button type="button" onClick={() => setAbiertaId(clave)}
                className="w-full rounded-2xl border border-border bg-card hover:border-kiri-emerald/50 hover:bg-kiri-emerald/5 transition-colors px-3.5 py-3 flex items-center gap-3 text-left">
                {f ? (
                  <>
                    <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center shrink-0",
                      f.estado === "pagada" ? "bg-kiri-emerald/10 text-kiri-emerald" : abierta(f) ? "bg-amber-500/10 text-amber-600" : "bg-sky-500/10 text-sky-600")}>
                      <Receipt className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold truncate first-letter:uppercase">{periodoTexto(f) ?? fecha(f.emitida) ?? f.codigo}</p>
                      <p className="text-xs text-muted-foreground truncate">{f.plan?.nombre ?? f.concepto ?? tr("Plan Kiri")}{" · "}{f.codigo}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-black tabular-nums">{formatCOP(f.total)}</p>
                      <EstadoPill estado={f.estado} className="mt-0.5" />
                    </div>
                  </>
                ) : p ? (
                  <>
                    <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center shrink-0",
                      p.estado === "reembolsado" ? "bg-rose-500/10 text-rose-600" : "bg-kiri-emerald/10 text-kiri-emerald")}>
                      {p.tipo === "monedas" ? <Coins className="h-5 w-5" /> : <Smartphone className="h-5 w-5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold truncate">{p.descripcion}</p>
                      <p className="text-xs text-muted-foreground truncate">{tr("Pagado en {0}", [nombreTienda(p)])}{" · "}{fechaDe(p.fecha)}{p.prueba ? ` · ${tr("prueba")}` : ""}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-black tabular-nums">{p.valor != null ? formatMoneda(p.valor, p.moneda) : "—"}</p>
                      <PagoPill p={p} className="mt-0.5" />
                    </div>
                  </>
                ) : null}
                <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
              </button>
            </li>
          ))}
          {items.length > 4 && (
            <li>
              <button type="button" onClick={() => setVerTodas(v => !v)} className="w-full text-center text-xs font-semibold text-kiri-emerald py-1.5">
                {verTodas ? tr("Ver menos") : tr("Ver todo ({0})", [items.length])}
              </button>
            </li>
          )}
        </ul>
      )}

      {!nativo && (
        <div className="rounded-2xl bg-muted/40 p-3 space-y-3">
          <div className="flex items-start gap-2 text-xs">
            <LogIn className="h-4 w-4 text-kiri-emerald shrink-0 mt-0.5" />
            <p>{tr("En FactoNet entras con")}{" "}<strong>{tr("tu mismo correo y contraseña de Kiri")}</strong>
              {correo && <>{" "}(<span className="break-all">{correo}</span>)</>}.
            </p>
          </div>
          <Button asChild={!!enlaceFactonet} variant="outline" size="sm" disabled={!enlaceFactonet} className="w-full gap-2 border-kiri-emerald/40 text-kiri-emerald">
            {enlaceFactonet ? (
              <a href={enlaceFactonet} target="_blank" rel="noopener noreferrer">{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/logos/factonet.png" alt="" className="h-4 w-4 rounded object-cover" />{tr("Ver contrato y facturas en FactoNet")}<ExternalLink className="h-3.5 w-3.5" /></a>
            ) : <span>{tr("Ver contrato y facturas en FactoNet")}</span>}
          </Button>
        </div>
      )}

      <Dialog open={!!seleccionado} onOpenChange={o => { if (!o) setAbiertaId(null) }}>
        <DialogContent className="max-w-md p-0 border-0 bg-transparent shadow-none max-h-[92dvh] overflow-y-auto [&>button:last-child]:text-white [&>button:last-child]:opacity-90 [&>button:last-child]:z-10">
          <DialogTitle className="sr-only">{seleccionado?.factura ? tr("Factura {0}", [seleccionado.factura.codigo]) : seleccionado?.pago ? tr("Pago en {0}", [nombreTienda(seleccionado.pago)]) : tr("Factura")}</DialogTitle>
          <DialogDescription className="sr-only">{seleccionado?.pago ? tr("Recibo de tu pago con la tienda") : tr("Vista previa de tu factura de Kiri")}</DialogDescription>
          {seleccionado?.factura && <VistaFactura f={seleccionado.factura} nativo={nativo} />}
          {seleccionado?.pago && <VistaPagoTienda p={seleccionado.pago} />}
        </DialogContent>
      </Dialog>
    </>
  )
}
