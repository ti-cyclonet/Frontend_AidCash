"use client"

import { useEffect, useState } from "react"
import { Landmark, Lock, RefreshCw, Loader2, Zap, Bug, Scale, ShieldCheck, EyeOff, Unplug, Sparkles, BellRing } from "lucide-react"
import { motion } from "framer-motion"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { usePlan } from "@/lib/plan-context"
import { openBankingApi, type BelvoLink } from "@/lib/api-client"
import { tr } from "@/lib/i18n"

/**
 * Conexión con el banco (Belvo) — KIRI PRO.
 *
 * Sin PRO muestra el candado y el aviso para subir de plan. Con PRO muestra
 * los bancos ya conectados (y sincronizarlos); si el servidor todavía no tiene
 * las credenciales de Belvo, dice que está por llegar en vez de fallar.
 */
export function ConexionBancoCard() {
  const { hasFeature, loading } = usePlan()
  const esPro = hasFeature("openBanking")
  const [configurado, setConfigurado] = useState<boolean | null>(null)
  const [links, setLinks] = useState<BelvoLink[]>([])
  const [sincronizando, setSincronizando] = useState<string | null>(null)
  const [explicar, setExplicar] = useState(false)

  useEffect(() => {
    if (loading || !esPro) return
    openBankingApi.getStatus().then(({ data }) => {
      setConfigurado(!!data?.configured)
      if (data?.configured) openBankingApi.listLinks().then(({ data: l }) => setLinks(l?.links ?? []))
    })
  }, [loading, esPro])

  const pedirPro = () => window.dispatchEvent(new CustomEvent("kiri:limite", { detail: {
    codigo: "FUNCION", mejora: { plan: tr("KIRI PRO") },
    mensaje: tr("Conectar tu banco para traer tus movimientos solos es parte de KIRI PRO."),
  } }))

  const sincronizar = async (id: string) => {
    setSincronizando(id)
    await openBankingApi.syncLink(id)
    setSincronizando(null)
  }

  // Con bancos ya conectados la tarjeta sirve para sincronizar; si no, explica qué es
  const conBancos = esPro && configurado && links.length > 0

  return (
    <>
    <button type="button" onClick={conBancos ? undefined : () => setExplicar(true)}
      className="w-full flex items-start gap-3 p-4 text-left hover:bg-muted/30 transition-colors">
      <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${esPro ? "bg-amber-100 text-amber-600" : "bg-muted text-muted-foreground"}`}>
        {esPro ? <Landmark className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
      </div>
      <div className="flex-1 min-w-0">
        <span className="font-medium flex items-center gap-1.5">{tr("Conexión con tu banco")}<span className="text-[8px] font-black text-amber-700 dark:text-amber-300 bg-amber-400/25 px-1.5 py-0.5 rounded">{tr("PRO")}</span>
        </span>
        {!esPro ? (
          <p className="text-[10px] text-muted-foreground">{tr("Trae tus movimientos del banco sin anotarlos a mano. Disponible en KIRI PRO.")}</p>
        ) : configurado === null ? (
          <p className="text-[10px] text-muted-foreground">{tr("Revisando…")}</p>
        ) : !configurado ? (
          <p className="text-[10px] text-muted-foreground">{tr("Pronto disponible: estamos terminando la conexión con los bancos. Te avisaremos cuando puedas activarla.")}</p>
        ) : links.length === 0 ? (
          <p className="text-[10px] text-muted-foreground">{tr("Aún no conectas ningún banco. Muy pronto podrás hacerlo desde aquí.")}</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {links.map(l => (
              <li key={l.id} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate">{l.institution}</span>
                <span role="button" tabIndex={0} onClick={() => sincronizar(l.id)} onKeyDown={e => { if (e.key === "Enter") sincronizar(l.id) }}
                  className="text-kiri-emerald font-bold flex items-center gap-1 cursor-pointer">
                  {sincronizando === l.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}{" "}{tr("Sincronizar")}</span>
              </li>
            ))}
          </ul>
        )}
        {!conBancos && <span className="mt-1 inline-block text-[10px] font-bold text-kiri-emerald">{tr("¿Qué es esto?")}</span>}
      </div>
    </button>
    <ExplicacionBanco open={explicar} onOpenChange={setExplicar} esPro={esPro} pronto={esPro && configurado === false}
      onQuieroPro={() => { setExplicar(false); pedirPro() }} />
    </>
  )
}

const BENEFICIOS = [
  { Icono: Zap, titulo: tr("Tus movimientos llegan solos"), texto: tr("Cada compra y cada pago del banco aparece en Kiri sin que lo anotes.") },
  { Icono: Bug, titulo: tr("Cazas los gastos hormiga"), texto: tr("Kiri los reconoce y los suma por ti, incluso los que se te olvidan.") },
  { Icono: Scale, titulo: tr("Tu saldo siempre cuadra"), texto: tr("Tu billetera, tu presupuesto y tu plan semanal se calculan con lo que de verdad pasó.") },
]

const SEGURIDAD = [
  { Icono: EyeOff, texto: tr("Solo lectura: Kiri ve tus movimientos, pero no puede mover ni sacar tu plata.") },
  { Icono: ShieldCheck, texto: tr("La conexión se hace a través de un proveedor regulado y va cifrada.") },
  { Icono: Unplug, texto: tr("La desconectas cuando quieras desde aquí mismo.") },
]

/** Explicación breve: qué es la conexión con el banco y por qué vale la pena. */
function ExplicacionBanco({ open, onOpenChange, esPro, pronto, onQuieroPro }: {
  open: boolean; onOpenChange: (v: boolean) => void; esPro: boolean; pronto: boolean; onQuieroPro: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md p-0 lg:p-0 gap-0 overflow-hidden">
        <div className="relative overflow-hidden px-6 pt-7 pb-6 text-white" style={{ background: "linear-gradient(160deg,#2d6a4f,#1b4332)" }}>
          {[0, 1, 2, 3, 4].map(i => (
            <motion.span key={i} aria-hidden className="absolute h-1.5 w-1.5 rounded-full bg-white/40"
              style={{ left: `${12 + i * 19}%`, top: `${20 + (i % 3) * 22}%` }}
              animate={{ y: [0, -10, 0], opacity: [0.2, 0.8, 0.2] }} transition={{ duration: 2.6 + i * 0.4, repeat: Infinity, delay: i * 0.3 }} />
          ))}
          <div className="relative flex items-center gap-3">
            <motion.div initial={{ scale: 0.6, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 14 }}
              className="h-14 w-14 rounded-2xl bg-white/15 flex items-center justify-center">
              <Landmark className="h-7 w-7" />
            </motion.div>
            <motion.div initial={{ x: -10, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.1 }}>
              <span className="text-[10px] font-black uppercase tracking-widest bg-amber-400/90 text-amber-950 rounded px-1.5 py-0.5">{tr("KIRI PRO")}</span>
              <DialogTitle className="mt-1 text-xl font-black text-white">{tr("Conexión con tu banco")}</DialogTitle>
            </motion.div>
          </div>
          <DialogDescription className="relative mt-3 text-sm text-white/80">
            {tr("Conectas tu cuenta una vez y Kiri trae tus movimientos solo. Menos tiempo anotando, más tiempo decidiendo.")}
          </DialogDescription>
        </div>

        <div className="px-6 py-5 space-y-5">
          <div className="space-y-3">
            {BENEFICIOS.map((b, i) => (
              <motion.div key={b.titulo} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.08 }}
                className="flex items-start gap-3">
                <div className="h-9 w-9 shrink-0 rounded-xl bg-kiri-emerald/10 text-kiri-emerald dark:text-kiri-mint flex items-center justify-center"><b.Icono className="h-4 w-4" /></div>
                <div>
                  <p className="text-sm font-bold">{b.titulo}</p>
                  <p className="text-xs text-muted-foreground">{b.texto}</p>
                </div>
              </motion.div>
            ))}
          </div>

          <div className="rounded-2xl bg-muted/50 p-3.5 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{tr("Tu plata, segura")}</p>
            {SEGURIDAD.map(s => (
              <p key={s.texto} className="flex items-start gap-2 text-xs"><s.Icono className="h-3.5 w-3.5 mt-0.5 shrink-0 text-kiri-emerald dark:text-kiri-mint" />{s.texto}</p>
            ))}
          </div>

          {esPro ? (
            <div className="flex items-center gap-2 rounded-2xl bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
              <BellRing className="h-4 w-4 shrink-0" />
              {pronto ? tr("Ya la tienes incluida. Estamos terminando la conexión con los bancos y te avisaremos apenas puedas activarla.") : tr("Ya la tienes incluida en tu plan.")}
            </div>
          ) : (
            <motion.button whileTap={{ scale: 0.98 }} onClick={onQuieroPro}
              className="w-full h-11 rounded-xl bg-kiri-emerald text-white font-bold text-sm flex items-center justify-center gap-1.5">
              <Sparkles className="h-4 w-4" />{tr("Quiero KIRI PRO")}
            </motion.button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
