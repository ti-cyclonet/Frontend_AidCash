"use client"

import { useState, useMemo, useEffect, useCallback } from "react"
import Link from "next/link"
import { HandCoins, Plus, Loader2, Landmark, Receipt, Heart } from "lucide-react"
import { Button } from "@/components/ui/button"
import { MoneyInput } from "@/components/ui/money-input"
import { Label } from "@/components/ui/label"
import { ConsejoMascota } from "@/components/presupuesto/jardinPresupuesto"
import { InvitacionPareja, MacetaPersona, SeccionGrupo, VacioSocial } from "@/components/social/jardinSocial"
import { TarjetaObligacion } from "@/components/social/TarjetaObligacion"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { sharedObligationsApi } from "@/lib/api-client"
import { useToast } from "@/hooks/use-toast"
import { useAppContext } from "@/lib/app-context"
import { useSocket, SOCKET_EVENTS } from "@/lib/socket-context"
import { UserAvatar } from "@/components/social/UserAvatar"
import { SelectorTipoGrupo } from "@/components/social/SelectorTipoGrupo"
import { ajustarAlGrupo, cabeEnGrupo, type TipoGrupo } from "@/lib/grupos"
import type { Connection, ConnectionRole, ObligacionCompartida, SocialUser } from "@/lib/types"
import { tr } from "@/lib/i18n"

interface Props {
  myId: string
  acceptedConnections: Connection[]
  /** Obligación a enfocar al llegar con /social?tab=debts&id=... */
  focoId?: string | null
}

type Persona = Pick<SocialUser, "id" | "nombre" | "avatarUrl"> & { rol: ConnectionRole }

/**
 * Obligaciones compartidas entre amigos, en familia o en pareja (el tipo
 * decide a quién se puede escoger; ver lib/grupos.ts). Una deuda o un gasto fijo de quien le paga al banco
 * se reparte en porcentajes; cada periodo los demás le pasan su parte y aquí se
 * ve quién ya pagó, quién falta y lo que está por confirmar.
 */
export function SharedObligationsTab({ myId, acceptedConnections, focoId }: Props) {
  const { toast } = useToast()
  const { formatAmount, user } = useAppContext()
  const { socket } = useSocket()

  const [lista, setLista] = useState<ObligacionCompartida[]>([])
  const [loading, setLoading] = useState(true)
  const [editor, setEditor] = useState<{ obligacion?: ObligacionCompartida; conPareja?: boolean } | null>(null)
  const [pagando, setPagando] = useState<ObligacionCompartida | null>(null)
  const [quitando, setQuitando] = useState<ObligacionCompartida | null>(null)
  const [respondiendo, setRespondiendo] = useState<string | null>(null)

  // Todas las conexiones; el tipo de grupo filtra en el editor
  const personas = useMemo<Persona[]>(() => acceptedConnections
    .map(c => {
      const p = (c.requesterId === myId ? c.addressee : c.requester)!
      return { id: p.id, nombre: p.nombre, avatarUrl: p.avatarUrl, rol: c.role }
    }), [acceptedConnections, myId])

  const load = useCallback(async () => {
    const { data, error } = await sharedObligationsApi.list()
    if (error || !data) toast({ title: tr("No se pudieron cargar las obligaciones compartidas"), variant: "destructive" })
    else setLista(data.obligaciones)
    setLoading(false)
  }, [toast])

  useEffect(() => { load() }, [load])

  // Un aviso de otra persona (te pasó su parte, cambió el reparto…) recarga
  useEffect(() => {
    if (!socket) return
    const alAviso = (d?: { tipo?: string }) => { if (d?.tipo === "obligacion-compartida") load() }
    socket.on(SOCKET_EVENTS.AVISO, alAviso)
    return () => { socket.off(SOCKET_EVENTS.AVISO, alAviso) }
  }, [socket, load])

  // Llegar desde una notificación: lleva la tarjeta a la vista
  const [resaltado, setResaltado] = useState<string | null>(null)
  useEffect(() => {
    if (!focoId || loading) return
    const el = document.getElementById(`oblig-${focoId}`)
    if (!el) return
    el.scrollIntoView({ behavior: "smooth", block: "center" })
    setResaltado(focoId)
    const t = window.setTimeout(() => setResaltado(null), 2200)
    return () => window.clearTimeout(t)
  }, [focoId, loading])

  const responder = async (pagoId: string, aceptar: boolean) => {
    setRespondiendo(pagoId)
    const { error } = await sharedObligationsApi.responderPago(pagoId, aceptar)
    setRespondiendo(null)
    if (error) { toast({ title: error, variant: "destructive" }); return }
    toast({ title: aceptar ? tr("Confirmado. Ya está en tu saldo.") : tr("Le avisamos que no te llegó.") })
    load()
  }

  // Lo que me toca en total este periodo (en las que no soy el dueño)
  const meToca = lista.filter(o => !o.soyDueno).reduce((a, o) => a + o.miFalta, 0)
  const deTipo = (t: TipoGrupo) => lista.filter(o => (o.tipoGrupo ?? "FAMILIA") === t)
  const yo = { id: myId, nombre: user.nombre, avatarUrl: user.avatarUrl }
  const pareja = personas.find(p => p.rol === "PARTNER")
  const porConfirmar = lista.reduce((a, o) => a + o.porConfirmar.length, 0)

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-cyclon-lavender" />
        <p className="text-sm">{tr("Cargando obligaciones compartidas...")}</p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Lo que me toca a mí, primero */}
      {(meToca > 0 || porConfirmar > 0) && (
        <div className="space-y-2">
          {meToca > 0 && (
            <ConsejoMascota tono="ambar" titulo={tr("Te toca pasar {0}", [formatAmount(meToca)])}>
              {tr("Es tu parte de este periodo en {0}.", [lista.filter(o => !o.soyDueno && o.miFalta > 0).map(o => o.nombre).join(", ")])}
            </ConsejoMascota>
          )}
          {porConfirmar > 0 && <p className="rounded-2xl bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-amber-900 dark:text-amber-200">{porConfirmar === 1 ? tr("Hay 1 abono esperando que lo confirmes.") : tr("Hay {0} abonos esperando que los confirmes.", [porConfirmar])}</p>}
        </div>
      )}

      <Button onClick={() => setEditor({})} disabled={personas.length === 0} className="h-12 w-full gap-2 rounded-2xl bg-kiri-emerald text-sm font-bold text-white shadow-md hover:bg-kiri-emerald/90">
        <Plus className="h-4 w-4" />{tr("Compartir una obligación")}
      </Button>
      {personas.length === 0 && (
        <p className="text-xs text-muted-foreground text-center">{tr("Conecta con alguien en Social para compartir una obligación.")}</p>
      )}

      {pareja && deTipo("PAREJA").length === 0 && (
        <InvitacionPareja yo={yo} pareja={pareja} titulo={tr("Repartan los gastos de la casa")}
          texto={tr("Arriendo, mercado o servicios: cada uno ve su parte y cuándo toca.")} boton={tr("Compartir en pareja")}
          onClick={() => setEditor({ conPareja: true })} />
      )}

      {lista.length === 0 ? (
        <VacioSocial dibujo={<div className="flex items-end gap-5"><MacetaPersona estado="florecida" color="#40916C" className="h-28 w-auto" /><MacetaPersona estado="falta" color="#E9A23B" className="h-28 w-auto" /></div>}
          titulo={tr("Sin obligaciones compartidas")} texto={tr("Reparte el arriendo, los servicios o una deuda. La maceta de cada quien florece cuando pasa su parte.")} />
      ) : (["PAREJA", "FAMILIA", "AMIGOS"] as const).map(t => {
        const items = deTipo(t)
        if (!items.length) return null
        const otro = items[0].miembros.find(m => m.userId !== myId)
        return (
          <SeccionGrupo key={t} tipo={t} yo={yo} pareja={t === "PAREJA" ? (otro ? { id: otro.userId, nombre: otro.nombre, avatarUrl: otro.avatarUrl } : pareja) : null}
            resumen={items.length === 1 ? tr("1 obligación") : tr("{0} obligaciones", [items.length])}>
            {items.map(o => (
              <TarjetaObligacion key={o.id} o={o} myId={myId} resaltado={resaltado === o.id} respondiendo={respondiendo} onResponder={responder}
                onPagar={() => setPagando(o)} onReparto={() => setEditor({ obligacion: o })} onQuitar={() => setQuitando(o)} />
            ))}
          </SeccionGrupo>
        )
      })}

      <EditorObligacion
        abierto={!!editor}
        obligacion={editor?.obligacion}
        conPareja={editor?.conPareja}
        personas={personas}
        myId={myId}
        onClose={() => setEditor(null)}
        onGuardado={() => { setEditor(null); load() }}
      />

      <PagarParteDialog obligacion={pagando} onClose={() => setPagando(null)} onPagado={() => { setPagando(null); load() }} />

      <Dialog open={!!quitando} onOpenChange={v => { if (!v) setQuitando(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{quitando?.soyDueno ? tr("¿Dejar de compartir \"{0}\"?", [quitando?.nombre ?? ""]) : tr("¿Salirte de \"{0}\"?", [quitando?.nombre ?? ""])}</DialogTitle>
            <DialogDescription>
              {quitando?.soyDueno
                ? tr("Vuelve a quedar solo a tu cargo. A los demás les avisamos.")
                : tr("Tu parte vuelve a quedar a cargo de {0}. Le avisamos.", [quitando?.dueno.nombre.split(" ")[0] ?? ""])}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setQuitando(null)} className="rounded-xl">{tr("Cancelar")}</Button>
            <Button variant="destructive" className="rounded-xl font-bold" onClick={async () => {
              if (!quitando) return
              const { error } = await sharedObligationsApi.quitar(quitando.id)
              if (error) { toast({ title: error, variant: "destructive" }); return }
              setQuitando(null)
              load()
            }}>{quitando?.soyDueno ? tr("Dejar de compartir") : tr("Salirme")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─── Pasar mi parte ──────────────────────────────────────────────────────────

function PagarParteDialog({ obligacion, onClose, onPagado }: { obligacion: ObligacionCompartida | null; onClose: () => void; onPagado: () => void }) {
  const { toast } = useToast()
  const { formatAmount } = useAppContext()
  const [monto, setMonto] = useState("")
  const [enviando, setEnviando] = useState(false)
  useEffect(() => { if (obligacion) setMonto(String(obligacion.miFalta)) }, [obligacion])
  if (!obligacion) return null
  const dueno = obligacion.dueno.nombre.split(" ")[0]
  const n = Math.min(Number(monto) || 0, obligacion.miFalta)
  return (
    <Dialog open onOpenChange={v => { if (!v) onClose() }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{tr("Tu parte de \"{0}\"", [obligacion.nombre])}</DialogTitle>
          <DialogDescription>
            {obligacion.meConfirmaSolo
              ? tr("Sale de tu saldo en Kiri y entra al de {0} de una vez.", [dueno])
              : tr("{0} lo confirma cuando le llegue; ahí sale de tu saldo en Kiri.", [dueno])}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5 py-1">
          <Label className="text-xs font-bold">{tr("¿Cuánto le pasaste?")}</Label>
          <MoneyInput value={monto} onChange={setMonto} className="h-11 rounded-2xl font-bold" placeholder="0" />
          <p className="text-[10px] text-muted-foreground">{tr("Te faltan {0} este periodo.", [formatAmount(obligacion.miFalta)])}</p>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose} className="rounded-xl">{tr("Cancelar")}</Button>
          <Button disabled={n <= 0 || enviando} className="rounded-xl bg-cyclon-lavender text-white font-bold px-6" onClick={async () => {
            setEnviando(true)
            const { data, error } = await sharedObligationsApi.pagar(obligacion.id, n)
            setEnviando(false)
            if (error) { toast({ title: error, variant: "destructive" }); return }
            toast({ title: data?.confirmado ? tr("Listo, {0} ya lo tiene.", [dueno]) : tr("Le avisamos a {0} para que lo confirme.", [dueno]) })
            onPagado()
          }}>
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : tr("Registrar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── Compartir / cambiar el reparto ──────────────────────────────────────────

type Compartible = { id: string; nombre: string; cuota: number; frecuencia: string; tipo: "deuda" | "gasto_fijo" }

function EditorObligacion({ abierto, obligacion, conPareja, personas, myId, onClose, onGuardado }: {
  abierto: boolean
  obligacion?: ObligacionCompartida
  /** Abre con la pareja ya escogida y a partes iguales */
  conPareja?: boolean
  personas: Persona[]
  myId: string
  onClose: () => void
  onGuardado: () => void
}) {
  const { toast } = useToast()
  const { formatAmount } = useAppContext()
  const [items, setItems] = useState<Compartible[] | null>(null)
  const [itemSel, setItemSel] = useState<Compartible | null>(null)
  // userId → porcentaje (yo siempre incluido)
  const [reparto, setReparto] = useState<Record<string, number>>({})
  const [tipo, setTipo] = useState<TipoGrupo>("FAMILIA")
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!abierto) return
    if (obligacion) {
      setTipo(obligacion.tipoGrupo ?? "FAMILIA")
      setItemSel({ id: obligacion.itemId, nombre: obligacion.nombre, cuota: obligacion.cuota, frecuencia: obligacion.frecuencia, tipo: obligacion.tipo })
      setReparto(Object.fromEntries(obligacion.miembros.map(m => [m.userId, m.porcentaje])))
      return
    }
    setItemSel(null)
    const suPareja = conPareja ? personas.find(p => p.rol === "PARTNER") : undefined
    setReparto(suPareja ? { [myId]: 50, [suPareja.id]: 50 } : { [myId]: 100 })
    setTipo(suPareja ? "PAREJA" : personas.some(p => p.rol !== "FRIEND") ? "FAMILIA" : "AMIGOS")
    setItems(null)
    sharedObligationsApi.compartibles().then(({ data }) => {
      setItems(data ? [
        ...data.gastosFijos.map(g => ({ ...g, tipo: "gasto_fijo" as const })),
        ...data.deudas.map(d => ({ ...d, tipo: "deuda" as const })),
      ] : [])
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, obligacion, myId])

  const ids = Object.keys(reparto)
  const suma = ids.reduce((a, id) => a + (reparto[id] || 0), 0)
  // Con la pareja son solo los dos: si está la pareja y nadie más, es "Pareja"
  const otros = ids.filter(id => id !== myId)
  const sumaOk = Math.abs(suma - 100) < 0.05
  const valido = !!itemSel && otros.length > 0 && sumaOk

  const partesIguales = (lista: string[]) => {
    const n = lista.length
    const base = Math.floor((100 / n) * 100) / 100
    const r: Record<string, number> = {}
    lista.forEach((id, i) => { r[id] = i === 0 ? Math.round((100 - base * (n - 1)) * 100) / 100 : base })
    return r
  }
  const alternarPersona = (id: string) => {
    // En pareja son solo los dos
    const lista = ids.includes(id) ? ids.filter(x => x !== id) : tipo === "PAREJA" ? [myId, id] : [...ids, id]
    // Mantiene "yo" de primero para que el redondeo me quede a mí
    setReparto(partesIguales([myId, ...lista.filter(x => x !== myId)]))
  }
  const nombreDe = (id: string) => id === myId ? tr("Tú") : (personas.find(p => p.id === id)?.nombre.split(" ")[0] ?? obligacion?.miembros.find(m => m.userId === id)?.nombre.split(" ")[0] ?? "")

  const guardar = async () => {
    if (!valido || !itemSel) return
    setGuardando(true)
    const miembros = ids.map(userId => ({ userId, porcentaje: Math.round((reparto[userId] || 0) * 100) / 100 }))
    const { error } = obligacion
      ? await sharedObligationsApi.editar(obligacion.id, miembros, tipo)
      : await sharedObligationsApi.crear({ ...(itemSel.tipo === "deuda" ? { debtId: itemSel.id } : { fixedExpenseId: itemSel.id }), miembros, tipoGrupo: tipo })
    setGuardando(false)
    if (error) { toast({ title: error, variant: "destructive" }); return }
    toast({ title: obligacion ? tr("Reparto actualizado") : tr("Obligación compartida"), description: tr("Les avisamos a todos.") })
    onGuardado()
  }

  return (
    <Dialog open={abierto} onOpenChange={v => { if (!v) onClose() }}>
      <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HandCoins className="h-5 w-5 text-cyclon-lavender" />{obligacion ? tr("Cambiar reparto") : tr("Compartir una obligación")}
          </DialogTitle>
          <DialogDescription>{tr("Tú le sigues pagando al banco o al arrendador; los demás te pasan su parte cada periodo.")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {/* 1. Qué se comparte */}
          {!obligacion && (
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("¿Qué van a compartir?")}</Label>
              {items === null ? (
                <div className="h-20 rounded-2xl bg-muted/30 animate-pulse" />
              ) : items.length === 0 ? (
                <p className="text-[11px] text-muted-foreground rounded-2xl bg-muted/30 p-3">
                  {tr("No tienes deudas ni gastos fijos sin compartir.")}{" "}
                  <Link href="/obligaciones" className="font-bold text-cyclon-lavender hover:underline">{tr("Crea uno en Obligaciones")}</Link>
                </p>
              ) : (
                <div className="max-h-44 overflow-y-auto space-y-1.5 pr-0.5">
                  {items.map(it => (
                    <button key={it.id} type="button" onClick={() => setItemSel(it)}
                      className={cn("w-full flex items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left transition-colors",
                        itemSel?.id === it.id ? "border-cyclon-lavender bg-cyclon-lavender/5" : "border-muted hover:border-cyclon-lavender/40")}>
                      {it.tipo === "deuda" ? <Landmark className="h-4 w-4 text-muted-foreground shrink-0" /> : <Receipt className="h-4 w-4 text-muted-foreground shrink-0" />}
                      <span className="flex-1 min-w-0 text-xs font-bold truncate">{it.nombre}</span>
                      <span className="text-[10px] text-muted-foreground whitespace-nowrap">{formatAmount(it.cuota)}{it.frecuencia === "quincenal" ? tr(" /quincena") : tr(" /mes")}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 2. Entre amigos, familiar o en pareja */}
          <div className="space-y-2">
            <Label className="text-xs font-bold">{tr("¿Qué tipo de obligación es?")}</Label>
            <SelectorTipoGrupo
              value={tipo}
              deshabilitados={personas.some(p => p.rol === "PARTNER") ? [] : ["PAREJA"]}
              onChange={t => {
                setTipo(t)
                const quedan = ajustarAlGrupo(t, otros, personas)
                setReparto(partesIguales([myId, ...quedan]))
              }}
            />
          </div>

          {/* 3. Con quién */}
          <div className="space-y-1.5">
            <Label className="text-xs font-bold">{tr("¿Con quién?")}</Label>
            <div className="flex flex-wrap gap-1.5">
              {personas.filter(p => cabeEnGrupo(tipo, p.rol)).map(p => {
                const on = ids.includes(p.id)
                return (
                  <button key={p.id} type="button" onClick={() => alternarPersona(p.id)}
                    className={cn("inline-flex items-center gap-1.5 rounded-full border-2 pl-1 pr-2.5 py-1 text-[11px] font-bold transition-all duration-200 animate-in fade-in zoom-in-95",
                      on ? "border-cyclon-lavender bg-cyclon-lavender/10 text-cyclon-lavender scale-105" : "border-muted text-muted-foreground")}>
                    <UserAvatar nombre={p.nombre} avatarUrl={p.avatarUrl} className="h-5 w-5" fallbackClassName="text-[7px]" />
                    {p.nombre.split(" ")[0]}
                    {p.rol === "PARTNER" ? <Heart className="h-3 w-3" /> : null}
                  </button>
                )
              })}
            </div>
          </div>

          {/* 4. Cuánto pone cada uno */}
          {otros.length > 0 && (
            <div className="space-y-2 rounded-2xl bg-muted/30 p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold">{tr("¿Cuánto pone cada uno?")}</Label>
                <button type="button" onClick={() => setReparto(partesIguales([myId, ...otros]))} className="text-[10px] font-bold text-cyclon-lavender">{tr("Partes iguales")}</button>
              </div>
              {ids.map(id => (
                <div key={id} className="flex items-center gap-2">
                  <span className="flex-1 text-xs font-bold truncate">{nombreDe(id)}</span>
                  <div className="relative w-20">
                    <input type="number" inputMode="decimal" min={0} max={100} step="0.5"
                      value={reparto[id] ?? 0}
                      onChange={e => setReparto(r => ({ ...r, [id]: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))}
                      className="h-8 w-full rounded-lg border border-input bg-background pl-2 pr-6 text-right text-xs font-bold" />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground">%</span>
                  </div>
                  {itemSel && <span className="w-24 text-right text-[10px] text-muted-foreground tabular-nums">{formatAmount(Math.round((itemSel.cuota * (reparto[id] || 0)) / 100))}</span>}
                </div>
              ))}
              <p className={cn("text-[10px] text-center font-bold", sumaOk ? "text-muted-foreground" : "text-destructive")}>
                {sumaOk ? tr("Suman 100%") : tr("Suman {0}%: tienen que sumar 100%", [Math.round(suma * 100) / 100])}
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose} className="rounded-xl">{tr("Cancelar")}</Button>
          <Button disabled={!valido || guardando} onClick={guardar} className="rounded-xl bg-cyclon-lavender text-white font-bold px-6">
            {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : obligacion ? tr("Guardar") : tr("Compartir")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
