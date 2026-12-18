"use client"

import { motion } from "framer-motion"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { PremioKiri } from "@/components/iconos/PremioKiri"

/**
 * Modal de celebración genérico — mismo look & feel que el cofre sorpresa de
 * Misiones (ícono con resorte + texto que aparece después), reutilizado para
 * cualquier "logro" puntual: liquidar una deuda, alcanzar una meta de ahorro,
 * etc. Antes estos momentos no tenían ningún festejo en la app — el usuario
 * pagaba su última cuota o completaba su meta y la UI seguía como si nada.
 */
export function CelebrationModal({
  open,
  onClose,
  icon,
  title,
  subtitle,
  buttonLabel = "Genial",
}: {
  open: boolean
  onClose: () => void
  icon: string
  title: string
  subtitle: string
  buttonLabel?: string
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="text-center">
        <DialogTitle className="sr-only">{title}</DialogTitle>
        {open && (
          <>
            <motion.div
              key="celebration-icon"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", damping: 12, stiffness: 200 }}
              className="relative mx-auto mb-3 flex h-28 w-28 items-center justify-center"
            >
              {/* destello y hojitas que salen alrededor del premio */}
              <motion.span className="absolute inset-0 rounded-full bg-amber-300/40 blur-2xl"
                initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: [0.4, 1.4, 1], opacity: [0, 1, 0.6] }} transition={{ duration: 0.9 }} />
              {Array.from({ length: 8 }, (_, i) => {
                const a = (i / 8) * Math.PI * 2
                return (
                  <motion.span key={i} className="absolute h-2.5 w-1.5 rounded-full"
                    style={{ background: i % 2 ? "#34d399" : "#fbbf24" }}
                    initial={{ x: 0, y: 0, opacity: 0, rotate: 0 }}
                    animate={{ x: Math.cos(a) * 62, y: Math.sin(a) * 62, opacity: [0, 1, 0], rotate: 180 }}
                    transition={{ duration: 1.1, delay: 0.15, ease: "easeOut" }} />
                )
              })}
              <PremioKiri icono={icon} className="relative h-24 w-24 drop-shadow-lg" />
            </motion.div>
            <motion.div
              key="celebration-text"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
            >
              <p className="text-lg font-black">{title}</p>
              <p className="text-xs text-muted-foreground mb-5">{subtitle}</p>
              <Button
                onClick={onClose}
                className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl"
              >
                {buttonLabel}
              </Button>
            </motion.div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
