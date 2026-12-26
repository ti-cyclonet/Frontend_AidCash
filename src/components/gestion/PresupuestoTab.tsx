"use client"

import { useState, useEffect, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MoneyInput } from "@/components/ui/money-input"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import {
  Plus, Pencil, 
  Utensils, Car, Gamepad2, Dumbbell, Heart, ShoppingBag, Wifi, GraduationCap, MoreHorizontal,
  PawPrint, Home, Baby, Plane, Gift, Wrench,
  Lightbulb, ChevronDown,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useAppContext } from "@/lib/app-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import { budgetCategoriesApi } from "@/lib/api-client"
import { analyzeBudgetCategories, BudgetInsight } from "@/lib/budget-insights"
import { useCategoryResumen } from "@/hooks/use-budget-categories"
import { useGastoLibre } from "@/hooks/use-gasto-libre"
import { getPeriodLabel } from "@/lib/period-filter"
import { SUGGESTIONS } from "@/lib/budget-category-spend"
import { nombreBaseGasto } from "@/lib/hormiga"
import { TopConsumosSection } from "./TopConsumosSection"
import { BudgetRadialChart, CategoryDetail } from "@/components/presupuesto/BudgetRadialChart"
import { tr, localeFecha } from "@/lib/i18n"
import { AnimatePresence, motion } from "framer-motion"
import { Atajos, MasOpciones, Segmentado } from "@/components/formularios/Campos"
import { ConsejoMascota, Enredadera, FILA, Hojita, SUPERFICIE } from "@/components/presupuesto/jardinPresupuesto"
import { ICONOS_CATEGORIA, claveIcono, iconoDeGasto } from "@/components/iconos/IconoKiri"
import { toast } from "@/hooks/use-toast"

// --- Types ---
type FrecuenciaCat = "mensual" | "quincenal"
interface BudgetCategory { id: string; name: string; budget: number; spent: number; color: string; icon: string; linkedFixedIds?: string[]; frecuencia: FrecuenciaCat }

// --- Icons (todos Lucide, sin emojis) ---
const ICONS = [
  { key: "utensils", el: <Utensils className="h-5 w-5" /> },
  { key: "car", el: <Car className="h-5 w-5" /> },
  { key: "gamepad", el: <Gamepad2 className="h-5 w-5" /> },
  { key: "dumbbell", el: <Dumbbell className="h-5 w-5" /> },
  { key: "heart", el: <Heart className="h-5 w-5" /> },
  { key: "shopping", el: <ShoppingBag className="h-5 w-5" /> },
  { key: "wifi", el: <Wifi className="h-5 w-5" /> },
  { key: "education", el: <GraduationCap className="h-5 w-5" /> },
  { key: "paw", el: <PawPrint className="h-5 w-5" /> },
  { key: "home", el: <Home className="h-5 w-5" /> },
  { key: "baby", el: <Baby className="h-5 w-5" /> },
  { key: "plane", el: <Plane className="h-5 w-5" /> },
  { key: "gift", el: <Gift className="h-5 w-5" /> },
  { key: "tools", el: <Wrench className="h-5 w-5" /> },
  { key: "more", el: <MoreHorizontal className="h-5 w-5" /> },
]
const COLORS = ["#10b981", "#3b82f6", "#a855f7", "#f59e0b", "#ef4444", "#ec4899", "#06b6d4", "#f97316", "#6366f1", "#14b8a6", "#e11d48"]
function getIcon(key: string) { return ICONS.find(i => i.key === key)?.el || <MoreHorizontal className="h-5 w-5" /> }

function suggestIcon(n: string): string {
  const l = n.toLowerCase()
  for (const s of SUGGESTIONS) { if (s.keys.some(k => l.includes(k)) || l.includes(s.name.toLowerCase())) return s.icon }
  return "more"
}

// Mapeo entre la forma del backend (nombre/icono/montoLimite/linkedFixedExpenseIds)
// y la forma local que ya usaba este archivo (name/icon/budget/linkedFixedIds) —
// se mantiene la forma local para no reescribir todo el componente de una vez.
function fromApi(c: { id: string; nombre: string; icono: string; color: string; montoLimite: number; frecuenciaLimite?: FrecuenciaCat; linkedFixedExpenseIds: string[] }): BudgetCategory {
  return { id: c.id, name: c.nombre, budget: c.montoLimite, spent: 0, icon: c.icono, color: c.color, linkedFixedIds: c.linkedFixedExpenseIds, frecuencia: c.frecuenciaLimite === "quincenal" ? "quincenal" : "mensual" }
}

// --- Component ---
export function PresupuestoTab() {
  const { formatAmount, incomeFrequency, diasCobro } = useAppContext()
  const { setImpulseCategoria, fixedExpenses } = useFinanceData()
  const { resumen, refreshResumen } = useCategoryResumen('periodo')

  // Gasto libre = el MISMO número de la tarjeta "Gasto libre" de Billetera
  // (saldo real − obligaciones pendientes − ahorro sugerido). Antes aquí se
  // usaban los bolsillos guardados (libre + endeudamiento) y el "Disponible
  // para gastar" no coincidía con lo que mostraba Billetera.
  const { gastoLibre: realFreeAmount } = useGastoLibre()

  const [categories, setCategories] = useState<BudgetCategory[]>([])
  const fetchCategories = async () => {
    const { data } = await budgetCategoriesApi.list()
    if (data) setCategories(data.categories.map(fromApi))
    refreshResumen()
  }
  useEffect(() => { fetchCategories() }, [])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<{ name: string; budget: string; icon: string; color: string; frecuencia: FrecuenciaCat }>({ name: "", budget: "", icon: "more", color: COLORS[0], frecuencia: "mensual" })
  const [linkedFixed, setLinkedFixed] = useState<string[]>([])

  // Gasto por categoría: lo calcula el backend (GET /budget-categories/resumen)
  // con la categoría REAL de cada gasto (FK) + los pagos de gastos fijos y
  // deudas asignados a esa categoría, dentro del periodo actual. Antes se
  // adivinaba aquí por etiquetas "[Cat]" en el nombre y palabras clave, con
  // reglas distintas a las del "Consejo Kiri" y Balance — cada pantalla podía
  // mostrar un monto diferente para la misma categoría.
  // Cada categoría trae el gasto del rango que le corresponde: su mes de pago
  // si el límite es mensual, o la quincena actual si es quincenal. El límite
  // se usa tal cual lo puso el usuario (ya no se divide por quincena).
  const catsWithSpent = categories.map(cat => {
    const r = resumen?.categorias.find(x => x.id === cat.id)
    return {
      ...cat,
      budget: r?.limite ?? cat.budget,
      periodo: r?.periodo,
      spent: r?.gastado ?? 0,
      estado: r?.estado ?? 'ok',
      proyeccion: r?.proyeccion ?? 0,
      variacionPct: r?.variacionPct ?? null,
      gastadoAnterior: r?.gastadoAnterior ?? 0,
      movimientos: r?.movimientos ?? [],
      breakdownItems: (r?.items ?? []).map(i => ({ nombre: i.nombre, monto: i.monto })),
    }
  })
  const sinCategoria = resumen?.sinCategoria ?? { gastado: 0, cantidad: 0, gastos: [] }

  const totalBudget = catsWithSpent.reduce((a, c) => a + c.budget, 0)
  const totalSpent = catsWithSpent.reduce((a, c) => a + c.spent, 0)
  const totalPct = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0
  const selectedCat = catsWithSpent.find(c => c.id === selectedId) ?? null

  // ═══ INSIGHTS: Analizar gastos y generar recomendaciones ═══
  const [insightsModalOpen, setInsightsModalOpen] = useState(false)
  const [verSueltos, setVerSueltos] = useState(false)
  const [asignando, setAsignando] = useState<string | null>(null)

  const { insights } = useMemo(() => {
    if (catsWithSpent.length === 0 || !resumen) return { insights: [], analyses: [] }
    // Sin límite no hay de qué pasarse: esas categorías no entran al análisis
    return analyzeBudgetCategories(catsWithSpent.filter(c => c.budget > 0), incomeFrequency, realFreeAmount, diasCobro)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumen, categories, incomeFrequency, realFreeAmount, diasCobro])

  // Insight principal: el más relevante para mostrar como banner único
  const primaryInsight = insights.length > 0 ? insights[0] : null

  const [savingCategory, setSavingCategory] = useState(false)
  const openAdd = () => { setEditingId(null); setForm({ name: "", budget: "", icon: "more", color: COLORS[categories.length % COLORS.length], frecuencia: "mensual" }); setLinkedFixed([]); setFormOpen(true) }
  const openEdit = (cat: BudgetCategory) => {
    const orig = categories.find(c => c.id === cat.id) ?? cat
    setEditingId(orig.id); setForm({ name: orig.name, budget: String(orig.budget), icon: orig.icon, color: orig.color, frecuencia: orig.frecuencia }); setLinkedFixed(orig.linkedFixedIds ?? []); setFormOpen(true)
  }
  const handleSave = async () => {
    if (!form.name.trim() || !form.budget) return
    setSavingCategory(true)
    const payload = { nombre: form.name.trim(), montoLimite: Number(form.budget), frecuenciaLimite: form.frecuencia, icono: form.icon, color: form.color, linkedFixedExpenseIds: linkedFixed }
    const { error } = editingId ? await budgetCategoriesApi.update(editingId, payload) : await budgetCategoriesApi.create(payload)
    setSavingCategory(false)
    // Antes el error se ignoraba: el formulario se cerraba y la categoría no existía
    if (error) { toast({ title: tr("No se pudo guardar la categoría"), description: error, variant: "destructive" }); return }
    await fetchCategories()
    setFormOpen(false)
  }
  const handleDelete = async () => {
    if (!editingId) return
    setSavingCategory(true)
    const { error } = await budgetCategoriesApi.delete(editingId)
    setSavingCategory(false)
    if (error) { toast({ title: tr("No se pudo eliminar"), description: error, variant: "destructive" }); return }
    await fetchCategories()
    setFormOpen(false)
    setSelectedId(null)
  }


  return (
    <div className="space-y-5">
      {/* Header: corto, sin las 4 tarjetas de cifras (el total gastado ya está en el sol del diagrama) */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-black">{tr("Presupuesto")}</h1>
          <p className="text-[11px] font-semibold text-kiri-emerald">{getPeriodLabel(incomeFrequency, diasCobro)}</p>
        </div>
        <Button onClick={openAdd} size="sm" className="bg-kiri-emerald text-white font-bold rounded-xl text-xs gap-1 shrink-0">
          <Plus className="h-3.5 w-3.5" />{" "}{tr("Categoría")}</Button>
      </div>

      {/* ═══ DISTRIBUCIÓN ACTUAL: al tocar un planeta el detalle sale en la misma tarjeta ═══ */}
      <BudgetRadialChart
        categories={catsWithSpent.map(c => ({
          id: c.id, name: c.name, spent: c.spent, limit: c.budget,
          color: c.color, icon: c.icon, frecuencia: c.frecuencia, periodo: c.periodo,
          items: c.breakdownItems.reduce((acc: { emoji: string; name: string; amount: number }[], e: any) => {
            const cleanName = nombreBaseGasto(e.nombre)
            const existing = acc.find(a => a.name === cleanName)
            if (existing) existing.amount += e.monto
            else acc.push({ emoji: '', name: cleanName, amount: e.monto })
            return acc
          }, []).sort((a: any, b: any) => b.amount - a.amount),
        }))}
        onEdit={(catId) => { const cat = catsWithSpent.find(c => c.id === catId); if (cat) openEdit(cat) }}
        incomeFrequency={incomeFrequency}
        onSelectionChange={(sel) => {
          if (!sel) setSelectedId(null)
          else if (sel.type === 'category') setSelectedId(catsWithSpent[sel.index]?.id ?? null)
          else if (sel.type === 'all') setSelectedId('__all__')
        }}
        renderDetalle={(sel, abrirCategoria) => {
          if (sel.type === 'all') return (
            <div className="space-y-3 p-4 sm:p-5">
              <h3 className="flex items-center gap-2 text-base font-black"><Hojita className="h-5 w-4 rotate-[20deg]" />{tr("Tus categorías")}</h3>
              {/* Una fila limpia por categoría: tocarla acerca su planeta; el lápiz edita (y desde ahí se elimina) */}
              <div className="grid gap-2 md:grid-cols-2">
                {catsWithSpent.map((cat, i) => {
                  const pct = cat.budget > 0 ? Math.round((cat.spent / cat.budget) * 100) : 0
                  const sinLimite = cat.budget <= 0
                  const over = !sinLimite && cat.spent > cat.budget
                  return (
                    <div key={cat.id} className={cn(FILA, "flex min-w-0 items-center gap-1 pr-1.5")}>
                      <button type="button" onClick={() => abrirCategoria(i)} className="flex-1 min-w-0 flex items-center gap-3 p-2.5 text-left">
                        <div className="relative h-11 w-11 rounded-full border-2 border-white dark:border-white/20 shadow-md flex items-center justify-center text-white shrink-0" style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${cat.color} 70%, white), ${cat.color})` }}>
                          <Hojita className="absolute -right-1 -top-2 h-4 w-3.5 rotate-[35deg]" />
                          <span className="scale-90">{getIcon(cat.icon)}</span>
                        </div>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-xs font-bold truncate">{cat.name}</p>
                            <p className={cn("text-xs font-black tabular-nums shrink-0", over && "text-red-500")}>{formatAmount(cat.spent)}</p>
                          </div>
                          <Enredadera pct={pct} color={over ? "#ef4444" : cat.color} />
                          <div className="flex justify-between text-[10px] text-muted-foreground">
                            <span className="truncate">{cat.frecuencia === "quincenal" ? tr("Por quincena") : tr("Mensual")} · {sinLimite ? tr("Sin límite") : tr("de {0}", [formatAmount(cat.budget)])}</span>
                            <span className={cn("font-bold shrink-0", over && "text-red-500")}>{sinLimite ? "" : `${pct}%`}</span>
                          </div>
                        </div>
                      </button>
                      <button onClick={() => openEdit(cat)} aria-label={tr("Editar categoría")} className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-colors shrink-0">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )
                })}
              </div>
              <div className="flex justify-between pt-2 border-t border-border text-[11px]">
                <span>{tr("Asignado")}{" "}<strong>{formatAmount(totalBudget)}</strong></span>
                <span>{tr("Gastado")}{" "}<strong>{formatAmount(totalSpent)}</strong>{" "}({totalPct}%)</span>
              </div>
            </div>
          )
          const cat = catsWithSpent[sel.index]
          if (!cat) return null
          const ratio = cat.budget > 0 ? cat.spent / cat.budget : 0
          return (
            <CategoryDetail
              cat={{ ...cat, limit: cat.budget, ratio, items: (cat.breakdownItems ?? []).reduce((acc: { emoji: string; name: string; amount: number }[], e: any) => {
                const cleanName = nombreBaseGasto(e.nombre)
                const existing = acc.find(a => a.name === cleanName)
                if (existing) existing.amount += e.monto
                else acc.push({ emoji: '', name: cleanName, amount: e.monto })
                return acc
              }, []).sort((a: any, b: any) => b.amount - a.amount) }}
              onEdit={() => openEdit(cat)}
              frequency={incomeFrequency}
            />
          )
        }}
      />

      {/* ═══ SIN CATEGORÍA — gastos del periodo que no quedaron en ninguna ═══
          Antes simplemente no se contaban en ningún lado del presupuesto. Acá
          se ven y se asignan con un toque; Kiri aprende de esa elección para
          sugerir la categoría la próxima vez. */}
      {!selectedCat && categories.length > 0 && sinCategoria.cantidad > 0 && (
        <section className={cn(SUPERFICIE, "from-[#FFF6DF] to-[#FBEBCB] dark:from-[#2c2415] dark:to-[#1c1a12]")}>
          {/* Hojas sueltas: gastos que todavía no cuelgan de ninguna rama */}
          <div className="pointer-events-none absolute right-3 top-2 h-20 w-28" aria-hidden="true">
            {([[8, 34, -50, "#E09F3E"], [38, 10, 25, "#C8752D"], [62, 40, 80, "#D98A3A"], [80, 4, -20, "#E9B65C"]] as const).map(([x, y, giro, color], i) => (
              <motion.span key={i} className="absolute" style={{ left: x, top: y }} animate={{ y: [0, 6, 0], rotate: [giro, giro + 14, giro] }} transition={{ duration: 4 + i, repeat: Infinity, ease: "easeInOut" }}>
                <Hojita color={color} className="h-7 w-6" />
              </motion.span>
            ))}
          </div>
          <div className="relative space-y-3 p-4 sm:p-5">
            <div className="pr-28">
              <p className="text-xs font-bold text-amber-800 dark:text-amber-300">{tr("Gastos sin categoría")}</p>
              <p className="text-2xl font-black leading-tight tabular-nums">{formatAmount(sinCategoria.gastado)}</p>
            </div>
            <p className="text-[11px] leading-relaxed text-foreground/70">{sinCategoria.cantidad === 1 ? tr("1 gasto quedó como hoja suelta. Ponlo en una categoría para que cuente en tu presupuesto.") : tr("{0} gastos quedaron como hojas sueltas. Ponlos en una categoría para que cuenten en tu presupuesto.", [sinCategoria.cantidad])}</p>
            <div className="grid gap-2 md:grid-cols-2">
              <AnimatePresence initial={false} mode="popLayout">
                {(verSueltos ? sinCategoria.gastos : sinCategoria.gastos.slice(0, 4)).map(g => {
                  const Icono = iconoDeGasto(g.nombre)
                  return (
                    <motion.div key={g.id} layout exit={{ opacity: 0, x: 90, y: -40, rotate: 18 }} transition={{ duration: 0.35 }} className={cn(FILA, "flex min-w-0 items-center gap-2.5 p-2.5")}>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[50%_50%_50%_12%] bg-gradient-to-br from-[#EDBE6B] to-[#C8752D] text-white shadow-md"><Icono className="h-4 w-4" /></span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold truncate">{g.nombre}</p>
                        <p className="text-[10px] text-muted-foreground"><strong className="text-foreground">{formatAmount(g.monto)}</strong> · {new Date(g.fecha).toLocaleDateString(localeFecha(), { day: "numeric", month: "short" })}</p>
                      </div>
                      <div className="relative shrink-0">
                        <select
                          defaultValue=""
                          disabled={asignando === g.id}
                          onChange={async e => { if (!e.target.value) return; setAsignando(g.id); await setImpulseCategoria(g.id, e.target.value); setAsignando(null) }}
                          className="h-9 max-w-[118px] cursor-pointer appearance-none truncate rounded-full bg-gradient-to-b from-[#40916C] to-[#2D6A4F] pl-3.5 pr-7 text-[11px] font-bold text-white shadow-md disabled:opacity-60 [&>option]:bg-white [&>option]:text-black"
                          aria-label={tr("Categoría para {0}", [g.nombre])}
                        >
                          <option value="" disabled>{tr("Elegir…")}</option>
                          {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white" />
                      </div>
                    </motion.div>
                  )
                })}
              </AnimatePresence>
            </div>
            {sinCategoria.gastos.length > 4 && (
              <button type="button" onClick={() => setVerSueltos(v => !v)} className="mx-auto flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-500/10 dark:text-amber-300">
                {verSueltos ? tr("Ver menos") : tr("Ver los otros {0}", [sinCategoria.gastos.length - 4])}
                <ChevronDown className={cn("h-4 w-4 transition-transform", verSueltos && "rotate-180")} />
              </button>
            )}
          </div>
        </section>
      )}

      {/* ═══ CONSEJO KIRI — lo dice la matica; tocarlo abre todos ═══ */}
      {!selectedCat && primaryInsight && (
        <ConsejoMascota onClick={() => setInsightsModalOpen(true)}
          estado={primaryInsight.severity === 'critical' || primaryInsight.severity === 'warning' ? 'piensa' : 'quieto'}
          tono={primaryInsight.severity === 'critical' ? 'rojo' : primaryInsight.severity === 'warning' ? 'ambar' : 'verde'}
          pie={insights.length === 2 ? tr("Ver 1 consejo más") : insights.length > 2 ? tr("Ver {0} consejos más", [insights.length - 1]) : undefined}>
          {primaryInsight.message}
        </ConsejoMascota>
      )}

      {/* ═══ TOP MAYORES CONSUMOS — Vista General ═══ */}
      {!selectedCat && catsWithSpent.length > 0 && <TopConsumosSection />}

      {/* ═══ MODAL DETALLE DE RECOMENDACIONES ═══ */}
      <Dialog open={insightsModalOpen} onOpenChange={setInsightsModalOpen}>
        <DialogContent className="sm:max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lightbulb className="h-5 w-5 text-kiri-emerald" />{tr("Análisis de tu presupuesto")}</DialogTitle>
            <DialogDescription>{tr("Recomendaciones basadas en tus patrones de gasto.")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {insights.map((insight) => (
              <InsightRow key={insight.id} insight={insight} formatAmount={formatAmount} />
            ))}
            {insights.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-6">{tr("No hay recomendaciones por ahora. ¡Todo va bien!")}</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* --- MODAL CREAR/EDITAR --- */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? tr("Editar categoria") : tr("Crear nueva categoria")}</DialogTitle>
            <DialogDescription>{tr("Agrega una categoria personalizada.")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* Vista previa: así se va a ver la categoría */}
            <div className="flex items-center gap-3 rounded-3xl bg-muted/30 p-3">
              <motion.span key={form.icon + form.color} initial={{ scale: 0.6, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 420, damping: 16 }}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-md" style={{ backgroundColor: form.color }}>
                {getIcon(form.icon)}
              </motion.span>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold">{form.name || tr("Tu categoría")}</p>
                <p className="text-[10px] text-muted-foreground">{form.budget ? tr("{0} al {1}", [formatAmount(Number(form.budget)), form.frecuencia === "quincenal" ? tr("quincena") : tr("mes")]) : tr("Ponle nombre y un límite")}</p>
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-bold">{tr("Nombre de la categoria")}</Label>
              {!editingId && (
                <Atajos activo={form.name}
                  items={SUGGESTIONS.filter(sg => !categories.some(c => c.name.toLowerCase() === sg.name.toLowerCase())).slice(0, 10)
                    .map(sg => ({ t: sg.name, icono: ICONOS_CATEGORIA[claveIcono(sg.icon)], color: sg.color }))}
                  onPick={a => { const sg = SUGGESTIONS.find(x => x.name === a.t); if (sg) setForm(f => ({ ...f, name: sg.name, icon: sg.icon, color: sg.color })) }} />
              )}
              <Input value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value, icon: suggestIcon(e.target.value) }))}
                placeholder={tr("Ej: Alimentacion, Mascotas, Transporte...")} maxLength={50} className="h-11 rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("¿Cómo manejas este límite?")}</Label>
              <Segmentado valor={form.frecuencia} onChange={v => setForm(f => ({ ...f, frecuencia: v }))}
                opciones={[{ v: "mensual", t: tr("Mensual"), d: tr("Para todo el mes") }, { v: "quincenal", t: tr("Quincenal"), d: tr("Se reinicia cada quincena") }]} />
              <p className="text-[9px] text-muted-foreground leading-relaxed">
                {form.frecuencia === "quincenal"
                  ? tr("El monto es para cada quincena: lo que gastes se compara solo con la quincena actual.")
                  : tr("El monto es para todo el mes: no se divide por quincenas, se suma todo lo que gastes en el mes.")}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{form.frecuencia === "quincenal" ? tr("Presupuesto por quincena") : tr("Presupuesto mensual")}</Label>
              <MoneyInput value={form.budget} onChange={v => setForm(f => ({ ...f, budget: v }))} className="h-12 text-xl font-bold rounded-xl" placeholder="0" />
              {/* Sugerencia inteligente de Kiri */}
              {realFreeAmount > 0 && !editingId && (
                <div className="bg-kiri-emerald/5 border border-kiri-emerald/20 rounded-xl p-3 space-y-1.5">
                  <p className="text-[9px] font-bold text-kiri-emerald flex items-center gap-1">{tr("Sugerencia de Kiri")}</p>
                  <p className="text-[9px] text-muted-foreground leading-relaxed">{tr("Tu disponible para gastar es")}{" "}<strong className="text-foreground">{formatAmount(realFreeAmount)}</strong>.
                    {categories.length === 0
                      ? tr(" Si creas 4 categorías, podrías asignar ~{0} a cada una.", [formatAmount(Math.round(realFreeAmount / 4))])
                      : tr(" Ya tienes {0} categoría{1} con {2} asignados. Te quedan ~{3} disponibles para nuevas categorías.", [categories.length, categories.length > 1 ? 's' : '', formatAmount(totalBudget), formatAmount(Math.max(0, realFreeAmount - totalBudget))])
                    }
                  </p>
                  {!form.budget && (
                    <div className="flex gap-2 pt-1">
                      {[
                        Math.round((realFreeAmount - totalBudget) * 0.5),
                        Math.round((realFreeAmount - totalBudget) * 0.3),
                        Math.round((realFreeAmount - totalBudget) * 0.2),
                      ].filter(v => v > 0).map((suggested, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setForm(f => ({ ...f, budget: String(suggested) }))}
                          className="text-[9px] font-bold px-2 py-1 rounded-lg bg-kiri-emerald/10 text-kiri-emerald hover:bg-kiri-emerald/20 transition-colors"
                        >
                          {formatAmount(suggested)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            <MasOpciones titulo={tr("Ícono y color")} resumen={tr("Toca para cambiarlos")}>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Icono")}</Label>
              <div className="grid grid-cols-5 gap-2">
                {ICONS.map(opt => (
                  <button key={opt.key} type="button" onClick={() => setForm(f => ({ ...f, icon: opt.key }))}
                    className={cn("h-10 rounded-xl flex items-center justify-center transition-colors",
                      form.icon === opt.key ? "bg-kiri-emerald text-white" : "bg-muted/30 text-muted-foreground hover:bg-muted")}>
                    {opt.el}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Color")}</Label>
              <div className="flex gap-2 flex-wrap">
                {COLORS.map(c => (
                  <button key={c} type="button" onClick={() => setForm(f => ({ ...f, color: c }))}
                    className={cn("h-7 w-7 rounded-full transition-all", form.color === c ? "ring-2 ring-offset-2 ring-offset-background scale-110" : "hover:scale-105")}
                    style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>

            </MasOpciones>
            {/* Vincular gastos fijos relacionados */}
            {fixedExpenses.length > 0 && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">{tr("Vincular gastos fijos (opcional)")}</Label>
                <p className="text-[9px] text-muted-foreground">{tr("Al pagar estos gastos fijos, se contarán como gasto de esta categoría.")}</p>
                <div className="max-h-[120px] overflow-y-auto space-y-1.5 rounded-xl border border-muted p-2">
                  {fixedExpenses
                    .filter(f => {
                      // Sugerir los que coinciden con el nombre de la categoría
                      if (!form.name) return true
                      const lower = form.name.toLowerCase()
                      const sug = SUGGESTIONS.find(s => s.name.toLowerCase() === lower)
                      const keys = [...(sug?.keys ?? []), lower]
                      return keys.some(k => f.nombre.toLowerCase().includes(k)) || f.nombre.toLowerCase().includes(lower) || true
                    })
                    .map(f => {
                      const isLinked = linkedFixed.includes(f.id)
                      // Ya vinculado a OTRA categoría — por el mecanismo viejo
                      // (linkedFixedIds) o por el nuevo (el propio budgetCategoryId
                      // del gasto fijo). Antes solo se revisaba el mecanismo viejo,
                      // así que un gasto con su propia categoría asignada se podía
                      // volver a marcar acá y terminaba contando el pago DOS VECES
                      // — una vez en cada categoría — inflando el total general.
                      const linkedElsewhere = categories.find(c => c.id !== editingId && c.linkedFixedIds?.includes(f.id))
                        ?? (f.budgetCategoryId && f.budgetCategoryId !== editingId ? categories.find(c => c.id === f.budgetCategoryId) : undefined)
                      return (
                        <button
                          key={f.id}
                          type="button"
                          disabled={!!linkedElsewhere}
                          onClick={() => {
                            if (isLinked) setLinkedFixed(prev => prev.filter(id => id !== f.id))
                            else setLinkedFixed(prev => [...prev, f.id])
                          }}
                          className={cn(
                            "w-full flex items-center gap-2 p-2 rounded-lg text-left transition-colors",
                            isLinked ? "bg-kiri-emerald/10 border border-kiri-emerald/30" : "hover:bg-muted/30",
                            linkedElsewhere && "opacity-40 cursor-not-allowed"
                          )}
                        >
                          <div className={cn(
                            "h-4 w-4 rounded border-2 flex items-center justify-center shrink-0",
                            isLinked ? "bg-kiri-emerald border-kiri-emerald" : "border-muted-foreground/30"
                          )}>
                            {isLinked && <span className="text-white text-[8px]">✓</span>}
                          </div>
                          <span className="text-[10px] font-medium truncate flex-1">{f.nombre}</span>
                          <span className="text-[9px] text-muted-foreground shrink-0">{formatAmount(f.monto)}</span>
                          {linkedElsewhere && <span className="text-[8px] text-muted-foreground">({linkedElsewhere.name})</span>}
                        </button>
                      )
                    })}
                </div>
                {linkedFixed.length > 0 && (
                  <p className="text-[9px] text-kiri-emerald font-bold">{linkedFixed.length}{" "}{tr("gasto")}{linkedFixed.length > 1 ? 's' : ''}{" "}{tr("fijo")}{linkedFixed.length > 1 ? 's' : ''}{" "}{tr("vinculado")}{linkedFixed.length > 1 ? 's' : ''}</p>
                )}
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            {editingId && <Button variant="destructive" size="sm" onClick={handleDelete} disabled={savingCategory} className="mr-auto rounded-xl text-xs">{tr("Eliminar")}</Button>}
            <Button variant="ghost" onClick={() => setFormOpen(false)} disabled={savingCategory}>{tr("Cancelar")}</Button>
            <Button onClick={handleSave} disabled={!form.name || !form.budget || savingCategory} className="bg-kiri-emerald text-white font-bold rounded-xl px-6">
              {savingCategory ? "Guardando..." : editingId ? tr("Guardar") : tr("+ Agregar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


    </div>
  )
}

// ─── InsightRow — Fila de recomendación en el modal (semáforo) ─────────────────

function InsightRow({ insight, formatAmount }: { insight: BudgetInsight; formatAmount: (n: number) => string }) {
  // Colores semáforo: verde = bueno, amarillo = advertencia, rojo = malo
  const severityConfig: Record<string, { hoja: string; label: string; labelColor: string }> = {
    critical: { hoja: "#C8452D", label: tr("Excedido"), labelColor: "text-red-500" },
    warning: { hoja: "#E09F3E", label: tr("Atención"), labelColor: "text-amber-500" },
    success: { hoja: "#40916C", label: tr("Bien"), labelColor: "text-emerald-500" },
    info: { hoja: "#40916C", label: tr("Info"), labelColor: "text-emerald-500" },
  }

  const s = severityConfig[insight.severity] ?? severityConfig.info

  return (
    <div className={cn(FILA, "flex items-start gap-3 p-3.5")}>
      <Hojita color={s.hoja} className="mt-0.5 h-6 w-5 shrink-0 rotate-[20deg]" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-xs font-bold">{insight.title}</p>
          <span className={cn("text-[8px] font-bold px-1.5 py-0.5 rounded-full bg-current/10", s.labelColor)}>
            {s.label}
          </span>
        </div>
        <p className="text-[10px] text-muted-foreground mt-1">{insight.message}</p>
        {insight.savingsAmount && insight.savingsAmount > 0 && (
          <span className="inline-block mt-1.5 text-[9px] font-bold text-kiri-emerald bg-kiri-emerald/10 px-2 py-0.5 rounded-full">{tr("Potencial ahorro: {0}", [formatAmount(insight.savingsAmount)])}</span>
        )}
        {insight.usagePct !== undefined && (
          <div className="mt-3">
            <Enredadera pct={insight.usagePct} color={insight.usagePct > 100 ? "#ef4444" : insight.usagePct >= 70 ? "#f59e0b" : "#10b981"} />
            <p className="text-[8px] text-muted-foreground mt-0.5">{tr("{0}% del presupuesto usado", [insight.usagePct])}</p>
          </div>
        )}
      </div>
    </div>
  )
}
