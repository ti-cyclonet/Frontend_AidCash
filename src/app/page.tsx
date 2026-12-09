"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Leaf, Sprout } from "lucide-react"
import { tr } from "@/lib/i18n"

export default function SplashScreen() {
  const router = useRouter()
  const [phase, setPhase] = useState<"enter" | "hold" | "exit">("enter")

  useEffect(() => {
    const t1 = setTimeout(() => setPhase("hold"), 500)
    const t2 = setTimeout(() => setPhase("exit"), 2200)
    const t3 = setTimeout(() => router.replace("/login"), 2600)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      clearTimeout(t3)
    }
  }, [router])

  return (
    <div
      className="flex h-screen flex-col items-center justify-center bg-kiri-forest gap-8 transition-opacity duration-500"
      style={{ opacity: phase === "exit" ? 0 : 1 }}
    >
      {/* Logo icon */}
      <div
        className="transition-all duration-700 ease-out"
        style={{
          transform: phase === "enter" ? "scale(0.7) translateY(20px)" : "scale(1) translateY(0)",
          opacity: phase === "enter" ? 0 : 1,
        }}
      >
        <div className="h-28 w-28 bg-kiri-sage/40 backdrop-blur-sm rounded-[2rem] shadow-2xl shadow-black/20 flex items-center justify-center">
          <Sprout className="kiri-splash-brote h-14 w-14 text-kiri-cream" strokeWidth={1.5} />
        </div>
      </div>

      {/* Brand name */}
      <div
        className="flex flex-col items-center gap-2 transition-all duration-700 delay-150 ease-out"
        style={{
          transform: phase === "enter" ? "translateY(16px)" : "translateY(0)",
          opacity: phase === "enter" ? 0 : 1,
        }}
      >
        <h1 className="text-4xl font-bold tracking-tight text-white">{tr("Kiri Finance")}</h1>
        <p className="text-white/50 text-sm font-medium">{tr("Tus finanzas, en orden.")}</p>
      </div>

      {/* Cargando: tres hojas que brotan una tras otra y se mecen, como el árbol de Kiri */}
      <div
        className="mt-4 flex items-end gap-3 transition-opacity duration-300"
        style={{ opacity: phase === "hold" ? 1 : 0 }}
        role="status"
        aria-label={tr("Cargando")}
      >
        {[0, 1, 2].map(i => (
          <Leaf
            key={i}
            className="kiri-splash-hoja h-5 w-5 text-kiri-cream/80"
            strokeWidth={1.8}
            style={{ animationDelay: `${i * 180}ms` }}
          />
        ))}
      </div>
      <style>{`
        .kiri-splash-brote { transform-origin: 50% 100%; animation: kiri-splash-mecer 2.4s ease-in-out infinite; }
        .kiri-splash-hoja { transform-origin: 50% 100%; animation: kiri-splash-brotar 1.1s cubic-bezier(.34,1.56,.64,1) infinite alternate; }
        @keyframes kiri-splash-mecer { 0%, 100% { transform: rotate(-4deg); } 50% { transform: rotate(4deg); } }
        @keyframes kiri-splash-brotar {
          0% { transform: translateY(6px) scale(.55) rotate(-18deg); opacity: .35; }
          60% { opacity: 1; }
          100% { transform: translateY(-4px) scale(1) rotate(12deg); opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) { .kiri-splash-brote, .kiri-splash-hoja { animation: none; } }
      `}</style>
    </div>
  )
}
