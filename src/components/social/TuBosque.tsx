"use client"

/**
 * Social con el árbol: tus conexiones son tu bosque. Tu árbol en el centro y
 * cada persona conectada como un arbolito con su foto o iniciales, que se
 * mecen. Arriba cuántas personas hay y el botón para invitar.
 */
import { motion, useReducedMotion } from "framer-motion"
import { UserPlus } from "lucide-react"
import { UserAvatar } from "@/components/social/UserAvatar"
import type { Connection } from "@/lib/types"
import { tr } from "@/lib/i18n"

const COLOR_ROL: Record<string, string> = { PARTNER: "#F472B6", FAMILY: "#A78BFA", FRIEND: "#60A5FA" }

function Arbolito({ children, color, i, grande }: { children: React.ReactNode; color: string; i: number; grande?: boolean }) {
  const reducir = useReducedMotion()
  return (
    <motion.div className="flex flex-col items-center" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.08 * i }}>
      <motion.div style={{ originY: 1 }} animate={reducir ? undefined : { rotate: [-2, 2, -2] }} transition={{ duration: 3 + (i % 3) * 0.6, repeat: Infinity, ease: "easeInOut" }}
        className="flex flex-col items-center">
        <div className="rounded-full p-[3px]" style={{ background: color }}>{children}</div>
        <span className={grande ? "h-4 w-1.5 rounded-b bg-[#7F5539]" : "h-3 w-1 rounded-b bg-[#7F5539]"} />
      </motion.div>
    </motion.div>
  )
}

export function TuBosque({ conexiones, myId, pendientes, onInvitar }: {
  conexiones: Connection[]
  myId: string
  pendientes: number
  onInvitar: () => void
}) {
  const personas = conexiones.map(c => ({ id: c.id, rol: c.role as string, peer: c.requesterId === myId ? c.addressee : c.requester })).filter(p => p.peer)
  const visibles = personas.slice(0, 6)
  const izquierda = visibles.filter((_, i) => i % 2 === 1).reverse()
  const derecha = visibles.filter((_, i) => i % 2 === 0)
  const n = personas.length
  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-[28px] text-white shadow-xl shadow-violet-900/20"
      style={{ background: "linear-gradient(160deg, #7C6FE0 0%, #4F5BB8 50%, #2D3A6E 100%)" }}>
      <div aria-hidden className="absolute -top-16 -left-10 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
      <div className="relative p-5 pb-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/70">{tr("Tu bosque")}</p>
            <p className="text-[20px] font-black leading-tight">
              {n === 0 ? tr("Aún creces solo") : n === 1 ? tr("1 persona crece contigo") : tr("{0} personas crecen contigo", [n])}
            </p>
            <p className="text-[11.5px] text-white/75 mt-0.5">
              {pendientes > 0 ? tr("Tienes {0} solicitud(es) por responder.", [pendientes]) : tr("Ahorren juntos, préstense con fecha y repartan cuentas.")}
            </p>
          </div>
          <motion.button type="button" whileTap={{ scale: 0.92 }} onClick={onInvitar}
            className="shrink-0 h-10 rounded-2xl bg-white text-indigo-700 px-3.5 text-[12.5px] font-black flex items-center gap-1.5 shadow-lg">
            <UserPlus className="h-4 w-4" />{tr("Invitar")}
          </motion.button>
        </div>

        {/* El bosque: tú en el centro y tus conexiones alrededor */}
        <div className="relative flex items-end justify-center gap-2.5 pt-2">
          <span aria-hidden className="absolute bottom-0 left-4 right-4 h-3 rounded-[50%] bg-[#2D6A4F]/70" />
          {izquierda.map((p, i) => (
            <Arbolito key={p.id} i={i + 1} color={COLOR_ROL[p.rol] ?? "#60A5FA"}>
              <UserAvatar nombre={p.peer!.nombre} avatarUrl={p.peer!.avatarUrl} className="h-9 w-9" fallbackClassName="bg-white text-indigo-700 text-[11px]" />
            </Arbolito>
          ))}
          <Arbolito i={0} color="#52B788" grande>
            <span className="h-12 w-12 rounded-full bg-white text-emerald-700 flex items-center justify-center text-[12px] font-black">{tr("Tú")}</span>
          </Arbolito>
          {derecha.map((p, i) => (
            <Arbolito key={p.id} i={i + 1} color={COLOR_ROL[p.rol] ?? "#60A5FA"}>
              <UserAvatar nombre={p.peer!.nombre} avatarUrl={p.peer!.avatarUrl} className="h-9 w-9" fallbackClassName="bg-white text-indigo-700 text-[11px]" />
            </Arbolito>
          ))}
          {n === 0 && [0, 1].map(i => (
            <motion.span key={i} className="h-10 w-10 rounded-full border-2 border-dashed border-white/40 flex items-center justify-center mb-3"
              animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.8, delay: i * 0.4, repeat: Infinity }}>
              <UserPlus className="h-4 w-4 text-white/70" />
            </motion.span>
          ))}
        </div>
        {n > visibles.length && <p className="text-center text-[11px] text-white/75">{tr("y {0} más", [n - visibles.length])}</p>}
        <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10.5px] text-white/80">
          {[["PARTNER", tr("Pareja")], ["FAMILY", tr("Familia")], ["FRIEND", tr("Amigos")]].map(([k, t]) => (
            <span key={k} className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: COLOR_ROL[k] }} />{t}</span>
          ))}
        </div>
      </div>
    </motion.section>
  )
}
