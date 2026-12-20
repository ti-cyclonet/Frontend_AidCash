"use client"

/**
 * Fondo de emergencia = la cerca que protege tu árbol. Igual que en Ahorro se
 * riega el árbol, aquí cada aporte pone tablones (10 % de la meta mínima = 1
 * tablón) y, completa, las hormigas ya no llegan a tu árbol, como en el jardín.
 */
import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { motion } from "framer-motion"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { CalendarCheck, CheckCircle2, Fence, HeartPulse, Minus, PiggyBank, Plus, ShieldCheck, Sprout, TrendingUp, Wrench } from "lucide-react"
import { cn } from "@/lib/utils"
import { useAppContext } from "@/lib/app-context"
import { analyzeEmergencyFund, EmergencyFundAnalysis } from "@/lib/recommendations"
import { OdometerAmount } from "@/components/ui/odometer-amount"
import { MontoGrande } from "@/components/formularios/Campos"
import { EscenaCerca, TABLONES, tablonesDe } from "@/components/ahorro/EscenaCerca"
import { tr } from "@/lib/i18n"

interface Props {
  totalGastosFijos: number
  fondoActual: number
  aporteMensual: number
  onAporte: (monto: number) => Promise<void>
  onRetiro: (monto: number) => Promise<void>
}

const meses = (n: number) => (n === 1 ? tr("1 mes") : tr("{0} meses", [n]))

export function EmergencyFundSection({ totalGastosFijos, fondoActual, aporteMensual, onAporte, onRetiro }: Props) {
  const { formatAmount } = useAppContext()
  const [modalOpen, setModalOpen] = useState(false)
  const [modalType, setModalType] = useState<'aporte' | 'retiro'>('aporte')
  const [amount, setAmount] = useState("")
  const [saving, setSaving] = useState(false)
  const [martillando, setMartillando] = useState(false)

  // El martillo clava solo cuando el fondo de verdad subió (si el aporte falla, nada)
  const fondoPrevio = useRef<number | null>(null)
  const montado = useRef(Date.now())
  useEffect(() => {
    const antes = fondoPrevio.current
    fondoPrevio.current = fondoActual
    // Al entrar el fondo pasa de 0 al valor real: eso no es un aporte
    if (antes === null || fondoActual <= antes || Date.now() - montado.current < 2500) return
    setMartillando(true)
    const t = window.setTimeout(() => setMartillando(false), 1800)
    return () => window.clearTimeout(t)
  }, [fondoActual])

  const analysis: EmergencyFundAnalysis = analyzeEmergencyFund(totalGastosFijos, fondoActual, aporteMensual)
  const tablones = tablonesDe(analysis.pctMinima)
  const completa = analysis.metaMinima > 0 && analysis.pctMinima >= 100
  const sinMeta = totalGastosFijos === 0
  const valorTablon = analysis.metaMinima / TABLONES
  const faltaMinima = Math.max(0, analysis.metaMinima - fondoActual)
  // Lo que lleva del tablón que viene (0 a 1): con 6 % ya se ve el avance
  const parcial = !completa && valorTablon > 0 ? Math.max(0, Math.min(1, fondoActual / valorTablon - tablones)) : 0
  const faltaTablon = Math.max(0, Math.round(valorTablon * (tablones + 1) - fondoActual))

  const openModal = (type: 'aporte' | 'retiro') => {
    setModalType(type)
    setAmount("")
    setModalOpen(true)
  }

  const handleConfirm = async () => {
    const parsed = Number(amount)
    if (!parsed || parsed <= 0) return
    setSaving(true)
    if (modalType === 'aporte') {
      await onAporte(parsed)
    } else {
      await onRetiro(parsed)
    }
    setSaving(false)
    setModalOpen(false)
    setAmount("")
  }

  const mensaje = sinMeta
    ? tr("Anota tus gastos fijos en Obligaciones y Kiri calcula cuántos tablones necesita tu cerca.")
    : completa
      ? tr("Tu cerca está completa: las hormigas ya no llegan a tu árbol.")
      : tablones === 0
        ? fondoActual > 0
          ? tr("Ya vas armando tu primer tablón: te faltan {0} para ponerlo. Cada tablón es {1}.", [formatAmount(faltaTablon), formatAmount(Math.round(valorTablon))])
          : tr("Tu árbol está sin cerca. Cada {0} que guardes aquí es un tablón.", [formatAmount(Math.round(valorTablon))])
        : tr("Llevas {0} de {1} tablones. Te faltan {2} para cerrarla.", [tablones, TABLONES, formatAmount(faltaMinima)])

  const aporteSugerido = valorTablon > 0 ? [Math.round(valorTablon / 2), Math.round(valorTablon), Math.round(valorTablon * 2)].filter(v => v > 0) : undefined

  return (
    <div className="space-y-5">
      {/* ── La cerca que protege tu árbol ── */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-[28px] text-white shadow-xl shadow-indigo-900/20"
        style={{ background: completa ? "linear-gradient(160deg, #B7791F 0%, #6B4E16 50%, #1B4332 100%)" : "linear-gradient(160deg, #4F46E5 0%, #3730A3 45%, #1B4332 100%)" }}>
        <div aria-hidden className="absolute -top-16 -right-10 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="relative p-5 pb-2 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-white/70 flex items-center gap-1.5"><Fence className="h-3.5 w-3.5" />{tr("Fondo de emergencia")}</p>
          <OdometerAmount value={fondoActual} formatAmount={formatAmount} className="text-[34px] leading-none font-black" />
          <p className="text-[12px] text-white/80 leading-snug">{mensaje}</p>
        </div>

        <EscenaCerca tablones={tablones} parcial={parcial} martillando={martillando} className="relative -mt-1 px-3" />

        {/* Tablones: 10 rayitas que se llenan */}
        {!sinMeta && (
          <div className="relative px-5 pb-3 space-y-1.5">
            <div className="flex gap-1">
              {Array.from({ length: TABLONES }, (_, i) => (
                <span key={i} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/25">
                  <motion.span initial={false} animate={{ width: `${(i < tablones ? 1 : i === tablones ? parcial : 0) * 100}%` }} transition={{ duration: 0.8, ease: "easeOut" }}
                    className={cn("absolute inset-y-0 left-0 rounded-full", completa ? "bg-amber-300" : "bg-white")} />
                </span>
              ))}
            </div>
            <div className="flex justify-between text-[10.5px] text-white/75">
              <span>{tr("Mínimo (3 meses): {0}", [formatAmount(analysis.metaMinima)])}</span>
              <span className="font-bold text-white">{analysis.pctMinima}%</span>
            </div>
          </div>
        )}

        <div className="relative grid grid-cols-2 gap-2 px-4 pb-4">
          <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={() => openModal('aporte')}
            className="h-11 rounded-2xl bg-white text-indigo-800 text-sm font-black flex items-center justify-center gap-1.5 shadow-lg">
            <Plus className="h-4 w-4" />{tr("Poner tablones")}
          </motion.button>
          <Link href="/jardin" className="h-11 rounded-2xl bg-white/15 text-white text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-white/20">
            <Sprout className="h-4 w-4" />{tr("Ver mi árbol")}
          </Link>
        </div>
      </motion.div>

      {/* ── ¿Qué es el fondo de emergencia? ── */}
      <div className="rounded-3xl bg-card p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <span className="h-8 w-8 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center"><ShieldCheck className="h-4 w-4" /></span>
          <p className="text-sm font-black">{tr("¿Qué es el fondo de emergencia?")}</p>
        </div>
        {[
          { Icono: HeartPulse, t: tr("Plata guardada para imprevistos: una enfermedad, un arreglo urgente o quedarte sin ingresos un tiempo.") },
          { Icono: PiggyBank, t: tr("Va aparte de tus bolsillos de ahorro: no es para metas ni para gastos del día a día.") },
          { Icono: Wrench, t: tr("Lo ideal: entre 3 y 6 meses de tus gastos fijos. Con 3 tu cerca queda completa; con 6 estás tranquilo del todo.") },
        ].map(({ Icono, t }, i) => (
          <motion.div key={i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.08 }}
            className="flex items-start gap-2.5">
            <Icono className="h-4 w-4 shrink-0 mt-0.5 text-indigo-500" />
            <p className="text-[12px] text-muted-foreground leading-snug">{t}</p>
          </motion.div>
        ))}
        <p className="text-[11.5px] rounded-2xl bg-muted/50 px-3 py-2 leading-snug">
          {tr("En tu jardín es la cerca que rodea el árbol: mientras tenga huecos, las hormigas de los gastos hormiga llegan al árbol. Completa, ya no pasan.")}
        </p>
        {sinMeta && (
          <Link href="/obligaciones" className="block text-[12px] font-bold text-indigo-500">{tr("Anotar mis gastos fijos")}</Link>
        )}
      </div>

      {/* ── Cuándo la cierras ── */}
      {!sinMeta && (
        <div className="grid grid-cols-2 gap-3">
          {[
            { Icono: CalendarCheck, color: "bg-sky-500/10 text-sky-600 dark:text-sky-400", t: tr("Cerca completa (3 meses)"), pct: analysis.pctMinima, faltan: analysis.mesesParaMinima, fecha: analysis.fechaMinima },
            { Icono: TrendingUp, color: "bg-violet-500/10 text-violet-600 dark:text-violet-400", t: tr("Ideal (6 meses)"), pct: analysis.pctIdeal, faltan: analysis.mesesParaIdeal, fecha: analysis.fechaIdeal },
          ].map(({ Icono, color, t, pct, faltan, fecha }) => (
            <div key={t} className="rounded-2xl bg-card p-4 shadow-sm flex flex-col gap-1">
              <span className={cn("h-8 w-8 rounded-lg flex items-center justify-center", color)}><Icono className="h-4 w-4" /></span>
              <p className="text-[10px] font-bold text-muted-foreground uppercase mt-2">{t}</p>
              {pct >= 100 ? (
                <p className="text-base font-black flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-4 w-4" />{tr("Alcanzada")}</p>
              ) : faltan >= 999 ? (
                <p className="text-[12px] font-bold text-muted-foreground leading-snug">{tr("Define cuánto ahorras al mes para calcularlo")}</p>
              ) : (
                <>
                  <p className="text-base font-black">{tr("En {0}", [meses(faltan)])}</p>
                  <p className="text-[10px] text-muted-foreground capitalize">{fecha}</p>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {fondoActual > 0 && (
        <Button variant="outline" onClick={() => openModal('retiro')}
          className="w-full h-12 rounded-2xl border-2 border-dashed font-bold gap-2">
          <Minus className="h-4 w-4" />{tr("Usar mi fondo (retirar)")}
        </Button>
      )}

      {/* ── Aportar / retirar ── */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{modalType === 'aporte' ? tr("Poner tablones a tu cerca") : tr("Usar tu fondo de emergencia")}</DialogTitle>
            <DialogDescription>
              {modalType === 'aporte'
                ? (valorTablon > 0 ? tr("Cada {0} es un tablón nuevo.", [formatAmount(Math.round(valorTablon))]) : tr("Agrega plata a tu colchón para imprevistos."))
                : tr("Sácalo solo para un imprevisto de verdad: tu cerca perderá tablones.")}
            </DialogDescription>
          </DialogHeader>
          <div className="py-1">
            <MontoGrande valor={amount} onChange={setAmount} autoFocus montos={modalType === 'aporte' ? aporteSugerido : undefined}
              color={modalType === 'aporte' ? "text-indigo-600 dark:text-indigo-400" : "text-destructive"} />
            {modalType === 'aporte' && valorTablon > 0 && Number(amount) > 0 && (
              <p className="text-center text-[12px] font-semibold text-indigo-600 dark:text-indigo-400 mt-1">
                {(() => {
                  const nuevos = tablonesDe(analysis.metaMinima > 0 ? Math.min(100, ((fondoActual + Number(amount)) / analysis.metaMinima) * 100) : 0) - tablones
                  return nuevos > 0 ? (nuevos === 1 ? tr("+1 tablón para tu cerca") : tr("+{0} tablones para tu cerca", [nuevos])) : tr("Suma para el siguiente tablón")
                })()}
              </p>
            )}
            {modalType === 'retiro' && Number(amount) > fondoActual && (
              <p className="text-xs text-destructive text-center mt-1">{tr("No puedes retirar más de lo que tienes.")}</p>
            )}
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>{tr("Cancelar")}</Button>
            <Button
              onClick={handleConfirm}
              disabled={saving || !amount || Number(amount) <= 0 || (modalType === 'retiro' && Number(amount) > fondoActual)}
              className={cn("font-bold rounded-xl px-8", modalType === 'aporte' ? "bg-indigo-500 text-white" : "bg-destructive text-white")}
            >
              {saving ? tr("Guardando...") : modalType === 'aporte' ? tr("Poner tablones") : tr("Retirar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
