"use client"

/**
 * Guía para que las alertas del banco lleguen solas a Kiri.
 *
 * Primero tres preguntas de un toque (qué correo usas, desde dónde lo haces y
 * cuáles son tus bancos) y con eso arma el camino exacto: los menús que hay
 * que tocar (en una mini pantalla con el dedo que va bajando), los botones que
 * abren Gmail u Outlook en el lugar justo y la búsqueda del filtro ya armada
 * con los dominios de tus bancos. En Gmail sigue en vivo el permiso: cuando
 * Gmail le manda el código a Kiri, el paso cambia solo a "Aprobar".
 */
import { useEffect, useMemo, useState, type ReactNode } from "react"
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "framer-motion"
import {
  ArrowRight, BellRing, Check, ChevronDown, Copy, ExternalLink, Forward, Globe, HelpCircle, Landmark, Laptop, Loader2, Mail,
  MousePointer2, ShieldCheck, Smartphone, Sparkles, TriangleAlert,
} from "lucide-react"
import { CorreoDelBanco, ReenviarNoRedirigir, bancoDeCorreo, guardarCorreosBanco, leerCorreosBanco } from "./CorreoDelBanco"
import { Segmentado, TiraFlechas } from "@/components/formularios/Campos"
import { vibrar } from "@/lib/nativo"
import { tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export type ProveedorCorreo = "gmail" | "outlook" | "otro"
type Equipo = "pc" | "cel"
export interface BancoGuia { id: string; nombre: string; dominios: string[] }

const GMAIL = {
  reenvio: "https://mail.google.com/mail/u/0/#settings/fwdandpop",
  buscar: (q: string) => `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(q)}`,
}
const OUTLOOK_REGLAS = "https://outlook.live.com/mail/0/options/mail/rules"
const APP_KIRI = "kiri.cyclonet.com.co"

/** El proveedor según el correo con el que entra a Kiri */
export function proveedorDe(correo: string | null | undefined): ProveedorCorreo {
  const d = (correo ?? "").toLowerCase().split("@")[1] ?? ""
  if (/^(gmail|googlemail)\./.test(d)) return "gmail"
  if (/^(outlook|hotmail|live|msn)\./.test(d)) return "outlook"
  return correo ? "otro" : "gmail"
}

const esCelular = () => typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches || /android|iphone|ipad/i.test(navigator.userAgent))

async function copiarTexto(t: string) {
  try { await navigator.clipboard.writeText(t); return true } catch { return false }
}

export function GuiaReenvio({ direccion, bancos, correoCuenta, gmailPorAprobar, onAprobarGmail, activo }: {
  direccion: string
  bancos: BancoGuia[]
  correoCuenta: string | null
  /** Gmail ya mandó el código y falta tocar Aprobar */
  gmailPorAprobar: boolean
  onAprobarGmail: () => void
  /** Ya llegó la primera alerta */
  activo: boolean
}) {
  const reducir = useReducedMotion()
  const [correo, setCorreo] = useState<ProveedorCorreo>(() => proveedorDe(correoCuenta))
  const [equipo, setEquipo] = useState<Equipo>("pc")
  const [mios, setMios] = useState<string[]>([])
  const [paso, setPaso] = useState(0)
  const [dir, setDir] = useState(1)
  const [gmailAprobado, setGmailAprobado] = useState(false)

  // El correo completo desde el que escribe cada banco
  const [correosBanco, setCorreosBanco] = useState<string[]>([])
  const cambiarCorreos = (l: string[]) => { setCorreosBanco(l); guardarCorreosBanco(l) }

  useEffect(() => { if (esCelular()) setEquipo("cel"); setCorreosBanco(leerCorreosBanco()) }, [])

  const elegidos = useMemo(() => (mios.length ? bancos.filter(b => mios.includes(b.id)) : bancos), [bancos, mios])
  // En Gmail el dominio también sirve: se usa para los bancos de los que no pegó el correo
  const remitentes = useMemo(() => {
    const cubiertos = new Set(correosBanco.map(c => bancoDeCorreo(c, bancos)?.id))
    const resto = correosBanco.length && !mios.length ? [] : elegidos.filter(b => !cubiertos.has(b.id))
    return [...correosBanco, ...resto.flatMap(b => b.dominios)]
  }, [correosBanco, elegidos, bancos, mios.length])
  const busqueda = `from:(${remitentes.join(" OR ")})`

  // ─── Piezas que se repiten ────────────────────────────────────────────────
  const Direccion = <CopiarCaja texto={direccion} mono etiqueta={tr("Tu dirección de Kiri")} />

  const pasoAlertas = {
    titulo: tr("Activa las alertas por correo de tu banco"),
    icono: BellRing,
    cuerpo: <>
      <Explica>{tr("Kiri lee el correo que tu banco te manda cada vez que compras, pagas o te llega plata. En la app o la web de tu banco busca «Alertas» o «Notificaciones» y elige que te lleguen al correo.")}</Explica>
      <AlertaDemo reducir={!!reducir} />
      <Nota icono={Check}>{tr("Si ya te llega un correo cuando compras, este paso ya está.")}</Nota>
    </>,
  }

  const pasoCorreoBanco = {
    titulo: tr("Copia el correo completo de tu banco"),
    icono: Mail,
    cuerpo: <>
      <Explica>{tr("Abre una alerta que te haya llegado, toca el nombre de quien la envía y copia su correo entero. Si pones solo la parte final, no llega nada.")}</Explica>
      <CorreoDelBanco correos={correosBanco} onCambio={cambiarCorreos} bancos={bancos} />
    </>,
  }

  /** Los correos listos para pegar en la regla; si no pegó ninguno, lo devuelve a ese paso */
  const correosParaLaRegla = correosBanco.length > 0
    ? <div className="flex flex-wrap gap-1.5">{correosBanco.map(c => <ChipCopiable key={c} texto={c} />)}</div>
    : <button type="button" onClick={() => ir(1)} className="w-full rounded-2xl border-2 border-dashed border-amber-500/60 px-3 py-2.5 text-left text-[12.5px] font-bold text-amber-700 dark:text-amber-300">{tr("Te falta copiar el correo completo de tu banco. Toca para volver a ese paso.")}</button>

  const pasoNavegador = {
    titulo: correo === "gmail" ? tr("Abre Gmail en el navegador") : tr("Abre tu correo en el navegador"),
    icono: Globe,
    cuerpo: <>
      <Explica>{correo === "gmail"
        ? tr("La app de Gmail no deja crear filtros. Abre Chrome o Safari, entra a gmail.com y pide la versión para computador:")
        : tr("La app del correo no deja crear reglas. Abre Chrome o Safari, entra a tu correo y pide la versión para computador:")}</Explica>
      <div className="grid grid-cols-2 gap-2">
        <MiniRuta titulo="Chrome" partes={["⋮", tr("Sitio para computadoras")]} />
        <MiniRuta titulo="Safari" partes={["aA", tr("Sitio de escritorio")]} />
      </div>
      <div className="rounded-2xl bg-kiri-emerald/[0.07] p-3 flex gap-2.5">
        <Laptop className="h-4 w-4 text-kiri-emerald shrink-0 mt-0.5" />
        <p className="text-[12px] leading-snug">{tr("¿Tienes un computador cerca? Es más fácil: entra a {0}, abre Movimientos del banco y sigue desde ahí. Se hace una sola vez.", [APP_KIRI])}</p>
      </div>
    </>,
  }

  const pasos: { titulo: string; icono: typeof Mail; cuerpo: ReactNode }[] = []
  pasos.push(pasoAlertas, pasoCorreoBanco)
  if (equipo === "cel" && correo !== "otro") pasos.push(pasoNavegador)

  if (correo === "gmail") {
    pasos.push({
      titulo: tr("Dale permiso a Kiri en Gmail"),
      icono: ShieldCheck,
      cuerpo: <>
        {Direccion}
        <PantallaMock titulo="Gmail" reducir={!!reducir} filas={[
          tr("Configuración (la rueda)"), tr("Ver todos los ajustes"), tr("Reenvío y correo POP/IMAP"),
          tr("Agregar una dirección de reenvío"), tr("Pega tu dirección · Siguiente"), tr("Continuar · Aceptar"),
        ]} />
        <BotonAbrir href={GMAIL.reenvio} texto={tr("Abrir esa parte de Gmail")} equipo={equipo} />
        <Nota icono={TriangleAlert} tono="ambar">{tr("Deja marcado «Inhabilitar el reenvío». Así a Kiri solo le llega lo de tu banco, nada más.")}</Nota>
      </>,
    })
    pasos.push({
      titulo: tr("Aprueba el permiso"),
      icono: Check,
      cuerpo: <EstadoPermiso porAprobar={gmailPorAprobar} aprobado={gmailAprobado || activo}
        onAprobar={() => { onAprobarGmail(); setGmailAprobado(true) }} onYaLoHice={() => setGmailAprobado(true)} reducir={!!reducir} />,
    })
    pasos.push({
      titulo: tr("Crea el filtro de tus bancos"),
      icono: Forward,
      cuerpo: <>
        <Explica>{tr("El filtro le pasa a Kiri solo los correos de tus bancos. Ya te armamos la búsqueda:")}</Explica>
        <CopiarCaja texto={busqueda} mono pequeno etiqueta={tr("Búsqueda para Gmail")} />
        <PantallaMock titulo="Gmail" reducir={!!reducir} filas={[
          tr("Pega la búsqueda en el buscador"), tr("Toca las opciones de búsqueda (las rayitas)"), tr("Crear filtro"),
          tr("Marca «Reenviarlo a» y elige tu dirección de Kiri"), tr("Crear filtro"),
        ]} />
        <BotonAbrir href={GMAIL.buscar(busqueda)} texto={tr("Abrir la búsqueda en Gmail")} equipo={equipo} />
      </>,
    })
  } else if (correo === "outlook") {
    pasos.push({
      titulo: tr("Crea una regla en Outlook"),
      icono: Forward,
      cuerpo: <>
        {Direccion}
        <PantallaMock titulo="Outlook" reducir={!!reducir} filas={[
          tr("Configuración (la rueda)"), tr("Correo"), tr("Reglas"), tr("Agregar nueva regla"),
          tr("Nombre: Kiri"), tr("Condición: «De» · el correo completo de tu banco"), tr("Acción: «Reenviar a» · tu dirección de Kiri"), tr("Guardar"),
        ]} />
        <ReenviarNoRedirigir />
        <Explica>{tr("En la condición «De» pega el correo completo de cada banco:")}</Explica>
        {correosParaLaRegla}
        <BotonAbrir href={OUTLOOK_REGLAS} texto={tr("Abrir las reglas de Outlook")} equipo={equipo} />
      </>,
    })
  } else {
    pasos.push({
      titulo: tr("Crea una regla en tu correo"),
      icono: Forward,
      cuerpo: <>
        {Direccion}
        <Explica>{tr("Busca en la configuración de tu correo «Reglas» o «Filtros» y crea una: si el correo viene de tu banco, reenviarlo a tu dirección de Kiri.")}</Explica>
        <ReenviarNoRedirigir />
        <MiniRuta titulo="iCloud" partes={[tr("Mail"), tr("Configuración"), tr("Reglas"), tr("Es de: tu banco"), tr("Reenviar a: Kiri")]} />
        {correosParaLaRegla}
        <Nota icono={TriangleAlert} tono="ambar">{tr("Yahoo gratis y algunos correos de empresa no dejan reenviar solo. Si es tu caso, usa Gmail o reenvía las alertas a mano.")}</Nota>
      </>,
    })
  }

  pasos.push({
    titulo: tr("Listo: pruébalo"),
    icono: Sparkles,
    cuerpo: <>
      <EstadoFinal activo={activo} reducir={!!reducir} />
      <Explica>{tr("Para probar ya, abre una alerta vieja de tu banco y reenvíala a tu dirección de Kiri. Aquí mismo te decimos si llegó.")}</Explica>
      {correoCuenta && <Nota icono={HelpCircle}>{tr("¿La mandas desde un correo distinto a {0}? La primera vez te preguntamos si es tuyo. Di que sí y listo.", [correoCuenta])}</Nota>}
    </>,
  })

  const total = pasos.length
  const actual = Math.min(paso, total - 1)
  const ir = (n: number) => { const d = Math.max(0, Math.min(total - 1, n)); setDir(d >= actual ? 1 : -1); setPaso(d); vibrar("toque") }
  const soltar = (_: unknown, info: PanInfo) => { if (info.offset.x < -60) ir(actual + 1); else if (info.offset.x > 60) ir(actual - 1) }
  const Icono = pasos[actual].icono

  return (
    <section className="space-y-4">
      {/* Tres preguntas de un toque */}
      <div className="space-y-2.5 rounded-2xl bg-muted/30 p-3">
        <Pregunta texto={tr("¿Qué correo usas?")}>
          <Segmentado valor={correo} onChange={v => { setCorreo(v); setPaso(0) }} opciones={[
            { v: "gmail", t: "Gmail" }, { v: "outlook", t: "Outlook", d: "Hotmail · Live" }, { v: "otro", t: tr("Otro") },
          ]} />
        </Pregunta>
        <Pregunta texto={tr("¿Desde dónde lo vas a hacer?")}>
          <Segmentado valor={equipo} onChange={v => { setEquipo(v); setPaso(0) }} opciones={[
            { v: "pc", t: tr("Computador"), icono: Laptop }, { v: "cel", t: tr("Celular"), icono: Smartphone },
          ]} />
        </Pregunta>
        <Pregunta texto={tr("¿Cuáles son tus bancos?")} ayuda={mios.length ? tr("{0} elegidos", [mios.length]) : tr("Si no eliges, van todos")}>
          <TiraFlechas>
            {bancos.map(b => {
              const on = mios.includes(b.id)
              return (
                <motion.button key={b.id} type="button" whileTap={{ scale: 0.92 }}
                  onClick={() => setMios(l => on ? l.filter(x => x !== b.id) : [...l, b.id])}
                  className={cn("shrink-0 flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                    on ? "border-kiri-emerald bg-kiri-emerald text-white" : "border-border bg-background hover:bg-muted")}>
                  {on ? <Check className="h-3 w-3" /> : <Landmark className="h-3 w-3 text-kiri-emerald" />}{b.nombre}
                </motion.button>
              )
            })}
          </TiraFlechas>
        </Pregunta>
      </div>

      {/* Barra de pasos */}
      <div className="flex gap-1.5">
        {pasos.map((_, k) => (
          <button key={k} type="button" onClick={() => ir(k)} aria-label={tr("Paso {0}", [k + 1])} className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
            <motion.span className="block h-full bg-kiri-emerald rounded-full" initial={false} animate={{ width: k <= actual ? "100%" : "0%" }} transition={{ duration: 0.35 }} />
          </button>
        ))}
      </div>

      <div className="relative overflow-hidden">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div key={`${correo}-${equipo}-${actual}`} custom={dir}
            initial={{ opacity: 0, x: dir * 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -40 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.2} onDragEnd={soltar}
            className="space-y-3 touch-pan-y pt-1.5">
            <div className="flex items-center gap-2.5">
              <motion.span initial={{ scale: 0.4, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 420, damping: 14 }}
                className="relative h-9 w-9 rounded-2xl bg-kiri-emerald text-white flex items-center justify-center shrink-0">
                <Icono className="h-4 w-4" />
                <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-background text-kiri-emerald text-[9px] font-black flex items-center justify-center ring-2 ring-kiri-emerald">{actual + 1}</span>
              </motion.span>
              <p className="text-[15px] font-black leading-tight">{pasos[actual].titulo}</p>
            </div>
            {pasos[actual].cuerpo}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex items-center justify-between">
        <button type="button" onClick={() => ir(actual - 1)} disabled={actual === 0} className="text-[12px] font-semibold text-muted-foreground disabled:opacity-0 px-2 py-1">{tr("Atrás")}</button>
        <span className="text-[11px] text-muted-foreground">{tr("Paso {0} de {1}", [actual + 1, total])}</span>
        {actual < total - 1 ? (
          <motion.button type="button" onClick={() => ir(actual + 1)} whileTap={{ scale: 0.95 }}
            className="flex items-center gap-1 rounded-full bg-kiri-emerald text-white px-4 py-2 text-[12px] font-bold shadow-md shadow-kiri-emerald/25">
            {tr("Siguiente")}<ArrowRight className="h-3.5 w-3.5" />
          </motion.button>
        ) : <span className="w-16" />}
      </div>

      <Preguntas />
    </section>
  )
}

// ─── Piezas ───────────────────────────────────────────────────────────────────

function Pregunta({ texto, ayuda, children }: { texto: string; ayuda?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-bold">{texto}</p>
        {ayuda && <span className="text-[10px] text-muted-foreground">{ayuda}</span>}
      </div>
      {children}
    </div>
  )
}

function Explica({ children }: { children: ReactNode }) {
  return <p className="text-[13px] leading-snug text-foreground/85">{children}</p>
}

function Nota({ icono: Icono, tono, children }: { icono: typeof Mail; tono?: "ambar"; children: ReactNode }) {
  return (
    <p className={cn("text-[11.5px] leading-snug flex gap-1.5 rounded-xl px-2.5 py-2",
      tono === "ambar" ? "bg-amber-400/10 text-amber-800 dark:text-amber-200" : "bg-muted/40 text-muted-foreground")}>
      <Icono className={cn("h-3.5 w-3.5 shrink-0 mt-px", tono === "ambar" ? "text-amber-500" : "text-kiri-emerald")} />{children}
    </p>
  )
}

function CopiarCaja({ texto, etiqueta, mono, pequeno }: { texto: string; etiqueta: string; mono?: boolean; pequeno?: boolean }) {
  const [copiado, setCopiado] = useState(false)
  const copiar = async () => { await copiarTexto(texto); setCopiado(true); vibrar("toque"); window.setTimeout(() => setCopiado(false), 1800) }
  return (
    <button type="button" onClick={copiar}
      className={cn("w-full rounded-2xl px-3 py-2.5 text-left transition-colors border-2 border-dashed",
        copiado ? "border-kiri-emerald bg-kiri-emerald/10" : "border-kiri-emerald/40 bg-kiri-emerald/[0.05] hover:bg-kiri-emerald/10")}>
      <span className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{etiqueta}</span>
        <motion.span key={String(copiado)} initial={{ scale: 0.6 }} animate={{ scale: 1 }}
          className={cn("shrink-0 flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold", copiado ? "bg-kiri-emerald text-white" : "bg-kiri-emerald/15 text-kiri-emerald")}>
          {copiado ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copiado ? tr("Copiado") : tr("Copiar")}
        </motion.span>
      </span>
      <span className={cn("mt-1 block break-all font-bold", mono && "font-mono", pequeno ? "text-[11px] leading-snug line-clamp-3" : "text-[13px]")}>{texto}</span>
    </button>
  )
}

function ChipCopiable({ texto }: { texto: string }) {
  const [ok, setOk] = useState(false)
  return (
    <button type="button" onClick={async () => { await copiarTexto(texto); setOk(true); vibrar("toque"); window.setTimeout(() => setOk(false), 1400) }}
      className={cn("flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[11px] font-semibold transition-colors", ok ? "bg-kiri-emerald text-white" : "bg-muted hover:bg-muted/70")}>
      {ok ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3 text-muted-foreground" />}{texto}
    </button>
  )
}

function BotonAbrir({ href, texto, equipo }: { href: string; texto: string; equipo: Equipo }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <div className="space-y-1.5">
      <a href={href} target="_blank" rel="noopener noreferrer"
        className="w-full h-11 rounded-xl bg-foreground text-background text-[13px] font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform">
        {texto}<ExternalLink className="h-3.5 w-3.5" />
      </a>
      {equipo === "cel" && (
        <button type="button" onClick={async () => { await copiarTexto(href); setCopiado(true); window.setTimeout(() => setCopiado(false), 1600) }}
          className="w-full text-[11px] text-muted-foreground flex items-center justify-center gap-1 py-1">
          {copiado ? <Check className="h-3 w-3 text-kiri-emerald" /> : <Copy className="h-3 w-3" />}
          {copiado ? tr("Enlace copiado: pégalo en Chrome o Safari") : tr("¿Se abre la app? Copia el enlace y pégalo en el navegador")}
        </button>
      )}
    </div>
  )
}

/** Camino corto en fichas: Chrome → ⋮ → Sitio para computadoras */
function MiniRuta({ titulo, partes }: { titulo: string; partes: string[] }) {
  return (
    <div className="rounded-2xl bg-muted/40 p-2.5 space-y-1.5">
      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{titulo}</p>
      <div className="flex flex-wrap items-center gap-1">
        {partes.map((p, k) => (
          <motion.span key={p + k} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + k * 0.12 }} className="flex items-center gap-1">
            {k > 0 && <ArrowRight className="h-3 w-3 text-muted-foreground" />}
            <span className="rounded-lg bg-background px-2 py-0.5 text-[11px] font-semibold">{p}</span>
          </motion.span>
        ))}
      </div>
    </div>
  )
}

/**
 * Mini pantalla del correo: una lista de lo que hay que tocar y un dedo que
 * va bajando y "toca" cada fila en orden, en bucle.
 */
function PantallaMock({ titulo, filas, reducir }: { titulo: string; filas: string[]; reducir: boolean }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (reducir) return
    const t = window.setInterval(() => setI(n => (n + 1) % (filas.length + 1)), 1100)
    return () => window.clearInterval(t)
  }, [reducir, filas.length])
  const activa = reducir ? -1 : Math.min(i, filas.length - 1)
  return (
    <div className="rounded-2xl border border-border bg-background overflow-hidden shadow-sm">
      <div className="flex items-center gap-1.5 border-b border-border bg-muted/40 px-3 py-1.5">
        <span className="h-2 w-2 rounded-full bg-rose-400" /><span className="h-2 w-2 rounded-full bg-amber-400" /><span className="h-2 w-2 rounded-full bg-emerald-400" />
        <span className="ml-1.5 text-[10px] font-bold text-muted-foreground">{titulo}</span>
      </div>
      <ol className="p-1.5 space-y-0.5">
        {filas.map((f, k) => {
          const hecha = !reducir && k < activa
          const on = k === activa
          return (
            <li key={k} className={cn("relative flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] transition-colors duration-300",
              on ? "bg-kiri-emerald/12 font-bold" : hecha ? "text-muted-foreground" : "")}>
              <span className={cn("h-5 w-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 transition-colors duration-300",
                on || hecha ? "bg-kiri-emerald text-white" : "bg-muted text-muted-foreground")}>
                {hecha ? <Check className="h-3 w-3" /> : k + 1}
              </span>
              <span className="min-w-0 flex-1">{f}</span>
              {on && (
                <motion.span layoutId={`dedo-${titulo}`} className="text-kiri-emerald" transition={{ type: "spring", stiffness: 300, damping: 26 }}>
                  <motion.span className="block" animate={{ scale: [1, 0.8, 1] }} transition={{ duration: 0.5, delay: 0.35 }}>
                    <MousePointer2 className="h-4 w-4 fill-kiri-emerald/30" />
                  </motion.span>
                </motion.span>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** Un celular que recibe la alerta del banco */
function AlertaDemo({ reducir }: { reducir: boolean }) {
  return (
    <div className="relative mx-auto w-full max-w-[260px] rounded-[22px] border-4 border-foreground/80 bg-muted/40 p-2.5 pt-4">
      <span className="absolute top-1.5 left-1/2 -translate-x-1/2 h-1 w-10 rounded-full bg-foreground/30" />
      <motion.div initial={{ y: -14, opacity: 0 }} animate={reducir ? { y: 0, opacity: 1 } : { y: [-14, 0, 0, -14], opacity: [0, 1, 1, 0] }}
        transition={reducir ? undefined : { duration: 3.6, times: [0, 0.15, 0.85, 1], repeat: Infinity, repeatDelay: 0.6 }}
        className="rounded-xl bg-background p-2 shadow-md flex gap-2">
        <span className="h-7 w-7 rounded-lg bg-amber-400 text-white flex items-center justify-center shrink-0"><Landmark className="h-3.5 w-3.5" /></span>
        <span className="min-w-0 text-[10.5px] leading-tight">
          <b className="block">{tr("Alertas de tu banco")}</b>
          <span className="text-muted-foreground">{tr("Compraste $45.000 en Éxito con tu tarjeta *1234")}</span>
        </span>
      </motion.div>
      <div className="mt-2 flex items-center justify-between rounded-xl bg-background px-2.5 py-2 text-[11px] font-semibold">
        <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-kiri-emerald" />{tr("Alertas por correo")}</span>
        <span className="h-4 w-7 rounded-full bg-kiri-emerald p-0.5 flex justify-end"><span className="h-3 w-3 rounded-full bg-white" /></span>
      </div>
    </div>
  )
}

function EstadoPermiso({ porAprobar, aprobado, onAprobar, onYaLoHice, reducir }: {
  porAprobar: boolean; aprobado: boolean; onAprobar: () => void; onYaLoHice: () => void; reducir: boolean
}) {
  if (aprobado) return (
    <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-2xl bg-kiri-emerald/10 p-4 flex items-center gap-3">
      <span className="h-10 w-10 rounded-full bg-kiri-emerald text-white flex items-center justify-center shrink-0"><Check className="h-5 w-5" /></span>
      <div>
        <p className="text-sm font-black">{tr("Permiso listo")}</p>
        <p className="text-[12px] text-muted-foreground">{tr("En la página de Google toca «Confirmar». Luego sigue con el filtro.")}</p>
      </div>
    </motion.div>
  )
  if (porAprobar) return (
    <div className="space-y-2">
      <Explica>{tr("Gmail le mandó a Kiri el código de confirmación. Toca el botón y en la página de Google toca «Confirmar».")}</Explica>
      <motion.button type="button" onClick={onAprobar} whileTap={{ scale: 0.97 }}
        animate={reducir ? undefined : { boxShadow: ["0 0 0 0 rgba(251,191,36,0.5)", "0 0 0 12px rgba(251,191,36,0)"] }}
        transition={{ duration: 1.4, repeat: Infinity }}
        className="w-full h-12 rounded-2xl bg-amber-400 text-amber-950 text-sm font-black flex items-center justify-center gap-2">
        <BellRing className="h-4 w-4" />{tr("Aprobar en Gmail")}
      </motion.button>
    </div>
  )
  return (
    <div className="space-y-2.5">
      <div className="rounded-2xl bg-muted/40 p-4 flex items-center gap-3">
        <span className="relative h-10 w-10 shrink-0">
          {!reducir && <motion.span className="absolute inset-0 rounded-full bg-kiri-emerald/30" animate={{ scale: [1, 1.6], opacity: [0.6, 0] }} transition={{ duration: 1.6, repeat: Infinity }} />}
          <span className="relative h-10 w-10 rounded-full bg-kiri-emerald/15 text-kiri-emerald flex items-center justify-center"><Loader2 className="h-5 w-5 animate-spin" /></span>
        </span>
        <div>
          <p className="text-sm font-bold">{tr("Esperando el correo de Gmail…")}</p>
          <p className="text-[12px] text-muted-foreground">{tr("Llega en menos de un minuto después de agregar la dirección. Aquí aparece el botón para aprobarlo.")}</p>
        </div>
      </div>
      <button type="button" onClick={onYaLoHice} className="w-full text-[12px] font-semibold text-muted-foreground py-1">{tr("Ya lo aprobé")}</button>
    </div>
  )
}

function EstadoFinal({ activo, reducir }: { activo: boolean; reducir: boolean }) {
  return activo ? (
    <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-2xl bg-kiri-emerald text-white p-4 flex items-center gap-3">
      <motion.span animate={reducir ? undefined : { rotate: [0, -10, 10, 0] }} transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 1 }}
        className="h-10 w-10 rounded-full bg-white/20 flex items-center justify-center shrink-0"><Check className="h-5 w-5" /></motion.span>
      <div>
        <p className="text-sm font-black">{tr("¡Funcionando!")}</p>
        <p className="text-[12px] text-white/80">{tr("Ya llegan tus alertas. Cada compra aparece aquí para confirmarla.")}</p>
      </div>
    </motion.div>
  ) : (
    <div className="rounded-2xl bg-muted/40 p-4 flex items-center gap-3">
      <span className="relative h-10 w-10 shrink-0">
        {!reducir && <motion.span className="absolute inset-0 rounded-full bg-amber-400/40" animate={{ scale: [1, 1.6], opacity: [0.6, 0] }} transition={{ duration: 1.8, repeat: Infinity }} />}
        <span className="relative h-10 w-10 rounded-full bg-amber-400/20 text-amber-600 flex items-center justify-center"><Mail className="h-5 w-5" /></span>
      </span>
      <div>
        <p className="text-sm font-bold">{tr("Esperando tu primer correo")}</p>
        <p className="text-[12px] text-muted-foreground">{tr("Cuando llegue la primera alerta, esto se pone verde y te avisamos.")}</p>
      </div>
    </div>
  )
}

const PREGUNTAS = () => [
  { p: tr("¿Kiri puede leer todo mi correo?"), r: tr("No. Kiri solo recibe lo que tu filtro le reenvía: las alertas de tus bancos. El resto de tu correo nunca sale de tu cuenta.") },
  { p: tr("¿Es seguro?"), r: tr("Kiri no entra a tu banco ni te pide claves. Solo acepta correos de bancos reales o reenviados desde un correo que tú digas que es tuyo, así que nadie puede meterte movimientos falsos escribiendo a tu dirección.") },
  { p: tr("¿Cómo lo apago?"), r: tr("Borra el filtro o la regla en tu correo. Si crees que alguien tiene tu dirección de Kiri, toca «Cambiar dirección» y la anterior deja de recibir.") },
  { p: tr("No me llega nada"), r: tr("Casi siempre es una de estas: la regla dice «Redirigir a» y debe decir «Reenviar a»; el correo del banco está incompleto (va entero, con lo que va antes de la @); la dirección de Kiri quedó cortada al pegarla; o en Gmail falta aprobar el permiso.") },
  { p: tr("¿Y si mi banco no está en la lista?"), r: tr("Escríbele a Kiri Coach o a soporte con el correo desde el que te llegan las alertas y lo agregamos.") },
]

function Preguntas() {
  const [abierta, setAbierta] = useState<number | null>(null)
  return (
    <div className="border-t border-border pt-3 space-y-1">
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5"><HelpCircle className="h-3.5 w-3.5" />{tr("Dudas comunes")}</p>
      {PREGUNTAS().map((q, k) => (
        <div key={k} className="rounded-xl hover:bg-muted/30">
          <button type="button" onClick={() => setAbierta(a => a === k ? null : k)} className="w-full flex items-center justify-between gap-2 px-2 py-2 text-left text-[13px] font-semibold">
            {q.p}<ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform shrink-0", abierta === k && "rotate-180")} />
          </button>
          <AnimatePresence initial={false}>
            {abierta === k && (
              <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden px-2 pb-2 text-[12px] leading-snug text-muted-foreground">{q.r}</motion.p>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  )
}
