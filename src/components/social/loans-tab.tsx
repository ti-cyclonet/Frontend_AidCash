"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import {
  Coins, Plus, Check, XCircle, Loader2, ChevronDown, BellRing,
  ArrowUpRight, ArrowDownLeft, Clock, CalendarClock, History, PencilLine, Users, Heart, Home,
} from "lucide-react"
import { MoneyInput } from "@/components/ui/money-input"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Enredadera } from "@/components/presupuesto/jardinPresupuesto"
import { HojasCuotas, PaisajeGrupo, RamaBalanza, TEMA_GRUPO, VacioSocial, tarjetaSocial } from "@/components/social/jardinSocial"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { loansApi } from "@/lib/api-client"
import { useSocket, SOCKET_EVENTS } from "@/lib/socket-context"
import { useToast } from "@/hooks/use-toast"
import { useAppContext } from "@/lib/app-context"
import type { Loan, Connection } from "@/lib/types"
import { tr, localeFecha } from "@/lib/i18n"
import { AjustarMontoDialog } from "@/components/social/ajustar-monto-dialog"
import { agruparPorPersona, GrupoDePersona, useEnfocar, useEnfocarPersona, usePersonasAbiertas } from "@/components/social/PorPersona"
import { SelectorTipoGrupo, ETIQUETA_GRUPO } from "@/components/social/SelectorTipoGrupo"
import { cabeEnGrupo, type TipoGrupo } from "@/lib/grupos"
import { cuotasDelPlan, type FrecuenciaCuotas } from "@/lib/prestamo-cuotas"

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** "YYYY-MM-DD" de hoy + n días (local). */
function enDias(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
function finDeMes(): string {
  const d = new Date()
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  return `${ultimo.getFullYear()}-${String(ultimo.getMonth() + 1).padStart(2, "0")}-${String(ultimo.getDate()).padStart(2, "0")}`
}
function fmtFecha(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(localeFecha(), { day: "numeric", month: "short" })
}

/** Mismo lenguaje que "Me deben": cuándo toca pagar y si ya está atrasado. */
function estadoFecha(loan: Loan): { label: string; className: string } | null {
  if (!loan.fechaCompromiso || loan.diasParaCompromiso == null || loan.status === "PAID" || loan.status === "REJECTED") return null
  const d = loan.diasParaCompromiso
  if (d < 0) return { label: tr("Vencido {0} día{1}", [-d, d === -1 ? "" : "s"]), className: "text-red-500 bg-red-500/10" }
  if (d === 0) return { label: tr("Se paga hoy"), className: "text-amber-600 bg-amber-500/10" }
  if (d <= 3) return { label: tr("Vence en {0} día{1}", [d, d === 1 ? "" : "s"]), className: "text-amber-600 bg-amber-500/10" }
  return { label: tr("Paga el {0}", [fmtFecha(loan.proximaCuota?.fecha ?? loan.fechaCompromiso)]), className: "text-muted-foreground bg-muted/40" }
}

/** Atajos de fecha + selector (solicitud y cambio de fecha). */
function SelectorFecha({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const atajos = [
    { label: tr("En 1 semana"), v: enDias(7) },
    { label: tr("En 15 días"), v: enDias(15) },
    { label: tr("Fin de mes"), v: finDeMes() },
    { label: tr("En 1 mes"), v: enDias(30) },
  ]
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {atajos.map(a => (
          <button key={a.label} type="button" onClick={() => onChange(a.v)}
            className={cn("h-9 rounded-xl text-xs font-bold border-2 transition-colors",
              value === a.v ? "border-cyclon-lavender bg-cyclon-lavender/10 text-cyclon-lavender" : "border-muted text-muted-foreground hover:border-cyclon-lavender/40")}>
            {a.label}
          </button>
        ))}
      </div>
      <Input type="date" min={enDias(0)} value={value} onChange={e => onChange(e.target.value)} className="h-10 rounded-xl" />
    </div>
  )
}

/** Pagar de una vez o a cuotas (cada quincena o cada mes), con la vista previa del plan. */
function SelectorCuotas({ cuotas, frecuencia, onChange, monto, primera, formatAmount }: {
  cuotas: number
  frecuencia: FrecuenciaCuotas
  onChange: (cuotas: number, frecuencia: FrecuenciaCuotas) => void
  monto: number
  primera: string
  formatAmount: (n: number) => string
}) {
  const plan = monto > 0 && cuotas > 1 ? cuotasDelPlan(monto, cuotas, frecuencia, primera || null) : []
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-6 gap-1.5">
        {[1, 2, 3, 4, 6, 12].map(n => (
          <button key={n} type="button" onClick={() => onChange(n, frecuencia)}
            className={cn("h-9 rounded-xl text-xs font-bold border-2 transition-colors",
              cuotas === n ? "border-cyclon-lavender bg-cyclon-lavender/10 text-cyclon-lavender" : "border-muted text-muted-foreground hover:border-cyclon-lavender/40")}>
            {n}
          </button>
        ))}
      </div>
      {cuotas > 1 && (
        <div className="grid grid-cols-2 gap-1.5">
          {(["quincenal", "mensual"] as const).map(f => (
            <button key={f} type="button" onClick={() => onChange(cuotas, f)}
              className={cn("h-8 rounded-xl text-[11px] font-bold border transition-colors",
                frecuencia === f ? "border-cyclon-lavender bg-cyclon-lavender/10 text-cyclon-lavender" : "border-muted text-muted-foreground")}>
              {f === "quincenal" ? tr("Cada quincena") : tr("Cada mes")}
            </button>
          ))}
        </div>
      )}
      {plan.length > 0 && (
        <div className="rounded-xl bg-muted/40 px-3 py-2 space-y-0.5">
          <p className="text-[11px] font-bold">{tr("{0} cuotas de {1}", [plan.length, formatAmount(plan[0].monto)])}</p>
          <p className="text-[10px] text-muted-foreground">
            {plan.slice(0, 4).map(c => c.fecha ? c.fecha.toLocaleDateString(localeFecha(), { day: "numeric", month: "short" }) : "").filter(Boolean).join(" · ")}
            {plan.length > 4 ? " …" : ""}
          </p>
        </div>
      )}
      {cuotas === 1 && <p className="text-[10px] text-muted-foreground">{tr("Todo en un solo pago.")}</p>}
    </div>
  )
}

const STATUS_LABEL: Record<string, string> = {
  PENDING_APPROVAL:              tr("Esperando aprobación"),
  PENDING_BORROWER_CONFIRMATION: tr("Con interés propuesto"),
  ACTIVE:                        tr("Activo"),
  REJECTED:                      tr("Rechazado"),
  PAID:                          tr("Pagado"),
}

const STATUS_COLOR: Record<string, string> = {
  PENDING_APPROVAL:              "text-yellow-600 bg-yellow-100",
  PENDING_BORROWER_CONFIRMATION: "text-cyclon-lavender bg-cyclon-lavender/10",
  ACTIVE:                        "text-kiri-emerald bg-kiri-mint/30",
  REJECTED:                      "text-destructive bg-destructive/10",
  PAID:                          "text-muted-foreground bg-muted",
}

/** ¿Este préstamo está esperando que yo conteste algo? */
function esperaMiRespuesta(l: Loan, myId: string): boolean {
  if (l.status === "PENDING_APPROVAL") return l.lenderId === myId && l.creadoPorId !== myId
  if (l.status === "PENDING_BORROWER_CONFIRMATION") return l.borrowerId === myId && l.creadoPorId !== myId
  return l.lenderId === myId && (l.payments ?? []).some(p => p.status === "PENDING_CONFIRMATION")
}

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  PENDING_CONFIRMATION: tr("Pendiente"),
  CONFIRMED:            tr("Confirmado"),
  REJECTED:             tr("Rechazado"),
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface LoansTabProps {
  myId: string
  acceptedConnections: Connection[]
  /** Id de un préstamo para abrirlo de una (llega desde Obligaciones) */
  focoId?: string | null
  /** Id de una persona para abrir sus préstamos (llega desde Obligaciones) */
  focoPersona?: string | null
}

// ─── Componente principal ─────────────────────────────────────────────────────

export function LoansTab({ myId, acceptedConnections, focoId, focoPersona }: LoansTabProps) {
  const { toast } = useToast()
  const { formatAmount, incomeFrequency, user } = useAppContext()
  // Las cuotas siguen el periodo de cobro del usuario por defecto
  const freqPorDefecto: FrecuenciaCuotas = incomeFrequency === "quincenal" ? "quincenal" : "mensual"
  const { socket } = useSocket()

  const [loans, setLoans]           = useState<Loan[]>([])
  const [loading, setLoading]       = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [actionId, setActionId]     = useState<string | null>(null)
  const [selectedInterest, setSelectedInterest] = useState<number | null>(null)
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null)
  const [cancelLoanId, setCancelLoanId] = useState<string | null>(null)
  const [cancelReason, setCancelReason] = useState("")
  const porSaldar = loans.find(l => l.id === cancelLoanId)

  // ── Modales ────────────────────────────────────────────────────────────────
  const [requestOpen, setRequestOpen]   = useState(false)
  const [paymentOpen, setPaymentOpen]   = useState(false)
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null)

  // ── Formularios ────────────────────────────────────────────────────────────
  const [reqForm, setReqForm] = useState({ lenderId: "", amount: "", descripcion: "", fechaCompromiso: enDias(15), cuotas: 1, frecuenciaCuotas: "mensual" as FrecuenciaCuotas })

  // Préstamo que ya existía (no mueve plata)
  const [existenteOpen, setExistenteOpen] = useState(false)
  const formExistenteVacio = { otroId: "", rol: "yo_preste" as "yo_preste" | "me_prestaron", monto: "", pendiente: "", abonado: false, descripcion: "", fechaCompromiso: "", cuotas: 1, frecuenciaCuotas: freqPorDefecto }
  const [exForm, setExForm] = useState(formExistenteVacio)
  const [registrando, setRegistrando] = useState(false)
  const exMonto = Number(exForm.monto) || 0
  const exPendiente = exForm.abonado ? (Number(exForm.pendiente) || 0) : exMonto
  const exValido = !!exForm.otroId && exMonto > 0 && exPendiente > 0 && exPendiente <= exMonto
  const exOtro = acceptedConnections.map(c => (c.requesterId === myId ? c.addressee : c.requester)).find(p => p?.id === exForm.otroId)
  const handleExistente = async () => {
    if (!exValido) return
    setRegistrando(true)
    const { error } = await loansApi.existente({
      otroId: exForm.otroId, rol: exForm.rol, monto: exMonto, pendiente: exPendiente,
      descripcion: exForm.descripcion.trim() || undefined, fechaCompromiso: exForm.fechaCompromiso || null,
      ...(exForm.fechaCompromiso && exForm.cuotas > 1 ? { cuotas: exForm.cuotas, frecuenciaCuotas: exForm.frecuenciaCuotas } : {}),
    })
    setRegistrando(false)
    if (error) { toast({ title: error, variant: "destructive" }); return }
    toast({ title: tr("Préstamo registrado"), description: tr("{0} tiene que confirmarlo. No se movió plata de ninguna billetera.", [exOtro?.nombre.split(" ")[0] ?? tr("La otra persona")]) })
    setExistenteOpen(false)
    setExForm(formExistenteVacio)
    load()
  }

  // Cambiar la fecha de pago de un préstamo
  const [fechaLoan, setFechaLoan] = useState<Loan | null>(null)
  // Subir/bajar lo que se debe sin crear otro préstamo
  const [ajusteLoan, setAjusteLoan] = useState<Loan | null>(null)
  const [fechaValue, setFechaValue] = useState("")
  const [fechaCuotas, setFechaCuotas] = useState<{ cuotas: number; frecuencia: FrecuenciaCuotas }>({ cuotas: 1, frecuencia: "mensual" })
  const [guardandoFecha, setGuardandoFecha] = useState(false)
  const abrirFecha = (loan: Loan) => {
    setFechaLoan(loan)
    setFechaValue(loan.fechaCompromiso ?? "")
    setFechaCuotas({ cuotas: loan.cuotas ?? 1, frecuencia: (loan.cuotas ?? 1) > 1 && loan.frecuenciaCuotas ? loan.frecuenciaCuotas : freqPorDefecto })
  }
  const guardarFecha = async () => {
    if (!fechaLoan) return
    setGuardandoFecha(true)
    // Cambiar las cuotas reparte lo que falta hoy entre las cuotas nuevas
    const cambiaPlan = fechaCuotas.cuotas !== (fechaLoan.cuotas ?? 1) || (fechaCuotas.cuotas > 1 && fechaCuotas.frecuencia !== fechaLoan.frecuenciaCuotas)
    const { error } = await loansApi.cambiarFecha(fechaLoan.id, fechaValue || null, fechaValue && cambiaPlan ? { cuotas: fechaCuotas.cuotas, frecuenciaCuotas: fechaCuotas.frecuencia } : undefined)
    setGuardandoFecha(false)
    if (error) { toast({ title: error, variant: "destructive" }); return }
    toast({ title: fechaCuotas.cuotas > 1 ? tr("Plan de cuotas guardado") : tr("Fecha actualizada"), description: tr("Le avisamos a la otra persona.") })
    setFechaLoan(null)
    load()
  }
  const [requesting, setRequesting] = useState(false)

  const [payForm, setPayForm] = useState({ monto: "", nota: "" })
  const [paying, setPaying]   = useState(false)

  // ── Cargar ─────────────────────────────────────────────────────────────────
  // Varios avisos seguidos piden la lista varias veces: solo vale la última
  const pedido = useRef(0)
  const load = useCallback(async () => {
    const n = ++pedido.current
    const { data, error } = await loansApi.list()
    if (n !== pedido.current) return
    if (error || !data) {
      toast({ title: tr("Error al cargar préstamos"), variant: "destructive" })
    } else {
      setLoans(data.loans as unknown as Loan[])
    }
    setLoading(false)
  }, [toast])

  useEffect(() => { load() }, [load])

  // ── Agrupados por persona: primero los nombres, al tocar uno se despliegan ──
  const yo = { id: myId, nombre: user.nombre, avatarUrl: user.avatarUrl }
  const pareja = useMemo(() => { const c = acceptedConnections.find(x => x.role === "PARTNER"); return c ? (c.requesterId === myId ? c.addressee : c.requester) : undefined }, [acceptedConnections, myId])
  const gruposPrestamos = useMemo(() => agruparPorPersona(
    loans,
    l => { const p = l.borrowerId === myId ? l.lender : l.borrower; return p ? { id: p.id, nombre: p.nombre, avatarUrl: p.avatarUrl } : null },
    { id: "?", nombre: tr("Otra persona") },
  ).sort((a, b) => Number(b.persona.id === pareja?.id) - Number(a.persona.id === pareja?.id)), [loans, myId, pareja?.id])
  const activosMios = loans.filter(l => l.status === "ACTIVE")
  const totalDebo = activosMios.filter(l => l.borrowerId === myId).reduce((a, l) => a + l.remainingAmount, 0)
  const totalMeDeben = activosMios.filter(l => l.lenderId === myId).reduce((a, l) => a + l.remainingAmount, 0)
  const { abiertas, alternar, abrir } = usePersonasAbiertas()
  // Al entrar quedan abiertos los que esperan mi respuesta (o el único que haya)
  const yaAbrio = useRef(false)
  useEffect(() => {
    if (loading || yaAbrio.current) return
    yaAbrio.current = true
    for (const g of gruposPrestamos) if (gruposPrestamos.length === 1 || g.items.some(l => esperaMiRespuesta(l, myId))) abrir(g.persona.id)
  }, [loading, gruposPrestamos, myId, abrir])
  const recordar = async (loan: Loan) => {
    setActionId(loan.id)
    const { error } = await loansApi.recordar(loan.id)
    setActionId(null)
    if (error) { toast({ title: error, variant: "destructive" }); return }
    toast({ title: tr("Recordatorio enviado"), description: tr("Se notificó a {0}", [loan.borrower?.nombre ?? tr("el deudor")]), tono: "enviado" })
  }
  const resaltado = useEnfocar(focoId, !loading, () => {
    const l = loans.find(x => x.id === focoId)
    return l ? (l.borrowerId === myId ? l.lenderId : l.borrowerId) : null
  }, abrir, id => setExpandedId(id))
  useEnfocarPersona(focoPersona, !loading, abrir)

  // ── Socket: recargar al recibir eventos de préstamos ───────────────────────
  useEffect(() => {
    if (!socket) return
    const refresh = () => load()
    socket.on(SOCKET_EVENTS.LOAN_REQUESTED,          refresh)
    socket.on(SOCKET_EVENTS.LOAN_APPROVED,           refresh)
    socket.on(SOCKET_EVENTS.LOAN_REJECTED,           refresh)
    socket.on(SOCKET_EVENTS.LOAN_PAYMENT,            refresh)
    socket.on(SOCKET_EVENTS.LOAN_PAYMENT_CONFIRMED,  refresh)
    socket.on(SOCKET_EVENTS.LOAN_PAYMENT_REJECTED,   refresh)
    return () => {
      socket.off(SOCKET_EVENTS.LOAN_REQUESTED,          refresh)
      socket.off(SOCKET_EVENTS.LOAN_APPROVED,           refresh)
      socket.off(SOCKET_EVENTS.LOAN_REJECTED,           refresh)
      socket.off(SOCKET_EVENTS.LOAN_PAYMENT,            refresh)
      socket.off(SOCKET_EVENTS.LOAN_PAYMENT_CONFIRMED,  refresh)
      socket.off(SOCKET_EVENTS.LOAN_PAYMENT_REJECTED,   refresh)
    }
  }, [socket, load])

  // ── Solicitar préstamo ─────────────────────────────────────────────────────
  // Préstamo grupal: pedirle a varias personas a la vez, entre amigos
  // (cualquiera de tus conexiones) o en familia (solo familia y pareja)
  const [varios, setVarios] = useState(false)
  const [tipoGrupo, setTipoGrupo] = useState<TipoGrupo>("AMIGOS")
  const [montosGrupo, setMontosGrupo] = useState<Record<string, string>>({})
  const conexiones = useMemo(() => acceptedConnections
    .map(c => ({ ...(c.requesterId === myId ? c.addressee! : c.requester!), rol: c.role })), [acceptedConnections, myId])
  const familiares = useMemo(() => conexiones.filter(p => cabeEnGrupo(tipoGrupo, p.rol)), [conexiones, tipoGrupo])
  const totalGrupo = Object.values(montosGrupo).reduce((a, v) => a + (Number(v) || 0), 0)
  const grupoValido = Object.keys(montosGrupo).length >= 2 && Object.values(montosGrupo).every(v => Number(v) > 0)
  const montoSolicitud = varios ? totalGrupo : Number(reqForm.amount) || 0
  const solicitudValida = varios ? grupoValido : (!!reqForm.lenderId && Number(reqForm.amount) > 0)

  const handleRequestGrupo = async () => {
    if (!grupoValido) return
    setRequesting(true)
    const grupoId = crypto.randomUUID()
    const plan = reqForm.fechaCompromiso && reqForm.cuotas > 1 ? { cuotas: reqForm.cuotas, frecuenciaCuotas: reqForm.frecuenciaCuotas } : {}
    const errores: string[] = []
    for (const [lenderId, monto] of Object.entries(montosGrupo)) {
      const { error } = await loansApi.request({
        lenderId, amount: Number(monto), descripcion: reqForm.descripcion || undefined,
        fechaCompromiso: reqForm.fechaCompromiso || null, grupoId, grupoTipo: tipoGrupo === "FAMILIA" ? "FAMILIA" : "AMIGOS", ...plan,
      })
      if (error) errores.push(error)
    }
    setRequesting(false)
    if (errores.length) { toast({ title: errores[0], variant: "destructive" }); load(); return }
    toast({ title: tr("Solicitudes enviadas a {0} personas", [Object.keys(montosGrupo).length]) })
    setRequestOpen(false)
    setVarios(false)
    setMontosGrupo({})
    setReqForm({ lenderId: "", amount: "", descripcion: "", fechaCompromiso: enDias(15), cuotas: 1, frecuenciaCuotas: freqPorDefecto })
    load()
  }

  const handleRequest = async () => {
    if (varios) return handleRequestGrupo()
    if (!reqForm.lenderId || !reqForm.amount || Number(reqForm.amount) <= 0) return
    setRequesting(true)
    const { error } = await loansApi.request({
      lenderId:    reqForm.lenderId,
      amount:      Number(reqForm.amount),
      descripcion: reqForm.descripcion || undefined,
      fechaCompromiso: reqForm.fechaCompromiso || null,
      ...(reqForm.fechaCompromiso && reqForm.cuotas > 1 ? { cuotas: reqForm.cuotas, frecuenciaCuotas: reqForm.frecuenciaCuotas } : {}),
    })
    setRequesting(false)
    if (error) {
      toast({ title: error, variant: "destructive" })
    } else {
      toast({ title: tr("Solicitud enviada — el prestamista recibirá una notificación") })
      setRequestOpen(false)
      setReqForm({ lenderId: "", amount: "", descripcion: "", fechaCompromiso: enDias(15), cuotas: 1, frecuenciaCuotas: freqPorDefecto })
      load()
    }
  }

  // ── Aprobar / rechazar préstamo ────────────────────────────────────────────
  const handleApprove = async (loanId: string, tasaInteres?: number) => {
    setActionId(loanId)
    const { error } = await loansApi.approve(loanId, tasaInteres ?? 0)
    setActionId(null)
    if (error) {
      toast({ title: error, variant: "destructive" })
    } else {
      toast({ title: tr("Préstamo aprobado ✓") })
      load()
    }
  }

  // ── Borrower responde a la contraoferta con interés ────────────────────────
  const handleBorrowerConfirm = async (loanId: string, accept: boolean) => {
    setActionId(loanId)
    const { error } = await loansApi.borrowerConfirm(loanId, accept)
    setActionId(null)
    if (error) {
      toast({ title: error, variant: "destructive" })
    } else {
      const loan = loans.find(l => l.id === loanId)
      toast({ title: accept ? (loan?.sinDesembolso ? tr("Préstamo confirmado — ya llevan juntos el control") : tr("Préstamo aceptado — ya tienes el dinero disponible")) : (loan?.sinDesembolso ? tr("Le avisamos que no es así") : tr("Oferta rechazada")) })
      load()
    }
  }

  const handleRejectLoan = async (loanId: string) => {
    setActionId(loanId)
    const { error } = await loansApi.reject(loanId)
    setActionId(null)
    if (error) {
      toast({ title: error, variant: "destructive" })
    } else {
      toast({ title: tr("Préstamo rechazado") })
      load()
    }
  }

  // ── Registrar abono ────────────────────────────────────────────────────────
  const openPayment = (loan: Loan) => {
    setSelectedLoan(loan)
    setPayForm({ monto: "", nota: "" })
    setPaymentOpen(true)
  }

  const handlePayment = async () => {
    if (!selectedLoan || !payForm.monto || Number(payForm.monto) <= 0) return
    setPaying(true)
    const { error } = await loansApi.payment(selectedLoan.id, Number(payForm.monto), payForm.nota || undefined)
    setPaying(false)
    if (error) {
      toast({ title: error, variant: "destructive" })
    } else {
      toast({ title: tr("Abono registrado — el prestamista debe confirmarlo") })
      setPaymentOpen(false)
      setSelectedLoan(null)
      load()
    }
  }

  // ── Confirmar / rechazar pago ──────────────────────────────────────────────
  const handleConfirmPayment = async (paymentId: string) => {
    setActionId(paymentId)
    const { error } = await loansApi.confirmPayment(paymentId)
    setActionId(null)
    if (error) {
      toast({ title: error, variant: "destructive" })
    } else {
      toast({ title: tr("Pago confirmado ✓") })
      load()
    }
  }

  const handleRejectPayment = async (paymentId: string) => {
    setActionId(paymentId)
    const { error } = await loansApi.rejectPayment(paymentId)
    setActionId(null)
    if (error) {
      toast({ title: error, variant: "destructive" })
    } else {
      toast({ title: tr("Pago rechazado") })
      load()
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-cyclon-lavender" />
        <p className="text-sm">{tr("Cargando préstamos...")}</p>
      </div>
    )
  }

  // Tarjeta de un préstamo (va dentro del grupo de su persona)
  const renderLoan = (loan: Loan) => {
          const isBorrower = loan.borrowerId === myId
          const isLender   = loan.lenderId === myId
          const peer       = isBorrower ? loan.lender : loan.borrower
          const nombrePeer = peer?.nombre.split(" ")[0] ?? tr("la otra persona")
          const tipoTema: TipoGrupo = peer?.id === pareja?.id && pareja ? "PAREJA" : "AMIGOS"
          const paid        = loan.amount > 0 ? ((loan.amount - loan.remainingAmount) / loan.amount) * 100 : 0
          const interes     = selectedLoanId === loan.id ? selectedInterest ?? 0 : 0
          // Una solicitud rechazada sin abonos no tiene nada más que mostrar
          const hayDetalle  = loan.status !== "REJECTED" || (loan.payments ?? []).length > 0
          const isExpanded  = expandedId === loan.id
          const pendingPayments = (loan.payments ?? []).filter(p => p.status === "PENDING_CONFIRMATION")

          return (
            <article key={loan.id} id={`social-item-${loan.id}`} className={cn(tarjetaSocial(tipoTema), "scroll-mt-24 rounded-3xl p-4 transition-shadow", loan.status === "PAID" && "opacity-70", resaltado === loan.id && "ring-2 ring-cyclon-lavender")}>
                {/* Qué fue, cuánto falta y cuándo se paga */}
                <div className="flex items-start gap-3">
                  <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm", isBorrower ? "bg-[#E07A5F]" : "bg-kiri-sage")}>
                    {isBorrower ? <ArrowUpRight className="h-5 w-5" /> : <ArrowDownLeft className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-black leading-tight [overflow-wrap:anywhere]">{loan.descripcion || tr("Préstamo")}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{loan.status === "ACTIVE" ? (isBorrower ? tr("Le debes a {0}", [nombrePeer]) : tr("{0} te debe", [nombrePeer]))
                      : loan.sinDesembolso || loan.status === "PAID" ? (isBorrower ? tr("{0} te prestó", [nombrePeer]) : tr("Le prestaste a {0}", [nombrePeer]))
                        : isBorrower ? tr("Le pediste a {0}", [nombrePeer]) : tr("{0} te pide prestado", [nombrePeer])}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={cn("text-base font-black leading-tight tabular-nums", isBorrower ? "text-orange-700 dark:text-orange-400" : "text-kiri-emerald dark:text-emerald-400")}>{formatAmount(loan.status === "PAID" ? loan.amount : loan.remainingAmount)}</p>
                    {loan.status === "ACTIVE" && loan.remainingAmount < loan.amount && <p className="text-[10px] text-muted-foreground">{tr("de {0}", [formatAmount(loan.amount)])}</p>}
                  </div>
                </div>

                {/* La rama: una hoja por cuota, o el tallo que crece con cada abono */}
                {loan.status === "ACTIVE" && (
                  <div className="mt-3">
                    {(loan.cuotas ?? 1) > 1
                      ? <HojasCuotas total={loan.cuotas ?? 1} pagadas={loan.cuotasPagadas ?? 0} color={isBorrower ? "#E07A5F" : "#40916C"} />
                      : <Enredadera pct={paid} color={isBorrower ? "#E07A5F" : "#40916C"} className="mt-4" />}
                  </div>
                )}
                <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium">
                    {loan.status === "ACTIVE" && ((loan.cuotas ?? 1) > 1 && loan.proximaCuota
                      ? tr("Cuota {0} de {1}: {2}", [loan.proximaCuota.numero, loan.cuotas ?? 1, formatAmount(loan.proximaCuota.monto)])
                      : tr("{0}% pagado", [Math.round(paid)]))}
                  </span>
                  {(() => {
                    // Una sola etiqueta: el estado si no está activo, si no la fecha del próximo pago
                    if (loan.status !== "ACTIVE") {
                      const label = loan.sinDesembolso && (loan.status === "PENDING_APPROVAL" || loan.status === "PENDING_BORROWER_CONFIRMATION") ? tr("Por confirmar") : STATUS_LABEL[loan.status]
                      return <span className={cn("shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold", STATUS_COLOR[loan.status])}>{label}</span>
                    }
                    const est = estadoFecha(loan)
                    return est ? <span className={cn("shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold", est.className)}>{est.label}</span> : null
                  })()}
                </div>

                {/* Lo que espera una respuesta va siempre a la vista */}
                    <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
                      {/* Lender: aprobar / rechazar solicitud pendiente */}
                      {/* Préstamo que ya existía: la otra persona lo registró, aquí se confirma */}
                      {loan.sinDesembolso && loan.creadoPorId !== myId && ((isLender && loan.status === "PENDING_APPROVAL") || (isBorrower && loan.status === "PENDING_BORROWER_CONFIRMATION")) && (
                        <div className="w-full space-y-2">
                          <div className="bg-muted/40 border border-border rounded-2xl p-3 space-y-1">
                            <p className="text-xs font-bold">{tr("{0} registró que {1}", [peer?.nombre.split(" ")[0], isLender ? tr("le prestaste {0}", [formatAmount(loan.amount)]) : tr("te prestó {0}", [formatAmount(loan.amount)])])}</p>
                            <p className="text-[11px] text-muted-foreground">{tr("Es un préstamo que ya tenían: {0}. Confirmarlo no mueve plata de ninguna billetera; desde aquí los abonos quedan registrados para los dos.", [loan.remainingAmount < loan.amount ? tr("ya se abonaron {0} y faltan {1}", [formatAmount(loan.amount - loan.remainingAmount), formatAmount(loan.remainingAmount)]) : tr("falta todo ({0})", [formatAmount(loan.remainingAmount)])])}</p>
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" disabled={actionId === loan.id}
                              onClick={() => isLender ? handleApprove(loan.id, 0) : handleBorrowerConfirm(loan.id, true)}
                              className="h-9 px-4 rounded-xl bg-kiri-emerald text-white font-bold text-xs gap-1">
                              {actionId === loan.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}{" "}{tr("Sí, es correcto")}</Button>
                            <Button size="sm" variant="ghost" disabled={actionId === loan.id}
                              onClick={() => isLender ? handleRejectLoan(loan.id) : handleBorrowerConfirm(loan.id, false)}
                              className="h-9 px-4 rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 font-bold text-xs gap-1">
                              <XCircle className="h-3 w-3" />{" "}{tr("No es así")}</Button>
                          </div>
                        </div>
                      )}

                      {/* Quien lo registró: esperando la confirmación del otro */}
                      {loan.sinDesembolso && loan.creadoPorId === myId && (loan.status === "PENDING_APPROVAL" || loan.status === "PENDING_BORROWER_CONFIRMATION") && (
                        <div className="w-full flex items-center justify-between gap-2 bg-muted/40 rounded-2xl px-3 py-2">
                          <p className="text-[11px] text-muted-foreground">{tr("Esperando que {0} lo confirme.", [peer?.nombre.split(" ")[0]])}</p>
                          <Button size="sm" variant="ghost" disabled={actionId === loan.id}
                            onClick={async () => {
                              setActionId(loan.id)
                              const { error } = await loansApi.cancel(loan.id)
                              setActionId(null)
                              if (error) toast({ title: error, variant: "destructive" })
                              else { toast({ title: tr("Registro retirado") }); load() }
                            }}
                            className="h-7 px-3 rounded-xl text-destructive hover:bg-destructive/10 text-[10px] font-bold">{tr("Retirar")}</Button>
                        </div>
                      )}

                      {isLender && loan.status === "PENDING_APPROVAL" && !loan.sinDesembolso && (
                        <>
                          <div className="w-full space-y-2">
                            {/* Selector de interés */}
                            <p className="text-[11px] text-muted-foreground">{tr("¿Con interés?")}</p>
                            <div className="flex items-center gap-1.5">
                              {[0, 5, 10, 15, 20].map(pct => (
                                <button
                                  key={pct}
                                  type="button"
                                  aria-pressed={interes === pct}
                                  onClick={() => { setSelectedInterest(pct); setSelectedLoanId(loan.id) }}
                                  className={cn(
                                    "h-9 flex-1 rounded-xl text-[11px] font-bold border transition-colors",
                                    interes === pct
                                      ? "border-kiri-emerald bg-kiri-emerald/10 text-kiri-emerald"
                                      : "border-muted text-muted-foreground hover:border-kiri-emerald/30"
                                  )}
                                >
                                  {pct}%
                                </button>
                              ))}
                            </div>
                            {/* Preview del monto con interés */}
                            {interes > 0 && (
                              <p className="text-[11px] text-kiri-emerald pl-1">{tr("Recibirás: {0}{1}", [formatAmount(Number(loan.amount) + Math.round(Number(loan.amount) * (interes / 100))), tr(" (+{0} interés)", [formatAmount(Math.round(Number(loan.amount) * (interes / 100)))])])}</p>
                            )}
                            {/* Botones de acción */}
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                disabled={actionId === loan.id}
                                onClick={() => handleApprove(loan.id, interes)}
                                className="h-10 flex-1 px-4 rounded-xl bg-kiri-emerald text-white font-bold text-xs gap-1 disabled:opacity-40"
                              >
                                {actionId === loan.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}{tr("Prestarle {0}", [formatAmount(loan.amount)])}</Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={actionId === loan.id}
                                onClick={() => handleRejectLoan(loan.id)}
                                className="h-9 px-4 rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 font-bold text-xs gap-1"
                              >
                                <XCircle className="h-3 w-3" />{tr("Rechazar")}</Button>
                            </div>
                          </div>
                        </>
                      )}

                      {/* Abonos que me dicen que hicieron: se confirman aquí mismo */}
                      {isLender && pendingPayments.map(p => (
                        <div key={p.id} className="w-full rounded-2xl border border-amber-500/35 bg-[#FFF8E8] p-3 dark:bg-amber-500/10">
                          <p className="text-xs">{tr("{0} dice que te abonó {1}", [nombrePeer, formatAmount(p.monto)])}{p.nota && ` · "${p.nota}"`}</p>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            <Button size="sm" disabled={actionId === p.id} onClick={() => handleConfirmPayment(p.id)} className="h-9 gap-1 rounded-xl bg-kiri-emerald text-xs font-bold text-white">
                              {actionId === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}{tr("Sí, me llegó")}</Button>
                            <Button size="sm" variant="ghost" disabled={actionId === p.id} onClick={() => handleRejectPayment(p.id)} className="h-9 rounded-xl text-xs font-bold text-destructive hover:bg-destructive/10 hover:text-destructive">{tr("No me llegó")}</Button>
                          </div>
                        </div>
                      ))}
                      {isBorrower && pendingPayments.length > 0 && (
                        <p className="w-full rounded-xl bg-amber-500/10 px-3 py-2 text-[11px]">{tr("Esperando que {0} confirme tu abono de {1}.", [nombrePeer, formatAmount(pendingPayments.reduce((a, p) => a + p.monto, 0))])}</p>
                      )}
                      {isLender && loan.status === "ACTIVE" && pendingPayments.length === 0 && (
                        <Button variant="ghost" disabled={actionId === loan.id} onClick={() => recordar(loan)} className={cn("h-10 w-full gap-1.5 rounded-2xl text-xs font-bold", TEMA_GRUPO[tipoTema].suave)}>
                          {actionId === loan.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}{tr("Recordarle el pago")}</Button>
                      )}

                      {/* Borrower: cancelar solicitud pendiente */}
                      {isBorrower && loan.status === "PENDING_APPROVAL" && !loan.sinDesembolso && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={actionId === loan.id}
                          onClick={async () => {
                            setActionId(loan.id)
                            const { error } = await loansApi.cancel(loan.id)
                            setActionId(null)
                            if (error) toast({ title: error, variant: "destructive" })
                            else { toast({ title: tr("Solicitud cancelada") }); load() }
                          }}
                          className="h-9 px-4 rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 font-bold text-xs gap-1"
                        >
                          <XCircle className="h-3 w-3" />{tr("Cancelar solicitud")}</Button>
                      )}

                      {/* Borrower: responder a la contraoferta de interés del prestamista —
                          antes esta pantalla no existía en ningún lado: el préstamo quedaba
                          en PENDING_BORROWER_CONFIRMATION para siempre, con el backend listo
                          para aceptar/rechazar pero sin ningún botón que lo llamara. */}
                      {isBorrower && loan.status === "PENDING_BORROWER_CONFIRMATION" && !loan.sinDesembolso && (
                        <div className="w-full space-y-2">
                          <div className="bg-cyclon-lavender/5 border border-cyclon-lavender/20 rounded-2xl p-3 space-y-1">
                            <p className="text-xs font-bold text-cyclon-lavender">{tr("{0} quiere prestarte con {1}% de interés", [peer?.nombre, loan.tasaInteres ?? 0])}</p>
                            <p className="text-[11px] text-muted-foreground">{tr("Pediste {0} — con ese interés tendrías que devolver {1}{2}.", [formatAmount(loan.montoOriginal ?? loan.amount), formatAmount(loan.amount), loan.tasaInteres ? tr(" (+{0} de interés)", [formatAmount(loan.amount - (loan.montoOriginal ?? loan.amount))]) : ""])}</p>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              disabled={actionId === loan.id}
                              onClick={() => handleBorrowerConfirm(loan.id, true)}
                              className="h-9 px-4 rounded-xl bg-kiri-emerald text-white font-bold text-xs gap-1"
                            >
                              {actionId === loan.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}{tr("Aceptar")}</Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={actionId === loan.id}
                              onClick={() => handleBorrowerConfirm(loan.id, false)}
                              className="h-9 px-4 rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 font-bold text-xs gap-1"
                            >
                              <XCircle className="h-3 w-3" />{tr("Me parece mucho, rechazar")}</Button>
                          </div>
                        </div>
                      )}

                      {/* Borrower: registrar abono si está ACTIVE */}
                      {isBorrower && loan.status === "ACTIVE" && (
                        <Button onClick={() => openPayment(loan)} className={cn("h-11 w-full gap-2 rounded-2xl text-sm font-bold shadow-md", TEMA_GRUPO[tipoTema].boton)}>
                          <Coins className="h-4 w-4" />{tr("Registrar abono")}</Button>
                      )}
                    </div>

                {hayDetalle && <button type="button" aria-expanded={isExpanded} onClick={() => setExpandedId(isExpanded ? null : loan.id)}
                  className="mt-2 flex w-full items-center justify-center gap-1 py-1 text-xs font-bold text-muted-foreground hover:text-foreground">
                  {isExpanded ? tr("Ocultar detalle") : tr("Ver detalle")}<ChevronDown className={cn("h-4 w-4 transition-transform", isExpanded && "rotate-180")} />
                </button>}
                {isExpanded && (
                  <div className="space-y-3 pt-2 animate-in fade-in slide-in-from-top-1 duration-200">

                    {/* Historial de pagos */}
                    {(loan.payments ?? []).length > 0 && (
                      <div>
                        <p className="mb-2 text-xs font-black">{tr("Historial de abonos")}</p>
                        <ul className="relative space-y-2.5 before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-0.5 before:rounded-full before:bg-[#2D6A4F]/15 dark:before:bg-white/10">
                          {(loan.payments ?? []).map(p => (
                            <li key={p.id} className="relative flex items-center gap-2.5 text-xs">
                              <span className={cn("z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-white text-white dark:border-card", p.status === "CONFIRMED" ? "bg-kiri-sage" : p.status === "REJECTED" ? "bg-destructive" : "bg-amber-500")}>
                                {p.status === "CONFIRMED" ? <Check className="h-3 w-3" /> : p.status === "REJECTED" ? <XCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                              </span>
                              <div className="min-w-0 flex-1 leading-snug">
                                <p className="font-bold">{PAYMENT_STATUS_LABEL[p.status]}</p>
                                <p className="text-[10px] text-muted-foreground [overflow-wrap:anywhere]">{new Date(p.createdAt).toLocaleDateString(localeFecha(), { day: "numeric", month: "short" })}{p.nota && ` · ${p.nota}`}</p>
                              </div>
                              <span className="font-black tabular-nums">{formatAmount(p.monto)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Préstamo grupal: con quién más se pidió */}
                    {loan.grupoId && (() => {
                      const otros = loans.filter(x => x.grupoId === loan.grupoId && x.id !== loan.id)
                        .map(x => (isBorrower ? x.lender?.nombre : x.borrower?.nombre)?.split(" ")[0]).filter(Boolean)
                      return otros.length > 0 ? (
                        <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 shrink-0" />{tr("Préstamo grupal: también {0}", [otros.join(", ")])}
                          {loan.grupoTipo && <span className="text-[9px] font-bold rounded-full bg-muted px-1.5 py-px">{ETIQUETA_GRUPO[loan.grupoTipo]}</span>}
                        </p>
                      ) : null
                    })()}

                    {/* Info extra */}
                    {loan.status !== "PAID" && loan.status !== "REJECTED" && (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span className="flex-1">
                          {(loan.cuotas ?? 1) > 1 && loan.proximaCuota
                            ? tr("Cuota {0} de {1}: {2} el {3} · faltan {4}", [loan.proximaCuota.numero, loan.cuotas ?? 1, formatAmount(loan.proximaCuota.monto), loan.proximaCuota.fecha ? fmtFecha(loan.proximaCuota.fecha) : "—", formatAmount(loan.remainingAmount)])
                            : loan.fechaCompromiso
                            ? tr("{0} el {1} · pendiente {2}", [isBorrower ? tr("Pagas") : tr("Te paga"), fmtFecha(loan.fechaCompromiso), formatAmount(loan.remainingAmount)])
                            : loan.dueDate
                              ? tr("Vence: {0}", [loan.dueDate])
                              : tr("Sin fecha de pago · pendiente {0}", [formatAmount(loan.remainingAmount)])}
                        </span>
                        <button
                          type="button"
                          onClick={() => abrirFecha(loan)}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-cyclon-lavender hover:underline shrink-0"
                        >
                          <CalendarClock className="h-3 w-3" /> {loan.fechaCompromiso ? tr("Fecha o cuotas") : tr("Poner fecha")}
                        </button>
                      </div>
                    )}

                    {/* Subir o bajar el valor (me prestó más / corrección) */}
                    {loan.status === "ACTIVE" && (
                      <button
                        type="button"
                        onClick={() => setAjusteLoan(loan)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-2 text-[11px] font-bold text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                      >
                        <PencilLine className="h-3.5 w-3.5" />{" "}{isLender ? tr("Editar valor (presté más o corregir)") : tr("Editar valor (me prestó más)")}
                      </button>
                    )}

                    {isLender && loan.status === "ACTIVE" && pendingPayments.length === 0 && (
                      <button type="button" onClick={() => setCancelLoanId(loan.id)} className="flex w-full items-center justify-center gap-1.5 py-1 text-[11px] font-bold text-muted-foreground hover:text-foreground">
                        <Check className="h-3.5 w-3.5" />{tr("Darlo por saldado")}
                      </button>
                    )}

                    {/* Eliminar préstamo pagado */}
                    {loan.status === "PAID" && (
                      <p className="text-[11px] text-muted-foreground text-center pt-1">{tr("Este préstamo se eliminará automáticamente en 3 días.")}</p>
                    )}
                  </div>
                )}
            </article>
          )
  }

  return (
    <div className="space-y-4">
      {/* La rama se inclina hacia lo que pesa más */}
      {(totalDebo > 0 || totalMeDeben > 0) && (
        <div className={tarjetaSocial("AMIGOS")}>
          <div className="relative h-32"><PaisajeGrupo tipo="AMIGOS" /><RamaBalanza debo={totalDebo} meDeben={totalMeDeben} className="absolute inset-x-0 bottom-0 mx-auto h-[122px]" /></div>
          <div className="grid grid-cols-2 divide-x divide-border/60 py-3 text-center">
            <div><p className="text-[11px] text-muted-foreground">{tr("Debes")}</p><p className="text-lg font-black tabular-nums text-orange-700 dark:text-orange-400">{formatAmount(totalDebo)}</p></div>
            <div><p className="text-[11px] text-muted-foreground">{tr("Te deben")}</p><p className="text-lg font-black tabular-nums text-kiri-emerald dark:text-emerald-400">{formatAmount(totalMeDeben)}</p></div>
          </div>
        </div>
      )}

      {/* ── Solicitar nuevo préstamo / registrar uno que ya existía ── */}
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => setRequestOpen(true)} disabled={acceptedConnections.length === 0}
          className="h-12 gap-1.5 rounded-2xl bg-kiri-emerald px-2 text-xs font-bold text-white shadow-md hover:bg-kiri-emerald/90"><Plus className="h-4 w-4 shrink-0" />{tr("Pedir prestado")}</Button>
        <Button onClick={() => { setExForm(formExistenteVacio); setExistenteOpen(true) }} disabled={acceptedConnections.length === 0} variant="ghost"
          className="h-12 gap-1.5 whitespace-normal rounded-2xl bg-kiri-emerald/10 px-2 text-xs font-bold leading-tight text-kiri-emerald hover:bg-kiri-emerald/20 dark:text-emerald-300"><History className="h-4 w-4 shrink-0" />{tr("Anotar uno que ya existe")}</Button>
      </div>

      {acceptedConnections.length === 0 && (
        <p className="text-xs text-muted-foreground text-center">{tr("Necesitas al menos una conexión activa para solicitar préstamos.")}</p>
      )}

      {loans.length === 0 ? (
        <VacioSocial dibujo={<RamaBalanza debo={0} meDeben={0} className="h-[122px]" />} titulo={tr("Sin préstamos registrados")} texto={tr("Pide o anota lo que se prestan. Los dos ven cuánto falta y cuándo se paga.")} />
      ) : (
        gruposPrestamos.map(g => {
          const activos = g.items.filter(l => l.status === "ACTIVE")
          const debo = activos.filter(l => l.borrowerId === myId).reduce((s, l) => s + l.remainingAmount, 0)
          const meDeben = activos.filter(l => l.lenderId === myId).reduce((s, l) => s + l.remainingAmount, 0)
          const neto = meDeben - debo
          return (
            <GrupoDePersona key={g.persona.id} persona={g.persona} yo={yo} esPareja={!!pareja && g.persona.id === pareja.id} abierto={abiertas.has(g.persona.id)} onToggle={() => alternar(g.persona.id)}
              resumen={g.items.length === 1 ? tr("1 préstamo") : tr("{0} préstamos", [g.items.length])} porRevisar={g.items.filter(l => esperaMiRespuesta(l, myId)).length}
              detalle={neto === 0 ? (activos.length ? { texto: tr("A paz y salvo"), tono: "neutro" } : undefined) : neto < 0 ? { texto: tr("Le debes {0}", [formatAmount(-neto)]), tono: "debo" } : { texto: tr("Te debe {0}", [formatAmount(neto)]), tono: "me-deben" }}>
              {g.items.map(renderLoan)}
            </GrupoDePersona>
          )
        })
      )}

      {/* ════ Modal Ajustar valor del préstamo ════ */}
      <AjustarMontoDialog
        open={!!ajusteLoan}
        onClose={() => setAjusteLoan(null)}
        titulo={tr("Editar valor del préstamo")}
        etiquetaActual={tr("Falta por pagar")}
        actual={ajusteLoan?.remainingAmount ?? 0}
        permitirDisminuir={!!ajusteLoan && ajusteLoan.lenderId === myId}
        avisoNoDisminuir={tr("Para bajar lo que debes, registra un abono y quien te prestó lo confirma.")}
        textoAumentar={ajusteLoan?.lenderId === myId ? tr("Presté más") : tr("Me prestó más")}
        textoDisminuir={tr("Bajar")}
        conNota
        casilla={t => t !== "aumentar" ? null : ajusteLoan?.lenderId === myId ? tr("Esta plata salió de mi saldo en Kiri") : tr("Esta plata entró a mi saldo en Kiri")}
        onConfirmar={async (tipo, monto, { nota, casilla }) => {
          if (!ajusteLoan) return false
          const { error } = await loansApi.ajustar(ajusteLoan.id, { tipo, monto, nota, enMiSaldo: casilla })
          if (error) { toast({ title: error, variant: "destructive" }); return false }
          toast({ title: tipo === "aumentar" ? tr("Sumaste {0} al préstamo", [formatAmount(monto)]) : tr("Bajaste {0} del préstamo", [formatAmount(monto)]), description: tr("Le avisamos a la otra persona.") })
          if (casilla) window.dispatchEvent(new Event("kiri:wallet-updated"))
          load()
          return true
        }}
      />

      {/* ════ Modal Cambiar fecha de pago ════ */}
      <Dialog open={!!fechaLoan} onOpenChange={v => { if (!v) setFechaLoan(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-cyclon-lavender" />{" "}{tr("Fecha y cuotas")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{fechaCuotas.cuotas > 1 ? tr("Primera cuota") : tr("Fecha de pago")}</Label>
              <SelectorFecha value={fechaValue} onChange={setFechaValue} />
            </div>
            {fechaValue && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">{tr("¿En cuántas cuotas? (lo que falta: {0})", [formatAmount(fechaLoan?.remainingAmount ?? 0)])}</Label>
                <SelectorCuotas cuotas={fechaCuotas.cuotas} frecuencia={fechaCuotas.frecuencia} monto={fechaLoan?.remainingAmount ?? 0} primera={fechaValue} formatAmount={formatAmount}
                  onChange={(c, f) => setFechaCuotas({ cuotas: c, frecuencia: f })} />
              </div>
            )}
            <p className="text-[10px] text-muted-foreground">{tr("La otra persona recibe un aviso con el cambio, y Kiri les recuerda cada pago.")}</p>
          </div>
          <DialogFooter className="gap-2">
            {fechaLoan?.fechaCompromiso && (
              <Button variant="ghost" onClick={() => setFechaValue("")} className="rounded-xl text-xs">{tr("Quitar fecha")}</Button>
            )}
            <Button onClick={guardarFecha} disabled={guardandoFecha} className="rounded-xl bg-cyclon-lavender text-white font-bold px-6">
              {guardandoFecha ? <Loader2 className="h-4 w-4 animate-spin" /> : tr("Guardar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ════ Modal Solicitar préstamo ════ */}
      <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Coins className="h-5 w-5 text-cyclon-lavender" />{" "}{tr("Solicitar préstamo")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-1">
            {conexiones.length >= 2 && (
              <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-muted/40 p-1">
                {[false, true].map(v => (
                  <button key={String(v)} type="button" onClick={() => setVarios(v)}
                    className={cn("h-8 rounded-xl text-[11px] font-bold transition-colors", varios === v ? "bg-card shadow-sm text-foreground" : "text-muted-foreground")}>
                    {v ? tr("A varias personas") : tr("A una persona")}
                  </button>
                ))}
              </div>
            )}
            {varios ? (
              <div className="space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
                <SelectorTipoGrupo
                  value={tipoGrupo}
                  tipos={["AMIGOS", "FAMILIA"]}
                  onChange={t => {
                    setTipoGrupo(t)
                    // Quien ya no cabe en el tipo sale de la lista
                    setMontosGrupo(m => Object.fromEntries(Object.entries(m).filter(([id]) => {
                      const p = conexiones.find(x => x.id === id)
                      return p ? cabeEnGrupo(t, p.rol) : false
                    })))
                  }}
                />
                <Label className="text-xs font-bold">{tr("¿Quiénes y cuánto pone cada uno?")}</Label>
                <div className="flex flex-wrap gap-1.5">
                  {familiares.map(p => {
                    const on = p.id in montosGrupo
                    return (
                      <button key={p.id} type="button"
                        onClick={() => setMontosGrupo(m => { const n = { ...m }; if (on) delete n[p.id]; else n[p.id] = ""; return n })}
                        className={cn("inline-flex items-center gap-1 rounded-full border-2 px-3 py-1 text-[11px] font-bold transition-all duration-200 animate-in fade-in zoom-in-95",
                          on ? "border-cyclon-lavender bg-cyclon-lavender/10 text-cyclon-lavender scale-105" : "border-muted text-muted-foreground")}>
                        {p.rol === "PARTNER" ? <Heart className="h-3 w-3" /> : p.rol === "FAMILY" ? <Home className="h-3 w-3" /> : null}
                        {p.nombre.split(" ")[0]}
                      </button>
                    )
                  })}
                </div>
                {familiares.filter(p => p.id in montosGrupo).map(p => (
                  <div key={p.id} className="flex items-center gap-2">
                    <span className="w-24 text-xs font-bold truncate">{p.nombre.split(" ")[0]}</span>
                    <MoneyInput value={montosGrupo[p.id]} onChange={v => setMontosGrupo(m => ({ ...m, [p.id]: v }))} className="h-10 rounded-xl font-bold flex-1" placeholder="0" />
                  </div>
                ))}
                <p className="text-[10px] text-muted-foreground">
                  {Object.keys(montosGrupo).length < 2
                    ? tr("Escoge al menos dos personas.")
                    : tr("En total {0}. A cada uno le llega su propia solicitud y le pagas aparte.", [formatAmount(totalGrupo)])}
                </p>
              </div>
            ) : (
            <>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Prestamista")}</Label>
              <Select value={reqForm.lenderId} onValueChange={v => setReqForm(f => ({ ...f, lenderId: v }))}>
                <SelectTrigger className="h-11 rounded-2xl">
                  <SelectValue placeholder={tr("¿A quién le solicitas?")} />
                </SelectTrigger>
                <SelectContent>
                  {acceptedConnections.map(conn => {
                    const peer = conn.requesterId === myId ? conn.addressee! : conn.requester!
                    return (
                      <SelectItem key={peer.id} value={peer.id}>
                        {peer.nombre}
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Monto")}</Label>
              <MoneyInput
                value={reqForm.amount}
                onChange={v => setReqForm(f => ({ ...f, amount: v }))}
                className="h-11 rounded-2xl font-bold"
                placeholder="0"
              />
            </div>
            </>
            )}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Descripción (opcional)")}</Label>
              <Input
                placeholder={tr("Ej: Para emergencia médica")}
                value={reqForm.descripcion}
                onChange={e => setReqForm(f => ({ ...f, descripcion: e.target.value }))}
                className="h-11 rounded-2xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{reqForm.cuotas > 1 ? tr("¿Cuándo pagas la primera cuota?") : tr("¿Cuándo lo pagarás?")}</Label>
              <SelectorFecha value={reqForm.fechaCompromiso} onChange={v => setReqForm(f => ({ ...f, fechaCompromiso: v }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("¿En cuántas cuotas?")}</Label>
              <SelectorCuotas cuotas={reqForm.cuotas} frecuencia={reqForm.frecuenciaCuotas} monto={montoSolicitud} primera={reqForm.fechaCompromiso} formatAmount={formatAmount}
                onChange={(c, f) => setReqForm(x => ({ ...x, cuotas: c, frecuenciaCuotas: f }))} />
              <p className="text-[10px] text-muted-foreground">{tr("A los dos les avisamos un día antes de cada pago, el día y si se atrasa.")}</p>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setRequestOpen(false)} className="rounded-xl">{tr("Cancelar")}</Button>
            <Button
              disabled={!solicitudValida || requesting}
              onClick={handleRequest}
              className="rounded-xl bg-cyclon-lavender text-white font-bold px-6"
            >
              {requesting ? <Loader2 className="h-4 w-4 animate-spin" /> : tr("Enviar solicitud")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ════ Modal Préstamo que ya existía ════ */}
      <Dialog open={existenteOpen} onOpenChange={setExistenteOpen}>
        <DialogContent className="max-w-sm max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-cyclon-lavender" />{" "}{tr("Préstamo que ya tenían")}</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground -mt-2">{tr("Para una plata que se prestó antes (aunque ya se haya gastado).")}{" "}<strong className="text-foreground">{tr("No se mueve plata de ninguna billetera")}</strong>{tr(": solo queda el registro para que los dos lleven el control de los abonos.")}</p>
          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("¿Con quién?")}</Label>
              <Select value={exForm.otroId} onValueChange={v => setExForm(f => ({ ...f, otroId: v }))}>
                <SelectTrigger className="h-11 rounded-2xl"><SelectValue placeholder={tr("Elige a la persona")} /></SelectTrigger>
                <SelectContent>
                  {acceptedConnections.map(conn => {
                    const p = conn.requesterId === myId ? conn.addressee! : conn.requester!
                    return <SelectItem key={p.id} value={p.id}>{p.nombre}</SelectItem>
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {([["yo_preste", tr("Yo le presté"), ArrowDownLeft], ["me_prestaron", tr("Me prestó"), ArrowUpRight]] as const).map(([v, label, Icono]) => (
                <button key={v} type="button" onClick={() => setExForm(f => ({ ...f, rol: v }))}
                  className={cn("h-11 rounded-xl text-xs font-bold border-2 flex items-center justify-center gap-1.5 transition-colors",
                    exForm.rol === v ? "border-cyclon-lavender bg-cyclon-lavender/10 text-cyclon-lavender" : "border-muted text-muted-foreground")}>
                  <Icono className="h-3.5 w-3.5" /> {label}
                </button>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("¿Cuánto se prestó?")}</Label>
              <MoneyInput value={exForm.monto} onChange={v => setExForm(f => ({ ...f, monto: v }))} className="h-11 rounded-2xl font-bold" placeholder="0" />
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={exForm.abonado} onChange={e => setExForm(f => ({ ...f, abonado: e.target.checked }))} className="accent-kiri-emerald h-4 w-4" />{tr("Ya se ha abonado una parte")}</label>
            {exForm.abonado && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">{tr("¿Cuánto falta por pagar hoy?")}</Label>
                <MoneyInput value={exForm.pendiente} onChange={v => setExForm(f => ({ ...f, pendiente: v }))} className="h-11 rounded-2xl font-bold" placeholder="0" />
                {exMonto > 0 && exPendiente > exMonto && <p className="text-xs text-destructive font-bold">{tr("No puede ser más de lo que se prestó.")}</p>}
                {exMonto > 0 && exPendiente > 0 && exPendiente <= exMonto && <p className="text-[10px] text-muted-foreground">{tr("Ya se abonaron {0}.", [formatAmount(exMonto - exPendiente)])}</p>}
              </div>
            )}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{tr("Descripción (opcional)")}</Label>
              <Input placeholder={tr("Ej: Lo del arreglo del carro")} value={exForm.descripcion} onChange={e => setExForm(f => ({ ...f, descripcion: e.target.value }))} className="h-11 rounded-2xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">{exForm.cuotas > 1 ? tr("¿Cuándo es la primera cuota?") : tr("¿Cuándo se paga? (opcional)")}</Label>
              <SelectorFecha value={exForm.fechaCompromiso} onChange={v => setExForm(f => ({ ...f, fechaCompromiso: v }))} />
            </div>
            {exForm.fechaCompromiso && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">{tr("¿En cuántas cuotas?")}</Label>
                <SelectorCuotas cuotas={exForm.cuotas} frecuencia={exForm.frecuenciaCuotas} monto={exPendiente} primera={exForm.fechaCompromiso} formatAmount={formatAmount}
                  onChange={(c, f) => setExForm(x => ({ ...x, cuotas: c, frecuenciaCuotas: f }))} />
              </div>
            )}
            {exOtro && <p className="text-[10px] text-muted-foreground">{tr("Le llegará un aviso a {0} para que lo confirme.", [exOtro.nombre.split(" ")[0]])}</p>}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setExistenteOpen(false)} className="rounded-xl">{tr("Cancelar")}</Button>
            <Button disabled={!exValido || registrando} onClick={handleExistente} className="rounded-xl bg-cyclon-lavender text-white font-bold px-6">
              {registrando ? <Loader2 className="h-4 w-4 animate-spin" /> : tr("Registrar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ════ Modal Registrar abono ════ */}
      <Dialog open={paymentOpen} onOpenChange={v => { setPaymentOpen(v); if (!v) setSelectedLoan(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Coins className="h-5 w-5 text-kiri-emerald" />{" "}{tr("Registrar abono")}</DialogTitle>
          </DialogHeader>
          {selectedLoan && (
            <div className="space-y-4 py-1">
              <div className="bg-muted/50 rounded-2xl p-3 space-y-1">
                <p className="text-xs text-muted-foreground">{tr("Préstamo con {0}", [selectedLoan.lender?.nombre])}</p>
                <p className="font-bold">{tr("Pendiente:")}{" "}<span className="text-cyclon-pink">{formatAmount(selectedLoan.remainingAmount)}</span>
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-2 pb-1">
                  <button type="button" onClick={() => setPayForm(f => ({ ...f, monto: String(selectedLoan.remainingAmount) }))}
                    className={cn("rounded-2xl border-2 px-3 py-2 text-left transition-colors", Number(payForm.monto) === selectedLoan.remainingAmount ? "border-emerald-500 bg-emerald-500/10" : "border-border hover:border-emerald-500/50")}>
                    <p className="text-[10px] font-bold text-muted-foreground">{tr("Pago total")}</p>
                    <p className="text-sm font-black tabular-nums">{formatAmount(selectedLoan.remainingAmount)}</p>
                  </button>
                  <button type="button" onClick={() => setPayForm(f => ({ ...f, monto: "" }))}
                    className={cn("rounded-2xl border-2 px-3 py-2 text-left transition-colors", Number(payForm.monto) !== selectedLoan.remainingAmount ? "border-cyclon-lavender bg-cyclon-lavender/10" : "border-border hover:border-cyclon-lavender/50")}>
                    <p className="text-[10px] font-bold text-muted-foreground">{tr("Otro valor")}</p>
                    <p className="text-sm font-black">{tr("Tú decides")}</p>
                  </button>
                </div>
                <Label className="text-xs font-bold">{tr("Monto del abono")}</Label>
                <Input
                  type="number"
                  placeholder="0.00"
                  value={payForm.monto}
                  max={selectedLoan.remainingAmount}
                  onChange={e => setPayForm(f => ({ ...f, monto: e.target.value }))}
                  className="h-11 rounded-2xl"
                />
                {payForm.monto && Number(payForm.monto) > selectedLoan.remainingAmount && (
                  <p className="text-xs text-destructive font-bold">{tr("El monto supera el saldo pendiente.")}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">{tr("Nota (opcional)")}</Label>
                <Input
                  placeholder={tr("Ej: Transferencia del 15")}
                  value={payForm.nota}
                  onChange={e => setPayForm(f => ({ ...f, nota: e.target.value }))}
                  className="h-11 rounded-2xl"
                />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setPaymentOpen(false)} className="rounded-xl">{tr("Cancelar")}</Button>
            <Button
              disabled={
                !payForm.monto ||
                Number(payForm.monto) <= 0 ||
                (!!selectedLoan && Number(payForm.monto) > selectedLoan.remainingAmount) ||
                paying
              }
              onClick={handlePayment}
              className="rounded-xl bg-kiri-emerald text-white font-bold px-6"
            >
              {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : tr("Enviar abono")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ════ Dar por saldado ════ */}
      <Dialog open={!!cancelLoanId} onOpenChange={v => { if (!v) { setCancelLoanId(null); setCancelReason("") } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{tr("¿Darlo por saldado?")}</DialogTitle>
            <DialogDescription>{tr("{0} ya no te debe los {1} que faltan. No mueve plata de ninguna billetera y le avisamos.", [porSaldar?.borrower?.nombre.split(" ")[0] ?? "", formatAmount(porSaldar?.remainingAmount ?? 0)])}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-1">
            {[tr("Ya me pagó por fuera de Kiri"), tr("Le perdono lo que falta"), tr("Lo aprobé por error")].map(motivo => (
              <button key={motivo} type="button" aria-pressed={cancelReason === motivo} onClick={() => setCancelReason(motivo)}
                className={cn("w-full rounded-xl border-2 p-3 text-left text-xs font-bold transition-colors", cancelReason === motivo ? "border-kiri-emerald bg-kiri-emerald/5 text-kiri-emerald dark:text-emerald-300" : "border-muted text-muted-foreground")}>{motivo}</button>
            ))}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setCancelLoanId(null)} className="rounded-xl">{tr("Volver")}</Button>
            <Button disabled={!cancelReason || !porSaldar || actionId === cancelLoanId} className="rounded-xl bg-kiri-emerald px-6 font-bold text-white" onClick={async () => {
              if (!porSaldar) return
              setActionId(porSaldar.id)
              const { error } = await loansApi.ajustar(porSaldar.id, { tipo: "disminuir", monto: porSaldar.remainingAmount, nota: cancelReason })
              setActionId(null)
              if (error) { toast({ title: error, variant: "destructive" }); return }
              toast({ title: tr("Préstamo saldado"), description: tr("Le avisamos a la otra persona."), tono: "exito" })
              setCancelLoanId(null); setCancelReason("")
              load()
            }}>{tr("Sí, quedó saldado")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
