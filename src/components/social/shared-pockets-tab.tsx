"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { PiggyBank, Plus, ArrowDownToLine, Loader2, ChevronDown, ChevronUp, Trash2, Target, Heart, Home } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { MoneyInput } from "@/components/ui/money-input"
import { Label } from "@/components/ui/label"
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { sharedPocketsApi } from "@/lib/api-client"
import { useSocket, SOCKET_EVENTS } from "@/lib/socket-context"
import { useToast } from "@/hooks/use-toast"
import { useAppContext } from "@/lib/app-context"
import type { SharedPocket, Connection } from "@/lib/types"
import { tr } from "@/lib/i18n"
import { AjustarMontoDialog } from "@/components/social/ajustar-monto-dialog"
import { SelectorTipoGrupo, ETIQUETA_GRUPO } from "@/components/social/SelectorTipoGrupo"
import { ajustarAlGrupo, cabeEnGrupo, type TipoGrupo } from "@/lib/grupos"
import { agruparPorPersona, GrupoDePersona, useEnfocar, usePersonasAbiertas } from "@/components/social/PorPersona"

// ─── Helper ───────────────────────────────────────────────────────────────────

function initials(name: string) {
  return name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()
}

function getPeerFromPocket(pocket: SharedPocket, myId: string) {
  // New format uses members array
  const members = (pocket as any).members as { id: string; nombre: string; correo: string; role: string }[] | undefined
  if (members) {
    const peer = members.find(m => m.id !== myId)
    return peer ? { id: peer.id, nombre: peer.nombre, correo: peer.correo } : undefined
  }
  // Fallback for old format
  return (pocket as any).userAId === myId ? (pocket as any).userB : (pocket as any).userA
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface SharedPocketsTabProps {
  myId: string
  acceptedConnections: Connection[]
  /** Ahorro a enfocar al llegar con /social?tab=pockets&id=... */
  focoId?: string | null
}

// ─── Componente principal ─────────────────────────────────────────────────────

export function SharedPocketsTab({ myId, acceptedConnections, focoId }: SharedPocketsTabProps) {
  // Las conexiones con su rol, para escoger con quién según el tipo de ahorro
  const personasAhorro = useMemo(() => acceptedConnections.map(c => {
    const p = c.requesterId === myId ? c.addressee! : c.requester!
    return { id: p.id, nombre: p.nombre, rol: c.role }
  }), [acceptedConnections, myId])
  const { toast } = useToast()
  const { formatAmount } = useAppContext()
  const { socket } = useSocket()

  const [pockets, setPockets] = useState<SharedPocket[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  // Aprobar / rechazar retiros pendientes (antes no había ningún botón: los
  // retiros pedidos quedaban esperando para siempre)
  const [aprobandoId, setAprobandoId] = useState<string | null>(null)
  const responderRetiro = async (pocketId: string, depositId: string, aprobar: boolean) => {
    setAprobandoId(depositId)
    const { error } = aprobar ? await sharedPocketsApi.approveDeposit(pocketId, depositId) : await sharedPocketsApi.rejectDeposit(pocketId, depositId)
    setAprobandoId(null)
    if (error) { toast({ title: error, variant: "destructive" }); return }
    toast({ title: aprobar ? tr("Retiro aprobado — la plata volvió a su billetera") : tr("Retiro rechazado") })
    load()
  }

  // ── Modales ────────────────────────────────────────────────────────────────
  const [createOpen, setCreateOpen] = useState(false)
  const [depositOpen, setDepositOpen] = useState(false)
  // Subir o bajar la meta del ahorro
  const [metaPocket, setMetaPocket] = useState<SharedPocket | null>(null)

  // ── Formularios ────────────────────────────────────────────────────────────
  const [createForm, setCreateForm] = useState({ tipoGrupo: "AMIGOS" as TipoGrupo, partnerIds: [] as string[], nombre: "", meta: "", yaTienen: false, montoInicial: "" })
  const [creating, setCreating]     = useState(false)

  const [depositForm, setDepositForm] = useState({ pocketId: "", monto: "", nota: "", yaAhorrado: false })
  const esRetiro = depositForm.nota.startsWith("[RETIRO]")
  const [depositing, setDepositing]   = useState(false)

  // ── Cargar ─────────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    setLoading(true)
    const { data, error } = await sharedPocketsApi.list()
    if (error || !data) {
      toast({ title: tr("Error al cargar bolsillos"), variant: "destructive" })
    } else {
      setPockets(data.pockets as unknown as SharedPocket[])
    }
    setLoading(false)
  }, [toast])

  useEffect(() => { load() }, [load])

  // ── Agrupados por persona: primero los nombres, al tocar uno se despliegan ──
  // La foto sale de las conexiones (los miembros del bolsillo no la traen).
  const fotoDe = useMemo(() => {
    const m = new Map<string, string | null | undefined>()
    for (const c of acceptedConnections) {
      const p = c.requesterId === myId ? c.addressee : c.requester
      if (p) m.set(p.id, p.avatarUrl)
    }
    return m
  }, [acceptedConnections, myId])
  const grupos = useMemo(() => agruparPorPersona(
    pockets,
    pk => { const p = getPeerFromPocket(pk, myId); return p ? { id: p.id, nombre: p.nombre, avatarUrl: fotoDe.get(p.id) } : null },
    { id: "?", nombre: tr("Otra persona") },
  ), [pockets, myId, fotoDe])
  const { abiertas, alternar, abrir } = usePersonasAbiertas()
  const resaltado = useEnfocar(focoId, !loading, () => {
    const pk = pockets.find(x => x.id === focoId)
    return pk ? (getPeerFromPocket(pk, myId)?.id ?? "?") : null
  }, abrir, id => setExpandedId(id))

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
      setDepositOpen(false)
      setDepositForm({ pocketId: "", monto: "", nota: "", yaAhorrado: false })
      load()
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-cyclon-lavender" />
        <p className="text-sm">{tr("Cargando bolsillos...")}</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* ── Acciones rápidas ── */}
      <div className="grid grid-cols-2 gap-2">
        <Button
          onClick={() => setCreateOpen(true)}
          className="h-12 rounded-2xl flex flex-col gap-0.5 bg-cyclon-lavender/10 text-cyclon-lavender hover:bg-cyclon-lavender/20 border-0"
          variant="outline"
          disabled={acceptedConnections.length === 0}
        >
          <Plus className="h-4 w-4" />
          <span className="text-[10px] font-bold">{tr("Crear")}</span>
        </Button>
        <Button
          onClick={() => setDepositOpen(true)}
          className="h-12 rounded-2xl flex flex-col gap-0.5 bg-kiri-emerald/10 text-kiri-emerald hover:bg-kiri-emerald/20 border-0"
          variant="outline"
          disabled={pockets.length === 0}
        >
          <ArrowDownToLine className="h-4 w-4" />
          <span className="text-[10px] font-bold">{tr("Depositar")}</span>
        </Button>
      </div>

      {acceptedConnections.length === 0 && (
        <p className="text-xs text-muted-foreground text-center py-2">{tr("Necesitas al menos una conexión activa para crear bolsillos.")}</p>
      )}

      {/* ── Lista de bolsillos ── */}
      {pockets.length === 0 ? (
        <Card className="border-none bg-muted/30 rounded-3xl">
          <CardContent className="py-10 flex flex-col items-center gap-3 text-muted-foreground">
            <PiggyBank className="h-10 w-10 opacity-30" />
            <p className="text-sm font-medium">{tr("Sin bolsillos compartidos")}</p>
            <p className="text-xs opacity-70">{tr("Crea uno con un contacto conectado")}</p>
          </CardContent>
        </Card>
      ) : (
        grupos.map(g => {
          const total = g.items.reduce((acc, pk) => acc + pk.balance, 0)
          const porAprobar = g.items.reduce((acc, pk) => acc + (pk.deposits ?? []).filter(d => (d.nota ?? "").includes("RETIRO_PENDIENTE") && d.userId !== myId).length, 0)
          return (
            <GrupoDePersona key={g.persona.id} persona={g.persona} abierto={abiertas.has(g.persona.id)} onToggle={() => alternar(g.persona.id)}
              resumen={[g.items.length === 1 ? tr("1 ahorro") : tr("{0} ahorros", [g.items.length]), porAprobar > 0 ? tr("{0} por aprobar", [porAprobar]) : null].filter(Boolean).join(" · ")}
              detalle={{ texto: formatAmount(total), tono: "neutro" }}>
              {g.items.map(pocket => {
          const peer = getPeerFromPocket(pocket, myId)
          const progress = pocket.meta > 0 ? Math.min((pocket.balance / pocket.meta) * 100, 100) : 0
          const isExpanded = expandedId === pocket.id

          return (
            <Card key={pocket.id} id={`social-item-${pocket.id}`} className={cn("border-none bg-card rounded-3xl shadow-sm overflow-hidden scroll-mt-24 transition-shadow", resaltado === pocket.id && "ring-2 ring-cyclon-lavender")}>
              <CardContent className="p-0">
                {/* Header del bolsillo */}
                <button
                  className="w-full p-4 flex items-center gap-3 text-left hover:bg-muted/30 transition-colors"
                  onClick={() => setExpandedId(isExpanded ? null : pocket.id)}
                >
                  <div className="h-12 w-12 bg-cyclon-lavender/10 rounded-2xl flex items-center justify-center shrink-0">
                    <PiggyBank className="h-6 w-6 text-cyclon-lavender" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{pocket.nombre}</span>
                      {pocket.tipoGrupo && (
                        <span className={cn("shrink-0 rounded-full px-1.5 py-px text-[9px] font-bold",
                          pocket.tipoGrupo === "PAREJA" ? "bg-pink-500/10 text-pink-600" : pocket.tipoGrupo === "FAMILIA" ? "bg-amber-500/10 text-amber-600" : "bg-blue-500/10 text-blue-600")}>
                          {ETIQUETA_GRUPO[pocket.tipoGrupo]}
                        </span>
                      )}
                    </p>
                    <div className="mt-1.5 space-y-1">
                      <div className="flex justify-between text-[10px] font-bold">
                        <span>{formatAmount(pocket.balance)}</span>
                        {pocket.meta > 0 && <span className="text-muted-foreground">{tr("meta:")}{" "}{formatAmount(pocket.meta)}</span>}
                      </div>
                      {pocket.meta > 0 && (
                        <Progress value={progress} className="h-1.5 bg-muted" indicatorClassName="bg-cyclon-lavender" />
                      )}
                    </div>
                  </div>
                  {isExpanded
                    ? <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" />
                    : <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
                  }
                </button>

                {/* Cuánto ha puesto cada uno */}
                {isExpanded && Array.isArray((pocket as unknown as { members?: unknown[] }).members) && (
                  <div className="border-t border-border/50 px-4 py-3 space-y-1.5">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{tr("Lo que ha puesto cada uno")}</p>
                    {((pocket as unknown as { members: { id: string; nombre: string; aportado?: number }[] }).members).map(m => {
                      const pct = pocket.balance > 0 ? Math.max(0, Math.min(100, Math.round(((m.aportado ?? 0) / pocket.balance) * 100))) : 0
                      return (
                        <div key={m.id} className="space-y-0.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold">{m.id === myId ? tr("Tú") : m.nombre.split(" ")[0]}</span>
                            <span className="tabular-nums">{formatAmount(m.aportado ?? 0)}<span className="text-[10px] text-muted-foreground">{" · "}{pct}%</span></span>
                          </div>
                          <div className="h-1 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-cyclon-lavender" style={{ width: `${pct}%` }} /></div>
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* Acciones cuando está expandido */}
                {isExpanded && (
                  <div className="border-t border-border/50 px-4 py-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <Button
                        size="sm"
                        onClick={(e) => { e.stopPropagation(); setDepositForm({ pocketId: pocket.id, monto: "", nota: "", yaAhorrado: false }); setDepositOpen(true) }}
                        className="rounded-xl bg-kiri-emerald/10 text-kiri-emerald hover:bg-kiri-emerald/20 border-none font-bold text-xs h-9 gap-1"
                      >
                        <ArrowDownToLine className="h-3.5 w-3.5" />{" "}{tr("Abonar")}</Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => { e.stopPropagation(); setDepositForm({ pocketId: pocket.id, monto: "", nota: "[RETIRO]", yaAhorrado: false }); setDepositOpen(true) }}
                        className="rounded-xl font-bold text-xs h-9 gap-1 border-amber-500/30 text-amber-500 hover:bg-amber-500/10"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />{" "}{tr("Retirar")}</Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => { e.stopPropagation(); setMetaPocket(pocket) }}
                        className="rounded-xl font-bold text-xs h-9 gap-1 border-cyclon-sky/30 text-cyclon-sky hover:bg-cyclon-sky/10"
                      >
                        <Target className="h-3.5 w-3.5" />{" "}{pocket.meta > 0 ? tr("Editar meta") : tr("Poner meta")}</Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async (e) => {
                          e.stopPropagation()
                          const { data, error } = await sharedPocketsApi.remove(pocket.id)
                          if (error) toast({ title: error, variant: "destructive" })
                          else toast({ title: data?.message ?? tr("Solicitud enviada") })
                          load()
                        }}
                        className="rounded-xl font-bold text-xs h-9 gap-1 text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />{" "}{tr("Eliminar")}</Button>
                    </div>
                  </div>
                )}

                {/* Depósitos recientes */}
                {isExpanded && pocket.deposits && pocket.deposits.length > 0 && (
                  <div className="border-t border-border/50 px-4 pb-4">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mt-3 mb-2">{tr("Últimos movimientos")}</p>
                    <ul className="space-y-2">
                      {pocket.deposits.filter(dep => !dep.nota?.includes("DELETE_REQUEST")).map(dep => {
                        const nota0 = dep.nota ?? ""
                        const previo = nota0.includes("PREVIO")
                        const retiro = Number(dep.monto) < 0 || nota0.includes("RETIRO")
                        const pendiente = nota0.includes("RETIRO_PENDIENTE")
                        const nota = nota0.replace(/^\[[A-Z_]+\]\s*/, "").trim()
                        const mio = dep.userId === myId
                        const quien = mio ? tr("Tú") : (peer?.nombre ?? "Pareja")
                        const verbo = retiro ? (pendiente ? tr("pidió retirar") : tr("retiró")) : previo ? tr("registró") : tr("depositó")
                        return (
                          <li key={dep.id} className="text-xs space-y-1.5">
                            <div className="flex items-center gap-2">
                              <Avatar className="h-6 w-6 shrink-0">
                                <AvatarFallback className="text-[9px] font-bold bg-muted">
                                  {mio ? tr("Yo") : initials(peer?.nombre ?? "?")}
                                </AvatarFallback>
                              </Avatar>
                              <span className="text-muted-foreground flex-1 min-w-0">
                                {quien} {mio && !retiro && !previo ? "depositaste" : mio && previo ? "registraste" : mio && retiro ? (pendiente ? "pediste retirar" : "retiraste") : verbo}
                                {previo && <span className="ml-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-muted">{tr("ya ahorrado")}</span>}
                                {pendiente && <span className="ml-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400">{tr("por aprobar")}</span>}
                                {nota && ` · "${nota}"`}
                              </span>
                              <span className={cn("font-bold shrink-0", retiro ? "text-cyclon-pink" : "text-kiri-emerald")}>
                                {retiro ? "−" : "+"}{formatAmount(Math.abs(Number(dep.monto)))}
                              </span>
                            </div>
                            {/* Retiro pendiente: lo aprueba o rechaza OTRO miembro */}
                            {pendiente && !mio && (
                              <div className="flex gap-2 pl-8">
                                <Button size="sm" disabled={aprobandoId === dep.id} onClick={() => responderRetiro(pocket.id, dep.id, true)}
                                  className="h-7 px-3 rounded-xl bg-kiri-emerald text-white font-bold text-[10px]">
                                  {aprobandoId === dep.id ? <Loader2 className="h-3 w-3 animate-spin" /> : tr("Aprobar retiro")}
                                </Button>
                                <Button size="sm" variant="ghost" disabled={aprobandoId === dep.id} onClick={() => responderRetiro(pocket.id, dep.id, false)}
                                  className="h-7 px-3 rounded-xl text-destructive hover:bg-destructive/10 font-bold text-[10px]">{tr("Rechazar")}</Button>
                              </div>
                            )}
                            {pendiente && mio && <p className="pl-8 text-[10px] text-muted-foreground">{tr("Esperando que {0} lo apruebe.", [peer?.nombre?.split(" ")[0] ?? tr("la otra persona")])}</p>}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          )
              })}
            </GrupoDePersona>
          )
        })
      )}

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

      {/* ════ Modal Depositar ════ */}
      <Dialog open={depositOpen} onOpenChange={setDepositOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowDownToLine className="h-5 w-5 text-kiri-emerald" /> {esRetiro ? tr("Retirar del bolsillo") : tr("Depositar en bolsillo")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Bolsillo")}</Label>
              <Select value={depositForm.pocketId} onValueChange={v => setDepositForm(f => ({ ...f, pocketId: v }))}>
                <SelectTrigger className="h-11 rounded-2xl">
                  <SelectValue placeholder={tr("Selecciona un bolsillo")} />
                </SelectTrigger>
                <SelectContent>
                  {pockets.map(p => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nombre} · {formatAmount(p.balance)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Monto")}</Label>
              <Input
                type="number"
                placeholder="0.00"
                value={depositForm.monto}
                onChange={e => setDepositForm(f => ({ ...f, monto: e.target.value }))}
                className="h-11 rounded-2xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Nota (opcional)")}</Label>
              <Input
                placeholder={esRetiro ? tr("Ej: Para el pasaje") : tr("Ej: Quincena de marzo")}
                value={depositForm.nota.replace(/^\[RETIRO\]\s*/, "")}
                onChange={e => setDepositForm(f => ({ ...f, nota: (esRetiro ? "[RETIRO] " : "") + e.target.value }))}
                className="h-11 rounded-2xl"
              />
            </div>
            {!depositForm.nota.startsWith("[RETIRO]") && (
              <label className="flex items-start gap-2 text-xs cursor-pointer">
                <input type="checkbox" checked={depositForm.yaAhorrado} onChange={e => setDepositForm(f => ({ ...f, yaAhorrado: e.target.checked }))} className="accent-kiri-emerald h-4 w-4 mt-0.5" />
                <span>{tr("Esta plata ya la tenía ahorrada")}{" "}<span className="block text-[10px] text-muted-foreground">{tr("Se suma al bolsillo sin descontarla de tu billetera (ej. lo que ya tenían guardado antes de Kiri).")}</span></span>
              </label>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setDepositOpen(false)} className="rounded-xl">{tr("Cancelar")}</Button>
            <Button
              disabled={!depositForm.pocketId || !depositForm.monto || Number(depositForm.monto) <= 0 || depositing}
              onClick={handleDeposit}
              className="rounded-xl bg-kiri-emerald text-white font-bold px-6"
            >
              {depositing ? <Loader2 className="h-4 w-4 animate-spin" /> : esRetiro ? tr("Pedir retiro") : tr("Depositar")}
            </Button>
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
