"use client"

/**
 * Sueldo base + Balance de obligaciones de la Billetera.
 *
 * Dos tarjetas oscuras lado a lado; tocar una abre su panel justo debajo
 * (uno a la vez, con animación de altura y una flechita que se desliza a la
 * tarjeta activa):
 *  - Ingresos: cómo te pagan, atajo para registrar el sueldo del periodo y
 *    los ingresos extra (agregar, editar sin perderlo, eliminar con
 *    confirmación y "Me llegó" para registrarlo en la billetera).
 *  - Obligaciones: lo que vence en el periodo ordenado por día, cuánto de eso
 *    cubre tu saldo y cuáles están vencidas.
 */

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import {
  ArrowRight, CalendarDays, CalendarRange, Check, ChevronDown, Clock, CreditCard,
  HandCoins, Landmark, PartyPopper, Pencil, Plus, Receipt, Repeat, Settings2, Trash2,
  Users, Wallet, X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { MoneyInput } from "@/components/ui/money-input"
import { OdometerAmount } from "@/components/ui/odometer-amount"
import { useFinanceData } from "@/hooks/use-finance-data"
import { useAppContext } from "@/lib/app-context"
import { diasDeQuincenas, ingresoDeQuincena, ingresoMensual } from "@/lib/ingresos"
import { infoDePago } from "@/lib/payment-schedule"
import { getDisplayAmount } from "@/lib/distribucion-billetera"
import { type PeriodInfo } from "@/lib/period-filter"
import { fechaDelPrestamo } from "@/lib/obligaciones-pendientes"
import type { ExtraIncome, ExtraIncomeTemporality } from "@/lib/types"
import { tr, localeFecha } from "@/lib/i18n"

type Fmt = (n: number) => string
type Panel = "ingresos" | "obligaciones" | null

const RESORTE = { type: "spring", stiffness: 380, damping: 32 } as const

interface Props {
  variable: boolean
  sueldoPeriodo: number
  descripcionIngreso: string
  saldo: number
  obligacionesTotal: number
  periodRange: string
  periodData: PeriodInfo
  formatAmount: Fmt
  onEditarIngreso: () => void
  onRegistrarSueldo: () => void
  onRegistrarExtra: (ids: string[], monto: number) => void
}

// ─── Obligaciones del periodo, ya normalizadas ────────────────────────────────

interface ItemObligacion {
  id: string
  nombre: string
  dia: string
  orden: number
  monto: number
  cuota: number
  quincenal: boolean
  vencida: boolean
  tipo: "tarjeta" | "deuda" | "fijo" | "prestamo"
}

function diaVisible(dia: string): string {
  return dia.includes("-") ? dia.split("-").pop() || dia : dia
}

function usarObligaciones(p: PeriodInfo): ItemObligacion[] {
  return useMemo(() => {
    const hoy = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())
    const items: ItemObligacion[] = [
      ...p.periodDebts.map(d => ({
        id: d.id, nombre: d.nombre, dia: diaVisible(d.diasPago || ""),
        orden: parseInt(diaVisible(d.diasPago || "")) || 99,
        monto: p.pendientePorId[d.id] ?? 0, cuota: d.cuotaPeriodo,
        quincenal: d.frecuenciaPago === "quincenal",
        vencida: infoDePago(d).status === "vencido" || (d.montoAtrasado ?? 0) > 0,
        tipo: (d.tipoDeuda === "TARJETA_CREDITO" ? "tarjeta" : "deuda") as ItemObligacion["tipo"],
      })),
      ...p.periodFixed.map(f => ({
        id: f.id, nombre: f.nombre, dia: diaVisible(f.fechaCorte || ""),
        orden: parseInt(diaVisible(f.fechaCorte || "")) || 99,
        monto: p.pendientePorId[f.id] ?? 0, cuota: getDisplayAmount(f),
        quincenal: f.frecuencia === "quincenal",
        vencida: infoDePago(f).status === "vencido" || (f.montoAtrasado ?? 0) > 0,
        tipo: "fijo" as const,
      })),
      ...p.prestamosDelPeriodo.map(({ prestamo, monto }, i) => {
        const fecha = fechaDelPrestamo(prestamo)
        return {
          id: `prestamo-${i}`,
          nombre: (prestamo as { descripcion?: string }).descripcion || tr("Préstamo en Social"),
          dia: fecha ? String(fecha.getDate()) : "", orden: fecha ? fecha.getDate() : 99,
          monto, cuota: monto, quincenal: false,
          vencida: !!fecha && fecha < hoy, tipo: "prestamo" as const,
        }
      }),
    ]
    // Primero lo vencido, luego por día de pago
    return items.sort((a, b) => Number(b.vencida) - Number(a.vencida) || a.orden - b.orden)
  }, [p])
}

// ─── Componente principal ─────────────────────────────────────────────────────

export function BilleteraPaneles(props: Props) {
  const { variable, sueldoPeriodo, descripcionIngreso, saldo, obligacionesTotal, periodData, formatAmount } = props
  const { extraIncomes } = useFinanceData()
  const [panel, setPanel] = useState<Panel>(null)
  const contenedor = useRef<HTMLDivElement>(null)
  const items = usarObligaciones(periodData)
  const vencidas = items.filter(i => i.vencida).length
  const cubre = obligacionesTotal > 0 ? Math.min(100, Math.round((Math.max(0, saldo) / obligacionesTotal) * 100)) : 100
  const totalExtras = extraIncomes.reduce((a, e) => a + e.monto, 0)

  // Cerrar el panel al tocar fuera (los diálogos que abre no cuentan)
  useEffect(() => {
    if (!panel) return
    const fuera = (e: MouseEvent) => {
      // composedPath y no closest: el botón tocado puede haber salido del DOM
      // (ej. "Agregar" se oculta al abrir el formulario) antes de llegar aquí
      const camino = e.composedPath()
      if (contenedor.current && camino.includes(contenedor.current)) return
      if (camino.some(n => n instanceof HTMLElement && n.getAttribute("role") === "dialog")) return
      setPanel(null)
    }
    const timer = setTimeout(() => document.addEventListener("click", fuera), 50)
    return () => { clearTimeout(timer); document.removeEventListener("click", fuera) }
  }, [panel])

  const alternar = (p: Exclude<Panel, null>) => setPanel(v => (v === p ? null : p))

  return (
    <div ref={contenedor} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Tarjeta activo={panel === "ingresos"} onToggle={() => alternar("ingresos")} tono="verde"
          Icono={Wallet} etiqueta={variable ? tr("Ingreso variable") : tr("Sueldo base")}>
          <OdometerAmount value={sueldoPeriodo} formatAmount={formatAmount} className="text-xl sm:text-2xl font-black text-white" />
          <p className="text-[11px] leading-snug text-white/55 mt-1 line-clamp-2">{descripcionIngreso}</p>
          {extraIncomes.length > 0 && (
            <span className="mt-2.5 inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              <HandCoins className="h-3 w-3" />{tr("+{0} en extras", [formatAmount(totalExtras)])}
            </span>
          )}
        </Tarjeta>

        <Tarjeta activo={panel === "obligaciones"} onToggle={() => alternar("obligaciones")} tono="ambar"
          Icono={Landmark} etiqueta={tr("Balance obligaciones")}>
          <OdometerAmount value={obligacionesTotal} formatAmount={formatAmount} className="text-xl sm:text-2xl font-black text-white" />
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <p className="text-[11px] text-amber-300/80">
              {items.length === 0 ? tr("Todo al día") : items.length === 1 ? tr("1 por pagar") : tr("{0} por pagar", [items.length])}
            </p>
            {vencidas > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-1.5 py-0.5 text-[10px] font-bold text-red-300">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-400" />
                </span>
                {vencidas === 1 ? tr("1 vencida") : tr("{0} vencidas", [vencidas])}
              </span>
            )}
          </div>
          {obligacionesTotal > 0 && (
            <div className="mt-2.5">
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <motion.div className={cn("h-full rounded-full", cubre >= 100 ? "bg-emerald-400" : "bg-amber-400")}
                  initial={{ width: 0 }} animate={{ width: `${cubre}%` }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} />
              </div>
              <p className="mt-1 text-[10px] text-white/45">{tr("Tu saldo cubre el {0}%", [cubre])}</p>
            </div>
          )}
        </Tarjeta>
      </div>

      <AnimatePresence initial={false} mode="wait">
        {panel && (
          <motion.div key={panel}
            initial={{ opacity: 0, height: 0, y: -8 }} animate={{ opacity: 1, height: "auto", y: 0 }} exit={{ opacity: 0, height: 0, y: -8 }}
            transition={{ height: { duration: 0.32, ease: [0.22, 1, 0.36, 1] }, opacity: { duration: 0.2 } }}
            className="overflow-hidden">
            {panel === "ingresos"
              ? <PanelIngresos {...props} />
              : <PanelObligaciones items={items} saldo={saldo} total={obligacionesTotal} cubre={cubre} periodRange={props.periodRange} formatAmount={formatAmount} />}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Tarjeta oscura (abre/cierra su panel) ────────────────────────────────────

function Tarjeta({ activo, onToggle, tono, Icono, etiqueta, accion, children }: {
  activo: boolean; onToggle: () => void; tono: "verde" | "ambar"; Icono: typeof Wallet
  etiqueta: string; accion?: React.ReactNode; children: React.ReactNode
}) {
  const reducir = useReducedMotion()
  const verde = tono === "verde"
  return (
    <div className="relative">
      <motion.div role="button" tabIndex={0} aria-expanded={activo}
        onClick={onToggle}
        onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle() } }}
        whileTap={{ scale: 0.97 }} whileHover={{ y: -2 }}
        className={cn(
          "relative h-full overflow-hidden rounded-[1.4rem] bg-gray-900 dark:bg-gray-800 p-4 cursor-pointer select-none outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-white/40",
          activo && (verde ? "ring-2 ring-emerald-400/70 shadow-lg shadow-emerald-900/30" : "ring-2 ring-amber-400/70 shadow-lg shadow-amber-900/30"),
        )}>
        <motion.div aria-hidden className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full blur-2xl"
          style={{ background: verde ? "rgba(52,211,153,0.28)" : "rgba(251,191,36,0.24)" }}
          animate={activo && !reducir ? { scale: [1, 1.3, 1], opacity: [0.55, 1, 0.55] } : { scale: 1, opacity: 0.45 }}
          transition={activo && !reducir ? { duration: 3, repeat: Infinity, ease: "easeInOut" } : { duration: 0.4 }} />
        <div className="relative flex items-center justify-between gap-2">
          <span className={cn("h-9 w-9 shrink-0 rounded-xl flex items-center justify-center",
            verde ? "bg-emerald-400/15 text-emerald-300" : "bg-amber-400/15 text-amber-300")}>
            <Icono className="h-[18px] w-[18px]" />
          </span>
          <div className="flex items-center shrink-0 -mr-1.5">
            {accion}
            <motion.span animate={{ rotate: activo ? 180 : 0 }} transition={RESORTE}
              className={cn("h-8 w-8 flex items-center justify-center", verde ? "text-white/45" : "text-amber-300/70")}>
              <ChevronDown className="h-4 w-4" />
            </motion.span>
          </div>
        </div>
        <p className={cn("relative mt-3 text-[10px] font-bold uppercase tracking-wider leading-tight", verde ? "text-white/55" : "text-amber-300")}>{etiqueta}</p>
        <div className="relative mt-1">{children}</div>
      </motion.div>
      {/* Flechita que conecta la tarjeta activa con su panel */}
      {activo && (
        <motion.span layoutId="billetera-flecha" transition={RESORTE} aria-hidden
          style={{ x: "-50%", rotate: 45 }}
          className="absolute left-1/2 -bottom-[13px] z-10 h-3.5 w-3.5 rounded-[3px] bg-card shadow-[-1px_-1px_0_0_hsl(var(--border))]" />
      )}
    </div>
  )
}

// ─── Panel de ingresos ────────────────────────────────────────────────────────

const SUGERENCIAS = [tr("Bono"), tr("Freelance"), tr("Arriendo"), tr("Prima"), tr("Comisiones")]

const TEMPORALIDADES: { valor: ExtraIncomeTemporality; label: string; Icono: typeof Clock }[] = [
  { valor: "una_vez", label: tr("Una vez"), Icono: Clock },
  { valor: "definido", label: tr("Temporal"), Icono: CalendarRange },
  { valor: "indefinido", label: tr("Siempre"), Icono: Repeat },
]

function iconoTemporalidad(t: ExtraIncomeTemporality) {
  return t === "una_vez" ? Clock : t === "definido" ? CalendarRange : Repeat
}

/** Próxima fecha con ese día del mes (si ya pasó este mes, el siguiente). */
function fechaDelDia(dia: string): string | null {
  const n = Number(dia)
  if (!n || n < 1 || n > 31) return null
  const hoy = new Date()
  const fecha = new Date(hoy.getFullYear(), hoy.getMonth(), n)
  if (fecha < hoy) fecha.setMonth(fecha.getMonth() + 1)
  // Armada a mano: toISOString la pasaría a UTC y podría correrla un día
  const dos = (x: number) => String(x).padStart(2, "0")
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`
}

/** Día del mes de una fecha guardada como "YYYY-MM-DD…" (sin pasar por la zona horaria). */
function diaDeFecha(iso: string): number {
  return Number(iso.slice(8, 10)) || new Date(iso).getDate()
}

function PanelIngresos({ variable, sueldoPeriodo, descripcionIngreso, formatAmount, onEditarIngreso, onRegistrarSueldo, onRegistrarExtra }: Props) {
  const { extraIncomes, addExtraIncome, updateExtraIncome, removeExtraIncome } = useFinanceData()
  const [formAbierto, setFormAbierto] = useState(false)
  const [editando, setEditando] = useState<string | null>(null)
  const [nombre, setNombre] = useState("")
  const [monto, setMonto] = useState("")
  const [temp, setTemp] = useState<ExtraIncomeTemporality>("una_vez")
  const [periodos, setPeriodos] = useState("")
  const [dia, setDia] = useState("")
  const [guardando, setGuardando] = useState(false)
  const [borrar, setBorrar] = useState<string | null>(null)

  // La confirmación de borrar se cancela sola si no la tocan
  useEffect(() => {
    if (!borrar) return
    const t = setTimeout(() => setBorrar(null), 3500)
    return () => clearTimeout(t)
  }, [borrar])

  const limpiar = () => { setNombre(""); setMonto(""); setTemp("una_vez"); setPeriodos(""); setDia(""); setEditando(null); setFormAbierto(false) }

  const editar = (e: ExtraIncome) => {
    setEditando(e.id)
    setNombre(e.nombre)
    setMonto(String(e.monto))
    setTemp(e.temporalidad)
    setPeriodos(e.mesesRestantes ? String(e.mesesRestantes) : "")
    setDia(e.fechaRecepcion ? String(diaDeFecha(e.fechaRecepcion)) : "")
    setFormAbierto(true)
  }

  const guardar = async () => {
    if (!nombre.trim() || !(Number(monto) > 0)) return
    setGuardando(true)
    const datos = {
      nombre: nombre.trim(),
      monto: Number(monto),
      temporalidad: temp,
      mesesRestantes: temp === "definido" ? Math.max(1, Number(periodos) || 1) : null,
      fechaRecepcion: temp === "una_vez" ? null : fechaDelDia(dia),
    }
    // Editar ya no borra el ingreso antes de tiempo: si cancelas, sigue ahí
    if (editando) await updateExtraIncome(editando, datos)
    else await addExtraIncome(datos)
    setGuardando(false)
    limpiar()
  }

  const totalExtras = extraIncomes.reduce((a, e) => a + e.monto, 0)

  return (
    <div className="rounded-[1.6rem] bg-card shadow-sm border border-border/60 p-4 sm:p-5 space-y-4">
      {/* Cómo te pagan */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-bold text-sm">{tr("Tus ingresos")}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{descripcionIngreso}</p>
        </div>
        <button onClick={onEditarIngreso}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1.5 text-[11px] font-bold text-foreground/80 hover:bg-muted transition-colors">
          <Settings2 className="h-3.5 w-3.5" />{tr("Cambiar")}
        </button>
      </div>

      {/* Los días en que te pagan, con el próximo resaltado */}
      {!variable && <FechasDePago formatAmount={formatAmount} />}

      {/* Atajo: registrar el sueldo de este periodo */}
      <motion.button onClick={onRegistrarSueldo} whileTap={{ scale: 0.98 }}
        className="group w-full flex items-center gap-3 rounded-2xl bg-gradient-to-r from-kiri-emerald to-emerald-600 p-3.5 text-left text-white shadow-md shadow-emerald-900/15">
        <span className="h-10 w-10 shrink-0 rounded-xl bg-white/15 flex items-center justify-center"><Wallet className="h-5 w-5" /></span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-bold">{variable ? tr("Registrar lo que te entró") : tr("¿Ya te pagaron?")}</span>
          <span className="block text-[11px] text-white/75">
            {variable || sueldoPeriodo <= 0 ? tr("Kiri lo reparte en tus bolsillos") : tr("Registra tus {0} de este periodo", [formatAmount(sueldoPeriodo)])}
          </span>
        </span>
        <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" />
      </motion.button>

      {/* Ingresos extra */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold flex items-center gap-1.5"><HandCoins className="h-4 w-4 text-kiri-emerald" />{tr("Ingresos extra")}</p>
            {extraIncomes.length > 0 && <p className="text-[11px] text-muted-foreground">{tr("{0} en total", [formatAmount(totalExtras)])}</p>}
          </div>
          {!formAbierto && (
            <motion.button onClick={() => { limpiar(); setFormAbierto(true) }} whileTap={{ scale: 0.95 }}
              className="inline-flex items-center gap-1 rounded-full bg-kiri-emerald/10 px-3 py-1.5 text-[11px] font-bold text-kiri-emerald hover:bg-kiri-emerald/20 transition-colors">
              <Plus className="h-3.5 w-3.5" />{tr("Agregar")}
            </motion.button>
          )}
        </div>

        <AnimatePresence initial={false}>
          {formAbierto && (
            <motion.div key="form" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
              <div className="rounded-2xl border-2 border-kiri-emerald/25 bg-kiri-emerald/[0.03] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-kiri-emerald">{editando ? tr("Editar ingreso extra") : tr("Nuevo ingreso extra")}</p>
                  <button onClick={limpiar} aria-label={tr("Cancelar")} className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <input placeholder={tr("Nombre (ej: Freelance, Bono)")} value={nombre} onChange={e => setNombre(e.target.value)}
                  className="w-full h-11 rounded-xl bg-background border border-border px-3 text-sm outline-none focus:border-kiri-emerald" />
                {!editando && !nombre && (
                  <div className="flex flex-wrap gap-1.5 -mt-1">
                    {SUGERENCIAS.map(s => (
                      <button key={s} onClick={() => setNombre(s)}
                        className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:border-kiri-emerald hover:text-kiri-emerald transition-colors">{s}</button>
                    ))}
                  </div>
                )}
                <MoneyInput value={monto} onChange={setMonto} className="h-11 rounded-xl text-base font-bold" placeholder={tr("Monto")} />
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-muted-foreground">{tr("¿Por cuánto tiempo lo recibes?")}</p>
                  <Segmentado id="extra-temporalidad" opciones={TEMPORALIDADES} valor={temp} onChange={setTemp} />
                </div>
                <AnimatePresence initial={false}>
                  {temp !== "una_vez" && (
                    <motion.div key="extra-detalle" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                      <div className={cn("grid gap-2 pt-0.5", temp === "definido" ? "grid-cols-2" : "grid-cols-1")}>
                        {temp === "definido" && (
                          <label className="space-y-1">
                            <span className="text-[11px] font-bold text-muted-foreground">{tr("¿Cuántos periodos?")}</span>
                            <input type="number" min="1" max="60" inputMode="numeric" value={periodos} onChange={e => setPeriodos(e.target.value)} placeholder="3"
                              className="w-full h-10 rounded-xl bg-background border border-border px-3 text-sm outline-none focus:border-kiri-emerald" />
                          </label>
                        )}
                        <label className="space-y-1">
                          <span className="text-[11px] font-bold text-muted-foreground">{tr("¿Qué día del mes?")}</span>
                          <input type="number" min="1" max="31" inputMode="numeric" value={dia} onChange={e => setDia(e.target.value)} placeholder={tr("Ej: 15")}
                            className="w-full h-10 rounded-xl bg-background border border-border px-3 text-sm outline-none focus:border-kiri-emerald" />
                        </label>
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-1.5 flex items-center gap-1"><CalendarDays className="h-3 w-3" />{tr("Te avisamos cuando se acerque.")}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
                <motion.button onClick={guardar} whileTap={{ scale: 0.98 }}
                  disabled={!nombre.trim() || !(Number(monto) > 0) || guardando}
                  className="w-full h-11 rounded-xl bg-kiri-emerald text-white font-bold text-sm disabled:opacity-50 flex items-center justify-center gap-1.5">
                  <Check className="h-4 w-4" />
                  {guardando ? tr("Guardando...") : editando ? tr("Guardar cambios") : tr("Guardar ingreso extra")}
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {extraIncomes.length === 0 && !formAbierto ? (
          <div className="rounded-2xl border border-dashed border-border p-4 text-center">
            <HandCoins className="h-6 w-6 mx-auto text-muted-foreground/60" />
            <p className="text-xs text-muted-foreground mt-1.5">{tr("Agrega bonos, primas o trabajos aparte para registrarlos con un toque cuando te lleguen.")}</p>
          </div>
        ) : (
          <motion.ul layout className="space-y-2">
            <AnimatePresence initial={false}>
              {extraIncomes.map(e => {
                const Icono = iconoTemporalidad(e.temporalidad)
                const confirmando = borrar === e.id
                return (
                  <motion.li key={e.id} layout
                    initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -40, transition: { duration: 0.2 } }}
                    className={cn("rounded-2xl p-3 transition-colors", editando === e.id ? "bg-kiri-emerald/10 ring-1 ring-kiri-emerald/40" : "bg-muted/40")}>
                    <div className="flex items-center gap-3">
                      <span className="h-10 w-10 shrink-0 rounded-xl bg-kiri-emerald/10 text-kiri-emerald flex items-center justify-center"><Icono className="h-4 w-4" /></span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold truncate">{e.nombre}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {e.temporalidad === "una_vez" ? tr("Una vez") : e.temporalidad === "definido" ? tr("{0} periodos más", [e.mesesRestantes ?? 1]) : tr("Recurrente")}
                          {e.fechaRecepcion && tr(" · Día {0}", [diaDeFecha(e.fechaRecepcion)])}
                        </p>
                      </div>
                      <span className="text-sm font-black text-kiri-emerald shrink-0">{formatAmount(e.monto)}</span>
                    </div>
                    <div className="mt-2.5 flex items-center justify-end gap-1.5">
                      <motion.button whileTap={{ scale: 0.95 }} onClick={() => onRegistrarExtra([e.id], e.monto)}
                        className="mr-auto inline-flex items-center gap-1 rounded-full bg-kiri-emerald px-3 py-1.5 text-[11px] font-bold text-white">
                        <Check className="h-3.5 w-3.5" />{tr("Me llegó")}
                      </motion.button>
                      <button onClick={() => editar(e)} aria-label={tr("Editar")}
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-kiri-emerald hover:bg-kiri-emerald/10 transition-colors">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <motion.button layout onClick={() => confirmando ? (setBorrar(null), removeExtraIncome(e.id)) : setBorrar(e.id)}
                        aria-label={tr("Eliminar")}
                        className={cn("h-8 rounded-lg flex items-center justify-center gap-1 transition-colors",
                          confirmando ? "bg-red-500 px-2.5 text-[11px] font-bold text-white" : "w-8 text-muted-foreground hover:text-red-500 hover:bg-red-500/10")}>
                        <Trash2 className="h-3.5 w-3.5" />
                        {confirmando && tr("¿Eliminar?")}
                      </motion.button>
                    </div>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </motion.ul>
        )}
      </div>
    </div>
  )
}

/** Próxima vez (desde hoy) que cae el día `dia`; si el mes es corto, su último día. */
function proximaFecha(dia: number, hoy: Date): Date {
  const en = (y: number, m: number) => new Date(y, m, Math.min(dia, new Date(y, m + 1, 0).getDate()))
  const esteMes = en(hoy.getFullYear(), hoy.getMonth())
  return esteMes >= new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) ? esteMes : en(hoy.getFullYear(), hoy.getMonth() + 1)
}

/** Calendarios pequeños con los días de cobro que registraste. */
function FechasDePago({ formatAmount }: { formatAmount: Fmt }) {
  const { incomeFrequency, diasCobro, perfilIngreso } = useAppContext()
  const hoy = new Date()
  const quincenal = incomeFrequency === "quincenal"
  const dias = quincenal ? diasDeQuincenas(diasCobro) : [parseInt(diasCobro.split(",")[0]) || 1]
  const pagos = dias.map((d, i) => ({
    dia: d,
    fecha: proximaFecha(d, hoy),
    monto: quincenal ? ingresoDeQuincena(perfilIngreso, (i + 1) as 1 | 2) : ingresoMensual(perfilIngreso),
  }))
  const proxima = pagos.reduce((a, b) => (b.fecha < a.fecha ? b : a))
  const faltan = Math.round((proxima.fecha.getTime() - new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime()) / 86400000)
  const mes = (f: Date) => f.toLocaleDateString(localeFecha(), { month: "short" }).replace(".", "")

  return (
    <div className="space-y-2">
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{tr("Tus fechas de pago")}</p>
      <div className={cn("grid gap-2", pagos.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
        {pagos.map((p, i) => {
          const esProxima = p === proxima
          return (
            <motion.div key={p.dia} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + i * 0.08 }}
              className={cn("relative flex items-center gap-3 rounded-2xl p-3",
                esProxima ? "bg-kiri-emerald/10 ring-1 ring-kiri-emerald/40" : "bg-muted/40")}>
              <div className={cn("w-12 shrink-0 overflow-hidden rounded-xl text-center shadow-sm",
                esProxima ? "bg-kiri-emerald text-white" : "bg-background text-foreground")}>
                <p className={cn("text-[9px] font-bold uppercase py-0.5", esProxima ? "bg-black/15" : "bg-muted")}>{mes(p.fecha)}</p>
                <p className="text-lg font-black leading-7">{p.fecha.getDate()}</p>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-black tabular-nums truncate">{formatAmount(p.monto)}</p>
                <p className={cn("text-[11px]", esProxima ? "font-bold text-kiri-emerald dark:text-kiri-mint" : "text-muted-foreground")}>
                  {esProxima
                    ? (faltan === 0 ? tr("Hoy") : faltan === 1 ? tr("Mañana") : tr("En {0} días", [faltan]))
                    : tr("Cada día {0}", [p.dia])}
                </p>
              </div>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}

/** Control segmentado con una pastilla que se desliza a la opción elegida. */
function Segmentado<T extends string>({ id, opciones, valor, onChange }: {
  id: string; opciones: { valor: T; label: string; Icono: typeof Clock }[]; valor: T; onChange: (v: T) => void
}) {
  return (
    <div className="grid rounded-xl bg-muted/60 p-1" style={{ gridTemplateColumns: `repeat(${opciones.length}, minmax(0, 1fr))` }}>
      {opciones.map(o => {
        const activo = o.valor === valor
        return (
          <button key={o.valor} type="button" onClick={() => onChange(o.valor)} className="relative h-9 rounded-lg text-[11px] font-bold">
            {activo && <motion.span layoutId={id} transition={RESORTE} className="absolute inset-0 rounded-lg bg-kiri-emerald shadow-sm" />}
            <span className={cn("relative z-10 flex items-center justify-center gap-1 px-1 transition-colors", activo ? "text-white" : "text-muted-foreground")}>
              <o.Icono className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{o.label}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

// ─── Panel de obligaciones ────────────────────────────────────────────────────

const ICONO_TIPO = { tarjeta: CreditCard, deuda: Landmark, fijo: Receipt, prestamo: Users } as const

function PanelObligaciones({ items, saldo, total, cubre, periodRange, formatAmount }: {
  items: ItemObligacion[]; saldo: number; total: number; cubre: number; periodRange: string; formatAmount: Fmt
}) {
  const falta = Math.max(0, total - Math.max(0, saldo))
  return (
    <div className="rounded-[1.6rem] bg-card shadow-sm border border-border/60 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-sm">{tr("Obligaciones de este periodo")}</h3>
        <span className="inline-flex items-center gap-1 rounded-full bg-muted/60 px-2.5 py-1 text-[11px] text-muted-foreground">
          <CalendarDays className="h-3.5 w-3.5" />{periodRange}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="py-6 text-center">
          <motion.span initial={{ scale: 0.6, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 12 }}
            className="mx-auto h-12 w-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
            <PartyPopper className="h-6 w-6" />
          </motion.span>
          <p className="text-sm font-bold mt-2">{tr("No tienes obligaciones pendientes")}</p>
          <p className="text-xs text-muted-foreground">{tr("Todo lo de este periodo está pagado.")}</p>
        </div>
      ) : (
        <>
          {/* Cuánto cubre tu saldo */}
          <div className={cn("rounded-2xl p-3.5", falta > 0 ? "bg-amber-500/10" : "bg-emerald-500/10")}>
            <div className="flex items-baseline justify-between gap-2">
              <p className={cn("text-xs font-bold", falta > 0 ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-300")}>
                {falta > 0 ? tr("Te faltan {0} para cubrirlas", [formatAmount(falta)]) : tr("Tu saldo alcanza para todas")}
              </p>
              <span className={cn("text-sm font-black", falta > 0 ? "text-amber-600" : "text-emerald-600")}>{cubre}%</span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden">
              <motion.div className={cn("h-full rounded-full", falta > 0 ? "bg-amber-500" : "bg-emerald-500")}
                initial={{ width: 0 }} animate={{ width: `${cubre}%` }} transition={{ duration: 0.9, delay: 0.15, ease: [0.22, 1, 0.36, 1] }} />
            </div>
            {falta <= 0 && <p className="text-[11px] text-muted-foreground mt-1.5">{tr("Después de pagarlas te quedan {0}", [formatAmount(Math.max(0, saldo) - total)])}</p>}
          </div>

          <ul className="space-y-1.5">
            {items.map((o, i) => {
              const Icono = ICONO_TIPO[o.tipo]
              return (
                <motion.li key={o.id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 + i * 0.05 }}>
                  <Link href="/obligaciones"
                    className={cn("flex items-center gap-3 rounded-2xl p-2.5 transition-colors hover:bg-muted/50", o.vencida && "bg-red-500/[0.06]")}>
                    <span className={cn("h-10 w-10 shrink-0 rounded-xl flex items-center justify-center",
                      o.vencida ? "bg-red-500/10 text-red-500" : "bg-amber-500/10 text-amber-600")}>
                      <Icono className="h-4 w-4" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">{o.nombre}</p>
                      <p className={cn("text-[11px] truncate", o.vencida ? "text-red-500 font-medium" : "text-muted-foreground")}>
                        {o.vencida
                          ? (o.dia ? tr("Venció el día {0}", [o.dia]) : tr("Vencida"))
                          : [o.dia && tr("Día {0}", [o.dia]), o.quincenal && (o.monto > o.cuota && o.cuota > 0
                              ? tr("{0} cuotas de {1}", [Math.round(o.monto / o.cuota), formatAmount(o.cuota)])
                              : tr("Quincenal"))].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-black tabular-nums">{formatAmount(o.monto)}</p>
                      <span className={cn("text-[10px] font-bold", o.vencida ? "text-red-500" : "text-amber-600")}>{o.vencida ? tr("Vencido") : tr("Pendiente")}</span>
                    </div>
                  </Link>
                </motion.li>
              )
            })}
          </ul>
        </>
      )}

      <Link href="/obligaciones"
        className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold text-kiri-emerald hover:bg-kiri-emerald/5 transition-colors">
        {tr("Ver todas las obligaciones")}<ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  )
}
