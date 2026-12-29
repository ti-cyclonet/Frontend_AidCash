"use client"

/**
 * El correo COMPLETO desde el que escribe cada banco. Con solo la parte final
 * (bancolombia.com.co) las reglas de Outlook no agarran nada, así que aquí se
 * pega entero, se revisa y queda listo para copiar en la regla o el filtro.
 */
import { useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { AtSign, Check, Mail, Plus, TriangleAlert, X } from "lucide-react"
import { tr } from "@/lib/i18n"
import { vibrar } from "@/lib/nativo"
import { cn } from "@/lib/utils"
import type { BancoGuia } from "./GuiaReenvio"

const CLAVE = "kiri:correos-banco"
export const leerCorreosBanco = (): string[] => {
  try { const l = JSON.parse(localStorage.getItem(CLAVE) ?? "[]"); return Array.isArray(l) ? l.filter(x => typeof x === "string") : [] } catch { return [] }
}
export const guardarCorreosBanco = (l: string[]) => { try { localStorage.setItem(CLAVE, JSON.stringify(l)) } catch { /* sin espacio */ } }

export const bancoDeCorreo = (correo: string, bancos: BancoGuia[]) => {
  const d = correo.split("@")[1] ?? ""
  return bancos.find(b => b.dominios.some(x => d === x || d.endsWith("." + x))) ?? null
}

export function CorreoDelBanco({ correos, onCambio, bancos }: { correos: string[]; onCambio: (l: string[]) => void; bancos: BancoGuia[] }) {
  const [texto, setTexto] = useState("")
  const [error, setError] = useState<string | null>(null)

  const agregar = () => {
    // Acepta "Alertas <alertas@banco.com>": se queda con la dirección
    const correo = (texto.match(/[^\s<>]+@[^\s<>]+/)?.[0] ?? texto).trim().toLowerCase()
    if (!correo) return
    if (!correo.includes("@") || correo.startsWith("@")) { setError(tr("Ahí falta la primera parte. Tiene que ir completo, con lo que va antes de la @.")); vibrar("fuerte"); return }
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(correo)) { setError(tr("Ese correo no está bien escrito.")); vibrar("fuerte"); return }
    if (!correos.includes(correo)) onCambio([...correos, correo])
    setTexto(""); setError(null); vibrar("toque")
  }

  return (
    <div className="space-y-3">
      <CorreoDemo />
      <div className="space-y-1.5">
        <form onSubmit={e => { e.preventDefault(); agregar() }} className="flex gap-2">
          <input value={texto} onChange={e => { setTexto(e.target.value); setError(null) }} inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            aria-label={tr("Correo completo de tu banco")} aria-invalid={!!error} placeholder={tr("Pega el correo completo")}
            className={cn("h-11 min-w-0 flex-1 rounded-xl border bg-background px-3 text-base outline-none placeholder:text-muted-foreground focus:border-kiri-emerald", error ? "border-rose-500" : "border-border")} />
          <button type="submit" disabled={!texto.trim()} aria-label={tr("Agregar")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-kiri-emerald text-white disabled:opacity-40"><Plus className="h-5 w-5" /></button>
        </form>
        {error && <p role="alert" className="text-[12px] font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
      </div>
      {correos.length > 0 && (
        <ul className="space-y-1.5">
          {correos.map(c => {
            const banco = bancoDeCorreo(c, bancos)
            return (
              <motion.li key={c} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2.5 rounded-xl bg-muted/40 px-3 py-2">
                <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white", banco ? "bg-kiri-emerald" : "bg-amber-500")}>{banco ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <TriangleAlert className="h-3.5 w-3.5" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block break-all text-[12.5px] font-bold">{c}</span>
                  <span className="block text-[11px] text-muted-foreground">{banco?.nombre ?? tr("Kiri aún no conoce este banco. Escríbenos y lo agregamos.")}</span>
                </span>
                <button type="button" onClick={() => onCambio(correos.filter(x => x !== c))} aria-label={tr("Quitar {0}", [c])} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
              </motion.li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Una alerta abierta: el dedo va al remitente y se ve cuál es el completo */
function CorreoDemo() {
  const reducir = useReducedMotion()
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-background">
      <div className="flex items-center gap-2.5 p-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-400 text-white"><Mail className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12.5px] font-bold">{tr("Alertas de tu banco")}</span>
          <motion.span className="mt-0.5 inline-flex max-w-full items-center rounded-md px-1 text-[11.5px]" animate={reducir ? undefined : { backgroundColor: ["rgba(16,185,129,0)", "rgba(16,185,129,0.22)", "rgba(16,185,129,0)"] }} transition={{ duration: 2.2, repeat: Infinity }}>
            <span className="truncate">alertas@tubanco.com.co</span>
          </motion.span>
        </span>
      </div>
      <div className="grid grid-cols-2 border-t border-border text-[11.5px] font-bold">
        <span className="flex min-w-0 items-center gap-1.5 bg-kiri-emerald/10 px-3 py-2 text-kiri-emerald"><Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} /><span className="truncate">alertas@tubanco…</span></span>
        <span className="flex min-w-0 items-center gap-1.5 bg-rose-500/10 px-3 py-2 text-rose-600 dark:text-rose-400"><X className="h-3.5 w-3.5 shrink-0" strokeWidth={3} /><span className="truncate line-through">tubanco.com.co</span></span>
      </div>
    </div>
  )
}

/** Reenviar sí, Redirigir no */
export function ReenviarNoRedirigir() {
  return (
    <div className="grid grid-cols-2 gap-2 text-[12.5px] font-black">
      <span className="flex items-center gap-2 rounded-2xl border-2 border-kiri-emerald bg-kiri-emerald/10 px-3 py-2.5 text-kiri-emerald">
        <Check className="h-4 w-4 shrink-0" strokeWidth={3} /><span className="min-w-0">{tr("Reenviar a")}<span className="block text-[10.5px] font-semibold">{tr("Sí llega")}</span></span>
      </span>
      <span className="flex items-center gap-2 rounded-2xl border-2 border-rose-500/40 bg-rose-500/5 px-3 py-2.5 text-rose-600 dark:text-rose-400">
        <X className="h-4 w-4 shrink-0" strokeWidth={3} /><span className="min-w-0">{tr("Redirigir a")}<span className="block text-[10.5px] font-semibold">{tr("Casi nunca llega")}</span></span>
      </span>
    </div>
  )
}

/** "¿Este correo es tuyo?": llegó una alerta desde un correo que no es el de su cuenta */
export function PreguntaCorreo({ correo, movimientos, onResponder }: { correo: string; movimientos: number; onResponder: (esMio: boolean) => Promise<void> }) {
  const [ocupado, setOcupado] = useState(false)
  const responder = async (v: boolean) => { setOcupado(true); vibrar("toque"); await onResponder(v); setOcupado(false) }
  return (
    <motion.div initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="space-y-3 rounded-3xl border-2 border-amber-400/50 bg-amber-400/10 p-4">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400 text-amber-950"><AtSign className="h-5 w-5" /></span>
        <div className="min-w-0">
          <p className="text-[15px] font-black leading-tight">{tr("¿Este correo es tuyo?")}</p>
          <p className="break-all text-[12.5px] font-semibold">{correo}</p>
          <p className="text-[12px] text-muted-foreground">{movimientos === 1 ? tr("Llegó 1 movimiento desde ahí y te está esperando.") : tr("Llegaron {0} movimientos desde ahí y te están esperando.", [movimientos])}</p>
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={ocupado} onClick={() => responder(false)} className="h-11 rounded-2xl border-2 border-border bg-background px-4 text-[13px] font-bold text-muted-foreground disabled:opacity-50">{tr("No es mío")}</button>
        <button type="button" disabled={ocupado} onClick={() => responder(true)} className="h-11 flex-1 rounded-2xl bg-kiri-emerald text-[14px] font-black text-white disabled:opacity-60">{tr("Sí, es mío")}</button>
      </div>
    </motion.div>
  )
}

export interface UltimoCorreo { resultado: "remitente_no_valido" | "firma_no_valida" | "no_es_movimiento"; de: string; firmado: boolean; cuando: string }

/** Lo último que llegó y no se pudo usar, con qué hacer */
export function LoUltimoQueLlego({ u, onEsMio, onCerrar }: { u: UltimoCorreo; onEsMio: () => Promise<void>; onCerrar: () => void }) {
  const [ocupado, setOcupado] = useState(false)
  const llego = u.resultado === "no_es_movimiento"
  const preguntar = u.resultado === "remitente_no_valido" && u.firmado
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={cn("flex items-start gap-3 rounded-3xl p-4", llego ? "bg-kiri-emerald/10" : "bg-amber-400/10")}>
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-white", llego ? "bg-kiri-emerald" : "bg-amber-500")}>{llego ? <Check className="h-4 w-4" strokeWidth={3} /> : <TriangleAlert className="h-4 w-4" />}</span>
      <div className="min-w-0 flex-1 text-[12.5px] leading-snug">
        <p className="text-sm font-black">{llego ? tr("Tu correo sí llegó a Kiri") : tr("Llegó un correo, pero no lo pudimos usar")}</p>
        <p className="break-all font-semibold text-muted-foreground">{u.de}</p>
        <p className="mt-1">{llego ? tr("No era una compra ni un pago, pero el camino funciona. Falta que llegue la alerta de tu banco.")
          : u.resultado === "firma_no_valida" ? tr("Pasa cuando la regla usa «Redirigir a». Cámbiala por «Reenviar a» y vuelve a probar.")
          : preguntar ? tr("No es el correo con el que entras a Kiri. Si es tuyo, dinos y desde ahora lo aceptamos.")
          : tr("No reconocemos ese correo. Reenvía la alerta desde el correo donde te llega.")}</p>
        {preguntar && <button type="button" disabled={ocupado} onClick={async () => { setOcupado(true); await onEsMio(); setOcupado(false) }} className="mt-2 h-9 rounded-full bg-kiri-emerald px-4 text-[12.5px] font-bold text-white disabled:opacity-60">{tr("Sí, es mío")}</button>}
      </div>
      <button type="button" onClick={onCerrar} aria-label={tr("Cerrar")} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/5"><X className="h-4 w-4" /></button>
    </motion.div>
  )
}
