"use client"

import { useEffect, useState } from "react"
import { CircleDollarSign, ReceiptText } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { MoneyInput } from "@/components/ui/money-input"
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

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) cerrar() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ReceiptText className="h-5 w-5 text-kiri-emerald" />{tr("Registrar gasto")}</DialogTitle>
          <DialogDescription>{tr("El gasto se registrará y descontará de tu presupuesto libre.")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label className="text-xs font-bold">{tr("Descripción")}</Label>
            <Input
              placeholder={tr("Ej: Mercado semanal, Uber, Netflix...")}
              value={expNombre}
              onChange={e => setExpNombre(e.target.value)}
              className="h-10 rounded-xl"
              autoFocus
            />
            {/* Categoría sugerida por Kiri */}
            {expNombre && expCategoriaSugerida && !expCategoriaManual && (
              <p className="text-[9px] text-kiri-emerald flex items-center gap-1">{tr("Categoría sugerida: {0}", [expCategoriaSugerida.nombre])}{expCategoriaSugerida.fuente === 'historial' && <span className="text-muted-foreground">{tr("· así lo registraste antes")}</span>}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-bold">{tr("Monto")}</Label>
            <MoneyInput value={expMonto} onChange={v => setExpMonto(v)} className="h-12 text-lg font-bold rounded-xl" placeholder="0" />
          </div>
          {/* Gasto hormiga: Kiri lo sugiere (monto chico o palabra clave) y el usuario decide */}
          {expNombre && Number(expMonto) > 0 && (() => {
            const auto = esGastoHormiga(expNombre, Number(expMonto))
            const activo = expHormiga ?? auto
            return (
              <button type="button" onClick={() => setExpHormiga(!activo)}
                className={cn("w-full flex items-center justify-between p-2.5 rounded-xl border text-left transition-colors",
                  activo ? "border-cyclon-pink/40 bg-cyclon-pink/5" : "border-muted")}>
                <span className="text-[10px] font-bold">{tr("Gasto hormiga")}{" "}{expHormiga === null && auto && <span className="font-normal text-muted-foreground">{tr("· sugerido por Kiri")}</span>}
                </span>
                <span className={cn("relative h-5 w-9 rounded-full transition-colors", activo ? "bg-cyclon-pink" : "bg-muted")}>
                  <span className={cn("absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform", activo && "translate-x-4")} />
                </span>
              </button>
            )
          })()}
          {/* Selector de categoría */}
          {budgetCategories.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Categoría (opcional)")}</Label>
              <div className="flex gap-2 flex-wrap">
                {budgetCategories.map(c => (
                  <button key={c.id} type="button"
                    onClick={() => { setExpCategoria(expCategoria === c.name ? null : c.name); setExpCategoriaManual(true) }}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-[10px] font-bold border transition-colors",
                      expCategoria === c.name
                        ? "border-kiri-emerald bg-kiri-emerald/10 text-kiri-emerald"
                        : "border-muted text-muted-foreground hover:border-kiri-emerald/40"
                    )}
                    style={{ borderColor: expCategoria === c.name ? undefined : c.color + '40' }}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Del hogar: suma al presupuesto compartido con la pareja y le avisa */}
          {hogarCats.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Del hogar")}{" "}{hogarPareja && <span className="font-normal text-muted-foreground">{tr("(con")}{" "}{hogarPareja.split(" ")[0]})</span>}</Label>
              <div className="flex gap-2 flex-wrap">
                {hogarCats.map(c => (
                  <button key={c.id} type="button"
                    onClick={() => setExpHogarId(expHogarId === c.id ? null : c.id)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-[10px] font-bold border transition-colors",
                      expHogarId === c.id ? "border-pink-500 bg-pink-500/10 text-pink-600 dark:text-pink-400" : "border-muted text-muted-foreground hover:border-pink-500/40"
                    )}
                  >
                    <IconoCategoria icono={c.icono} className="inline h-3.5 w-3.5 -mt-0.5 mr-1" />{c.nombre} <span className="font-normal opacity-70">{tr("· quedan {0}", [formatAmount(c.disponible)])}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Pagar con tarjeta de crédito: es un consumo más, con la misma
              lógica de tarjeta+cuotas que pagar una deuda/gasto fijo con TC. */}
          {(() => {
            const tarjetas = lineasDeCredito(debts)
            if (tarjetas.length === 0) return null
            return (
              <div className="space-y-1.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => { setExpShowTCOptions(v => !v); setExpSelectedTC(null); setExpTcCuotas("1") }}
                  className="w-full h-11 rounded-2xl border-2 border-amber-500/40 text-amber-600 hover:bg-amber-500/5 font-bold text-sm gap-2"
                >
                  <CircleDollarSign className="h-4 w-4" />{tr("Pagar con Tarjeta de Crédito")}</Button>
                {expShowTCOptions && (
                  <div className="space-y-3 pl-2 pt-1">
                    {tarjetas.map(tc => (
                      <TarjetaOpcion
                        key={tc.id}
                        tc={tc}
                        selected={expSelectedTC === tc.id}
                        onSelect={() => setExpSelectedTC(tc.id === expSelectedTC ? null : tc.id)}
                        formatAmount={formatAmount}
                        monto={Number(expMonto) || 0}
                      />
                    ))}
                    {expSelectedTC && (
                      <div className="space-y-1.5 pt-2 border-t border-border/50">
                        <Label className="text-xs font-bold">{tr("¿A cuántas cuotas?")}</Label>
                        <Input
                          type="number"
                          min="1"
                          max="48"
                          value={expTcCuotas}
                          onChange={e => setExpTcCuotas(e.target.value)}
                          className="h-10 rounded-xl text-center font-bold"
                        />
                        {Number(expMonto) > 0 && (
                          <p className="text-[10px] text-muted-foreground">{tr("Se sumará")}{" "}<strong>{formatAmount(Math.round(Number(expMonto) / (Number(expTcCuotas) || 1)))}{tr("/mes")}</strong>{" "}{tr("a la cuota de la tarjeta desde el próximo mes, durante {0} {1}.", [expTcCuotas, Number(expTcCuotas) === 1 ? tr("mes") : tr("meses")])}</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })()}
        </div>
        <DialogFooter className="gap-2 pt-2">
          <Button variant="ghost" onClick={cerrar}>{tr("Cancelar")}</Button>
          <Button
            onClick={async () => {
              if (!expNombre || !expMonto || Number(expMonto) <= 0) return
              if (expShowTCOptions && !expSelectedTC) return
              setExpSaving(true)
              const esHormiga = expHormiga ?? esGastoHormiga(expNombre, Number(expMonto))
              // La categoría que se elige acá es una categoría de Presupuesto (nombre
              // libre, ej. "Alimentación") — no la de gasto hormiga (enum fijo cafe/
              // comida/transporte/antojo/salida/otro que espera el backend). Antes se
              // mandaba el nombre de la categoría tal cual en ese campo: el backend lo
              // rechazaba (400, enum inválido) y el gasto NUNCA se guardaba — el modal
              // igual se cerraba como si hubiera funcionado. La categoría de Presupuesto
              // se etiqueta en el nombre (así la reconoce budget-category-spend.ts para
              // el gasto por categoría), y a la API se le manda siempre 'otro'.
              // La categoría de Presupuesto va en su propio campo (FK), ya no
              // como "[Cat]" pegado al nombre.
              const budgetCategoryId = expCategoria ? budgetCategories.find(c => c.name === expCategoria)?.id ?? null : null
              const result = await addImpulseExpense({
                nombre: expNombre, monto: Number(expMonto), categoria: 'otro', esHormiga, budgetCategoryId, sharedCategoryId: expHogarId,
                ...(expSelectedTC ? { tarjetaId: expSelectedTC, cuotas: Number(expTcCuotas) || 1 } : {}),
              })
              setExpSaving(false)
              if (!result) {
                toast({ title: tr("No se pudo registrar el gasto"), description: tr("Intenta de nuevo."), variant: "destructive" })
                return
              }
              toast({ title: tr("Gasto registrado"), description: `${nombreBaseGasto(expNombre)} · ${formatAmount(Number(expMonto))}` })
              cerrar()
              // La billetera (y cualquier saldo en pantalla) se refresca solo
              window.dispatchEvent(new Event("kiri:wallet-updated"))
              onRegistrado?.({ nombre: expNombre, monto: Number(expMonto), esHormiga })
            }}
            disabled={expSaving || !expNombre || !expMonto || Number(expMonto) <= 0 || (expShowTCOptions && !expSelectedTC)}
            className="bg-kiri-emerald text-white font-bold rounded-xl px-6"
          >
            {expSaving ? tr("Guardando...") : tr("Registrar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
