"use client"

import Link from "next/link"
import { CalendarClock, Check, Heart, Landmark, Loader2, LogOut, Receipt, Settings2, X } from "lucide-react"
import { motion } from "framer-motion"
import { Button } from "@/components/ui/button"
import { Enredadera } from "@/components/presupuesto/jardinPresupuesto"
import { MacetaPersona, PaisajeGrupo, TEMA_GRUPO, coloresDe, tarjetaSocial, type EstadoMaceta } from "@/components/social/jardinSocial"
import { UserAvatar } from "@/components/social/UserAvatar"
import { useAppContext } from "@/lib/app-context"
import { cn } from "@/lib/utils"
import { localeFecha, tr } from "@/lib/i18n"
import type { ObligacionCompartida } from "@/lib/types"

function fmtFecha(iso: string) {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(localeFecha(), { day: "numeric", month: "short" })
}

type Miembro = ObligacionCompartida["miembros"][number]
const estadoDe = (m: Miembro): EstadoMaceta => m.falta > 0 ? "falta" : m.porConfirmar > 0 ? "espera" : "florecida"

/** Una obligación compartida: cada persona es una maceta que florece al pasar su parte. */
export function TarjetaObligacion({ o, myId, resaltado, respondiendo, onResponder, onPagar, onReparto, onQuitar }: {
  o: ObligacionCompartida
  myId: string
  resaltado: boolean
  respondiendo: string | null
  onResponder: (pagoId: string, aceptar: boolean) => void
  onPagar: () => void
  onReparto: () => void
  onQuitar: () => void
}) {
  const { formatAmount } = useAppContext()
  const tipo = o.tipoGrupo ?? "FAMILIA"
  const tema = TEMA_GRUPO[tipo]
  const recogido = o.miembros.reduce((a, m) => a + m.pagado, 0)
  const pct = o.cuota > 0 ? Math.min(100, Math.round((recogido / o.cuota) * 100)) : 100
  const colores = coloresDe(o.miembros.map(m => m.userId), myId, tipo)
  const personas = [...o.miembros].sort((a, b) => Number(b.userId === myId) - Number(a.userId === myId))
  const todos = personas.every(m => estadoDe(m) === "florecida")
  const Icono = o.tipo === "deuda" ? Landmark : Receipt

  return (
    <article id={`oblig-${o.id}`} className={cn(tarjetaSocial(tipo), "scroll-mt-24 transition-shadow", resaltado && "ring-2 ring-cyclon-lavender")}>
      {/* Qué es, quién le paga al banco, cuánto y cuándo */}
      <div className="flex items-start gap-3 p-4 pb-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm" style={{ background: tema.hex }}><Icono className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-black leading-tight [overflow-wrap:anywhere]">{o.nombre}</h3>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {o.soyDueno ? tr("Tú le pagas al banco") : tr("{0} le paga al banco", [o.dueno.nombre.split(" ")[0]])}
            {o.tipo === "deuda" && o.saldo != null ? tr(" · faltan {0}", [formatAmount(o.saldo)]) : ""}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-base font-black leading-tight tabular-nums">{formatAmount(o.cuota)}</p>
          <p className="whitespace-nowrap text-[11px] text-muted-foreground">{o.fechaVence ? tr("el {0}", [fmtFecha(o.fechaVence)]) : o.frecuencia === "quincenal" ? tr("esta quincena") : tr("este mes")}</p>
        </div>
      </div>

      {/* Las macetas: de un vistazo, quién ya pasó su parte */}
      <div className="relative">
        <PaisajeGrupo tipo={tipo} />
        <div className={cn("relative flex items-end px-3 pt-3", personas.length > 4 ? "gap-3 overflow-x-auto" : "justify-evenly")}>
          {personas.map((m, i) => (
            <div key={m.userId} className="contents">
              {tipo === "PAREJA" && i === 1 && (
                <motion.span aria-hidden="true" className="mb-6 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/80 shadow-sm dark:bg-black/30" animate={todos ? { scale: [1, 1.14, 1] } : { scale: 1 }} transition={{ duration: 1.6, repeat: todos ? Infinity : 0 }}>
                  <Heart className={cn("h-4 w-4 text-pink-600", todos && "fill-pink-600")} />
                </motion.span>
              )}
              <MacetaPersona estado={estadoDe(m)} color={colores[m.userId]} className={cn("w-auto shrink-0", personas.length > 3 ? "h-[82px]" : "h-24")} />
            </div>
          ))}
        </div>
      </div>
      <ul className={cn("flex px-3 pt-2.5", personas.length > 4 ? "gap-3 overflow-x-auto" : "justify-evenly gap-1")}>
        {personas.map(m => {
          const estado = estadoDe(m)
          return (
            <li key={m.userId} className="flex min-w-[64px] flex-1 flex-col items-center text-center">
              <span className="-mt-6 rounded-full border-2 bg-card shadow-sm" style={{ borderColor: colores[m.userId] }}><UserAvatar nombre={m.nombre} avatarUrl={m.avatarUrl} className="h-7 w-7" fallbackClassName="bg-white text-[9px] dark:bg-card" /></span>
              <strong className="mt-1 max-w-full truncate text-xs">{m.userId === myId ? tr("Tú") : m.nombre.split(" ")[0]}</strong>
              <span className="text-xs font-bold tabular-nums">{formatAmount(m.parte)}</span>
              <span className="text-[10px] text-muted-foreground">{Math.round(m.porcentaje * 10) / 10}%{m.esDueno && ` · ${tr("paga al banco")}`}</span>
              <span className={cn("mt-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
                estado === "florecida" ? "bg-kiri-emerald/10 text-kiri-emerald dark:text-emerald-300" : estado === "espera" ? "bg-amber-500/15 text-amber-800 dark:text-amber-300" : "bg-orange-500/10 text-orange-800 dark:text-orange-300")}>
                {estado === "florecida" ? tr("Al día") : estado === "espera" ? tr("Por confirmar") : m.falta < m.parte ? tr("Falta {0}", [formatAmount(m.falta)]) : tr("Pendiente")}
              </span>
            </li>
          )
        })}
      </ul>

      <div className="space-y-3 p-4 pt-3.5">
        <div className="space-y-1.5">
          <Enredadera pct={pct} color={tema.hex} />
          <p className="text-[11px] text-muted-foreground">{todos ? (tipo === "PAREJA" ? tr("Los dos al día este periodo") : tr("Todos al día este periodo")) : tr("Van {0} de {1} este periodo", [formatAmount(recogido), formatAmount(o.cuota)])}</p>
        </div>

        {/* Dueño: abonos por confirmar */}
        {o.porConfirmar.map(p => (
          <div key={p.id} className="rounded-2xl border border-amber-500/35 bg-[#FFF8E8] p-3 dark:bg-amber-500/10">
            <p className="text-xs">{tr("{0} dice que te pasó {1}", [p.nombre.split(" ")[0], formatAmount(p.monto)])}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button size="sm" disabled={respondiendo === p.id} onClick={() => onResponder(p.id, true)} className="h-9 gap-1 rounded-xl bg-kiri-emerald text-xs font-bold text-white">
                {respondiendo === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}{tr("Sí, me llegó")}
              </Button>
              <Button size="sm" variant="ghost" disabled={respondiendo === p.id} onClick={() => onResponder(p.id, false)} className="h-9 rounded-xl text-xs font-bold text-destructive hover:bg-destructive/10 hover:text-destructive">{tr("No me llegó")}</Button>
            </div>
          </div>
        ))}

        {!o.soyDueno && o.miFalta > 0 && (
          <Button onClick={onPagar} className={cn("h-11 w-full rounded-2xl text-sm font-bold shadow-md", tema.boton)}>{tr("Ya le pasé mi parte")}</Button>
        )}
        {!o.soyDueno && o.miFalta <= 0 && o.miPorConfirmar > 0 && (
          <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-[11px]">{tr("Esperando que {0} confirme tu parte.", [o.dueno.nombre.split(" ")[0]])}</p>
        )}
        {o.soyDueno && !o.itemPagado && (
          <Link href="/obligaciones" className={cn("flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold shadow-md", tema.boton)}><CalendarClock className="h-4 w-4" />{tr("Pagar al banco")}</Link>
        )}

        <div className="-mx-2 flex items-center justify-between">
          {o.soyDueno
            ? <button type="button" onClick={onReparto} className="flex h-9 items-center gap-1 whitespace-nowrap rounded-xl px-2 text-[11px] font-bold hover:bg-muted/60"><Settings2 className="h-4 w-4" />{tr("Cambiar reparto")}</button>
            : <span />}
          <button type="button" onClick={onQuitar} className="flex h-9 items-center gap-1 whitespace-nowrap rounded-xl px-2 text-[11px] font-bold text-muted-foreground hover:bg-muted/60 hover:text-foreground">
            {o.soyDueno ? <X className="h-4 w-4" /> : <LogOut className="h-4 w-4" />}{o.soyDueno ? tr("Dejar de compartir") : tr("Salirme")}
          </button>
        </div>
      </div>
    </article>
  )
}
