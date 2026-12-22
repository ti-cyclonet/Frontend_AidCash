"use client"

/**
 * Un movimiento del banco por confirmar. Kiri ya propone qué fue (nombre,
 * categoría y si es gasto hormiga) leyendo el comercio de la alerta; aquí se
 * corrige lo que haga falta antes de registrarlo. Lo que se cambie se recuerda
 * para la próxima compra en ese mismo comercio.
 */
import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import {
  ArrowDownLeft, Banknote, Bike, Bug, Building2, Bus, Car, Check, ChevronDown, Clapperboard, Coffee, CreditCard, Dumbbell, Fuel,
  GraduationCap, HandCoins, HeartPulse, Home, Landmark, Laptop, Lightbulb, Loader2, ParkingCircle, PawPrint, Pencil, Pill, Plane, Plus,
  Scissors, Shirt, ShoppingBag, ShoppingCart, Tv, User, UtensilsCrossed, Wallet, Wine, Wrench, X, type LucideIcon,
} from "lucide-react"
import type { BudgetCategory, MovimientoBanco } from "@/lib/api-client"
import { Atajos, type Atajo } from "@/components/formularios/Campos"
import { IconoCategoria } from "@/components/iconos/IconoKiri"
import { useCategoriaSugerida } from "@/hooks/use-budget-categories"
import { esGastoHormiga } from "@/lib/hormiga"
import { vibrar } from "@/lib/nativo"
import { localeFecha, tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** Lo que el usuario va a registrar (empieza con lo que propone Kiri) */
export interface Borrador {
  nombre: string
  categoriaId: string | null
  /** Registrar creando la categoría que propone Kiri (m.categoriaNueva) */
  crearCategoria: boolean
  esHormiga: boolean
  tarjetaId: string | null
  tipoIngreso: "salario" | "extra"
}

export function borradorInicial(m: MovimientoBanco, tarjetas: { id: string }[]): Borrador {
  return {
    nombre: m.nombreSugerido ?? "",
    categoriaId: m.budgetCategoryId,
    crearCategoria: !m.budgetCategoryId && !!m.categoriaNueva,
    esHormiga: m.esHormiga ?? (m.tipo === "gasto" && esGastoHormiga(m.nombreSugerido ?? "", m.monto)),
    tarjetaId: m.tipo === "gasto" && m.medio === "tarjeta_credito" && tarjetas.length === 1 ? tarjetas[0].id : null,
    tipoIngreso: "extra",
  }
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

export function TarjetaMovimiento({ m, b, onCambio, categorias, tarjetas, formatAmount, onRegistrar, onDescartar }: {
  m: MovimientoBanco
  b: Borrador
  onCambio: (cambio: Partial<Borrador>) => void
  categorias: BudgetCategory[]
  tarjetas: { id: string; nombre: string }[]
  formatAmount: (n: number) => string
  onRegistrar: (m: MovimientoBanco) => Promise<boolean>
  onDescartar: (m: MovimientoBanco) => Promise<void>
}) {
  const esGasto = m.tipo === "gasto"
  const [ocupado, setOcupado] = useState<"si" | "no" | null>(null)
  const [verTexto, setVerTexto] = useState(false)
  const [faltaNombre, setFaltaNombre] = useState(false)
  const nombreRef = useRef<HTMLInputElement>(null)
  const fecha = new Date(m.fecha).toLocaleDateString(localeFecha(), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
  const conTarjeta = esGasto && m.medio === "tarjeta_credito" && tarjetas.length > 0
  const [Icono, rubro] = RUBROS()[m.rubro ?? ""] ?? [esGasto ? ShoppingBag : ArrowDownLeft, null]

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
    if (esGasto && !b.nombre.trim()) { setFaltaNombre(true); nombreRef.current?.focus(); return }
    setOcupado("si")
    vibrar("toque")
    if (!(await onRegistrar(m))) setOcupado(null)
  }

  const chip = (activo: boolean) => cn("shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors flex items-center gap-1.5",
    activo ? "border-kiri-emerald bg-kiri-emerald text-white" : "border-border hover:bg-muted")

  return (
    <motion.li layout="position" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40, height: 0, marginTop: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className="rounded-3xl border border-border bg-card p-4 space-y-3 overflow-hidden">
      {/* Qué fue y cuánto */}
      <div className="flex items-start gap-3">
        <div className={cn("h-11 w-11 rounded-2xl flex items-center justify-center shrink-0",
          esGasto ? "bg-rose-500/10 text-rose-600 dark:text-rose-400" : "bg-kiri-emerald/10 text-kiri-emerald")}>
          <Icono className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className={cn("text-xl font-black tabular-nums leading-tight", !esGasto && "text-kiri-emerald")}>{esGasto ? "-" : "+"}{formatAmount(m.monto)}</p>
          <p className="text-[11px] text-muted-foreground truncate">{[rubro, m.banco, fecha].filter(Boolean).join(" · ")}{m.ultimos4 ? ` · *${m.ultimos4}` : ""}</p>
        </div>
      </div>

      {/* Nombre: lo que Kiri leyó, editable */}
      <div className="space-y-1.5">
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
      </div>

      {esGasto && (categorias.length > 0 || m.categoriaNueva) && (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-0.5">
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
        </div>
      )}

      {conTarjeta && (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto -mx-1 px-1">
          {tarjetas.map(t => (
            <button key={t.id} type="button" onClick={() => onCambio({ tarjetaId: t.id })} className={chip(b.tarjetaId === t.id)}><CreditCard className="h-3.5 w-3.5" />{t.nombre}</button>
          ))}
          <button type="button" onClick={() => onCambio({ tarjetaId: null })} className={chip(b.tarjetaId === null)}><Wallet className="h-3.5 w-3.5" />{tr("De mi plata")}</button>
        </div>
      )}

      {esGasto ? (
        <button type="button" role="switch" aria-checked={b.esHormiga} onClick={() => { aMano.current.hormiga = true; onCambio({ esHormiga: !b.esHormiga }) }}
          className="w-full flex items-center justify-between gap-3 px-1 py-0.5 text-left">
          <span className="flex items-center gap-2 text-[13px] font-semibold"><Bug className="h-4 w-4 text-amber-700 dark:text-amber-400" />{tr("Gasto hormiga")}</span>
          <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", b.esHormiga ? "bg-cyclon-pink" : "bg-muted")}>
            <span className={cn("absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform", b.esHormiga && "translate-x-5")} />
          </span>
        </button>
      ) : (
        <div className="flex gap-1.5">
          <button type="button" onClick={() => onCambio({ tipoIngreso: "salario" })} className={chip(b.tipoIngreso === "salario")}>{tr("Sueldo")}</button>
          <button type="button" onClick={() => onCambio({ tipoIngreso: "extra" })} className={chip(b.tipoIngreso === "extra")}>{tr("Ingreso extra")}</button>
        </div>
      )}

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

      <div className="flex gap-2">
        <button type="button" disabled={!!ocupado} onClick={async () => { setOcupado("no"); await onDescartar(m); setOcupado(null) }}
          className="h-11 px-3 rounded-xl border border-border text-[13px] font-medium whitespace-nowrap flex items-center gap-1.5 disabled:opacity-50">
          {ocupado === "no" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}{tr("No lo anotes")}
        </button>
        <button type="button" disabled={!!ocupado} onClick={registrar}
          className="flex-1 min-w-0 h-11 rounded-xl bg-kiri-emerald text-white text-[13px] font-semibold whitespace-nowrap flex items-center justify-center gap-1.5 disabled:opacity-60">
          {ocupado === "si" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{tr("Registrar")}
        </button>
      </div>
    </motion.li>
  )
}
