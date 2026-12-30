"use client"

import { useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { ArrowUpFromLine, ChevronDown, Droplets, Loader2, Target, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { LluviaAporte } from "@/components/ahorro/AhorroVivo"
import { Enredadera } from "@/components/presupuesto/jardinPresupuesto"
import { ArbolCompartido, PaisajeGrupo, Rostros, TEMA_GRUPO, coloresDe, tarjetaSocial } from "@/components/social/jardinSocial"
import { UserAvatar } from "@/components/social/UserAvatar"
import { useAppContext } from "@/lib/app-context"
import { cn } from "@/lib/utils"
import { localeFecha, tr } from "@/lib/i18n"
import { nombreCorto, nombresDe, otrosMiembros } from "@/lib/miembros-bolsillo"
import type { SharedDeposit, SharedPocket } from "@/lib/types"

/** Un movimiento en palabras: quién fue, qué hizo y con qué nota. */
function leerMovimiento(dep: SharedDeposit, pocket: SharedPocket, myId: string) {
  const nota0 = dep.nota ?? ""
  const previo = nota0.includes("PREVIO")
  const retiro = Number(dep.monto) < 0 || nota0.includes("RETIRO")
  const pendiente = nota0.includes("RETIRO_PENDIENTE")
  const mio = dep.userId === myId
  const persona = pocket.members?.find(m => m.id === dep.userId)
  return {
    previo, retiro, pendiente, mio,
    autor: mio ? tr("Tú") : persona ? nombreCorto(persona, pocket.members ?? []) : tr("Otra persona"),
    verbo: retiro ? (pendiente ? (mio ? tr("pediste retirar") : tr("pidió retirar")) : (mio ? tr("retiraste") : tr("retiró")))
      : previo ? (mio ? tr("registraste") : tr("registró")) : (mio ? tr("depositaste") : tr("depositó")),
    nota: nota0.replace(/^\[[A-Z_]+\]\s*/, "").trim(),
    monto: Math.abs(Number(dep.monto)),
  }
}

/** Un ahorro compartido: el árbol que crece con lo que pone cada persona. */
export function TarjetaAhorro({ pocket, myId, fotos, abierto, onAlternar, resaltado, regando, respondiendo, onAbonar, onRetirar, onMeta, onEliminar, onResponder }: {
  pocket: SharedPocket
  myId: string
  fotos: Map<string, string | null | undefined>
  abierto: boolean
  onAlternar: () => void
  resaltado: boolean
  /** Acaba de recibir un aporte mío: cae agua sobre el árbol */
  regando: boolean
  respondiendo: string | null
  onAbonar: () => void
  onRetirar: () => void
  onMeta: () => void
  onEliminar: () => void
  onResponder: (depositId: string, aprobar: boolean) => void
}) {
  const { formatAmount } = useAppContext()
  const [todos, setTodos] = useState(false)
  const tipo = pocket.tipoGrupo ?? "AMIGOS"
  const tema = TEMA_GRUPO[tipo]
  const miembros = pocket.members ?? []
  const otros = otrosMiembros(pocket, myId)
  // Primero yo, después los demás en orden fijo
  const personas = [...miembros.filter(m => m.id === myId), ...otros]
  const colores = coloresDe(miembros.map(m => m.id), myId, tipo)
  const pct = pocket.meta > 0 ? Math.min(100, (pocket.balance / pocket.meta) * 100) : null
  const puesto = personas.reduce((s, m) => s + Math.max(0, m.aportado ?? 0), 0)
  const movimientos = (pocket.deposits ?? []).filter(d => !d.nota?.includes("DELETE_REQUEST"))
  const pendientes = movimientos.filter(d => d.nota?.includes("RETIRO_PENDIENTE"))
  const historial = movimientos.filter(d => !d.nota?.includes("RETIRO_PENDIENTE"))
  const visibles = todos ? historial : historial.slice(0, 5)

  return (
    <article id={`social-item-${pocket.id}`} className={cn(tarjetaSocial(tipo), "scroll-mt-24 transition-shadow", resaltado && "ring-2 ring-cyclon-lavender")}>
      {/* El árbol y lo que llevan */}
      <div className="relative h-[168px]">
        <PaisajeGrupo tipo={tipo} />
        <ArbolCompartido tipo={tipo} pct={pct} aportes={personas.map(m => ({ id: m.id, monto: m.aportado ?? 0, color: colores[m.id] }))} className="absolute -right-1 bottom-0 h-[164px] w-[190px]" />
        <LluviaAporte activa={regando} />
        <div className="relative flex h-full w-[56%] flex-col items-start p-4">
          <h3 className="line-clamp-2 text-[15px] font-black leading-tight [overflow-wrap:anywhere]">{pocket.nombre}</h3>
          <p className="mt-0.5 text-xl font-black leading-tight tabular-nums">{formatAmount(pocket.balance)}</p>
          <p className="text-[11px] font-medium text-foreground/70">{pocket.meta > 0 ? tr("de {0}", [formatAmount(pocket.meta)]) : tr("Sin meta")}</p>
          <div className="mt-auto flex items-center gap-2">
            <Rostros personas={personas.map(m => ({ id: m.id, nombre: m.nombre, avatarUrl: fotos.get(m.id), color: colores[m.id] }))} />
          </div>
        </div>
      </div>

      <div className="space-y-3 p-4">
        {pct !== null && (
          <div className="space-y-1.5">
            <Enredadera pct={pct} color={tema.hex} />
            <p className="flex justify-between text-[11px]">
              <strong>{Math.floor(pct)}%</strong>
              <span className="text-muted-foreground">{pct >= 100 ? tr("¡Meta lograda!") : tr("Faltan {0}", [formatAmount(pocket.meta - pocket.balance)])}</span>
            </p>
          </div>
        )}

        {/* Retiros por aprobar: a la vista, sin tener que abrir el detalle */}
        {pendientes.map(dep => {
          const m = leerMovimiento(dep, pocket, myId)
          return (
            <div key={dep.id} className="rounded-2xl border border-amber-500/35 bg-[#FFF8E8] p-3 dark:bg-amber-500/10">
              <p className="text-xs"><strong>{m.autor}</strong> {m.verbo} <strong className="tabular-nums">{formatAmount(m.monto)}</strong>{m.nota && ` · "${m.nota}"`}</p>
              {m.mio ? (
                <p className="mt-0.5 text-[11px] text-muted-foreground">{tr("Esperando que {0} lo apruebe.", [otros.length === 1 ? nombreCorto(otros[0], miembros) : otros.length > 1 ? tr("otro miembro") : tr("la otra persona")])}</p>
              ) : (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Button size="sm" disabled={respondiendo === dep.id} onClick={() => onResponder(dep.id, true)} className="h-9 rounded-xl bg-kiri-emerald text-xs font-bold text-white">
                    {respondiendo === dep.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : tr("Aprobar retiro")}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={respondiendo === dep.id} onClick={() => onResponder(dep.id, false)} className="h-9 rounded-xl text-xs font-bold text-destructive hover:bg-destructive/10 hover:text-destructive">{tr("Rechazar")}</Button>
                </div>
              )}
            </div>
          )
        })}

        <div className="flex gap-2">
          <Button onClick={onAbonar} className={cn("h-11 flex-1 gap-2 rounded-2xl text-sm font-bold shadow-md", tema.boton)}><Droplets className="h-4 w-4" />{tr("Abonar")}</Button>
          <Button onClick={onRetirar} disabled={pocket.balance <= 0} variant="ghost" className={cn("h-11 gap-1.5 rounded-2xl px-4 text-xs font-bold", tema.suave)}><ArrowUpFromLine className="h-4 w-4" />{tr("Retirar")}</Button>
        </div>

        <button type="button" onClick={onAlternar} aria-expanded={abierto} className="flex w-full items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground">
          {abierto ? tr("Ocultar detalle") : tr("Quién ha puesto y movimientos")}<ChevronDown className={cn("h-4 w-4 transition-transform", abierto && "rotate-180")} />
        </button>

        <AnimatePresence initial={false}>
          {abierto && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
              <div className="space-y-4 pb-1">
                {/* Cada quien con el color de sus ramos en el árbol */}
                <ul className="space-y-2.5">
                  {personas.map(m => {
                    const parte = puesto > 0 ? Math.round((Math.max(0, m.aportado ?? 0) / puesto) * 100) : 0
                    return (
                      <li key={m.id} className="flex items-center gap-2.5">
                        <span className="rounded-full border-2" style={{ borderColor: colores[m.id] }}><UserAvatar nombre={m.nombre} avatarUrl={fotos.get(m.id)} className="h-7 w-7" fallbackClassName="text-[9px]" /></span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="flex justify-between gap-2 text-xs"><strong className="truncate">{m.id === myId ? tr("Tú") : nombreCorto(m, miembros)}</strong><span className="shrink-0 tabular-nums"><strong>{formatAmount(m.aportado ?? 0)}</strong> <span className="text-muted-foreground">· {parte}%</span></span></p>
                          <div className="h-1.5 overflow-hidden rounded-full bg-[#2D6A4F]/10 dark:bg-white/10"><div className="h-full rounded-full" style={{ width: `${parte}%`, background: colores[m.id] }} /></div>
                        </div>
                      </li>
                    )
                  })}
                </ul>

                {historial.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-black">{tr("Últimos movimientos")}</p>
                    {/* Los movimientos cuelgan de un tallo */}
                    <ul className="relative space-y-3 before:absolute before:bottom-3 before:left-[13px] before:top-3 before:w-0.5 before:rounded-full before:bg-[#2D6A4F]/15 dark:before:bg-white/10">
                      {visibles.map(dep => {
                        const m = leerMovimiento(dep, pocket, myId)
                        return (
                          <li key={dep.id} className="relative flex items-center gap-2.5 text-xs">
                            <span className={cn("z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-white text-white dark:border-card", m.retiro && "bg-orange-500")} style={m.retiro ? undefined : { background: colores[dep.userId] ?? "#40916C" }}>
                              {m.retiro ? <ArrowUpFromLine className="h-3 w-3" /> : <Droplets className="h-3 w-3" />}
                            </span>
                            <div className="min-w-0 flex-1 leading-snug">
                              <p><strong>{m.autor}</strong> {m.verbo}{m.previo && <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-[9px] font-bold">{tr("ya ahorrado")}</span>}</p>
                              <p className="text-[10px] text-muted-foreground [overflow-wrap:anywhere]">{new Date(dep.createdAt).toLocaleDateString(localeFecha(), { day: "numeric", month: "short" })}{m.nota && ` · ${m.nota}`}</p>
                            </div>
                            <span className={cn("shrink-0 font-black tabular-nums", m.retiro ? "text-orange-700 dark:text-orange-400" : "text-kiri-emerald dark:text-emerald-400")}>{m.retiro ? "−" : "+"}{formatAmount(m.monto)}</span>
                          </li>
                        )
                      })}
                    </ul>
                    {historial.length > 5 && <button type="button" onClick={() => setTodos(v => !v)} className="mt-2 w-full py-1 text-[11px] font-bold text-kiri-emerald dark:text-emerald-400">{todos ? tr("Ver menos") : tr("Ver {0} más", [historial.length - 5])}</button>}
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-border/60 pt-2">
                  <button type="button" onClick={onMeta} className="flex h-9 items-center gap-1.5 rounded-xl px-2 text-xs font-bold hover:bg-muted/60"><Target className="h-4 w-4" />{pocket.meta > 0 ? tr("Editar meta") : tr("Poner meta")}</button>
                  <button type="button" onClick={onEliminar} aria-label={tr("Eliminar {0}", [pocket.nombre])} className="flex h-9 items-center gap-1.5 rounded-xl px-2 text-xs font-bold text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" />{tr("Eliminar")}</button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <span className="sr-only">{tr("Con {0}", [nombresDe(otros)])}</span>
      </div>
    </article>
  )
}
