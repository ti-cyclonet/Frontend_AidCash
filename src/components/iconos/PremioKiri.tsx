"use client"

/**
 * Premios dibujados para los momentos grandes (sacudir el árbol, reclamar una
 * misión, cumplir una meta): frutas, hoja, estrella, rayo, gema, trofeo,
 * brote y medalla de meta. Reemplazan a los emojis; cada uno con brillo y
 * sombra para que se vean como objetos del jardín.
 */
import { useId } from "react"
import { cn } from "@/lib/utils"

export type TipoPremio = "hoja" | "manzana" | "pera" | "naranja" | "uvas" | "estrella" | "rayo" | "gema" | "trofeo" | "brote" | "carta" | "chispa" | "meta" | "arbol" | "llama"

const DE_EMOJI: Record<string, TipoPremio> = {
  "🍃": "hoja", "🍎": "manzana", "🍐": "pera", "🍊": "naranja", "🍇": "uvas", "🌟": "estrella", "⭐": "estrella",
  "⚡": "rayo", "💎": "gema", "🏆": "trofeo", "🌱": "brote", "💌": "carta", "✨": "chispa", "🎉": "meta", "🎯": "meta", "🌳": "arbol", "🔥": "llama",
}

export function tipoPremio(icono?: string | null): TipoPremio {
  if (!icono) return "chispa"
  return (["hoja", "manzana", "pera", "naranja", "uvas", "estrella", "rayo", "gema", "trofeo", "brote", "carta", "chispa", "meta", "arbol", "llama"] as string[]).includes(icono)
    ? icono as TipoPremio : DE_EMOJI[icono] ?? DE_EMOJI[icono.replace(/️/g, "")] ?? "chispa"
}

export function PremioKiri({ icono, className }: { icono?: string | null; className?: string }) {
  const id = useId().replace(/:/g, "")
  const t = tipoPremio(icono)
  const g = (n: string) => `url(#${id}${n})`
  const brillo = <ellipse cx="38" cy="36" rx="7" ry="11" fill="#fff" opacity=".45" transform="rotate(-30 38 36)" />
  const sombra = <ellipse cx="50" cy="92" rx="22" ry="4" fill="#000" opacity=".15" />
  return (
    <svg viewBox="0 0 100 100" className={cn("h-16 w-16", className)} aria-hidden>
      <defs>
        <radialGradient id={`${id}r`} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#fca5a5" /><stop offset=".5" stopColor="#ef4444" /><stop offset="1" stopColor="#991b1b" /></radialGradient>
        <radialGradient id={`${id}p`} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#ecfccb" /><stop offset=".5" stopColor="#a3e635" /><stop offset="1" stopColor="#4d7c0f" /></radialGradient>
        <radialGradient id={`${id}n`} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#fed7aa" /><stop offset=".5" stopColor="#fb923c" /><stop offset="1" stopColor="#c2410c" /></radialGradient>
        <radialGradient id={`${id}u`} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#e9d5ff" /><stop offset=".55" stopColor="#a855f7" /><stop offset="1" stopColor="#6b21a8" /></radialGradient>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#86efac" /><stop offset="1" stopColor="#15803d" /></linearGradient>
        <linearGradient id={`${id}o`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fef08a" /><stop offset=".5" stopColor="#facc15" /><stop offset="1" stopColor="#ca8a04" /></linearGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#cffafe" /><stop offset=".5" stopColor="#22d3ee" /><stop offset="1" stopColor="#0e7490" /></linearGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff1f2" /><stop offset="1" stopColor="#fda4af" /></linearGradient>
      </defs>
      {sombra}
      {t === "manzana" && (<g>
        <path d="M50 30 C40 22 20 24 18 46 C16 68 32 88 44 86 C48 85 52 85 56 86 C68 88 84 68 82 46 C80 24 60 22 50 30 Z" fill={g("r")} />
        <path d="M50 30 C50 22 52 16 56 12" stroke="#78350f" strokeWidth="3.5" strokeLinecap="round" fill="none" />
        <path d="M54 20 C60 10 74 10 76 16 C70 22 60 24 54 20 Z" fill={g("h")} />{brillo}</g>)}
      {t === "pera" && (<g>
        <path d="M50 22 C42 22 40 32 40 40 C40 48 24 56 26 72 C28 86 42 90 50 90 C58 90 72 86 74 72 C76 56 60 48 60 40 C60 32 58 22 50 22 Z" fill={g("p")} />
        <path d="M50 24 C50 18 51 14 54 10" stroke="#78350f" strokeWidth="3.5" strokeLinecap="round" fill="none" />
        <path d="M53 16 C58 8 70 8 72 13 C67 18 58 20 53 16 Z" fill={g("h")} /><ellipse cx="38" cy="62" rx="5" ry="10" fill="#fff" opacity=".4" transform="rotate(-20 38 62)" /></g>)}
      {t === "naranja" && (<g>
        <circle cx="50" cy="56" r="32" fill={g("n")} />
        {Array.from({ length: 12 }, (_, i) => <circle key={i} cx={50 + Math.cos(i) * (10 + (i % 4) * 5)} cy={56 + Math.sin(i * 1.7) * (8 + (i % 3) * 6)} r="1" fill="#9a3412" opacity=".35" />)}
        <path d="M50 25 C54 16 66 14 70 18 C66 25 56 28 50 25 Z" fill={g("h")} />{brillo}</g>)}
      {t === "uvas" && (<g>
        {[[50, 34], [38, 42], [62, 42], [44, 54], [56, 54], [32, 54], [68, 54], [50, 66], [40, 66], [60, 66], [50, 78]].map(([x, y], i) =>
          <g key={i}><circle cx={x} cy={y} r="9" fill={g("u")} /><circle cx={x - 3} cy={y - 3} r="2.4" fill="#fff" opacity=".5" /></g>)}
        <path d="M50 26 C50 20 52 16 56 12" stroke="#78350f" strokeWidth="3.5" strokeLinecap="round" fill="none" />
        <path d="M52 20 C40 10 26 14 26 22 C34 26 46 26 52 20 Z" fill={g("h")} /></g>)}
      {t === "hoja" && (<g>
        <path d="M20 80 C18 44 44 18 84 16 C84 56 60 84 20 80 Z" fill={g("h")} />
        <path d="M22 78 C40 60 56 44 80 20" stroke="#14532d" strokeWidth="2.5" fill="none" opacity=".5" />
        <path d="M40 60 L36 44 M52 48 L50 32 M60 40 L68 34 M46 56 L60 56" stroke="#14532d" strokeWidth="1.8" fill="none" opacity=".35" strokeLinecap="round" /></g>)}
      {t === "estrella" && (<g>
        <path d={estrella(50, 52, 38, 0.46)} fill={g("o")} stroke="#a16207" strokeWidth="2" strokeLinejoin="round" />
        <path d={estrella(50, 52, 16, 0.46)} fill="#fff" opacity=".35" /></g>)}
      {t === "rayo" && (<g>
        <path d="M58 8 L24 56 H46 L38 92 L78 40 H54 Z" fill={g("o")} stroke="#a16207" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M54 20 L34 50 H44" stroke="#fff" strokeWidth="3" fill="none" opacity=".55" strokeLinecap="round" /></g>)}
      {t === "gema" && (<g>
        <path d="M28 20 H72 L90 42 L50 90 L10 42 Z" fill={g("g")} stroke="#155e75" strokeWidth="2" strokeLinejoin="round" />
        <path d="M10 42 H90 M28 20 L38 42 L50 20 L62 42 L72 20 M38 42 L50 90 L62 42" stroke="#155e75" strokeWidth="1.6" fill="none" opacity=".55" />
        <path d="M30 24 L36 38" stroke="#fff" strokeWidth="3" opacity=".7" strokeLinecap="round" /></g>)}
      {(t === "trofeo" || t === "meta") && (<g>
        <path d="M30 14 H70 V36 C70 52 60 60 50 60 C40 60 30 52 30 36 Z" fill={g("o")} stroke="#a16207" strokeWidth="2" />
        <path d="M30 22 C16 22 16 44 32 46 M70 22 C84 22 84 44 68 46" stroke="#ca8a04" strokeWidth="5" fill="none" />
        <path d="M45 60 H55 V72 H45 Z M34 72 H66 V84 H34 Z" fill={g("o")} stroke="#a16207" strokeWidth="2" />
        {t === "meta"
          ? <g><circle cx="50" cy="34" r="12" fill="#fff" opacity=".9" /><circle cx="50" cy="34" r="7" fill="#ef4444" /><circle cx="50" cy="34" r="2.5" fill="#fff" /></g>
          : <g fill="#15803d"><path d="M50 44 C44 36 36 36 34 40 C38 46 46 46 50 44 Z" /><path d="M50 40 C54 30 64 28 66 32 C62 40 54 42 50 40 Z" /><path d="M48.5 48 C48.5 42 49 38 50 34 C51 38 51.5 42 51.5 48 Z" /></g>}
        <path d="M36 20 V34" stroke="#fff" strokeWidth="3" opacity=".6" strokeLinecap="round" /></g>)}
      {t === "brote" && (<g>
        <path d="M30 70 H70 L64 90 H36 Z" fill="#b45309" /><path d="M27 64 H73 V72 H27 Z" fill="#d97706" />
        <path d="M48 64 C48 50 49 42 50 34 C51 42 52 50 52 64 Z" fill="#15803d" />
        <path d="M50 48 C42 34 22 32 18 42 C26 52 42 52 50 48 Z" fill={g("h")} />
        <path d="M50 40 C56 24 76 20 82 30 C76 42 58 44 50 40 Z" fill={g("h")} /></g>)}
      {t === "carta" && (<g>
        <rect x="14" y="26" width="72" height="52" rx="6" fill={g("c")} stroke="#e11d48" strokeWidth="2" />
        <path d="M16 30 L50 56 L84 30" stroke="#e11d48" strokeWidth="2.5" fill="none" />
        <path d="M50 70 C42 64 40 58 44 55 C46 54 48 55 50 57 C52 55 54 54 56 55 C60 58 58 64 50 70 Z" fill="#e11d48" /></g>)}
      {t === "arbol" && (<g>
        <path d="M45 88 L46 58 H54 L55 88 Z" fill="#92400e" />
        <circle cx="32" cy="52" r="17" fill={g("h")} /><circle cx="68" cy="52" r="17" fill={g("h")} /><circle cx="50" cy="34" r="24" fill={g("h")} />
        <circle cx="40" cy="28" r="5" fill="#fff" opacity=".35" />
        <circle cx="62" cy="44" r="4" fill="#ef4444" /><circle cx="36" cy="56" r="4" fill="#ef4444" /><circle cx="56" cy="24" r="3.5" fill="#ef4444" /></g>)}
      {t === "llama" && (<g>
        <path d="M50 8 C62 24 80 36 76 60 C73 78 62 90 50 90 C36 90 24 80 24 62 C24 46 36 40 38 26 C44 34 46 40 46 46 C48 32 46 20 50 8 Z" fill={g("n")} />
        <path d="M50 46 C58 56 64 62 62 72 C60 82 55 86 50 86 C43 86 38 81 38 74 C38 66 46 60 50 46 Z" fill={g("o")} /></g>)}
      {t === "chispa" && (<g>
        <path d="M50 10 C54 38 62 46 90 50 C62 54 54 62 50 90 C46 62 38 54 10 50 C38 46 46 38 50 10 Z" fill={g("o")} stroke="#a16207" strokeWidth="1.5" />
        <path d="M78 18 C79 26 82 28 88 29 C82 30 79 33 78 40 C77 33 74 30 68 29 C74 28 77 26 78 18 Z" fill="#fde047" /></g>)}
    </svg>
  )
}

function estrella(cx: number, cy: number, r: number, k: number) {
  const p = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * k : r; return `${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}` })
  return `M${p.join(" L")} Z`
}
