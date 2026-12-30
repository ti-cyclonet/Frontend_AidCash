"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { PiggyBank, Plus, Loader2, Heart, Home, Droplets, ArrowUpFromLine } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { MoneyInput } from "@/components/ui/money-input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { MontoGrande } from "@/components/formularios/Campos"
import { cn } from "@/lib/utils"
import { sharedPocketsApi } from "@/lib/api-client"
import { useSocket, SOCKET_EVENTS } from "@/lib/socket-context"
import { useToast } from "@/hooks/use-toast"
import { useAppContext } from "@/lib/app-context"
import type { SharedPocket, Connection } from "@/lib/types"
import { tr } from "@/lib/i18n"
import { AjustarMontoDialog } from "@/components/social/ajustar-monto-dialog"
import { SelectorTipoGrupo } from "@/components/social/SelectorTipoGrupo"
import { ajustarAlGrupo, cabeEnGrupo, type TipoGrupo } from "@/lib/grupos"
import { useEnfocar } from "@/components/social/PorPersona"
import { TarjetaAhorro } from "@/components/social/TarjetaAhorro"
import { ArbolCompartido, InvitacionPareja, SeccionGrupo, VacioSocial } from "@/components/social/jardinSocial"

interface SharedPocketsTabProps {
  myId: string
  acceptedConnections: Connection[]
  /** Ahorro a enfocar al llegar con /social?tab=pockets&id=... */
  focoId?: string | null
}

const ORDEN: TipoGrupo[] = ["PAREJA", "FAMILIA", "AMIGOS"]

export function SharedPocketsTab({ myId, acceptedConnections, focoId }: SharedPocketsTabProps) {
  // Las conexiones con su rol, para escoger con quién según el tipo de ahorro
  const personasAhorro = useMemo(() => acceptedConnections.map(c => {
    const p = c.requesterId === myId ? c.addressee! : c.requester!
    return { id: p.id, nombre: p.nombre, rol: c.role, avatarUrl: p.avatarUrl }
  }), [acceptedConnections, myId])
  const { toast } = useToast()
  const { formatAmount, user } = useAppContext()
  const { socket } = useSocket()
  const yo = { id: myId, nombre: user.nombre, avatarUrl: user.avatarUrl }
  const pareja = personasAhorro.find(p => p.rol === "PARTNER")

  const [pockets, setPockets] = useState<SharedPocket[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [regando, setRegando] = useState<string | null>(null)
  const [aprobandoId, setAprobandoId] = useState<string | null>(null)
  const responderRetiro = async (pocketId: string, depositId: string, aprobar: boolean) => {
    setAprobandoId(depositId)
    const { error } = aprobar ? await sharedPocketsApi.approveDeposit(pocketId, depositId) : await sharedPocketsApi.rejectDeposit(pocketId, depositId)
    setAprobandoId(null)
    if (error) { toast({ title: error, variant: "destructive" }); load(); return }
    toast({ title: aprobar ? tr("Retiro aprobado — la plata volvió a su billetera") : tr("Retiro rechazado") })
    load()
  }

  // ── Modales ────────────────────────────────────────────────────────────────
  const [createOpen, setCreateOpen] = useState(false)
  const [depositOpen, setDepositOpen] = useState(false)
  // Subir o bajar la meta del ahorro
  const [metaPocket, setMetaPocket] = useState<SharedPocket | null>(null)
  const [quitando, setQuitando] = useState<SharedPocket | null>(null)

  // ── Formularios ────────────────────────────────────────────────────────────
  const [createForm, setCreateForm] = useState({ tipoGrupo: "AMIGOS" as TipoGrupo, partnerIds: [] as string[], nombre: "", meta: "", yaTienen: false, montoInicial: "" })
  const [creating, setCreating]     = useState(false)

  const [depositForm, setDepositForm] = useState({ pocketId: "", monto: "", nota: "", yaAhorrado: false })
  const esRetiro = depositForm.nota.startsWith("[RETIRO]")
  const [depositing, setDepositing]   = useState(false)
  const pocketForm = pockets.find(p => p.id === depositForm.pocketId)

  // ── Cargar ─────────────────────────────────────────────────────────────────
  // Varios avisos seguidos piden la lista varias veces: solo vale la última
  const pedido = useRef(0)
  const load = useCallback(async () => {
    const n = ++pedido.current
    const { data, error } = await sharedPocketsApi.list()
    if (n !== pedido.current) return
    if (error || !data) toast({ title: tr("Error al cargar bolsillos"), variant: "destructive" })
    else setPockets(data.pockets as unknown as SharedPocket[])
    setLoading(false)
  }, [toast])

  useEffect(() => { load() }, [load])

  // La foto sale de las conexiones (los miembros del bolsillo no la traen)
  const fotos = useMemo(() => new Map<string, string | null | undefined>([[myId, user.avatarUrl], ...personasAhorro.map(p => [p.id, p.avatarUrl] as const)]), [personasAhorro, myId, user.avatarUrl])
  const resaltado = useEnfocar(focoId, !loading, () => pockets.some(x => x.id === focoId) ? "si" : null, () => {}, id => setExpandedId(id))

  // ── Socket: recarga al recibir depósito ────────────────────────────────────
  useEffect(() => {
    if (!socket) return
    const refresh = () => load()
    socket.on(SOCKET_EVENTS.SHARED_DEPOSIT, refresh)
    return () => { socket.off(SOCKET_EVENTS.SHARED_DEPOSIT, refresh) }
  }, [socket, load])

  // ── Crear bolsillo ─────────────────────────────────────────────────────────
  const handleCreate = async () => {
    if (createForm.partnerIds.length === 0 || !createForm.nombre.trim()) return
    setCreating(true)
    const { error } = await sharedPocketsApi.create(
      createForm.partnerIds,
      createForm.nombre.trim(),
      createForm.meta ? Number(createForm.meta) : undefined,
      createForm.yaTienen && Number(createForm.montoInicial) > 0 ? Number(createForm.montoInicial) : undefined,
      createForm.tipoGrupo,
    )
    setCreating(false)
    if (error) {
      toast({ title: error, variant: "destructive" })
    } else {
      toast({ title: tr("Ahorro compartido creado ✓") })
      setCreateOpen(false)
      setCreateForm({ tipoGrupo: "AMIGOS", partnerIds: [], nombre: "", meta: "", yaTienen: false, montoInicial: "" })
      load()
    }
  }

  // ── Depositar ──────────────────────────────────────────────────────────────
  const handleDeposit = async () => {
    if (!depositForm.pocketId || !depositForm.monto || Number(depositForm.monto) <= 0) return
    setDepositing(true)
    const { error, data } = await sharedPocketsApi.deposit(
      depositForm.pocketId,
      Number(depositForm.monto),
      depositForm.nota.replace(/^\[RETIRO\]\s*/, "") || undefined,
      // "Retirar" abre este mismo formulario con la marca [RETIRO] — antes se
      // mandaba siempre como aporte, así que retirar en realidad depositaba.
      esRetiro ? "retiro" : "aporte",
      !esRetiro && depositForm.yaAhorrado,
    )
    setDepositing(false)
    if (error) {
      toast({ title: error, variant: "destructive" })
    } else {
      const needsApproval = (data as any)?.requiresApproval
      toast({
        title: esRetiro ? tr("Retiro de {0} solicitado", [formatAmount(Number(depositForm.monto))]) : tr("Aporte de {0} registrado", [formatAmount(Number(depositForm.monto))]),
        description: needsApproval ? tr("Esperando aprobación del otro miembro") : depositForm.yaAhorrado ? tr("Sumado al bolsillo sin tocar tu billetera") : tr("Aplicado exitosamente"),
      })
      if (!esRetiro) { setRegando(depositForm.pocketId); window.setTimeout(() => setRegando(null), 2400) }
      setDepositOpen(false)
      setDepositForm({ pocketId: "", monto: "", nota: "", yaAhorrado: false })
      load()
    }
  }

  const abrirMovimiento = (pocketId: string, retiro: boolean) => {
    setDepositForm({ pocketId, monto: "", nota: retiro ? "[RETIRO]" : "", yaAhorrado: false })
    setDepositOpen(true)
  }
  const eliminar = async () => {
    if (!quitando) return
    const { data, error } = await sharedPocketsApi.remove(quitando.id)
    setQuitando(null)
    if (error) toast({ title: error, variant: "destructive" })
    else toast({ title: data?.message ?? tr("Solicitud enviada") })
    load()
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-cyclon-lavender" />
        <p className="text-sm">{tr("Cargando bolsillos...")}</p>
      </div>
    )
  }

  const deTipo = (t: TipoGrupo) => pockets.filter(p => (p.tipoGrupo ?? "AMIGOS") === t)
  const parejaDe = (p: SharedPocket) => { const m = p.members?.find(x => x.id !== myId); return m ? { id: m.id, nombre: m.nombre, avatarUrl: fotos.get(m.id) } : null }

  return (
    <div className="space-y-5">
      <Button onClick={() => setCreateOpen(true)} disabled={acceptedConnections.length === 0}
        className="h-12 w-full gap-2 rounded-2xl bg-kiri-emerald text-sm font-bold text-white shadow-md hover:bg-kiri-emerald/90">
        <Plus className="h-4 w-4" />{tr("Nuevo ahorro compartido")}
      </Button>
      {acceptedConnections.length === 0 && (
        <p className="text-xs text-muted-foreground text-center">{tr("Necesitas al menos una conexión activa para crear bolsillos.")}</p>
      )}

      {pareja && deTipo("PAREJA").length === 0 && (
        <InvitacionPareja yo={yo} pareja={pareja} titulo={tr("Siembren su primer árbol juntos")}
          texto={tr("Un ahorro solo de los dos: cada aporte hace florecer su lado del cerezo.")} boton={tr("Crear ahorro en pareja")}
          onClick={() => { setCreateForm(f => ({ ...f, tipoGrupo: "PAREJA", partnerIds: [pareja.id] })); setCreateOpen(true) }} />
      )}

      {pockets.length === 0 ? (
        <VacioSocial dibujo={<ArbolCompartido tipo="AMIGOS" pct={0} aportes={[]} className="h-36 w-44" />}
          titulo={tr("Sin bolsillos compartidos")} texto={tr("Ahorren para un viaje, un regalo o lo que quieran: el árbol crece con lo que pone cada persona.")} />
      ) : ORDEN.map(t => {
        const lista = deTipo(t)
        if (!lista.length) return null
        return (
          <SeccionGrupo key={t} tipo={t} yo={yo} pareja={t === "PAREJA" ? parejaDe(lista[0]) ?? pareja : null}
            resumen={tr("{0} · llevan {1}", [lista.length === 1 ? tr("1 ahorro") : tr("{0} ahorros", [lista.length]), formatAmount(lista.reduce((a, p) => a + p.balance, 0))])}>
            {lista.map(p => (
              <TarjetaAhorro key={p.id} pocket={p} myId={myId} fotos={fotos} abierto={expandedId === p.id} onAlternar={() => setExpandedId(x => x === p.id ? null : p.id)}
                resaltado={resaltado === p.id} regando={regando === p.id} respondiendo={aprobandoId}
                onAbonar={() => abrirMovimiento(p.id, false)} onRetirar={() => abrirMovimiento(p.id, true)} onMeta={() => setMetaPocket(p)} onEliminar={() => setQuitando(p)}
                onResponder={(id, ok) => responderRetiro(p.id, id, ok)} />
            ))}
          </SeccionGrupo>
        )
      })}

      {/* ════ Modal Crear Bolsillo ════ */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PiggyBank className="h-5 w-5 text-cyclon-lavender" />{" "}{tr("Nuevo bolsillo compartido")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="space-y-2">
              <Label className="text-xs font-bold">{tr("¿Qué tipo de ahorro es?")}</Label>
              <SelectorTipoGrupo
                value={createForm.tipoGrupo}
                deshabilitados={personasAhorro.some(p => p.rol === "PARTNER") ? [] : ["PAREJA"]}
                onChange={t => setCreateForm(f => ({ ...f, tipoGrupo: t, partnerIds: ajustarAlGrupo(t, f.partnerIds, personasAhorro) }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("¿Con quién?")}</Label>
              <div className="flex flex-wrap gap-1.5">
                {personasAhorro.filter(p => cabeEnGrupo(createForm.tipoGrupo, p.rol)).map(p => {
                  const on = createForm.partnerIds.includes(p.id)
                  return (
                    <button key={p.id} type="button"
                      onClick={() => setCreateForm(f => {
                        if (on) return { ...f, partnerIds: f.partnerIds.filter(x => x !== p.id) }
                        // En pareja son solo los dos
                        return { ...f, partnerIds: f.tipoGrupo === "PAREJA" ? [p.id] : [...f.partnerIds, p.id] }
                      })}
                      className={cn("inline-flex items-center gap-1 rounded-full border-2 px-3 py-1 text-[11px] font-bold transition-all duration-200 animate-in fade-in zoom-in-95",
                        on ? "border-cyclon-lavender bg-cyclon-lavender/10 text-cyclon-lavender scale-105" : "border-muted text-muted-foreground")}>
                      {p.rol === "PARTNER" ? <Heart className="h-3 w-3" /> : p.rol === "FAMILY" ? <Home className="h-3 w-3" /> : null}
                      {p.nombre.split(" ")[0]}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Nombre del bolsillo")}</Label>
              <Input
                placeholder={tr("Ej: Viaje a México, Renta, Emergencias...")}
                value={createForm.nombre}
                onChange={e => setCreateForm(f => ({ ...f, nombre: e.target.value }))}
                className="h-11 rounded-2xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Meta de ahorro (opcional)")}</Label>
              <MoneyInput value={createForm.meta} onChange={v => setCreateForm(f => ({ ...f, meta: v }))} className="h-11 rounded-2xl" placeholder="0" />
            </div>
            {/* Ahorro que ya tenían antes de Kiri */}
            <label className="flex items-start gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={createForm.yaTienen} onChange={e => setCreateForm(f => ({ ...f, yaTienen: e.target.checked }))} className="accent-kiri-emerald h-4 w-4 mt-0.5" />
              <span>{tr("Ya tenemos algo ahorrado para esto")}{" "}<span className="block text-[10px] text-muted-foreground">{tr("Se suma al bolsillo sin descontarlo de tu billetera.")}</span></span>
            </label>
            {createForm.yaTienen && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">{tr("¿Cuánto tienen ahorrado?")}</Label>
                <MoneyInput value={createForm.montoInicial} onChange={v => setCreateForm(f => ({ ...f, montoInicial: v }))} className="h-11 rounded-2xl font-bold" placeholder="0" />
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setCreateOpen(false)} className="rounded-xl">{tr("Cancelar")}</Button>
            <Button
              disabled={createForm.partnerIds.length === 0 || !createForm.nombre.trim() || creating}
              onClick={handleCreate}
              className="rounded-xl bg-cyclon-lavender text-white font-bold px-6"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : tr("Crear")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ════ Abonar o pedir un retiro ════ */}
      <Dialog open={depositOpen} onOpenChange={setDepositOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {esRetiro ? <ArrowUpFromLine className="h-5 w-5 text-orange-500" /> : <Droplets className="h-5 w-5 text-sky-500" />}
              {esRetiro ? tr("Retirar de {0}", [pocketForm?.nombre]) : tr("Abonar a {0}", [pocketForm?.nombre])}
            </DialogTitle>
            <DialogDescription>{esRetiro ? tr("Hay {0}. Otra persona del ahorro tiene que aprobarlo.", [formatAmount(pocketForm?.balance ?? 0)]) : tr("Llevan {0}. Sale de tu billetera.", [formatAmount(pocketForm?.balance ?? 0)])}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <MontoGrande valor={depositForm.monto} onChange={v => setDepositForm(f => ({ ...f, monto: v }))} etiqueta={tr("Monto")} montos={[20000, 50000, 100000, 200000]} autoFocus />
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Nota (opcional)")}</Label>
              <Input
                placeholder={esRetiro ? tr("Ej: Para el pasaje") : tr("Ej: Quincena de marzo")}
                value={depositForm.nota.replace(/^\[RETIRO\]\s*/, "")}
                onChange={e => setDepositForm(f => ({ ...f, nota: (esRetiro ? "[RETIRO] " : "") + e.target.value }))}
                className="h-11 rounded-2xl"
              />
            </div>
            {!esRetiro && (
              <label className="flex items-start gap-2 text-xs cursor-pointer">
                <input type="checkbox" checked={depositForm.yaAhorrado} onChange={e => setDepositForm(f => ({ ...f, yaAhorrado: e.target.checked }))} className="accent-kiri-emerald h-4 w-4 mt-0.5" />
                <span>{tr("Esta plata ya la tenía ahorrada")}{" "}<span className="block text-[10px] text-muted-foreground">{tr("Se suma al bolsillo sin descontarla de tu billetera (ej. lo que ya tenían guardado antes de Kiri).")}</span></span>
              </label>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setDepositOpen(false)} className="rounded-xl">{tr("Cancelar")}</Button>
            <Button disabled={!depositForm.pocketId || !(Number(depositForm.monto) > 0) || depositing} onClick={handleDeposit} className="rounded-xl bg-kiri-emerald text-white font-bold px-6">
              {depositing ? <Loader2 className="h-4 w-4 animate-spin" /> : esRetiro ? tr("Pedir retiro") : tr("Abonar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ════ Confirmar antes de pedir que se elimine ════ */}
      <Dialog open={!!quitando} onOpenChange={v => { if (!v) setQuitando(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{tr("¿Eliminar \"{0}\"?", [quitando?.nombre ?? ""])}</DialogTitle>
            <DialogDescription>{tr("Tienen {0} guardados. Les avisamos a los demás que quieres eliminarlo.", [formatAmount(quitando?.balance ?? 0)])}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setQuitando(null)} className="rounded-xl">{tr("Cancelar")}</Button>
            <Button variant="destructive" onClick={eliminar} className="rounded-xl font-bold">{tr("Eliminar")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ════ Subir o bajar la meta ════ */}
      <AjustarMontoDialog
        open={!!metaPocket}
        onClose={() => setMetaPocket(null)}
        titulo={tr("Meta de \"{0}\"", [metaPocket?.nombre ?? ""])}
        etiquetaActual={tr("Meta actual")}
        actual={metaPocket?.meta ?? 0}
        textoAumentar={tr("Subir meta")}
        textoDisminuir={tr("Bajar meta")}
        onConfirmar={async (tipo, monto) => {
          if (!metaPocket) return false
          const meta = Math.max(0, metaPocket.meta + (tipo === "aumentar" ? monto : -monto))
          const { error } = await sharedPocketsApi.update(metaPocket.id, { meta })
          if (error) { toast({ title: error, variant: "destructive" }); return false }
          toast({ title: tr("Nueva meta: {0}", [formatAmount(meta)]), description: tr("Le avisamos a los demás del ahorro.") })
          load()
          return true
        }}
      />
    </div>
  )
}
