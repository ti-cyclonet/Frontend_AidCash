"use client"

import { useEffect, useState } from "react"
import { CircleDollarSign, ReceiptText, Loader2, UtensilsCrossed, ShoppingCart, Bus, Coffee, Bike, Fuel, PartyPopper, Pill } from "lucide-react"
import { AnimatePresence, motion } from "framer-motion"
import { MontoGrande, Paso, Atajos, MasOpciones, ChipsMonto, type Atajo } from "@/components/formularios/Campos"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { hogarApi } from "@/lib/api-client"
import { useFinanceData } from "@/hooks/use-finance-data"
import { useAppContext } from "@/lib/app-context"
import { useBudgetCategories, useCategoriaSugerida } from "@/hooks/use-budget-categories"
import { useToast } from "@/hooks/use-toast"
import { esGastoHormiga, nombreBaseGasto } from "@/lib/hormiga"
import { lineasDeCredito } from "@/lib/debt-utils"
import { TarjetaOpcion } from "@/components/obligaciones/TarjetaOpcion"
import { tr } from "@/lib/i18n"
import { IconoCategoria } from "@/components/iconos/IconoKiri"

export interface GastoRegistrado { nombre: string; monto: number; esHormiga: boolean }

/**
 * Registrar un gasto (antes vivía en Obligaciones): descripción, monto,
 * gasto hormiga sugerido por Kiri, categoría de Presupuesto, categoría del
 * hogar con la pareja y pago con tarjeta de crédito a cuotas.
 * Se abre desde Gestión > Gastos y desde el detalle de una categoría.
 */
export function RegistrarGastoDialog({ open, onOpenChange, categoriaInicial, nombreInicial, onRegistrado }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  /** Categoría de Presupuesto ya elegida (nombre) */
  categoriaInicial?: string | null
  /** Descripción ya escrita (ej. un atajo "Tinto") */
  nombreInicial?: string | null
  onRegistrado?: (g: GastoRegistrado) => void
}) {
  const { formatAmount } = useAppContext()
  const { debts, addImpulseExpense } = useFinanceData()
  const { budgetCategories } = useBudgetCategories()
  const { toast } = useToast()

  const [expNombre, setExpNombre] = useState("")
  const [expMonto, setExpMonto] = useState("")
  const [expSaving, setExpSaving] = useState(false)
  const [expCategoria, setExpCategoria] = useState<string | null>(null)
  // Categoría del hogar (compartida con la pareja) — opcional
  const [expHogarId, setExpHogarId] = useState<string | null>(null)
  const [hogarCats, setHogarCats] = useState<{ id: string; nombre: string; icono: string; disponible: number }[]>([])
  const [hogarPareja, setHogarPareja] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    hogarApi.resumen().then(({ data }) => {
      // Sin KIRI PRO en la pareja no se ofrecen categorías del hogar al registrar
      if (data?.conectado && data.habilitado !== false) {
        setHogarCats((data.categorias ?? []).map(c => ({ id: c.id, nombre: c.nombre, icono: c.icono, disponible: c.disponible })))
        setHogarPareja(data.pareja?.nombre ?? null)
      } else setHogarCats([])
    })
  }, [open])
  const [expShowTCOptions, setExpShowTCOptions] = useState(false)
  const [expSelectedTC, setExpSelectedTC] = useState<string | null>(null)
  const [expTcCuotas, setExpTcCuotas] = useState("1")
  // null = usar la clasificación automática (monto chico o palabra clave)
  const [expHormiga, setExpHormiga] = useState<boolean | null>(null)
  // Categoría sugerida por Kiri (historial del usuario primero, luego palabras
  // clave) — solo se preselecciona si el usuario no eligió una a mano.
  const [expCategoriaManual, setExpCategoriaManual] = useState(false)
  const expCategoriaSugerida = useCategoriaSugerida(open ? expNombre : "")
  useEffect(() => {
    if (expCategoriaSugerida && !expCategoriaManual) setExpCategoria(expCategoriaSugerida.nombre)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expCategoriaSugerida])

  // Al abrir: lo que traiga quien lo abre (categoría o descripción)
  useEffect(() => {
    if (!open) return
    if (categoriaInicial) { setExpCategoria(categoriaInicial); setExpCategoriaManual(true) }
    if (nombreInicial) setExpNombre(nombreInicial)
  }, [open, categoriaInicial, nombreInicial])

  const cerrar = () => {
    onOpenChange(false)
    setExpNombre(""); setExpMonto(""); setExpCategoria(null); setExpHormiga(null); setExpCategoriaManual(false); setExpHogarId(null)
    setExpShowTCOptions(false); setExpSelectedTC(null); setExpTcCuotas("1")
  }

  const monto = Number(expMonto) || 0
  // La descripción ya no es obligatoria: si no escribe nada, el gasto se llama como su categoría
  const nombreFinal = expNombre.trim() || expCategoria || tr("Gasto")
  const tarjetas = lineasDeCredito(debts)
  const puedeGuardar = !expSaving && monto > 0 && !(expShowTCOptions && !expSelectedTC)
  const opcionesResumen = [
    expHogarId ? hogarCats.find(c => c.id === expHogarId)?.nombre : null,
    expSelectedTC ? tr("con tarjeta a {0} cuotas", [expTcCuotas]) : null,
  ].filter(Boolean).join(" · ")

  const registrar = async () => {
    if (!puedeGuardar) return
    setExpSaving(true)
    const esHormiga = expHormiga ?? esGastoHormiga(nombreFinal, monto)
    // La categoría de Presupuesto va en su propio campo (FK); a la API del
    // gasto hormiga se le manda siempre 'otro' (su enum es otro distinto).
    const budgetCategoryId = expCategoria ? budgetCategories.find(c => c.name === expCategoria)?.id ?? null : null
    const result = await addImpulseExpense({
      nombre: nombreFinal, monto, categoria: 'otro', esHormiga, budgetCategoryId, sharedCategoryId: expHogarId,
      ...(expSelectedTC ? { tarjetaId: expSelectedTC, cuotas: Number(expTcCuotas) || 1 } : {}),
    })
    setExpSaving(false)
    if (!result) {
      toast({ title: tr("No se pudo registrar el gasto"), description: tr("Intenta de nuevo."), variant: "destructive" })
      return
    }
    toast({ title: tr("Gasto registrado"), description: `${nombreBaseGasto(nombreFinal)} · ${formatAmount(monto)}` })
    cerrar()
    // La billetera (y cualquier saldo en pantalla) se refresca solo
    window.dispatchEvent(new Event("kiri:wallet-updated"))
    onRegistrado?.({ nombre: nombreFinal, monto, esHormiga })
  }

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) cerrar() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-kiri-emerald text-white shadow-md shadow-kiri-emerald/30"><ReceiptText className="h-[18px] w-[18px]" /></span>
            {tr("Registrar gasto")}</DialogTitle>
          <DialogDescription>{tr("Cuánto y en qué. Lo demás es opcional.")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* 1. Monto: lo primero y lo más grande */}
          <MontoGrande valor={expMonto} onChange={setExpMonto} autoFocus montos={[5000, 10000, 20000, 50000, 100000]} />

          {/* 2. En qué: un toque o escribirlo */}
          <Paso titulo={tr("¿En qué?")} extra={<span className="text-[10px] text-muted-foreground">{tr("opcional")}</span>}>
            <Atajos items={ATAJOS_GASTO} activo={expNombre} onPick={a => setExpNombre(a.t)} />
            <Input placeholder={tr("O escríbelo: mercado, Uber, Netflix...")} value={expNombre}
              onChange={e => setExpNombre(e.target.value)} className="h-11 rounded-xl" />
          </Paso>

          {/* 3. Categoría: Kiri la elige sola según lo que escribas */}
          {budgetCategories.length > 0 && (
            <Paso titulo={tr("Categoría")} extra={expNombre && expCategoriaSugerida && !expCategoriaManual
              ? <span className="text-[10px] font-bold text-kiri-emerald">{tr("Kiri la eligió por ti")}</span> : undefined}>
              <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
                {budgetCategories.map(c => {
                  const sel = expCategoria === c.name
                  return (
                    <motion.button key={c.id} type="button" whileTap={{ scale: 0.92 }} layout
                      onClick={() => { setExpCategoria(sel ? null : c.name); setExpCategoriaManual(true) }}
                      className={cn("flex shrink-0 items-center gap-1.5 rounded-full border-2 py-1.5 pl-1.5 pr-3 text-[11px] font-bold transition-colors",
                        sel ? "text-white" : "border-transparent bg-muted/40 text-muted-foreground")}
                      style={sel ? { backgroundColor: c.color, borderColor: c.color } : undefined}>
                      <span className="flex h-6 w-6 items-center justify-center rounded-full" style={{ backgroundColor: sel ? "rgba(255,255,255,.25)" : c.color + "26" }}>
                        <IconoCategoria icono={c.icon} className="h-3.5 w-3.5" color={sel ? "#fff" : c.color} />
                      </span>
                      {c.name}
                    </motion.button>
                  )
                })}
              </div>
            </Paso>
          )}

          {/* Gasto hormiga: Kiri lo sugiere (monto chico o palabra clave) y el usuario decide */}
          <AnimatePresence initial={false}>
            {monto > 0 && (() => {
              const auto = esGastoHormiga(nombreFinal, monto)
              const activo = expHormiga ?? auto
              return (
                <motion.button key="hormiga" type="button" onClick={() => setExpHormiga(!activo)}
                  initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                  className={cn("flex w-full items-center justify-between gap-3 overflow-hidden rounded-2xl border p-3 text-left transition-colors",
                    activo ? "border-cyclon-pink/40 bg-cyclon-pink/5" : "border-border/60")}>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold">{tr("Gasto hormiga")}</span>
                    <span className="block text-[10px] text-muted-foreground">{expHormiga === null && auto ? tr("Kiri lo marcó: es pequeño y cotidiano") : tr("Los pequeños que se suman sin darte cuenta")}</span>
                  </span>
                  <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", activo ? "bg-cyclon-pink" : "bg-muted")}>
                    <motion.span layout transition={{ type: "spring", stiffness: 600, damping: 30 }}
                      className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm", activo ? "right-0.5" : "left-0.5")} />
                  </span>
                </motion.button>
              )
            })()}
          </AnimatePresence>

          {/* Lo opcional: del hogar y pagar con tarjeta */}
          {(hogarCats.length > 0 || tarjetas.length > 0) && (
            <MasOpciones titulo={tr("Hogar o tarjeta de crédito")} resumen={opcionesResumen || null}>
              {hogarCats.length > 0 && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">{tr("Del hogar")}{" "}{hogarPareja && <span className="font-normal text-muted-foreground">{tr("(con")}{" "}{hogarPareja.split(" ")[0]})</span>}</Label>
                  <div className="flex flex-wrap gap-2">
                    {hogarCats.map(c => (
                      <button key={c.id} type="button" onClick={() => setExpHogarId(expHogarId === c.id ? null : c.id)}
                        className={cn("rounded-full border px-3 py-1.5 text-[10px] font-bold transition-colors",
                          expHogarId === c.id ? "border-pink-500 bg-pink-500/10 text-pink-600 dark:text-pink-400" : "border-muted text-muted-foreground hover:border-pink-500/40")}>
                        <IconoCategoria icono={c.icono} className="-mt-0.5 mr-1 inline h-3.5 w-3.5" />{c.nombre} <span className="font-normal opacity-70">{tr("· quedan {0}", [formatAmount(c.disponible)])}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {tarjetas.length > 0 && (
                <div className="space-y-2">
                  <button type="button" onClick={() => { setExpShowTCOptions(v => !v); setExpSelectedTC(null); setExpTcCuotas("1") }}
                    className={cn("flex w-full items-center justify-between gap-2 rounded-2xl border-2 px-3 py-2.5 text-xs font-bold transition-colors",
                      expShowTCOptions ? "border-amber-500 bg-amber-500/10 text-amber-600" : "border-amber-500/30 text-amber-600")}>
                    <span className="flex items-center gap-2"><CircleDollarSign className="h-4 w-4" />{tr("Pagar con Tarjeta de Crédito")}</span>
                    <span className={cn("relative h-5 w-9 rounded-full transition-colors", expShowTCOptions ? "bg-amber-500" : "bg-muted")}>
                      <span className={cn("absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform", expShowTCOptions && "translate-x-4")} />
                    </span>
                  </button>
                  {expShowTCOptions && (
                    <div className="space-y-3">
                      {tarjetas.map(tc => (
                        <TarjetaOpcion key={tc.id} tc={tc} selected={expSelectedTC === tc.id}
                          onSelect={() => setExpSelectedTC(tc.id === expSelectedTC ? null : tc.id)} formatAmount={formatAmount} monto={monto} />
                      ))}
                      {expSelectedTC && (
                        <div className="space-y-1.5 border-t border-border/50 pt-2">
                          <Label className="text-xs font-bold">{tr("¿A cuántas cuotas?")}</Label>
                          <ChipsMonto montos={[1, 2, 3, 6, 12, 24, 36]} valor={expTcCuotas} onPick={setExpTcCuotas} etiqueta={n => tr("{0} cuota{1}", [n, n === 1 ? "" : "s"])} />
                          {monto > 0 && (
                            <p className="text-[10px] text-muted-foreground">{tr("Se sumará")}{" "}<strong>{formatAmount(Math.round(monto / (Number(expTcCuotas) || 1)))}{tr("/mes")}</strong>{" "}{tr("a la cuota de la tarjeta desde el próximo mes, durante {0} {1}.", [expTcCuotas, Number(expTcCuotas) === 1 ? tr("mes") : tr("meses")])}</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </MasOpciones>
          )}
        </div>

        <DialogFooter>
          <Button onClick={registrar} disabled={!puedeGuardar}
            className="h-12 w-full rounded-2xl bg-kiri-emerald text-base font-extrabold text-white shadow-lg shadow-kiri-emerald/25 transition-transform active:scale-[0.98] hover:bg-kiri-sage">
            {expSaving ? <Loader2 className="h-5 w-5 animate-spin" /> : monto > 0 ? tr("Registrar {0}", [formatAmount(monto)]) : tr("Escribe el monto")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const ATAJOS_GASTO: Atajo[] = [
  { t: tr("Almuerzo"), icono: UtensilsCrossed, color: "#f97316" },
  { t: tr("Mercado"), icono: ShoppingCart, color: "#10b981" },
  { t: tr("Transporte"), icono: Bus, color: "#3b82f6" },
  { t: tr("Café"), icono: Coffee, color: "#a16207" },
  { t: tr("Domicilio"), icono: Bike, color: "#ef4444" },
  { t: tr("Gasolina"), icono: Fuel, color: "#64748b" },
  { t: tr("Salida"), icono: PartyPopper, color: "#8b5cf6" },
  { t: tr("Farmacia"), icono: Pill, color: "#ec4899" },
]
