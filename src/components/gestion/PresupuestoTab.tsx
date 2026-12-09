"use client"

import { useState, useEffect, useMemo } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MoneyInput } from "@/components/ui/money-input"
import { Progress } from "@/components/ui/progress"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import {
  Plus, Pencil, 
  Utensils, Car, Gamepad2, Dumbbell, Heart, ShoppingBag, Wifi, GraduationCap, MoreHorizontal,
  PawPrint, Home, Baby, Plane, Gift, Wrench,
  Lightbulb, MapPin, ChevronRight,
} from "lucide-react"
import { IconoHormiga } from "@/components/gastos/HormigaArcilla"
import { cn } from "@/lib/utils"
import { OdometerAmount } from "@/components/ui/odometer-amount"
import { useAppContext } from "@/lib/app-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import { budgetCategoriesApi } from "@/lib/api-client"
import { analyzeBudgetCategories, BudgetInsight } from "@/lib/budget-insights"
import { useCategoryResumen } from "@/hooks/use-budget-categories"
import { useGastoLibre } from "@/hooks/use-gasto-libre"
import { getPeriodLabel } from "@/lib/period-filter"
import { SUGGESTIONS } from "@/lib/budget-category-spend"
import { nombreBaseGasto } from "@/lib/hormiga"
import Link from "next/link"
import { TopConsumosSection } from "./TopConsumosSection"
import { BudgetRadialChart, CategoryDetail } from "@/components/presupuesto/BudgetRadialChart"
import { tr, localeFecha } from "@/lib/i18n"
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
function filterSuggestions(input: string) {
  if (!input) return SUGGESTIONS
  const l = input.toLowerCase()
  return SUGGESTIONS.filter(s => s.name.toLowerCase().includes(l) || s.keys.some(k => k.includes(l)))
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
  const { impulseExpenses, setImpulseCategoria, fixedExpenses } = useFinanceData()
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
  const [showSugg, setShowSugg] = useState(false)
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

  const { insights } = useMemo(() => {
    if (catsWithSpent.length === 0 || !resumen) return { insights: [], analyses: [] }
    return analyzeBudgetCategories(catsWithSpent, incomeFrequency, realFreeAmount, diasCobro)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumen, categories, incomeFrequency, realFreeAmount, diasCobro])

  // Insight principal: el más relevante para mostrar como banner único
  const primaryInsight = insights.length > 0 ? insights[0] : null

  // Gastos hormiga: solo el total para el acceso a Gestión > Gastos
  const totalHormiga = impulseExpenses.filter(e => e.esHormiga).reduce((a, e) => a + e.monto, 0)

  const [savingCategory, setSavingCategory] = useState(false)
  const openAdd = () => { setEditingId(null); setForm({ name: "", budget: "", icon: "more", color: COLORS[categories.length % COLORS.length], frecuencia: "mensual" }); setLinkedFixed([]); setShowSugg(false); setFormOpen(true) }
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
            <div className="space-y-3">
              <h3 className="text-sm font-bold">{tr("Tus categorías")}</h3>
              {/* Una fila limpia por categoría: tocarla acerca su planeta; el lápiz edita (y desde ahí se elimina) */}
              <div className="space-y-2">
                {catsWithSpent.map((cat, i) => {
                  const pct = cat.budget > 0 ? Math.round((cat.spent / cat.budget) * 100) : 0
                  const over = cat.spent > cat.budget
                  return (
                    <div key={cat.id} className="flex items-center gap-2 rounded-xl bg-muted/20 pr-1">
                      <button type="button" onClick={() => abrirCategoria(i)} className="flex-1 min-w-0 flex items-center gap-3 p-2.5 text-left">
                        <div className="h-9 w-9 rounded-full flex items-center justify-center text-white shrink-0" style={{ backgroundColor: cat.color }}>
                          <span className="scale-[0.6]">{getIcon(cat.icon)}</span>
                        </div>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-xs font-bold truncate">{cat.name}</p>
                            <p className={cn("text-xs font-black tabular-nums shrink-0", over && "text-red-500")}>{formatAmount(cat.spent)}</p>
                          </div>
                          <div className="h-1.5 rounded-full bg-muted/30 overflow-hidden">
                            <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(pct, 100)}%`, backgroundColor: over ? "#ef4444" : cat.color }} />
                          </div>
                          <div className="flex justify-between text-[10px] text-muted-foreground">
                            <span className="truncate">{cat.frecuencia === "quincenal" ? tr("Por quincena") : tr("Mensual")} · {tr("de {0}", [formatAmount(cat.budget)])}</span>
                            <span className={cn("font-bold shrink-0", over && "text-red-500")}>{pct}%</span>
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
        <Card className="border border-dashed border-amber-400/40 bg-amber-500/5 shadow-none rounded-2xl">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold">{tr("Sin categoría · {0}", [formatAmount(sinCategoria.gastado)])}</p>
                <p className="text-[10px] text-muted-foreground">{tr("{0} en ningún presupuesto. Asígnalos:", [sinCategoria.cantidad === 1 ? tr("1 gasto de este periodo no cuenta") : tr("{0} gastos de este periodo no cuentan", [sinCategoria.cantidad])])}</p>
              </div>
            </div>
            <div className="space-y-2 max-h-[260px] overflow-y-auto">
              {sinCategoria.gastos.map(g => (
                <div key={g.id} className="flex items-center gap-2 bg-card rounded-xl px-3 py-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold truncate">{g.nombre}</p>
                    <p className="text-[9px] text-muted-foreground">{new Date(g.fecha).toLocaleDateString(localeFecha(), { day: "numeric", month: "short" })} · {formatAmount(g.monto)}</p>
                  </div>
                  <select
                    defaultValue=""
                    onChange={e => { if (e.target.value) setImpulseCategoria(g.id, e.target.value) }}
                    className="h-8 rounded-lg bg-muted/30 border border-border px-2 text-[10px] font-bold max-w-[130px]"
                    aria-label={tr("Categoría para {0}", [g.nombre])}
                  >
                    <option value="" disabled>{tr("Elegir…")}</option>
                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Los gastos hormiga y su simulador ahora viven en Gestión > Gastos */}
      {!selectedCat && (
        <Link href="/gestion?tab=gastos" className="flex items-center gap-3 rounded-2xl border-2 border-muted px-4 py-3 hover:border-kiri-emerald/40 transition-colors">
          <IconoHormiga className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold">{tr("Gastos hormiga")}</p>
            <p className="text-[10px] text-muted-foreground">{tr("{0} este periodo · míralos en tu hormiguero", [formatAmount(totalHormiga)])}</p>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
        </Link>
      )}

      {/* ═══ BANNER CONSEJO KIRI — Un solo mensaje clickeable ═══ */}
      {!selectedCat && primaryInsight && (
        <button
          onClick={() => setInsightsModalOpen(true)}
          className={cn(
            "w-full flex items-center gap-3 px-4 py-3 rounded-2xl border transition-colors text-left",
            primaryInsight.severity === 'critical' && "bg-red-500/5 border-red-500/20 hover:bg-red-500/10",
            primaryInsight.severity === 'warning' && "bg-amber-500/5 border-amber-500/20 hover:bg-amber-500/10",
            primaryInsight.severity === 'success' && "bg-emerald-500/5 border-emerald-500/20 hover:bg-emerald-500/10",
            primaryInsight.severity === 'info' && "bg-emerald-500/5 border-emerald-500/20 hover:bg-emerald-500/10",
          )}
        >
          <div className={cn(
            "shrink-0",
            primaryInsight.severity === 'critical' && "text-red-500",
            primaryInsight.severity === 'warning' && "text-amber-500",
            primaryInsight.severity === 'success' && "text-emerald-500",
            primaryInsight.severity === 'info' && "text-emerald-500",
          )}>
            <MapPin className="h-4 w-4" />
          </div>
          <p className="text-[11px] text-muted-foreground flex-1">
            <span className="font-bold text-foreground">{tr("Consejo Kiri:")}{" "}</span>
            {primaryInsight.message}
          </p>
          {insights.length > 1 && (
            <span className="text-[9px] font-bold text-muted-foreground bg-muted/50 px-2 py-0.5 rounded-full shrink-0">
              +{insights.length - 1}
            </span>
          )}
        </button>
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
      <Dialog open={formOpen} onOpenChange={v => { setFormOpen(v); if (!v) setShowSugg(false) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? tr("Editar categoria") : tr("Crear nueva categoria")}</DialogTitle>
            <DialogDescription>{tr("Agrega una categoria personalizada.")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Nombre de la categoria")}</Label>
              <div className="relative">
                <Input value={form.name}
                  onChange={e => { setForm(f => ({ ...f, name: e.target.value, icon: suggestIcon(e.target.value) })); setShowSugg(true) }}
                  onClick={() => { if (form.name.length === 0) setShowSugg(true) }}
                  onBlur={() => { setTimeout(() => setShowSugg(false), 150) }}
                  placeholder={tr("Ej: Alimentacion, Mascotas, Transporte...")} maxLength={50} className="h-10 rounded-xl" autoFocus />
                {showSugg && form.name.length < 20 && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-card border border-border rounded-xl shadow-lg z-50 max-h-[160px] overflow-y-auto">
                    {filterSuggestions(form.name).slice(0, 6).map(sug => (
                      <button key={sug.name} type="button"
                        onClick={() => { setForm(f => ({ ...f, name: sug.name, icon: sug.icon, color: sug.color })); setShowSugg(false) }}
                        className="w-full flex items-center gap-2 px-3 py-2 hover:bg-muted/30 transition-colors text-left">
                        <div className="h-6 w-6 rounded-md flex items-center justify-center text-white" style={{ backgroundColor: sug.color }}>
                          <span className="scale-[0.5]">{getIcon(sug.icon)}</span>
                        </div>
                        <span className="text-xs">{sug.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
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
              <Label className="text-xs font-bold">{tr("¿Cómo manejas este límite?")}</Label>
              <div className="grid grid-cols-2 gap-2" role="radiogroup">
                {([
                  { v: "mensual" as const, t: tr("Mensual"), d: tr("Para todo el mes") },
                  { v: "quincenal" as const, t: tr("Quincenal"), d: tr("Se reinicia cada quincena") },
                ]).map(o => (
                  <button key={o.v} type="button" role="radio" aria-checked={form.frecuencia === o.v}
                    onClick={() => setForm(f => ({ ...f, frecuencia: o.v }))}
                    className={cn("rounded-xl border px-3 py-2 text-left transition-colors",
                      form.frecuencia === o.v ? "border-kiri-emerald bg-kiri-emerald/10 text-kiri-emerald" : "border-border hover:bg-muted/40")}>
                    <span className="block text-xs font-bold">{o.t}</span>
                    <span className="block text-[9px] text-muted-foreground">{o.d}</span>
                  </button>
                ))}
              </div>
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
                  <p className="text-[9px] font-bold text-kiri-emerald flex items-center gap-1">{tr("🌱 Sugerencia de Kiri")}</p>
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
  const severityConfig: Record<string, { dot: string; bg: string; label: string; labelColor: string }> = {
    critical: { dot: "bg-red-500", bg: "bg-red-500/5", label: tr("Excedido"), labelColor: "text-red-500" },
    warning: { dot: "bg-amber-500", bg: "bg-amber-500/5", label: tr("Atención"), labelColor: "text-amber-500" },
    success: { dot: "bg-emerald-500", bg: "bg-emerald-500/5", label: tr("Bien"), labelColor: "text-emerald-500" },
    info: { dot: "bg-emerald-500", bg: "bg-emerald-500/5", label: tr("Info"), labelColor: "text-emerald-500" },
  }

  const s = severityConfig[insight.severity] ?? severityConfig.info

  return (
    <div className={cn("flex items-start gap-3 p-3 rounded-xl", s.bg)}>
      <div className={cn("h-2.5 w-2.5 rounded-full mt-1 shrink-0", s.dot)} />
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
          <div className="mt-2">
            <Progress value={Math.min(insight.usagePct, 100)} className="h-1.5" indicatorClassName={
              insight.usagePct > 100 ? "bg-red-500" : insight.usagePct >= 70 ? "bg-amber-500" : "bg-emerald-500"
            } />
            <p className="text-[8px] text-muted-foreground mt-0.5">{tr("{0}% del presupuesto usado", [insight.usagePct])}</p>
          </div>
        )}
      </div>
    </div>
  )
}
