"use client"

/**
 * Test inicial: pocas preguntas, una por pantalla, y con cada respuesta el
 * árbol de arriba crece (tierra → brote → … → árbol con flores). Nada se guarda
 * hasta "Plantar mi árbol", salvo las obligaciones que se registran una por una
 * (así quedan listas antes de repartir el saldo de hoy).
 */
import { useState } from "react"
import { useRouter } from "next/navigation"
import { motion, AnimatePresence, useReducedMotion } from "framer-motion"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { MoneyInput } from "@/components/ui/money-input"
import { useAppContext } from "@/lib/app-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import {
  ChevronLeft, ChevronRight, Clock, Shield, Wallet, Sparkles, CheckCircle2, Plus, ReceiptText, Landmark, Zap,
  Droplet, Check, CalendarClock, PiggyBank, Leaf, Sun, Coins, Repeat,
  Home as IcoCasa, Lightbulb, Droplets, Wifi, Smartphone, Flame, Tv, CreditCard, Bike, Car, HandCoins,
  Plane, ShieldCheck, GraduationCap, Heart, Gift, type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { DueQuestion, useDueQuestion } from "@/components/obligaciones/DueQuestion"
import { Segmentado, DiasPago, SelectorDia, MontoGrande, MasOpciones, Atajos, type Atajo } from "@/components/formularios/Campos"
import { tr } from "@/lib/i18n"
import { userApi, savingsPocketsApi } from "@/lib/api-client"

// ─── Pasos y crecimiento del árbol ────────────────────────────────────────────

// 0 bienvenida · 1 cómo te pagan · 2 cuánto · 3 ingreso extra · 4 plata de hoy
// 5 obligaciones · 6 registrarlas · 7 primera meta · 8 final
const ULTIMO = 8
/** Qué tan crecido va el árbol en cada paso (índice de ETAPAS) */
const ETAPA_DEL_PASO = [0, 0, 1, 2, 2, 3, 3, 4, 5]
const ETAPAS = ["/garden/tierra.png", "/garden/brote.png", "/garden/arbol_pequeno.png", "/garden/arbol_mediano.png", "/garden/arbol_grande.png", "/garden/arbol_flores.png"]
/** Pregunta N de 6 (el registro de obligaciones cuenta con su pregunta) */
const NUMERO_DEL_PASO = [0, 1, 2, 3, 4, 5, 5, 6, 6]

interface OnboardingObligation {
  id: string
  tipo: "deuda" | "gasto_fijo"
  nombre: string
  monto: string
  diasPago: string
  /** Solo deudas: cuánto se debe en total (si se deja vacío, la cuota) */
  saldoTotal: string
}

const ATAJOS_FIJO: Atajo[] = [
  { t: tr("Arriendo"), icono: IcoCasa, color: "#8b5cf6" },
  { t: tr("Luz"), icono: Lightbulb, color: "#f59e0b" },
  { t: tr("Agua"), icono: Droplets, color: "#0ea5e9" },
  { t: tr("Internet"), icono: Wifi, color: "#6366f1" },
  { t: tr("Celular"), icono: Smartphone, color: "#10b981" },
  { t: tr("Gas"), icono: Flame, color: "#ef4444" },
  { t: tr("Netflix"), icono: Tv, color: "#e11d48" },
]
const ATAJOS_DEUDA: Atajo[] = [
  { t: tr("Tarjeta de crédito"), icono: CreditCard, color: "#e11d48" },
  { t: tr("Préstamo"), icono: Landmark, color: "#6366f1" },
  { t: tr("Moto"), icono: Bike, color: "#f59e0b" },
  { t: tr("Carro"), icono: Car, color: "#0ea5e9" },
  { t: tr("Celular a cuotas"), icono: Smartphone, color: "#10b981" },
  { t: tr("Préstamo personal"), icono: HandCoins, color: "#8b5cf6" },
]
const ATAJOS_META: { atajo: Atajo; icono: string; color: string }[] = [
  { atajo: { t: tr("Emergencias"), icono: ShieldCheck, color: "#f43f5e" }, icono: "health", color: "rose" },
  { atajo: { t: tr("Viaje"), icono: Plane, color: "#0ea5e9" }, icono: "plane", color: "sky" },
  { atajo: { t: tr("Casa"), icono: IcoCasa, color: "#8b5cf6" }, icono: "home", color: "lavender" },
  { atajo: { t: tr("Estudio"), icono: GraduationCap, color: "#6366f1" }, icono: "education", color: "periwinkle" },
  { atajo: { t: tr("Vehículo"), icono: Car, color: "#f59e0b" }, icono: "car", color: "amber" },
  { atajo: { t: tr("Regalos"), icono: Gift, color: "#f97316" }, icono: "star", color: "orange" },
  { atajo: { t: tr("Salud"), icono: Heart, color: "#ec4899" }, icono: "health", color: "pink" },
]

const nuevaObligacion = (): OnboardingObligation => ({ id: crypto.randomUUID(), tipo: "gasto_fijo", nombre: "", monto: "", diasPago: "", saldoTotal: "" })

export default function OnboardingPage() {
  const router = useRouter()
  const { setOnboardingDone, configurarIngreso, formatAmount } = useAppContext()
  const { updateUserProfile, addDebt, addFixedExpense, addExtraIncome } = useFinanceData()

  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [errorFinal, setErrorFinal] = useState<string | null>(null)

  // Cómo le pagan
  const [tipoIngreso, setTipoIngreso] = useState<"fijo" | "variable" | null>(null)
  const [frecuencia, setFrecuencia] = useState<"mensual" | "quincenal">("mensual")
  const [quincenasIguales, setQuincenasIguales] = useState(true)
  const [diaPago1, setDiaPago1] = useState("")
  const [diaPago2, setDiaPago2] = useState("")
  const [incomeValue, setIncomeValue] = useState("")
  const [incomeValue2, setIncomeValue2] = useState("")
  // Ingreso extra
  const [tieneIngresoExtra, setTieneIngresoExtra] = useState<boolean | null>(null)
  const [extraNombre, setExtraNombre] = useState("")
  const [extraMonto, setExtraMonto] = useState("")
  const [extraTemp, setExtraTemp] = useState<"una_vez" | "definido" | "indefinido">("indefinido")
  const [extraMeses, setExtraMeses] = useState("")
  // Lo que tiene HOY en total (bancos, billeteras, efectivo): arranque del Sueldo Real
  const [saldoHoy, setSaldoHoy] = useState("")
  // Obligaciones: registrarlas ahora, después o no tiene
  const [obligModo, setObligModo] = useState<"ahora" | "despues" | "no" | null>(null)
  const [obligations, setObligations] = useState<OnboardingObligation[]>([])
  const [currentObligation, setCurrentObligation] = useState<OnboardingObligation>(nuevaObligacion)
  const [savingObligation, setSavingObligation] = useState(false)
  // Si el día de pago de este mes ya pasó, se pregunta si ya la pagó (si no,
  // nacía vencida y el árbol del usuario nuevo arrancaba en tormenta).
  const [dueFlags, setDueFlags] = useState({ yaPago: true, nueva: false })
  const dueKind = useDueQuestion(currentObligation.diasPago, false)
  const [obligationError, setObligationError] = useState<string | null>(null)
  // Primera meta de ahorro (un bolsillo): lo que más le faltaba a Kiri para arrancar
  const [quiereMeta, setQuiereMeta] = useState<boolean | null>(null)
  const [meta, setMeta] = useState({ nombre: "", monto: "", icono: "piggy-bank", color: "mint" })

  const variable = tipoIngreso === "variable"
  const quincenal = !variable && frecuencia === "quincenal"
  const distintas = quincenal && !quincenasIguales

  // ── Navegación ────────────────────────────────────────────────────────────
  const irA = (n: number) => setStep(Math.max(0, Math.min(ULTIMO, n)))
  const goNext = () => {
    if (step === 5) return irA(obligModo === "ahora" ? 6 : 7)
    if (step === 7 && quiereMeta === false) return irA(8)
    irA(step + 1)
  }
  const goPrev = () => {
    if (step === 7) return irA(obligModo === "ahora" ? 6 : 5)
    irA(step - 1)
  }
  /** Elegir y seguir solo (las preguntas de sí/no no necesitan "Siguiente") */
  const elegirYSeguir = (accion: () => void, destino: number) => { accion(); setTimeout(() => irA(destino), 260) }

  const diasPagoValidos = () => {
    const d1 = Number(diaPago1)
    if (!d1 || d1 < 1 || d1 > 31) return false
    if (quincenal) { const d2 = Number(diaPago2); if (!d2 || d2 < 1 || d2 > 31) return false }
    return true
  }
  const canNext = () => {
    if (step === 1) return variable || (tipoIngreso === "fijo" && diasPagoValidos())
    if (step === 2) {
      if (variable) return true
      if (distintas) return Number(incomeValue) > 0 && Number(incomeValue2) > 0
      return Number(incomeValue) > 0
    }
    if (step === 3) return tieneIngresoExtra === false || (tieneIngresoExtra === true && !!extraNombre && Number(extraMonto) > 0)
    if (step === 4) return saldoHoy !== ""
    if (step === 5) return obligModo !== null
    if (step === 7) return quiereMeta === false || (quiereMeta === true && !!meta.nombre.trim())
    return true
  }

  // ── Guardar una obligación ────────────────────────────────────────────────
  // addDebt/addFixedExpense devuelven null si no se pudo guardar: entonces no
  // se marca como registrada. Las obligaciones son MENSUALES aunque el sueldo
  // sea quincenal.
  const handleSaveObligation = async (): Promise<boolean> => {
    if (!currentObligation.nombre || !currentObligation.monto) return false
    setSavingObligation(true)
    setObligationError(null)
    const due = dueKind ? { yaPagoEstePeriodo: dueFlags.yaPago, nuevaProximoPeriodo: dueFlags.nueva } : {}
    try {
      const cuota = Number(currentObligation.monto)
      const saved = currentObligation.tipo === "deuda"
        ? await addDebt({
            nombre: currentObligation.nombre,
            montoTotal: Math.max(cuota, Number(currentObligation.saldoTotal) || cuota),
            cuotaPeriodo: cuota,
            diasPago: currentObligation.diasPago || "1",
            frecuenciaPago: "mensual",
            ...due,
          })
        : await addFixedExpense({
            nombre: currentObligation.nombre,
            monto: cuota,
            fechaCorte: currentObligation.diasPago || "1",
            frecuencia: "mensual",
            ...due,
          })
      if (!saved) {
        setObligationError(tr("No se pudo guardar. Espera un momento e intenta de nuevo."))
        setSavingObligation(false)
        return false
      }
      setObligations(prev => [...prev, currentObligation])
      setCurrentObligation(o => ({ ...nuevaObligacion(), tipo: o.tipo }))
      setDueFlags({ yaPago: true, nueva: false })
      setSavingObligation(false)
      return true
    } catch {
      setObligationError(tr("No se pudo guardar. Espera un momento e intenta de nuevo."))
    }
    setSavingObligation(false)
    return false
  }

  // "Seguir": si dejó una obligación llena sin guardar, se guarda primero
  const continuarDesdeRegistro = async () => {
    if (currentObligation.nombre && currentObligation.monto) {
      const ok = await handleSaveObligation()
      if (!ok) return
    }
    irA(7)
  }

  // ── Terminar y guardar ────────────────────────────────────────────────────
  const handleFinish = async () => {
    setSaving(true)
    setErrorFinal(null)
    try {
      const rawIncome = Number(incomeValue) || 0
      const diasPago = variable ? [1] : quincenal
        ? [Number(diaPago1), Number(diaPago2)].sort((a, b) => a - b)
        : [Number(diaPago1)]
      await configurarIngreso({
        tipo: variable ? "variable" : "fijo",
        frecuencia: variable ? "mensual" : frecuencia,
        // Siempre MENSUAL: quincena × 2, o la suma de las dos quincenas
        ingresoBase: variable ? rawIncome : distintas ? rawIncome + (Number(incomeValue2) || 0) : quincenal ? rawIncome * 2 : rawIncome,
        // incomeValue es lo del primer día de pago del mes (el menor)
        quincena1: distintas ? rawIncome : null,
        quincena2: distintas ? Number(incomeValue2) || 0 : null,
        diasCobro: diasPago.join(","),
      })
      await updateUserProfile({ onboarding_done: true })

      // Lo que tiene hoy arranca su Sueldo Real (después de las obligaciones,
      // que ya quedaron guardadas: así se reparte con ellas)
      if (Number(saldoHoy) > 0) {
        await userApi.walletSaldoInicial(Number(saldoHoy))
        window.dispatchEvent(new Event("kiri:wallet-updated"))
      }
      if (tieneIngresoExtra && extraNombre && extraMonto) {
        await addExtraIncome({
          nombre: extraNombre,
          monto: Number(extraMonto),
          temporalidad: extraTemp,
          mesesRestantes: extraTemp === "definido" ? (Number(extraMeses) || 1) : null,
        })
      }
      // La primera meta queda como bolsillo vacío: se riega desde Ahorro
      if (quiereMeta && meta.nombre.trim()) {
        await savingsPocketsApi.create({ nombre: meta.nombre.trim(), meta: Number(meta.monto) || 0, icono: meta.icono, color: meta.color }).catch(() => null)
      }

      setOnboardingDone(true)
      router.replace("/dashboard")
    } catch {
      setErrorFinal(tr("No se pudo guardar. Revisa tu conexión e intenta de nuevo."))
      setSaving(false)
    }
  }

  const etapa = ETAPA_DEL_PASO[step]
  const numero = NUMERO_DEL_PASO[step]
  const [diaA, diaB] = [Number(diaPago1), Number(diaPago2)].sort((a, b) => a - b)

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background">
      {/* El árbol que crece con cada respuesta */}
      {step > 0 && step < ULTIMO && <ArbolDelTest etapa={etapa} numero={numero} />}

      <div className="flex flex-1 justify-center px-5 py-4">
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ x: 36, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -36, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} className="w-full max-w-sm">

            {/* ═══ 0 · Bienvenida ═══ */}
            {step === 0 && (
              <div className="flex min-h-[70dvh] flex-col items-center justify-center text-center space-y-6">
                <EscenaSemilla />
                <div className="space-y-2">
                  <h1 className="text-2xl font-black">{tr("Vamos a sembrar tu árbol")}</h1>
                  <p className="text-sm text-muted-foreground leading-relaxed">{tr("Seis preguntas rápidas sobre tu plata. Con cada respuesta tu árbol crece, y al final Kiri ya sabe cómo ayudarte.")}</p>
                </div>
                <div className="flex items-center gap-5 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-kiri-emerald" />{tr("2 min")}</span>
                  <span className="flex items-center gap-1.5"><Shield className="h-3.5 w-3.5 text-kiri-emerald" />{tr("100% confidencial")}</span>
                </div>
              </div>
            )}

            {/* ═══ 1 · Cómo te pagan ═══ */}
            {step === 1 && (
              <div className="space-y-5">
                <Titulo icono={Wallet} color="bg-kiri-emerald/10 text-kiri-emerald" titulo={tr("¿Cómo recibes tu plata?")} texto={tr("Así Kiri sabe cuándo empieza y termina cada periodo.")} />
                <div className="grid grid-cols-2 gap-2.5">
                  <Opcion activa={tipoIngreso === "fijo"} onClick={() => { setTipoIngreso("fijo") }} icono={CalendarClock}
                    titulo={tr("Tengo un sueldo fijo")} detalle={tr("Me pagan en fechas fijas")} vertical />
                  <Opcion activa={variable} onClick={() => setTipoIngreso("variable")} icono={Sparkles}
                    titulo={tr("Mis ingresos varían")} detalle={tr("Independiente, ventas, comisiones…")} vertical />
                </div>

                <AnimatePresence mode="wait">
                  {variable && (
                    <motion.div key="var" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                      className="rounded-2xl bg-kiri-emerald/5 border border-kiri-emerald/20 p-4 text-xs text-muted-foreground space-y-1.5">
                      <p className="font-bold text-foreground">{tr("¡Perfecto! No necesitas un sueldo fijo.")}</p>
                      <p>{tr("Cada vez que te entre plata la registras (o se la dictas a Kiri) y Kiri organiza tus gastos con lo que de verdad tienes.")}</p>
                    </motion.div>
                  )}
                  {tipoIngreso === "fijo" && (
                    <motion.div key="fijo" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                      <div className="space-y-2">
                        <p className="text-xs font-bold">{tr("¿Cada cuánto te pagan?")}</p>
                        <Segmentado valor={frecuencia} onChange={v => {
                          setFrecuencia(v)
                          // Lo más común en quincenal: 15 y 30
                          if (v === "quincenal" && !diaPago2) { setDiaPago1(d => d && Number(d) <= 15 ? d : "15"); setDiaPago2("30") }
                        }} opciones={[{ v: "mensual", t: tr("Mensual"), d: tr("Una vez al mes") }, { v: "quincenal", t: tr("Quincenal"), d: tr("Cada 15 días") }]} />
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-bold">{quincenal ? tr("¿Qué días te pagan?") : tr("¿Qué día te pagan?")}</p>
                        <DiasPago frecuencia={frecuencia} valor={quincenal ? (diaPago1 || diaPago2 ? `${diaPago1 || 15},${diaPago2 || 30}` : "") : diaPago1}
                          onChange={v => { const [a, b] = v.split(","); setDiaPago1(a ?? ""); if (quincenal) setDiaPago2(b ?? "") }} />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                <Nota>{tr("Podrás cambiar esto cuando quieras desde Gestión → Billetera.")}</Nota>
              </div>
            )}

            {/* ═══ 2 · Cuánto te entra ═══ */}
            {step === 2 && (
              <div className="space-y-5">
                <Titulo icono={Coins} color="bg-amber-500/10 text-amber-500"
                  titulo={variable ? tr("¿Cuánto te entra en un mes normal?") : quincenal ? tr("¿Cuánto te pagan cada quincena?") : tr("¿Cuánto te pagan al mes?")}
                  texto={variable ? tr("Es solo una idea para planear: si no lo sabes, Kiri usará tu promedio real.") : tr("Lo que de verdad te llega a la cuenta, después de descuentos.")} />
                {quincenal && (
                  <Segmentado valor={quincenasIguales ? "si" : "no"} onChange={v => setQuincenasIguales(v === "si")}
                    opciones={[{ v: "si", t: tr("Lo mismo las dos") }, { v: "no", t: tr("Cambia") }]} />
                )}
                {distintas ? (
                  <div className="space-y-3">
                    <MontoGrande valor={incomeValue} onChange={setIncomeValue} etiqueta={tr("Lo que te pagan el día {0}", [diaA])} autoFocus />
                    <MontoGrande valor={incomeValue2} onChange={setIncomeValue2} etiqueta={tr("Lo que te pagan el día {0}", [diaB])} />
                    {Number(incomeValue) > 0 && Number(incomeValue2) > 0 && (
                      <p className="text-center text-xs text-muted-foreground">{tr("Al mes te entran")}{" "}<strong className="text-foreground">{formatAmount(Number(incomeValue) + Number(incomeValue2))}</strong></p>
                    )}
                  </div>
                ) : (
                  <MontoGrande valor={incomeValue} onChange={setIncomeValue} autoFocus
                    etiqueta={variable ? tr("Estimación mensual (opcional)") : quincenal ? tr("Cada quincena") : tr("Tu sueldo del mes")}
                    montos={quincenal ? [700000, 1000000, 1500000, 2000000, 3000000] : [1500000, 2000000, 3000000, 4000000, 6000000]} />
                )}
                {!distintas && quincenal && Number(incomeValue) > 0 && (
                  <p className="text-center text-xs text-muted-foreground">{tr("Al mes te entran")}{" "}<strong className="text-foreground">{formatAmount(Number(incomeValue) * 2)}</strong></p>
                )}
                {variable && (
                  <button onClick={() => { setIncomeValue(""); goNext() }} className="mx-auto block text-xs font-bold text-kiri-emerald hover:underline">{tr("No lo sé todavía, sigamos →")}</button>
                )}
              </div>
            )}

            {/* ═══ 3 · Ingreso extra ═══ */}
            {step === 3 && (
              <div className="space-y-5">
                <Titulo icono={Zap} color="bg-violet-500/10 text-violet-500"
                  titulo={variable ? tr("¿Tienes algún ingreso fijo aparte?") : tr("¿Te entra plata extra?")}
                  texto={variable ? tr("Un arriendo que cobras, una pensión, una mesada…") : tr("Freelance, comisiones, un negocio aparte, un arriendo que cobras…")} />
                <div className="space-y-2.5">
                  <Opcion activa={tieneIngresoExtra === true} onClick={() => setTieneIngresoExtra(true)} icono={Plus}
                    titulo={variable ? tr("Sí, tengo un ingreso fijo") : tr("Sí, tengo un ingreso extra")} />
                  <Opcion activa={tieneIngresoExtra === false} icono={Check}
                    onClick={() => elegirYSeguir(() => { setTieneIngresoExtra(false); setExtraNombre(""); setExtraMonto("") }, 4)}
                    titulo={variable ? tr("No, solo lo de mi trabajo") : tr("No, solo mi sueldo")} />
                </div>
                <AnimatePresence>
                  {tieneIngresoExtra === true && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="space-y-3 overflow-hidden">
                      <Input placeholder={tr("¿De qué es? Ej: Freelance, ventas…")} value={extraNombre} onChange={e => setExtraNombre(e.target.value)} className="h-11 rounded-xl" autoFocus />
                      <MontoGrande valor={extraMonto} onChange={setExtraMonto} etiqueta={tr("Más o menos cuánto")} montos={[100000, 300000, 500000, 1000000]} />
                      <Segmentado valor={extraTemp} onChange={setExtraTemp}
                        opciones={[{ v: "indefinido", t: tr("Siempre"), icono: Repeat }, { v: "definido", t: tr("Un tiempo") }, { v: "una_vez", t: tr("Una vez") }]} />
                      {extraTemp === "definido" && (
                        <div className="space-y-1">
                          <p className="text-[11px] font-bold text-muted-foreground">{tr("¿Por cuántos periodos?")}</p>
                          <SelectorDia valor={Number(extraMeses) || null} min={1} max={12} onChange={d => setExtraMeses(String(d))} />
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* ═══ 4 · La plata de hoy ═══ */}
            {step === 4 && (
              <div className="space-y-5">
                <Titulo icono={Landmark} color="bg-kiri-emerald/10 text-kiri-emerald" titulo={tr("¿Cuánta plata tienes hoy?")}
                  texto={tr("Suma todo: bancos, Nequi, Daviplata, el efectivo… Sin contar el cupo de las tarjetas de crédito.")} />
                <MontoGrande valor={saldoHoy === "0" ? "" : saldoHoy} onChange={setSaldoHoy} etiqueta={tr("Total que tienes hoy")} autoFocus
                  montos={[100000, 300000, 500000, 1000000, 2000000]} />
                <button onClick={() => elegirYSeguir(() => setSaldoHoy("0"), 5)}
                  className={cn("mx-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors",
                    saldoHoy === "0" ? "bg-kiri-emerald text-white" : "bg-muted/50 text-muted-foreground hover:text-foreground")}>
                  {saldoHoy === "0" && <Check className="h-3.5 w-3.5" />}{tr("Hoy empiezo en $0")}
                </button>
                <MasOpciones titulo={tr("¿Para qué lo usa Kiri?")}>
                  <ul className="space-y-1.5 text-xs text-muted-foreground">
                    <li className="flex gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-kiri-emerald shrink-0 mt-px" /><span>{tr("Será tu Sueldo Real en Gestión: el punto de partida de todo.")}</span></li>
                    <li className="flex gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-kiri-emerald shrink-0 mt-px" /><span>{tr("Cada gasto, pago e ingreso que registres lo irá moviendo: siempre sabrás cuánto te queda de verdad.")}</span></li>
                    <li className="flex gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-kiri-emerald shrink-0 mt-px" /><span>{tr("Si tienes plata ahorrada aparte, inclúyela y luego la pasas a un bolsillo en Ahorro.")}</span></li>
                  </ul>
                </MasOpciones>
              </div>
            )}

            {/* ═══ 5 · Obligaciones ═══ */}
            {step === 5 && (
              <div className="space-y-5">
                <Titulo icono={ReceiptText} color="bg-amber-500/10 text-amber-500" titulo={tr("¿Tienes pagos fijos o deudas?")}
                  texto={tr("Arriendo, servicios, la tarjeta, un préstamo… Kiri te avisa antes de cada pago y las hojas de tu árbol se mantienen verdes.")} />
                <div className="space-y-2.5">
                  <Opcion activa={obligModo === "ahora"} icono={Plus} onClick={() => elegirYSeguir(() => setObligModo("ahora"), 6)}
                    titulo={tr("Sí, las anoto ahora")} detalle={tr("Una por una, toma un minuto")} />
                  <Opcion activa={obligModo === "despues"} icono={Clock} onClick={() => elegirYSeguir(() => setObligModo("despues"), 7)}
                    titulo={tr("Sí, pero las anoto después")} detalle={tr("Desde Obligaciones, cuando quieras")} />
                  <Opcion activa={obligModo === "no"} icono={Leaf} onClick={() => elegirYSeguir(() => setObligModo("no"), 7)}
                    titulo={tr("No tengo")} detalle={tr("Libre de deudas y pagos fijos")} />
                </div>
              </div>
            )}

            {/* ═══ 6 · Registrar obligaciones ═══ */}
            {step === 6 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <Titulo icono={ReceiptText} color="bg-amber-500/10 text-amber-500" titulo={tr("Anota tus pagos")}
                    texto={obligations.length === 0 ? tr("Empieza por el más grande.") : tr("{0} anotadas. ¿Otra más?", [obligations.length])} />
                </div>
                {obligations.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {obligations.map(ob => (
                      <motion.span key={ob.id} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                        className="inline-flex items-center gap-1 rounded-full bg-kiri-emerald/10 px-2.5 py-1 text-[11px] font-bold text-kiri-emerald">
                        <Leaf className="h-3 w-3" />{ob.nombre}<span className="font-semibold text-muted-foreground">· {formatAmount(Number(ob.monto))}</span>
                      </motion.span>
                    ))}
                  </div>
                )}
                <Segmentado valor={currentObligation.tipo} onChange={v => setCurrentObligation(o => ({ ...o, tipo: v, nombre: "" }))}
                  opciones={[{ v: "gasto_fijo", t: tr("Pago fijo"), icono: ReceiptText }, { v: "deuda", t: tr("Deuda"), icono: Landmark }]} />
                <Atajos items={currentObligation.tipo === "deuda" ? ATAJOS_DEUDA : ATAJOS_FIJO} activo={currentObligation.nombre}
                  onPick={a => setCurrentObligation(o => ({ ...o, nombre: a.t }))} />
                <Input placeholder={currentObligation.tipo === "deuda" ? tr("Ej: Préstamo banco, Cuota moto...") : tr("Ej: Netflix, Arriendo, Luz...")}
                  value={currentObligation.nombre} onChange={e => setCurrentObligation(o => ({ ...o, nombre: e.target.value }))} className="h-11 rounded-xl" />
                <MontoGrande valor={currentObligation.monto} onChange={v => setCurrentObligation(o => ({ ...o, monto: v }))}
                  etiqueta={currentObligation.tipo === "deuda" ? tr("Cuota mensual") : tr("Cuánto pagas al mes")} />
                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-muted-foreground">{tr("¿Qué día del mes la pagas?")}</p>
                  <SelectorDia valor={Number(currentObligation.diasPago) || null} onChange={d => setCurrentObligation(o => ({ ...o, diasPago: String(d) }))} />
                </div>
                {currentObligation.tipo === "deuda" && (
                  <MasOpciones titulo={tr("¿Cuánto debes en total?")} resumen={Number(currentObligation.saldoTotal) > 0 ? formatAmount(Number(currentObligation.saldoTotal)) : tr("Opcional")}>
                    <MoneyInput value={currentObligation.saldoTotal} onChange={v => setCurrentObligation(o => ({ ...o, saldoTotal: v }))}
                      className="h-11 rounded-xl font-bold" placeholder={tr("Saldo pendiente con el banco")} />
                  </MasOpciones>
                )}
                {dueKind && <DueQuestion kind={dueKind} yaPago={dueFlags.yaPago} nueva={dueFlags.nueva} onChange={setDueFlags} />}
                <Button onClick={() => { handleSaveObligation() }} disabled={!currentObligation.nombre || !currentObligation.monto || savingObligation}
                  className="w-full h-11 rounded-2xl bg-kiri-emerald hover:bg-kiri-emerald/90 text-white font-bold text-sm gap-1.5">
                  {savingObligation ? tr("Guardando…") : <><Plus className="h-4 w-4" />{tr("Anotar y agregar otra")}</>}
                </Button>
                {obligationError && <p className="text-[11px] text-red-500 bg-red-500/10 rounded-xl p-2 text-center">{obligationError}</p>}
              </div>
            )}

            {/* ═══ 7 · Primera meta de ahorro ═══ */}
            {step === 7 && (
              <div className="space-y-5">
                <Titulo icono={PiggyBank} color="bg-sky-500/10 text-sky-500" titulo={tr("¿Para qué quieres ahorrar?")}
                  texto={tr("Cada peso que guardes para tu meta riega tu árbol.")} />
                <div className="space-y-2.5">
                  <Opcion activa={quiereMeta === true} icono={Droplet} onClick={() => setQuiereMeta(true)} titulo={tr("Tengo una meta")} detalle={tr("Creamos tu primer bolsillo")} />
                  <Opcion activa={quiereMeta === false} icono={Clock} onClick={() => elegirYSeguir(() => setQuiereMeta(false), 8)} titulo={tr("Todavía no")} detalle={tr("La creas cuando quieras en Ahorro")} />
                </div>
                <AnimatePresence>
                  {quiereMeta === true && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="space-y-3 overflow-hidden">
                      <Atajos items={ATAJOS_META.map(x => x.atajo)} activo={meta.nombre}
                        onPick={a => { const x = ATAJOS_META.find(y => y.atajo.t === a.t); if (x) setMeta(m => ({ ...m, nombre: a.t, icono: x.icono, color: x.color })) }} />
                      <Input placeholder={tr("Ej: Viaje a Cartagena")} value={meta.nombre} onChange={e => setMeta(m => ({ ...m, nombre: e.target.value }))} className="h-11 rounded-xl" />
                      <MontoGrande valor={meta.monto} onChange={v => setMeta(m => ({ ...m, monto: v }))} etiqueta={tr("Meta (opcional)")}
                        montos={[500000, 1000000, 2000000, 5000000]} color="text-sky-600 dark:text-sky-400" />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* ═══ 8 · Final ═══ */}
            {step === ULTIMO && (
              <div className="flex flex-col items-center text-center space-y-5 pt-4">
                <EscenaArbolListo />
                <div className="space-y-1.5">
                  <h1 className="text-2xl font-black">{tr("¡Tu árbol echó raíces!")}</h1>
                  <p className="text-sm text-muted-foreground leading-relaxed">{tr("Kiri ya sabe cómo te llega la plata. Ahora cuídalo: entra cada día, paga a tiempo y ahorra para verlo florecer.")}</p>
                </div>
                <div className="grid w-full grid-cols-2 gap-2 text-left">
                  <Resumen icono={Wallet} titulo={tr("Sueldo Real")} valor={formatAmount(Number(saldoHoy) || 0)} />
                  <Resumen icono={Coins} titulo={variable ? tr("Te entra al mes") : tr("Sueldo del mes")}
                    valor={variable && !Number(incomeValue) ? tr("Lo aprende Kiri") : formatAmount(variable ? Number(incomeValue) : distintas ? Number(incomeValue) + Number(incomeValue2) : quincenal ? Number(incomeValue) * 2 : Number(incomeValue))} />
                  <Resumen icono={ReceiptText} titulo={tr("Pagos anotados")} valor={obligations.length > 0 ? String(obligations.length) : obligModo === "no" ? tr("Ninguno") : tr("Después")} />
                  <Resumen icono={PiggyBank} titulo={tr("Primera meta")} valor={quiereMeta && meta.nombre ? meta.nombre : tr("Después")} />
                </div>
                {errorFinal && <p className="text-[11px] text-red-500 bg-red-500/10 rounded-xl p-2 w-full">{errorFinal}</p>}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* ── Botones de abajo ── */}
      <div className="sticky bottom-0 shrink-0 space-y-2 bg-gradient-to-t from-background via-background to-background/0 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
        {step === 0 ? (
          <Button onClick={() => irA(1)} className="w-full h-12 rounded-2xl bg-kiri-emerald hover:bg-kiri-emerald/90 text-white font-bold text-sm shadow-lg shadow-kiri-emerald/30 gap-2">
            <Leaf className="h-4 w-4" />{tr("Sembrar mi árbol")}
          </Button>
        ) : step === ULTIMO ? (
          <Button onClick={handleFinish} disabled={saving} className="w-full h-12 rounded-2xl bg-kiri-emerald hover:bg-kiri-emerald/90 text-white font-bold text-sm shadow-lg shadow-kiri-emerald/30 gap-2">
            {saving ? tr("Guardando…") : <><Sun className="h-4 w-4" />{tr("Entrar a Kiri")}</>}
          </Button>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <button onClick={goPrev} className="flex items-center gap-1 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <ChevronLeft className="h-3.5 w-3.5" />{tr("Volver")}
            </button>
            {step === 6 ? (
              <Button onClick={continuarDesdeRegistro} disabled={savingObligation} size="sm" className="rounded-xl bg-kiri-emerald hover:bg-kiri-emerald/90 text-white font-bold text-xs gap-1 px-5 h-10">
                {obligations.length > 0 || (currentObligation.nombre && currentObligation.monto) ? tr("Listo, seguir") : tr("Saltar")}<ChevronRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button onClick={goNext} disabled={!canNext()} size="sm" className="rounded-xl bg-kiri-emerald hover:bg-kiri-emerald/90 text-white font-bold text-xs gap-1 px-5 h-10">
                {tr("Siguiente")}<ChevronRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Piezas ───────────────────────────────────────────────────────────────────

/** Franja de arriba: el árbol crece de etapa en etapa y le caen gotas al cambiar. */
function ArbolDelTest({ etapa, numero }: { etapa: number; numero: number }) {
  const reducir = useReducedMotion()
  return (
    <div className="relative mx-4 mt-4 h-32 shrink-0 overflow-hidden rounded-3xl bg-gradient-to-b from-sky-200/70 via-emerald-50 to-emerald-100 dark:from-sky-950/50 dark:via-emerald-950/30 dark:to-emerald-900/40">
      <motion.span aria-hidden className="absolute right-5 top-3 h-7 w-7 rounded-full bg-amber-200 dark:bg-amber-300/30"
        animate={reducir ? undefined : { scale: [1, 1.08, 1] }} transition={{ duration: 4, repeat: Infinity }} />
      <motion.span aria-hidden className="absolute left-6 top-5 h-2.5 w-12 rounded-full bg-white/80 dark:bg-white/10"
        animate={reducir ? undefined : { x: [0, 14, 0] }} transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }} />
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-7 rounded-t-[50%] bg-emerald-300/50 dark:bg-emerald-800/50" />
      <div className="absolute inset-x-0 bottom-1 flex justify-center">
        <AnimatePresence mode="popLayout">
          <motion.img key={etapa} src={ETAPAS[etapa]} alt="" draggable={false}
            initial={reducir ? false : { scale: 0.6, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 1.1, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
            className="h-24 w-24 object-contain drop-shadow-md" />
        </AnimatePresence>
      </div>
      {/* Gotas al crecer */}
      {!reducir && (
        <div key={`gotas-${etapa}`} aria-hidden className="pointer-events-none absolute inset-x-0 top-0 flex justify-center gap-3">
          {[0, 1, 2].map(i => (
            <motion.span key={i} initial={{ y: -10, opacity: 0 }} animate={{ y: [-10, 70], opacity: [0, 1, 0] }}
              transition={{ duration: 0.9, delay: 0.1 + i * 0.12, ease: "easeIn" }} className="text-sky-500">
              <Droplet className="h-3.5 w-3.5 fill-current" />
            </motion.span>
          ))}
        </div>
      )}
      <div className="absolute left-3 top-3 rounded-full bg-white/70 dark:bg-black/30 px-2.5 py-1 text-[10px] font-black text-kiri-forest dark:text-kiri-cream backdrop-blur-sm">
        {tr("Pregunta {0} de 6", [numero])}
      </div>
      <div className="absolute inset-x-3 bottom-2 h-1 overflow-hidden rounded-full bg-white/50 dark:bg-white/10">
        <motion.div className="h-full rounded-full bg-kiri-emerald" animate={{ width: `${(numero / 6) * 100}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
      </div>
    </div>
  )
}

/** Bienvenida: la semilla cae a la tierra y late, esperando que la siembres. */
function EscenaSemilla() {
  const reducir = useReducedMotion()
  return (
    <div className="relative h-48 w-48">
      <span aria-hidden className="absolute inset-0 rounded-full bg-gradient-to-b from-sky-200/60 to-emerald-100 dark:from-sky-900/30 dark:to-emerald-900/30" />
      <motion.span aria-hidden className="absolute right-8 top-7 h-8 w-8 rounded-full bg-amber-200 dark:bg-amber-300/30"
        animate={reducir ? undefined : { scale: [1, 1.1, 1] }} transition={{ duration: 3.5, repeat: Infinity }} />
      <span aria-hidden className="absolute inset-x-8 bottom-7 h-9 rounded-t-full bg-gradient-to-b from-amber-800/40 to-amber-900/20 dark:from-amber-700/40" />
      <div className="absolute inset-x-0 bottom-5 flex justify-center">
        <motion.img src="/garden/tierra.png" alt="" draggable={false} className="h-24 w-24 object-contain drop-shadow-md"
          initial={reducir ? false : { y: -70, opacity: 0 }}
          animate={reducir ? { opacity: 1 } : { y: [ -70, 0, -8, 0 ], opacity: 1, rotate: [0, 0, -6, 0] }}
          transition={{ duration: 1.4, delay: 0.15, times: [0, 0.45, 0.7, 1] }} />
      </div>
    </div>
  )
}

/** Final: el árbol con flores y un halo de sol que gira despacio. */
function EscenaArbolListo() {
  const reducir = useReducedMotion()
  return (
    <div className="relative h-48 w-48">
      <motion.span aria-hidden className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,transparent,rgba(250,204,21,0.25),transparent,rgba(250,204,21,0.25),transparent)]"
        animate={reducir ? undefined : { rotate: 360 }} transition={{ duration: 18, repeat: Infinity, ease: "linear" }} />
      <span aria-hidden className="absolute inset-4 rounded-full bg-gradient-to-b from-sky-200/70 to-emerald-100 dark:from-sky-900/40 dark:to-emerald-900/40" />
      <motion.img src="/garden/arbol_flores.png" alt="" draggable={false} className="absolute inset-x-0 bottom-5 mx-auto h-36 w-36 object-contain drop-shadow-lg"
        initial={reducir ? false : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 160, damping: 12 }} />
      {!reducir && [0, 1, 2, 3, 4].map(i => (
        <motion.span key={i} aria-hidden className="absolute text-amber-400" style={{ left: `${15 + i * 17}%`, top: `${10 + (i % 2) * 14}%` }}
          initial={{ opacity: 0, scale: 0 }} animate={{ opacity: [0, 1, 0], scale: [0, 1, 0.6], y: [0, -10] }}
          transition={{ duration: 1.6, delay: 0.5 + i * 0.2, repeat: Infinity, repeatDelay: 1.5 }}>
          <Sparkles className="h-4 w-4" />
        </motion.span>
      ))}
    </div>
  )
}

function Titulo({ icono: Icono, color, titulo, texto }: { icono: LucideIcon; color: string; titulo: string; texto?: string }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-3">
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl", color)}><Icono className="h-5 w-5" /></span>
        <h2 className="text-lg font-black leading-tight">{titulo}</h2>
      </div>
      {texto && <p className="text-xs text-muted-foreground leading-relaxed">{texto}</p>}
    </div>
  )
}

/** Respuesta grande para tocar: se marca con un chulo y un borde verde. */
function Opcion({ activa, onClick, icono: Icono, titulo, detalle, vertical }: {
  activa: boolean; onClick: () => void; icono: LucideIcon; titulo: string; detalle?: string; vertical?: boolean
}) {
  return (
    <motion.button type="button" onClick={onClick} whileTap={{ scale: 0.97 }}
      className={cn("relative w-full rounded-2xl border-2 p-3.5 text-left transition-colors",
        vertical ? "flex flex-col gap-2" : "flex items-center gap-3",
        activa ? "border-kiri-emerald bg-kiri-emerald/5" : "border-border hover:border-kiri-emerald/40")}>
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors",
        activa ? "bg-kiri-emerald text-white" : "bg-muted/60 text-muted-foreground")}><Icono className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold leading-tight">{titulo}</span>
        {detalle && <span className="block text-[11px] text-muted-foreground leading-snug mt-0.5">{detalle}</span>}
      </span>
      <AnimatePresence>
        {activa && (
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
            className={cn("flex h-5 w-5 items-center justify-center rounded-full bg-kiri-emerald text-white", vertical && "absolute right-3 top-3")}>
            <Check className="h-3 w-3" />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  )
}

function Nota({ children }: { children: React.ReactNode }) {
  return <p className="flex items-start gap-1.5 text-[10px] text-muted-foreground"><Sparkles className="h-3 w-3 shrink-0 text-kiri-emerald mt-px" />{children}</p>
}

function Resumen({ icono: Icono, titulo, valor }: { icono: LucideIcon; titulo: string; valor: string }) {
  return (
    <div className="rounded-2xl bg-kiri-emerald/5 p-3">
      <Icono className="h-4 w-4 text-kiri-emerald mb-1" />
      <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{titulo}</p>
      <p className="text-sm font-black truncate">{valor}</p>
    </div>
  )
}
