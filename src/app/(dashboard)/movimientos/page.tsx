"use client"

/**
 * Movimientos automáticos (KIRI PRO): el usuario reenvía las alertas de su
 * banco a su dirección de Kiri y aquí le llegan por confirmar, ya con nombre,
 * categoría y si es hormiga. Los puede corregir y con un toque quedan como
 * gasto o como ingreso.
 *
 * Arriba un encabezado animado que muestra la idea (banco → correo → Kiri),
 * luego lo que espera una acción y la guía en pasos cortos, que se hace una
 * sola vez; se abre y se recoge con el mismo botón (ya funcionando, arranca
 * recogida). En computador todo va más grande y a lo ancho.
 */
import { Suspense, useCallback, useEffect, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import {
  BellRing, Check, ChevronDown, Landmark, Loader2, Lock, Mail,
  RefreshCw, ShieldCheck, Sparkles, Sprout, Timer,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { usePlan } from "@/lib/plan-context"
import { useAppContext } from "@/lib/app-context"
import { useFinanceData } from "@/hooks/use-finance-data"
import { useToast } from "@/hooks/use-toast"
import { budgetCategoriesApi, impulseApi, loansApi, movimientosBancoApi, userApi, type BudgetCategory, type Deudor, type EstadoMovimientosBanco, type MovimientoBanco, type TraspasoBanco } from "@/lib/api-client"
import { vibrar } from "@/lib/nativo"
import { localeFecha, tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { GuiaReenvio } from "@/components/movimientos/GuiaReenvio"
import { LoUltimoQueLlego, PreguntaCorreo } from "@/components/movimientos/CorreoDelBanco"
import { SaldoBilletera } from "@/components/movimientos/SaldoBilletera"
import { ColaMovimientos } from "@/components/movimientos/ColaMovimientos"
import { obligacionElegida, resolverPago, type Fuentes } from "@/components/movimientos/PagoDeObligacion"
import { borradorInicial, loQueFalta, nombreDeCredito, pagoYaAnotado, type Borrador } from "@/components/movimientos/TarjetaMovimiento"

/** Ejemplos que pasan por el encabezado y por el filtro de muestra */
const EJEMPLOS = [
  { comercio: "Éxito", monto: 45000, dominio: "bancolombia.com.co" },
  { comercio: "Tostao", monto: 12500, dominio: "davivienda.com" },
  { comercio: "Rappi", monto: 32900, dominio: "nequi.com.co" },
]

/** En el celular, una columna; en computador ocupa el ancho de la página y todo va un poco más grande */
const ANCHO = "max-w-lg mx-auto px-4 py-6 lg:max-w-none lg:px-0 lg:py-0 lg:[zoom:1.15]"

export default function MovimientosPage() {
  return <Suspense><Movimientos /></Suspense>
}

function Movimientos() {
  const router = useRouter()
  const { toast } = useToast()
  const { hasFeature, loading: cargandoPlan } = usePlan()
  const { formatAmount } = useAppContext()
  const { debts, fixedExpenses, prestamosQueDebo, addImpulseExpense, addDebt, refetch } = useFinanceData()
  const fuentes: Fuentes = { deudas: debts, fijos: fixedExpenses, prestamos: prestamosQueDebo }
  const esPro = hasFeature("openBanking")

  const [estado, setEstado] = useState<EstadoMovimientosBanco | null>(null)
  const [movs, setMovs] = useState<MovimientoBanco[] | null>(null)
  const [traspasos, setTraspasos] = useState<TraspasoBanco[]>([])
  const [deudores, setDeudores] = useState<Deudor[]>([])
  const [categorias, setCategorias] = useState<BudgetCategory[]>([])
  // null = no la ha tocado: abierta mientras no llegue el primer correo
  const [verGuia, setVerGuia] = useState<boolean | null>(null)
  const [registrandoTodos, setRegistrandoTodos] = useState(false)
  // Lo que el usuario ha corregido de cada movimiento antes de registrarlo
  const [cambios, setCambios] = useState<Record<string, Partial<Borrador>>>({})
  const creadas = useRef<Record<string, string>>({})

  const cargar = useCallback(async () => {
    const [e, l, c] = await Promise.all([movimientosBancoApi.estado(), movimientosBancoApi.lista(), budgetCategoriesApi.list("gasto")])
    if (e.data) setEstado(e.data)
    setMovs(l.data?.movimientos ?? [])
    setTraspasos(l.data?.traspasos ?? [])
    setDeudores(l.data?.deudores ?? [])
    setCategorias(c.data?.categories ?? [])
  }, [])

  useEffect(() => { if (!cargandoPlan && esPro) cargar() }, [cargandoPlan, esPro, cargar])

  // Al tocar la notificación llega /movimientos?id=…: ese va de primero. Si la
  // pantalla ya estaba abierta, el movimiento nuevo aparece sin recargar.
  const [abrirId, setAbrirId] = useState<string | null>(null)
  const idUrl = useSearchParams().get("id")
  useEffect(() => { if (idUrl) setAbrirId(idUrl) }, [idUrl])
  useEffect(() => {
    if (!esPro) return
    const alVolver = () => { if (!document.hidden) cargar() }
    window.addEventListener("kiri:movimiento-nuevo", cargar)
    document.addEventListener("visibilitychange", alVolver)
    return () => { window.removeEventListener("kiri:movimiento-nuevo", cargar); document.removeEventListener("visibilitychange", alVolver) }
  }, [esPro, cargar])

  // Mientras lo configura, revisa cada 6 s si ya llegó el código de Gmail o la primera alerta
  const configurando = !!estado && estado.disponible !== false && (!estado.activo || !!estado.reenvioGmailUrl)
  useEffect(() => {
    if (!configurando) return
    const t = window.setInterval(async () => {
      if (document.hidden) return
      const { data } = await movimientosBancoApi.estado()
      if (data) setEstado(data)
    }, 6000)
    return () => window.clearInterval(t)
  }, [configurando])

  const cambiarDireccion = async () => {
    if (!window.confirm(tr("¿Cambiar tu dirección? La anterior deja de recibir y tendrás que actualizar el reenvío en tu correo."))) return
    const { data } = await movimientosBancoApi.nuevaDireccion()
    if (data) { setEstado(e => e ? { ...e, direccion: data.direccion, activo: false, reenvioGmailUrl: null } : e); setVerGuia(true) }
  }

  const aprobarGmail = async () => {
    if (!estado?.reenvioGmailUrl) return
    window.open(estado.reenvioGmailUrl, "_blank", "noopener")
    await movimientosBancoApi.gmailListo()
    setEstado(e => e ? { ...e, reenvioGmailUrl: null } : e)
  }

  /** "¿Este correo es tuyo?": al decir que sí aparecen los movimientos que esperaban */
  const responderCorreo = async (correo: string, esMio: boolean) => {
    const { error } = await movimientosBancoApi.remitente(correo, esMio)
    if (error) { toast({ title: tr("No se pudo guardar"), description: error, variant: "destructive" }); return }
    if (esMio) toast({ title: tr("Listo, ya lo reconocemos"), description: tr("Lo que reenvíes desde {0} entra directo.", [correo]), tono: "exito" })
    await cargar()
  }
  // El aviso de lo último que llegó se cierra por correo, no para siempre
  const [ultimoCerrado, setUltimoCerrado] = useState<string | null>(null)
  useEffect(() => { try { setUltimoCerrado(localStorage.getItem("kiri:ultimo-correo-cerrado")) } catch { /* privado */ } }, [])
  const cerrarUltimo = (cuando: string) => { setUltimoCerrado(cuando); try { localStorage.setItem("kiri:ultimo-correo-cerrado", cuando) } catch { /* privado */ } }

  const resuelto = (ids: string[]) => window.dispatchEvent(new CustomEvent("kiri:movimiento-resuelto", { detail: ids }))
  const quitar = (id: string) => { resuelto([id]); setMovs(l => (l ?? []).filter(m => m.id !== id)) }

  // Los que van juntos en un traspaso no se muestran también por separado
  const enTraspaso = new Set(traspasos.flatMap(t => [t.salida.id, t.entrada.id]))
  const sueltos = (movs ?? []).filter(m => !enTraspaso.has(m.id))

  const borrador = (m: MovimientoBanco): Borrador => ({ ...borradorInicial(m), ...cambios[m.id] })
  const cambiar = (id: string, c: Partial<Borrador>) => setCambios(x => ({ ...x, [id]: { ...x[id], ...c } }))

  /** Agrega la tarjeta de la alerta (en $0, la compra se le suma al registrar) y la deja elegida */
  const crearCredito = async (m: MovimientoBanco) => {
    const nombre = nombreDeCredito(m)
    const esTarjeta = nombre !== "Addi" && nombre !== "Sistecrédito"
    const nueva = await addDebt({
      nombre, acreedor: m.banco, tipoDeuda: esTarjeta ? "TARJETA_CREDITO" : "CREDITO_COMPRAS",
      montoTotal: 0, saldoRestante: 0, cuotaPeriodo: 0, nuevaProximoPeriodo: true,
    })
    if (typeof nueva?.id !== "string") return
    cambiar(m.id, { creditoId: nueva.id })
    toast({ title: tr("{0} ya está en Kiri", [nombre]), description: tr("Ponle su cupo, lo que debías y el día de pago en Obligaciones."), tono: "exito" })
    // Los demás de esa misma tarjeta quedan sugeridos ahí
    const { data } = await movimientosBancoApi.lista()
    if (data) { setMovs(data.movimientos); setTraspasos(data.traspasos ?? []) }
  }

  /** Pasó de una cuenta suya a otra: si una mitad ya estaba anotada, se deshace primero */
  const confirmarTraspaso = async (t: TraspasoBanco): Promise<boolean> => {
    if (t.yaRegistrado) {
      const { lado, registroId } = t.yaRegistrado
      const { error } = lado === "gasto" ? await impulseApi.delete(registroId) : await userApi.deleteIncome(registroId)
      if (error) { toast({ title: tr("No se pudo deshacer lo que ya estaba anotado"), description: error, variant: "destructive" }); return false }
      await refetch()
      window.dispatchEvent(new Event("kiri:wallet-updated"))
    }
    const ids = [t.salida.id, t.entrada.id]
    const { error } = await movimientosBancoApi.traspaso(ids)
    if (error) { toast({ title: tr("No se pudo guardar"), description: error, variant: "destructive" }); await cargar(); return false }
    resuelto(ids)
    setTraspasos(l => l.filter(x => x !== t))
    setMovs(l => (l ?? []).filter(m => !ids.includes(m.id)))
    return true
  }
  const separarTraspaso = async (t: TraspasoBanco) => {
    const { error } = await movimientosBancoApi.separar([t.salida.id, t.entrada.id])
    if (!error) setTraspasos(l => l.filter(x => x !== t))
  }
  /** Lo dijo a mano en un movimiento suelto (la otra cuenta no manda alertas) */
  const entreMisCuentas = async (m: MovimientoBanco) => {
    const { error } = await movimientosBancoApi.traspaso([m.id])
    if (error) { toast({ title: tr("No se pudo guardar"), description: error, variant: "destructive" }); return }
    quitar(m.id)
    toast({ title: tr("Listo, fue entre tus cuentas"), description: tr("No cuenta como gasto ni como ingreso."), tono: "dinero" })
  }

  /** La categoría elegida; si es una que Kiri propuso y no existe, la crea (una sola vez) */
  const categoriaDe = async (m: MovimientoBanco, b: Borrador): Promise<string | null> => {
    const nueva = m.categoriaNueva
    if (!b.crearCategoria || !nueva) return b.categoriaId
    const ya = creadas.current[nueva.nombre] ?? categorias.find(c => c.nombre.toLowerCase() === nueva.nombre.toLowerCase())?.id
    if (ya) return ya
    const { data } = await budgetCategoriesApi.create({ ...nueva, tipo: "gasto" })
    if (!data) return null
    creadas.current[nueva.nombre] = data.category.id
    setCategorias(l => [...l, data.category])
    return data.category.id
  }

  /**
   * Lo registra donde toca (gasto, compra a crédito, avance, pago de una
   * deuda o un gasto fijo, o ingreso), con la fecha en que pasó, y lo marca. true si quedó.
   */
  const registrar = async (m: MovimientoBanco, callado = false): Promise<boolean> => {
    const b = borrador(m)
    const nombre = b.nombre.trim()
    const fecha = b.fecha
    const fallo = (titulo: string, detalle?: string | null) => { toast({ title: titulo, description: detalle ?? undefined, variant: "destructive" }); return false }
    if (m.tipo === "gasto" && b.modo === "compra") {
      const tarjetaId = b.aCredito ? b.creditoId ?? undefined : undefined
      const gasto = await addImpulseExpense({
        nombre, monto: m.monto, categoria: "otro", esHormiga: b.esHormiga, budgetCategoryId: await categoriaDe(m, b),
        tarjetaId, cuotas: tarjetaId ? b.cuotas : undefined, fecha,
      })
      if (!gasto) return false
      await movimientosBancoApi.registrado(m.id, { gastoId: gasto.id })
    } else if (m.tipo === "gasto" && b.modo === "avance") {
      const { data, error } = await userApi.walletAvanceTarjeta({ tarjetaId: b.creditoId!, monto: m.monto, cuotas: b.cuotas, comision: 0, fecha })
      const id = data?.record?.id
      if (error || typeof id !== "string") return fallo(tr("No se pudo registrar el avance"), error)
      await movimientosBancoApi.registrado(m.id, { ingresoId: id })
      await refetch()
      window.dispatchEvent(new Event("kiri:wallet-updated"))
    } else if (m.tipo === "gasto") {
      // Pagó algo que ya tenía en Obligaciones, o lo que le prestaron en Social
      const o = obligacionElegida(b, fuentes)
      if (!o) return fallo(tr("Esa obligación ya no está. Elige otra."))
      const { yaAnotado, cuotaCompleta } = resolverPago(m, b, o)
      if (o.tipo === "prestamo") {
        const { data, error } = await loansApi.payment(o.id, m.monto, tr("Pagado por {0}", [m.banco]))
        const abonoId = data?.payment?.id
        if (error || typeof abonoId !== "string") return fallo(tr("No se pudo registrar el pago"), error)
        await movimientosBancoApi.registrado(m.id, { abonoId })
      } else {
        const { data, error } = await movimientosBancoApi.obligacion(m.id, {
          tipo: o.tipo, obligacionId: o.id, fecha,
          ...(yaAnotado ? { yaAnotado } : { periodo: o.periodo, cuotaCompleta: cuotaCompleta || undefined, ...(o.tipo === "fijo" ? { tarjeta: b.aCredito && b.creditoId ? { id: b.creditoId, cuotas: b.cuotas } : null } : {}) }),
        })
        if (error || !data) return fallo(tr("No se pudo registrar el pago"), error)
        if (data.liquidada && !callado) toast({ title: tr("Terminaste de pagar {0}", [o.nombre]), description: tr("Una deuda menos."), tono: "exito" })
      }
      await refetch()
      window.dispatchEvent(new Event("kiri:wallet-updated"))
    } else if (b.tipoIngreso === "prestamo") {
      // Le pagaron: baja lo que esa persona debe (o solo se enlaza, si ya lo había anotado)
      const yaAnotadoId = pagoYaAnotado(m, b)
      const { data, error } = await movimientosBancoApi.abono(m.id, yaAnotadoId ? { yaAnotadoId } : { clave: b.deudorClave!, fecha })
      if (error || !data) return fallo(tr("No se pudo registrar el pago"), error)
      if (data.persona && !callado) {
        const persona = data.persona.split(" ")[0], extra = data.sobra > 0 ? tr("Lo que sobró ({0}) quedó como plata extra.", [formatAmount(data.sobra)]) : tr("La plata ya está en tu billetera.")
        toast({ title: data.restante ? tr("{0} ahora te debe {1}", [persona, formatAmount(data.restante)]) : tr("{0} terminó de pagarte", [persona]), description: extra, tono: "dinero" })
      }
      if (!yaAnotadoId) window.dispatchEvent(new Event("kiri:wallet-updated"))
      // Lo que esa persona debe cambió para sus otros movimientos
      movimientosBancoApi.lista().then(({ data }) => { if (data?.deudores) setDeudores(data.deudores) })
    } else {
      const { data, error } = await userApi.walletIncome(m.monto, b.tipoIngreso, nombre || (b.tipoIngreso === "salario" ? tr("Sueldo") : tr("Ingreso")), { fecha })
      const id = data?.record?.id
      if (error || typeof id !== "string") return fallo(tr("No se pudo registrar el ingreso"), error)
      await movimientosBancoApi.registrado(m.id, { ingresoId: id })
      window.dispatchEvent(new Event("kiri:wallet-updated"))
    }
    quitar(m.id)
    return true
  }

  const descartar = async (m: MovimientoBanco) => {
    await movimientosBancoApi.descartar(m.id)
    quitar(m.id)
  }

  // Todos como están en pantalla; se quedan los que no dicen qué fueron o a cuál crédito van
  const registrarTodos = async () => {
    if (!movs?.length) return
    const listos = sueltos.filter(m => !loQueFalta(m, borrador(m)))
    const faltan = sueltos.length - listos.length
    setRegistrandoTodos(true)
    let n = 0
    // Los traspasos cuentan como uno; si hay que deshacer algo ya anotado, que lo confirme él
    for (const t of traspasos.filter(t => !t.yaRegistrado)) if (await confirmarTraspaso(t)) n++
    for (const m of listos) if (await registrar(m, true)) n++
    setRegistrandoTodos(false)
    if (n) vibrar("logro")
    if (n || faltan) toast({
      title: n ? tr("Listo: {0} movimientos registrados", [n]) : tr("Les falta un dato"),
      description: faltan ? tr("A {0} les falta un dato. Tócalos en la lista de abajo.", [faltan]) : undefined,
    })
  }

  if (!cargandoPlan && !esPro) {
    return (
      <div className={cn(ANCHO, "space-y-4")}>
        <Hero estado="pro" formatAmount={formatAmount} />
        <div className="rounded-3xl border border-amber-300/50 bg-amber-50/60 dark:bg-amber-500/5 p-4 space-y-3">
          <p className="text-sm font-bold flex items-center gap-2 text-amber-700 dark:text-amber-300"><Lock className="h-4 w-4" />{tr("Es parte de KIRI PRO")}</p>
          <Button className="w-full rounded-xl" onClick={() => router.push("/mi-plan")}>{tr("Ver KIRI PRO")}</Button>
        </div>
      </div>
    )
  }

  const cargando = !estado || movs === null
  const funcionando = !!estado?.activo
  const total = sueltos.length + traspasos.length
  const guiaAbierta = verGuia ?? !funcionando
  // Ya funcionando, un correo de publicidad del banco no es noticia
  const ultimo = estado?.ultimoCorreo && estado.ultimoCorreo.cuando !== ultimoCerrado && !(funcionando && estado.ultimoCorreo.resultado === "no_es_movimiento") ? estado.ultimoCorreo : null

  return (
    <div className={cn(ANCHO, "space-y-4 pb-28 lg:pb-8")}>
      <Hero estado={cargando ? "cargando" : estado.disponible === false ? "pronto" : funcionando ? "activo" : "esperando"}
        desde={estado?.desde ?? null} formatAmount={formatAmount} corto={funcionando && total > 0} />

      {cargando ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : estado.disponible === false ? (
        <div className="rounded-3xl border border-border bg-card p-4 flex items-center gap-3">
          <Sparkles className="h-5 w-5 text-kiri-emerald shrink-0" />
          <p className="text-sm">{tr("Estamos terminando de prepararlo. Te avisamos apenas puedas activarlo.")}</p>
        </div>
      ) : (
        <>
          {/* Gmail pide aprobar el reenvío */}
          <AnimatePresence>
            {estado.reenvioGmailUrl && (
              <motion.button key="gmail" type="button" onClick={aprobarGmail}
                initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, height: 0 }}
                whileTap={{ scale: 0.98 }}
                className="w-full flex items-center gap-3 rounded-3xl bg-amber-400/15 border border-amber-400/40 p-4 text-left">
                <motion.span className="h-10 w-10 rounded-2xl bg-amber-400 text-white flex items-center justify-center shrink-0"
                  animate={{ rotate: [0, -12, 10, -6, 0] }} transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 1.5 }}>
                  <BellRing className="h-5 w-5" />
                </motion.span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-black">{tr("Gmail pide tu permiso")}</span>
                  <span className="block text-[12px] text-muted-foreground">{tr("Un toque para aprobar y listo.")}</span>
                </span>
                <span className="shrink-0 rounded-full bg-amber-500 text-white text-[12px] font-bold px-3 py-1.5">{tr("Aprobar")}</span>
              </motion.button>
            )}
          </AnimatePresence>

          {/* Alertas que llegaron desde un correo que no es el de su cuenta */}
          <AnimatePresence>
            {(estado.porAprobar ?? []).map(p => <PreguntaCorreo key={p.correo} correo={p.correo} movimientos={p.movimientos} onResponder={v => responderCorreo(p.correo, v)} />)}
            {ultimo && <LoUltimoQueLlego key={ultimo.cuando} u={ultimo} onEsMio={() => responderCorreo(ultimo.de, true)} onCerrar={() => cerrarUltimo(ultimo.cuando)} />}
          </AnimatePresence>

          {/* Lo que registre cambia este saldo ahí mismo */}
          {(funcionando || total > 0) && <SaldoBilletera formatAmount={formatAmount} />}

          {/* Por confirmar, de a uno */}
          <ColaMovimientos movs={sueltos} traspasos={traspasos} borrador={borrador} onCambio={cambiar} categorias={categorias} fuentes={fuentes} deudores={deudores} formatAmount={formatAmount} abrirId={abrirId}
            onRegistrar={registrar} onDescartar={descartar} onCrearCredito={crearCredito} onEntreMisCuentas={entreMisCuentas}
            onConfirmarTraspaso={confirmarTraspaso} onSepararTraspaso={separarTraspaso} onTodos={registrarTodos} registrandoTodos={registrandoTodos} />

          {movs.length === 0 && funcionando && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              className="rounded-3xl bg-kiri-emerald/[0.07] p-4 flex items-center gap-3">
              <Check className="h-5 w-5 text-kiri-emerald shrink-0" />
              <p className="text-sm">{tr("Todo al día. Cuando compres, aparece aquí.")}</p>
            </motion.div>
          )}

          {/* Guía: una sola vez. El mismo botón la abre y la recoge */}
          <section className="rounded-3xl border border-border bg-card">
            <button type="button" aria-expanded={guiaAbierta} aria-controls="guia-reenvio" onClick={() => { vibrar("toque"); setVerGuia(!guiaAbierta) }}
              className="w-full flex items-center gap-3 rounded-3xl px-4 py-3.5 text-left hover:bg-muted/30 transition-colors">
              <span className="h-9 w-9 shrink-0 rounded-2xl bg-kiri-emerald/10 text-kiri-emerald flex items-center justify-center"><Mail className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-black leading-tight">{funcionando ? tr("Tu dirección y los pasos") : tr("Actívalo una sola vez")}</span>
                <span className="block text-[12px] text-muted-foreground">{funcionando ? tr("Por si quieres revisarlo o cambiar algo.") : tr("Unos 5 minutos. Después cada compra llega sola.")}</span>
              </span>
              <span className="shrink-0 flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-[11px] font-bold text-muted-foreground">
                {guiaAbierta ? tr("Recoger") : tr("Abrir")}
                <motion.span animate={{ rotate: guiaAbierta ? 180 : 0 }}><ChevronDown className="h-3.5 w-3.5" /></motion.span>
              </span>
            </button>
            <AnimatePresence initial={false}>
              {guiaAbierta && (
                <motion.div key="guia" id="guia-reenvio" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }} className="overflow-hidden">
                  <div className="px-4 pb-4 pt-1">
                    <GuiaReenvio direccion={estado.direccion} bancos={estado.bancosDetalle ?? estado.bancos.map(n => ({ id: n, nombre: n, dominios: [] }))}
                      correoCuenta={estado.correoCuenta ?? null} gmailPorAprobar={!!estado.reenvioGmailUrl} onAprobarGmail={aprobarGmail} activo={funcionando} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          <BancosQueLee bancos={estado.bancos} />

          <div className="flex items-center justify-between gap-3 px-1">
            <p className="text-[11px] text-muted-foreground flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-kiri-emerald shrink-0" />{tr("Solo correos firmados por tu banco. Nunca tu clave.")}</p>
            <button type="button" onClick={cambiarDireccion} className="shrink-0 text-[11px] text-muted-foreground flex items-center gap-1 hover:text-foreground">
              <RefreshCw className="h-3 w-3" />{tr("Cambiar dirección")}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

// ─── Encabezado animado: banco → correo → Kiri ────────────────────────────────

function Hero({ estado, desde, formatAmount, corto }: { estado: "cargando" | "pro" | "pronto" | "activo" | "esperando"; desde?: string | null; formatAmount: (n: number) => string
  /** Ya funciona y hay algo por confirmar: solo el título, sin la demostración */
  corto?: boolean
}) {
  const reducir = useReducedMotion()
  const [i, setI] = useState(0)
  useEffect(() => {
    if (reducir) return
    const t = window.setInterval(() => setI(n => (n + 1) % EJEMPLOS.length), 4200)
    return () => window.clearInterval(t)
  }, [reducir])
  const ej = EJEMPLOS[i]

  const pastilla = estado === "activo"
    ? { texto: desde ? tr("Funcionando desde el {0}", [new Date(desde).toLocaleDateString(localeFecha(), { day: "numeric", month: "short" })]) : tr("Funcionando"), clase: "bg-emerald-400/25 text-emerald-100", punto: "bg-emerald-300" }
    : estado === "esperando" ? { texto: tr("Esperando tu primer correo"), clase: "bg-white/10 text-white/80", punto: "bg-amber-300" }
    : estado === "pronto" ? { texto: tr("Muy pronto"), clase: "bg-white/10 text-white/80", punto: "bg-white/60" }
    : null

  if (corto) return (
    <div className="relative flex items-center gap-3 overflow-hidden rounded-3xl px-4 py-3.5 text-white" style={{ background: "linear-gradient(160deg,#065f46,#022c22)" }}>
      <motion.span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15" animate={reducir ? undefined : { rotate: [0, -8, 8, 0] }} transition={{ duration: 1, repeat: Infinity, repeatDelay: 4 }}><Mail className="h-5 w-5" /></motion.span>
      <div className="min-w-0">
        <h1 className="text-lg font-black leading-tight">{tr("Llegó de tu banco")}</h1>
        <p className="text-[12.5px] text-white/75">{tr("Mira si está bien y regístralo.")}</p>
      </div>
    </div>
  )

  return (
    <div className="relative overflow-hidden rounded-3xl px-5 pt-5 pb-4 text-white lg:grid lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-8 lg:p-7" style={{ background: "linear-gradient(160deg,#065f46,#022c22)" }}>
      {[0, 1, 2, 3, 4].map(k => (
        <motion.span key={k} aria-hidden className="absolute bottom-0 h-1 w-1 rounded-full bg-emerald-200/70" style={{ left: `${12 + k * 19}%` }}
          animate={reducir ? undefined : { y: [0, -140], opacity: [0, 0.8, 0] }}
          transition={{ duration: 3 + (k % 3) * 0.6, repeat: Infinity, delay: k * 0.7, ease: "easeOut" }} />
      ))}

      <div className="relative">
        <h1 className="text-2xl lg:text-3xl font-black leading-tight">{tr("Tus gastos se anotan solos")}</h1>
        <p className="mt-1 text-[13px] text-white/75 flex items-center gap-1.5"><Timer className="h-3.5 w-3.5" />{tr("Una sola vez · 5 minutos")}</p>
        {pastilla && (
          <span className={cn("mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold", pastilla.clase)}>
            <motion.span className={cn("h-1.5 w-1.5 rounded-full", pastilla.punto)} animate={reducir ? undefined : { opacity: [1, 0.3, 1] }} transition={{ duration: 1.4, repeat: Infinity }} />
            {pastilla.texto}
          </span>
        )}
      </div>

      <div className="relative">
      {/* El viaje de una alerta */}
      <div className="relative mt-5 lg:mt-0 flex items-center justify-between">
        <Nodo icono={<Landmark className="h-5 w-5" />} texto={tr("Tu banco")} />
        <div className="relative flex-1 mx-2 h-10 -mt-4">
          <div className="absolute top-1/2 left-0 right-0 border-t-2 border-dashed border-white/25" />
          <motion.span key={`sobre-${i}`} className="absolute top-1/2 -mt-3.5 h-7 w-7 rounded-lg bg-white text-emerald-700 flex items-center justify-center shadow-lg"
            initial={{ left: "0%", opacity: 0, scale: 0.6 }}
            animate={reducir ? { left: "45%", opacity: 1, scale: 1 } : { left: ["0%", "45%", "85%"], opacity: [0, 1, 0], scale: [0.6, 1, 0.7] }}
            transition={{ duration: 1.6, ease: "easeInOut" }}>
            <Mail className="h-3.5 w-3.5" />
          </motion.span>
          <span className="absolute left-1/2 -translate-x-1/2 -bottom-3 text-[9px] font-bold uppercase tracking-wider text-white/55 whitespace-nowrap">{tr("Tu correo")}</span>
        </div>
        <motion.div key={`kiri-${i}`} animate={reducir ? undefined : { scale: [1, 1, 1.18, 1] }} transition={{ duration: 1.9, times: [0, 0.75, 0.88, 1] }}>
          <Nodo icono={<Sprout className="h-5 w-5" />} texto="Kiri" brillo />
        </motion.div>
      </div>

      {/* Lo que te llega */}
      <div className="relative mt-4 h-12">
        <AnimatePresence initial={false}>
          <motion.div key={i} initial={{ opacity: 0, y: 12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.25 } }}
            transition={{ delay: reducir ? 0 : 1.3, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 flex items-center gap-2.5 rounded-2xl bg-white/95 text-slate-900 px-3 shadow-xl">
            <span className="h-7 w-7 rounded-lg bg-kiri-emerald text-white flex items-center justify-center shrink-0"><Sprout className="h-3.5 w-3.5" /></span>
            <span className="min-w-0 flex-1 text-[12px] leading-tight">
              <span className="block font-black truncate">{tr("¿Anoto {0} en {1}?", [formatAmount(ej.monto), ej.comercio])}</span>
              <span className="block text-slate-500">{tr("Toca para confirmar")}</span>
            </span>
            <span className="h-6 w-6 rounded-full bg-kiri-emerald text-white flex items-center justify-center shrink-0"><Check className="h-3.5 w-3.5" /></span>
          </motion.div>
        </AnimatePresence>
      </div>
      </div>
    </div>
  )
}

function Nodo({ icono, texto, brillo }: { icono: React.ReactNode; texto: string; brillo?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1 shrink-0">
      <span className={cn("h-11 w-11 rounded-2xl flex items-center justify-center", brillo ? "bg-emerald-400 text-emerald-950 shadow-[0_0_18px_rgba(52,211,153,0.6)]" : "bg-white/10")}>{icono}</span>
      <span className="text-[10px] font-bold text-white/70">{texto}</span>
    </div>
  )
}

// ─── Bancos que Kiri lee (cinta que corre) ────────────────────────────────────

function BancosQueLee({ bancos }: { bancos: string[] }) {
  const reducir = useReducedMotion()
  if (!bancos.length) return null
  const fila = [...bancos, ...bancos]
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-1">{tr("Kiri lee {0} bancos", [bancos.length])}</p>
      {/* En computador caben todos a la vista; en el celular van pasando */}
      <div className="hidden lg:flex flex-wrap gap-1.5">
        {bancos.map(b => <FichaBanco key={b} nombre={b} />)}
      </div>
      <div className="lg:hidden relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]">
        <motion.div className={cn("flex gap-1.5 w-max", reducir && "flex-wrap w-auto")}
          animate={reducir ? undefined : { x: ["0%", "-50%"] }} transition={{ duration: bancos.length * 2.2, repeat: Infinity, ease: "linear" }}>
          {(reducir ? bancos : fila).map((b, k) => <FichaBanco key={k} nombre={b} />)}
        </motion.div>
      </div>
    </div>
  )
}

function FichaBanco({ nombre }: { nombre: string }) {
  return (
    <span className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium flex items-center gap-1">
      <Landmark className="h-3 w-3 text-kiri-emerald" />{nombre}
    </span>
  )
}
