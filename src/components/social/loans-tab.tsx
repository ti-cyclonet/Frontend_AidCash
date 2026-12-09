"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import {
  Coins, Plus, Check, XCircle, Loader2, ChevronDown, ChevronUp,
  ArrowUpRight, ArrowDownLeft, Clock, AlertCircle, CalendarClock, History, PencilLine, Users, Heart, Home,
} from "lucide-react"
import { MoneyInput } from "@/components/ui/money-input"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { loansApi, userApi } from "@/lib/api-client"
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
  const { formatAmount, incomeFrequency } = useAppContext()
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
  const [cancelCustom, setCancelCustom] = useState("")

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
  const load = useCallback(async () => {
    setLoading(true)
    const { data, error } = await loansApi.list()
    if (error || !data) {
      toast({ title: tr("Error al cargar préstamos"), variant: "destructive" })
    } else {
      setLoans(data.loans as unknown as Loan[])
    }
    setLoading(false)
  }, [toast])

  useEffect(() => { load() }, [load])

  // ── Agrupados por persona: primero los nombres, al tocar uno se despliegan ──
  const gruposPrestamos = useMemo(() => agruparPorPersona(
    loans,
    l => { const p = l.borrowerId === myId ? l.lender : l.borrower; return p ? { id: p.id, nombre: p.nombre, avatarUrl: p.avatarUrl } : null },
    { id: "?", nombre: tr("Otra persona") },
  ), [loans, myId])
  const { abiertas, alternar, abrir } = usePersonasAbiertas()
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
          const paid        = loan.amount > 0 ? ((loan.amount - loan.remainingAmount) / loan.amount) * 100 : 0
          const isExpanded  = expandedId === loan.id
          const pendingPayments = (loan.payments ?? []).filter(p => p.status === "PENDING_CONFIRMATION")

          return (
            <Card key={loan.id} id={`social-item-${loan.id}`} className={cn("border-none bg-card rounded-3xl shadow-sm overflow-hidden scroll-mt-24 transition-shadow", loan.status === "PAID" && "opacity-60", resaltado === loan.id && "ring-2 ring-cyclon-lavender")}>
              <CardContent className="p-0">
                {/* Header */}
                <button
                  className="w-full p-4 flex items-center gap-3 text-left hover:bg-muted/30 transition-colors"
                  onClick={() => setExpandedId(isExpanded ? null : loan.id)}
                >
                  {/* El nombre ya está en el grupo de la persona: aquí va qué fue, cuánto falta y cuándo se paga */}
                  <div className={cn(
                    "h-9 w-9 rounded-xl flex items-center justify-center shrink-0",
                    isBorrower ? "bg-cyclon-pink/10" : "bg-cyclon-sky/10"
                  )}>
                    {isBorrower
                      ? <ArrowUpRight className="h-4 w-4 text-cyclon-pink" />
                      : <ArrowDownLeft className="h-4 w-4 text-cyclon-sky" />
                    }
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-sm truncate flex items-center gap-1.5">
                        <span className="truncate">{loan.descripcion || (isBorrower ? tr("Le debo a {0}", [peer?.nombre.split(" ")[0]]) : tr("Me debe {0}", [peer?.nombre.split(" ")[0]]))}</span>
                        {pendingPayments.length > 0 && <AlertCircle className="h-3.5 w-3.5 text-yellow-500 shrink-0" />}
                        {isBorrower && loan.status === "PENDING_BORROWER_CONFIRMATION" && <AlertCircle className="h-3.5 w-3.5 text-cyclon-lavender shrink-0" />}
                      </p>
                      <p className={cn("text-sm font-black tabular-nums shrink-0", isBorrower ? "text-cyclon-pink" : "text-cyclon-sky")}>{formatAmount(loan.remainingAmount)}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="truncate">
                        {(loan.cuotas ?? 1) > 1 && loan.proximaCuota
                          ? tr("Cuota {0}/{1} · {2}", [loan.proximaCuota.numero, loan.cuotas ?? 1, formatAmount(loan.proximaCuota.monto)])
                          : loan.status === "ACTIVE" && loan.remainingAmount < loan.amount
                            ? tr("de {0}", [formatAmount(loan.amount)])
                            : isBorrower ? tr("Le debes") : tr("Te debe")}
                      </span>
                      {(() => {
                        // Una sola etiqueta: el estado si no está activo, si no la fecha del próximo pago
                        if (loan.status !== "ACTIVE") {
                          const label = loan.sinDesembolso && (loan.status === "PENDING_APPROVAL" || loan.status === "PENDING_BORROWER_CONFIRMATION") ? tr("Por confirmar") : STATUS_LABEL[loan.status]
                          return <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-lg whitespace-nowrap shrink-0", STATUS_COLOR[loan.status])}>{label}</span>
                        }
                        const est = estadoFecha(loan)
                        return est ? <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-lg whitespace-nowrap shrink-0", est.className)}>{est.label}</span> : null
                      })()}
                    </div>
                    {loan.status === "ACTIVE" && (
                      <Progress value={paid} className="h-1 bg-muted" indicatorClassName={cn(isBorrower ? "bg-cyclon-pink" : "bg-cyclon-sky")} />
                    )}
                  </div>
                  {isExpanded
                    ? <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" />
                    : <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
                  }
                </button>

                {/* Detalle expandido */}
                {isExpanded && (
                  <div className="border-t border-border/50 px-4 pb-4 space-y-3">

                    {/* Acciones según rol y estado */}
                    <div className="pt-3 flex gap-2 flex-wrap">
                      {/* Lender: aprobar / rechazar solicitud pendiente */}
                      {/* Préstamo que ya existía: la otra persona lo registró, aquí se confirma */}
                      {loan.sinDesembolso && loan.creadoPorId !== myId && ((isLender && loan.status === "PENDING_APPROVAL") || (isBorrower && loan.status === "PENDING_BORROWER_CONFIRMATION")) && (
                        <div className="w-full space-y-2">
                          <div className="bg-muted/40 border border-border rounded-2xl p-3 space-y-1">
                            <p className="text-xs font-bold">{tr("{0} registró que {1}", [peer?.nombre.split(" ")[0], isLender ? `le prestaste ${formatAmount(loan.amount)}` : tr("te prestó {0}", [formatAmount(loan.amount)])])}</p>
                            <p className="text-[11px] text-muted-foreground">{tr("Es un préstamo que ya tenían: {0}. Confirmarlo no mueve plata de ninguna billetera; desde aquí los abonos quedan registrados para los dos.", [loan.remainingAmount < loan.amount ? tr("ya se abonaron {0} y faltan {1}", [formatAmount(loan.amount - loan.remainingAmount), formatAmount(loan.remainingAmount)]) : tr("falta todo ({0})", [formatAmount(loan.remainingAmount)])])}</p>
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" disabled={actionId === loan.id}
                              onClick={() => isLender ? handleApprove(loan.id, 0) : handleBorrowerConfirm(loan.id, true)}
                              className="h-8 px-4 rounded-xl bg-kiri-emerald text-white font-bold text-xs gap-1">
                              {actionId === loan.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}{" "}{tr("Sí, es correcto")}</Button>
                            <Button size="sm" variant="ghost" disabled={actionId === loan.id}
                              onClick={() => isLender ? handleRejectLoan(loan.id) : handleBorrowerConfirm(loan.id, false)}
                              className="h-8 px-4 rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 font-bold text-xs gap-1">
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
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[9px] text-muted-foreground">{tr("Interés:")}</span>
                              {[0, 5, 10, 15, 20].map(pct => (
                                <button
                                  key={pct}
                                  onClick={() => setSelectedInterest(prev => prev === pct && selectedLoanId === loan.id ? null : pct)}
                                  onClickCapture={() => setSelectedLoanId(loan.id)}
                                  className={cn(
                                    "h-7 px-2.5 rounded-lg text-[9px] font-bold border transition-colors",
                                    selectedInterest === pct && selectedLoanId === loan.id
                                      ? "border-kiri-emerald bg-kiri-emerald/10 text-kiri-emerald"
                                      : "border-muted text-muted-foreground hover:border-kiri-emerald/30"
                                  )}
                                >
                                  {pct}%
                                </button>
                              ))}
                            </div>
                            {/* Preview del monto con interés */}
                            {selectedInterest !== null && selectedLoanId === loan.id && (
                              <p className="text-[9px] text-kiri-emerald pl-1">{tr("Recibirás: {0}{1}", [formatAmount(Number(loan.amount) + Math.round(Number(loan.amount) * (selectedInterest / 100))), selectedInterest > 0 && tr(" (+{0} interés)", [formatAmount(Math.round(Number(loan.amount) * (selectedInterest / 100)))])])}</p>
                            )}
                            {/* Botones de acción */}
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                disabled={actionId === loan.id || selectedInterest === null || selectedLoanId !== loan.id}
                                onClick={() => handleApprove(loan.id, selectedInterest ?? 0)}
                                className="h-8 px-4 rounded-xl bg-kiri-emerald text-white font-bold text-xs gap-1 disabled:opacity-40"
                              >
                                {actionId === loan.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}{tr("Aprobar ({0}%)", [selectedInterest ?? 0])}</Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={actionId === loan.id}
                                onClick={() => handleRejectLoan(loan.id)}
                                className="h-8 px-4 rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 font-bold text-xs gap-1"
                              >
                                <XCircle className="h-3 w-3" />{tr("Rechazar")}</Button>
                            </div>
                          </div>
                        </>
                      )}

                      {/* Lender: acciones para préstamo ACTIVO (recordar + cancelar) */}
                      {isLender && loan.status === "ACTIVE" && (
                        <div className="flex gap-2 flex-wrap">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              toast({ title: tr("Recordatorio enviado"), description: tr("Se notificó a {0}", [loan.borrower?.nombre ?? tr("el deudor")]) })
                              // Push notification via socket
                              import('@/lib/api-client').then(({ api }) => {
                                api('/loans/payment', { method: 'POST', body: { loanId: loan.id, monto: 0.01, nota: '__REMINDER__' } }).catch(() => {})
                              })
                            }}
                            className="h-8 px-3 rounded-xl text-xs font-bold gap-1 border-amber-500/30 text-amber-500"
                          >{tr("📢 Recordar pago")}</Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => { setCancelLoanId(loan.id) }}
                            className="h-8 px-3 rounded-xl text-xs font-bold gap-1 text-destructive hover:bg-destructive/10"
                          >
                            <XCircle className="h-3 w-3" />{" "}{tr("Cancelar préstamo")}</Button>
                        </div>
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
                          className="h-8 px-4 rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 font-bold text-xs gap-1"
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
                              className="h-8 px-4 rounded-xl bg-kiri-emerald text-white font-bold text-xs gap-1"
                            >
                              {actionId === loan.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}{tr("Aceptar")}</Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={actionId === loan.id}
                              onClick={() => handleBorrowerConfirm(loan.id, false)}
                              className="h-8 px-4 rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 font-bold text-xs gap-1"
                            >
                              <XCircle className="h-3 w-3" />{tr("Me parece mucho, rechazar")}</Button>
                          </div>
                        </div>
                      )}

                      {/* Borrower: registrar abono si está ACTIVE */}
                      {isBorrower && loan.status === "ACTIVE" && (
                        <Button
                          size="sm"
                          onClick={() => openPayment(loan)}
                          className="h-8 px-4 rounded-xl bg-cyclon-lavender text-white font-bold text-xs gap-1"
                        >
                          <Coins className="h-3 w-3" />{tr("Registrar abono")}</Button>
                      )}
                    </div>

                    {/* Historial de pagos */}
                    {(loan.payments ?? []).length > 0 && (
                      <div>
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">{tr("Historial de abonos")}</p>
                        <ul className="space-y-2">
                          {(loan.payments ?? []).map(p => (
                            <li key={p.id} className="bg-muted/30 rounded-2xl p-3">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-sm">{formatAmount(p.monto)}</span>
                                <span className={cn(
                                  "text-[9px] font-black px-2 py-0.5 rounded-lg",
                                  p.status === "CONFIRMED"            ? "text-kiri-emerald bg-kiri-mint/30" :
                                  p.status === "REJECTED"             ? "text-destructive bg-destructive/10" :
                                  "text-yellow-600 bg-yellow-100"
                                )}>
                                  {PAYMENT_STATUS_LABEL[p.status]}
                                </span>
                              </div>
                              {p.nota && <p className="text-xs text-muted-foreground mt-0.5">{p.nota}</p>}

                              {/* Lender confirma / rechaza abono PENDING */}
                              {isLender && p.status === "PENDING_CONFIRMATION" && (
                                <div className="flex gap-2 mt-2">
                                  <Button
                                    size="sm"
                                    disabled={actionId === p.id}
                                    onClick={() => handleConfirmPayment(p.id)}
                                    className="h-7 px-3 rounded-xl bg-kiri-emerald text-white font-bold text-[10px] gap-1"
                                  >
                                    {actionId === p.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}{tr("Confirmar")}</Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={actionId === p.id}
                                    onClick={() => handleRejectPayment(p.id)}
                                    className="h-7 px-3 rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 font-bold text-[10px] gap-1"
                                  >
                                    <XCircle className="h-3 w-3" />{tr("Rechazar")}</Button>
                                </div>
                              )}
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

                    {/* Eliminar préstamo pagado */}
                    {loan.status === "PAID" && (
                      <p className="text-[9px] text-muted-foreground text-center pt-1">{tr("Este préstamo se eliminará automáticamente en 3 días.")}</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )
  }

  return (
    <div className="space-y-4">
      {/* ── Solicitar nuevo préstamo / registrar uno que ya existía ── */}
      <div className="grid grid-cols-2 gap-2">
        <Button
          onClick={() => setRequestOpen(true)}
          disabled={acceptedConnections.length === 0}
          className="h-12 rounded-2xl bg-cyclon-lavender/10 text-cyclon-lavender hover:bg-cyclon-lavender/20 font-bold border-0 gap-2"
          variant="outline"
        >
          <Plus className="h-4 w-4" />{" "}{tr("Solicitar préstamo")}</Button>
        <Button
          onClick={() => { setExForm(formExistenteVacio); setExistenteOpen(true) }}
          disabled={acceptedConnections.length === 0}
          className="h-12 rounded-2xl bg-muted/50 text-foreground hover:bg-muted font-bold border-0 gap-2 text-xs"
          variant="outline"
        >
          <History className="h-4 w-4" />{" "}{tr("Ya nos prestamos antes")}</Button>
      </div>

      {acceptedConnections.length === 0 && (
        <p className="text-xs text-muted-foreground text-center">{tr("Necesitas al menos una conexión activa para solicitar préstamos.")}</p>
      )}

      {/* ── Lista de préstamos ── */}
      {loans.length === 0 ? (
        <Card className="border-none bg-muted/30 rounded-3xl">
          <CardContent className="py-10 flex flex-col items-center gap-3 text-muted-foreground">
            <Coins className="h-10 w-10 opacity-30" />
            <p className="text-sm font-medium">{tr("Sin préstamos registrados")}</p>
            <p className="text-xs opacity-70">{tr("Solicita o recibe préstamos de tus contactos")}</p>
          </CardContent>
        </Card>
      ) : (
        gruposPrestamos.map(g => {
          const activos = g.items.filter(l => l.status !== "PAID" && l.status !== "REJECTED")
          const debo = activos.filter(l => l.borrowerId === myId).reduce((s, l) => s + l.remainingAmount, 0)
          const meDeben = activos.filter(l => l.lenderId === myId).reduce((s, l) => s + l.remainingAmount, 0)
          const porConfirmar = g.items.filter(l => l.status === "PENDING_APPROVAL" || l.status === "PENDING_BORROWER_CONFIRMATION" || (l.payments ?? []).some(pg => pg.status === "PENDING_CONFIRMATION")).length
          const neto = meDeben - debo
          return (
            <GrupoDePersona key={g.persona.id} persona={g.persona} abierto={abiertas.has(g.persona.id)} onToggle={() => alternar(g.persona.id)}
              resumen={[g.items.length === 1 ? tr("1 préstamo") : tr("{0} préstamos", [g.items.length]), porConfirmar > 0 ? tr("{0} por revisar", [porConfirmar]) : null].filter(Boolean).join(" · ")}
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

      {/* ════ Modal Cancelar préstamo ════ */}
      <Dialog open={!!cancelLoanId} onOpenChange={v => { if (!v) { setCancelLoanId(null); setCancelReason(""); setCancelCustom("") } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("Cancelar préstamo")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-xs text-muted-foreground">{tr("¿Por qué cancelas este préstamo?")}</p>
            {[tr("Ya me pagó todo"), tr("Se arrepintió y me devolvió la plata"), tr("Me arrepentí"), tr("Aprobé por error")].map(reason => (
              <button key={reason} onClick={() => setCancelReason(reason)}
                className={cn("w-full text-left p-3 rounded-xl border-2 text-xs font-bold transition-colors",
                  cancelReason === reason ? "border-kiri-emerald bg-kiri-emerald/5 text-kiri-emerald" : "border-muted text-muted-foreground")}>
                {reason}
              </button>
            ))}
            <button onClick={() => setCancelReason("otro")}
              className={cn("w-full text-left p-3 rounded-xl border-2 text-xs font-bold transition-colors",
                cancelReason === "otro" ? "border-kiri-emerald bg-kiri-emerald/5 text-kiri-emerald" : "border-muted text-muted-foreground")}>{tr("Otro motivo")}</button>
            {cancelReason === "otro" && (
              <Input value={cancelCustom} onChange={e => setCancelCustom(e.target.value)} placeholder={tr("Describe el motivo...")} className="rounded-xl" />
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setCancelLoanId(null)}>{tr("Volver")}</Button>
            <Button
              disabled={!cancelReason || (cancelReason === "otro" && !cancelCustom)}
              onClick={async () => {
                if (!cancelLoanId) return
                setActionId(cancelLoanId)
                // Cancelar préstamo y devolver plata al lender
                const { error } = await loansApi.reject(cancelLoanId)
                setActionId(null)
                if (!error) {
                  toast({ title: tr("Préstamo cancelado"), description: cancelReason === "otro" ? cancelCustom : cancelReason })
                  // Devolver al wallet del lender
                  const loan = loans.find(l => l.id === cancelLoanId)
                  if (loan) await userApi.walletIncome(Number(loan.amount), 'extra', tr("Préstamo cancelado a {0}", [loan.borrower?.nombre?.split(" ")[0] ?? ""]), { sinAhorro: true })
                }
                setCancelLoanId(null); setCancelReason(""); setCancelCustom("")
                load()
              }}
              className="bg-destructive text-white font-bold rounded-xl"
            >{tr("Confirmar cancelación")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
