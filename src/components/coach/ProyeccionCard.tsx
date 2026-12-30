"use client"

import { useEffect, useState } from "react"
import { TrendingUp, CheckCircle2, AlertTriangle, Flag, Lock, Bookmark, Loader2 } from "lucide-react"
import { usePlan } from "@/lib/plan-context"
import { useProyeccion } from "@/hooks/use-proyeccion"
import { projectionsApi, type EscenarioProyeccion } from "@/lib/api-client"
import { OfertaPlan } from "@/components/plan/OfertaPlan"
import type { SimulacionIA } from "@/lib/kiri-acciones"
import { tr, localeFecha } from "@/lib/i18n"
import { pareceAnual } from "@/lib/tasas"

/**
 * Proyección que Kiri Coach calcula en el chat ("¿cuándo quedo libre de
 * deudas?", "¿cuánto tendré en un año?", "¿y si le meto 200 mil más?").
 * Reemplaza la pestaña Proyecciones de Gestión: mismo cálculo
 * (lib/projections-logic.ts), con lo que el usuario pidió.
 */
const fechaMes = (d: Date | null) => {
  if (!d) return ""
  const t = d.toLocaleDateString(localeFecha(), { month: "long", year: "numeric" })
  return t.charAt(0).toUpperCase() + t.slice(1)
}
const pedirAlCoach = (mensaje: string) => window.dispatchEvent(new CustomEvent("kiri:coach-ask", { detail: { mensaje } }))

export function ProyeccionCard({ sim, formatAmount }: { sim: SimulacionIA; formatAmount: (n: number) => string }) {
  const { limite, hasFeature, loading: planLoading } = usePlan()
  const { listo, datos, calcular } = useProyeccion()
  // KIRI FREE no tiene proyecciones (0 meses); PLUS y PRO hasta 24
  const maxMeses = limite("mesesProyeccion") ?? 24
  const meses = Math.max(3, Math.min(sim.meses ?? 12, maxMeses || 12))
  const recortar = !!sim.recortarHormiga && maxMeses > 3
  const puedeGuardar = hasFeature("savedScenarios")

  const [guardados, setGuardados] = useState<EscenarioProyeccion[]>([])
  const [guardando, setGuardando] = useState(false)
  const [guardadoId, setGuardadoId] = useState<string | null>(null)
  const guardado = guardadoId !== null
  useEffect(() => {
    if (puedeGuardar) projectionsApi.escenarios().then(({ data }) => setGuardados(data?.escenarios ?? []))
  }, [puedeGuardar])

  const caja = "rounded-2xl border-2 border-emerald-500/40 p-3 space-y-2 bg-card"
  const titulo = (
    <p className="text-xs font-bold flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
      <TrendingUp className="h-3.5 w-3.5" />{tr("Tu futuro en {0} meses", [meses])}
    </p>
  )

  if (planLoading || !listo) {
    return <div className={caja}>{titulo}<p className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />{tr("Calculando con tus datos…")}</p></div>
  }
  const r = calcular(sim.aporte, meses, recortar)
  if (!r) {
    return <div className={caja}>{titulo}<p className="text-[11px] text-muted-foreground">{tr("Registra tu ingreso y tus obligaciones para que pueda proyectar tu futuro.")}</p></div>
  }
  const { base, proyeccion: p, aporte, extraHormiga } = r
  const hayDeudas = datos.deudas.length > 0

  // KIRI FREE: el resultado existe pero se ve borroso (las proyecciones son de PLUS)
  if (maxMeses <= 0) {
    return (
      <div className={caja}>
        {titulo}
        <div className="grid grid-cols-2 gap-2">
          {[
            { k: tr("Libre de deudas"), v: hayDeudas ? fechaMes(p.fechaLibreKiri) || tr("Sube tu aporte") : tr("¡Ya lo estás!") },
            { k: tr("Ahorrado"), v: formatAmount(p.kiriFinal.ahorro) },
          ].map(x => (
            <div key={x.k} className="relative rounded-xl bg-muted/40 p-2">
              <p className="text-[10px] text-muted-foreground">{x.k}</p>
              <p className="text-sm font-black select-none blur-[6px]" aria-hidden>{x.v}</p>
              <Lock className="absolute right-2 top-2 h-3 w-3 text-amber-500" />
            </div>
          ))}
        </div>
        <OfertaPlan origen="proyecciones_coach" icono={TrendingUp} compacta
          titulo={tr("Tu proyección ya está calculada")}
          texto={tr("Con KIRI PLUS ves el día en que quedas libre de deudas y cuánto tendrás ahorrado.")} />
      </div>
    )
  }

  const pasaLibre = base.flujoLibre > 0 && aporte > base.flujoLibre
  const sinCubrir = p.sinCubrir[0]
  // Una deuda que nunca baja deja el patrimonio en cifras sin sentido: se muestra lo que sí se puede corregir
  const nuncaTermina = !!sinCubrir && !p.fechaLibreKiri
  const hito = nuncaTermina ? undefined : p.hitos[0]
  const nombreEsc = sim.nombre || tr("Plan con {0} extra", [formatAmount(aporte)])

  return (
    <div className={caja}>
      {titulo}
      <p className="text-[11px] text-muted-foreground">
        {aporte > 0 ? tr("Con {0} extra al mes", [formatAmount(aporte)]) : tr("Siguiendo como vas")}
        {extraHormiga > 0 && <>{" "}{tr("y {0} menos en gastos hormiga", [formatAmount(extraHormiga)])}</>}
        {sim.aporte == null && aporte > 0 && <>{" "}{tr("(lo que te sugiero)")}</>}
      </p>

      {hayDeudas && (
        <div className="rounded-xl bg-emerald-500/10 p-2.5">
          <p className="text-[10px] font-semibold text-muted-foreground">{tr("Quedas libre de deudas")}</p>
          <p className="text-lg font-black text-emerald-700 dark:text-emerald-400 leading-tight">
            {p.fechaLibreKiri ? fechaMes(p.fechaLibreKiri) : tr("Con este ritmo no terminas")}
          </p>
          <p className="text-[10px] text-muted-foreground">
            {tr("Siguiendo igual: {0}", [p.fechaLibreActual ? fechaMes(p.fechaLibreActual) : tr("no terminas")])}
            {p.mesesMenosDeuda > 0 && <>{" · "}{p.mesesMenosDeuda === 1 ? tr("1 mes antes") : tr("{0} meses antes", [p.mesesMenosDeuda])}</>}
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-muted/40 p-2">
          <p className="text-[10px] text-muted-foreground">{tr("Ahorrado")}</p>
          <p className="text-sm font-black tabular-nums">{formatAmount(p.kiriFinal.ahorro)}</p>
        </div>
        <div className="rounded-xl bg-muted/40 p-2">
          <p className="text-[10px] text-muted-foreground">{nuncaTermina ? tr("Intereses al mes") : hayDeudas && p.interesesAhorrados > 0 ? tr("Menos intereses") : tr("Patrimonio")}</p>
          <p className="text-sm font-black tabular-nums [overflow-wrap:anywhere]">{formatAmount(nuncaTermina ? sinCubrir.interesMes : hayDeudas && p.interesesAhorrados > 0 ? p.interesesAhorrados : p.kiriFinal.patrimonio)}</p>
        </div>
      </div>

      {hito && (
        <p className="flex items-start gap-1.5 text-[11px]"><Flag className="h-3.5 w-3.5 shrink-0 mt-px text-cyclon-lavender" /><span><b>{hito.mesLabel}:</b> {hito.titulo}</span></p>
      )}
      {sinCubrir && (
        <div className="flex items-start gap-1.5 rounded-xl bg-amber-500/10 p-2 text-[11px]">
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <p>{tr("Tu cuota de {0} no alcanza a cubrir los intereses de {1}: son {2} al mes.", [formatAmount(sinCubrir.cuota), sinCubrir.nombre, formatAmount(sinCubrir.interesMes)])}</p>
            {pareceAnual(sinCubrir.tasaMensual) && <p className="font-bold">{tr("Tiene {0}% mensual, que parece la tasa anual. Corrígela en Obligaciones y vuelve a preguntarme.", [sinCubrir.tasaMensual.toLocaleString("es-CO")])}</p>}
          </div>
        </div>
      )}
      {base.flujoLibre < 0 ? (
        <p className="flex items-start gap-1.5 text-[11px] text-destructive"><AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" /><span>{tr("Tu mes está en rojo: sales {0} por encima de lo que entra.", [formatAmount(-base.flujoLibre)])}</span></p>
      ) : pasaLibre ? (
        <p className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-400"><AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" /><span>{tr("Ese aporte pasa lo que te queda libre al mes ({0}).", [formatAmount(base.flujoLibre)])}</span></p>
      ) : hayDeudas && p.estrategia && !nuncaTermina ? (
        <p className="flex items-start gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-px" /><span>{p.estrategia === "avalancha" ? tr("El extra va primero a la deuda con la tasa más alta.") : tr("El extra va primero a la deuda más pequeña.")}</span></p>
      ) : null}

      {/* KIRI PRO: guardar el escenario y volver a calcular uno guardado */}
      {puedeGuardar && (
        <div className="pt-1 border-t border-border/50 space-y-1.5">
          <button type="button" disabled={guardando || guardado}
            onClick={async () => {
              setGuardando(true)
              const { data } = await projectionsApi.guardarEscenario({ nombre: nombreEsc.slice(0, 60), aporteExtra: aporte, recortarHormiga: recortar, meses })
              setGuardando(false)
              if (data?.escenario) setGuardadoId(data.escenario.id)
            }}
            className="flex items-center gap-1 text-[11px] font-bold text-amber-600 hover:underline disabled:opacity-70 disabled:no-underline">
            {guardando ? <Loader2 className="h-3 w-3 animate-spin" /> : <Bookmark className="h-3 w-3" />}
            {guardado ? tr("Escenario guardado") : tr("Guardar este escenario")}
          </button>
          {guardados.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {guardados.slice(0, 3).map(e => (
                <button key={e.id} type="button"
                  onClick={() => pedirAlCoach(tr("Proyéctame mi escenario \"{0}\": {1} extra al mes a {2} meses{3}", [e.nombre, formatAmount(e.aporteExtra), e.meses, e.recortarHormiga ? tr(", recortando gastos hormiga") : ""]))}
                  className="rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 px-2 py-0.5 text-[10px] font-bold hover:bg-amber-500/20 truncate max-w-full">
                  {e.nombre}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
