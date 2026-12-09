"use client"

import { useId } from "react"
import { cn } from "@/lib/utils"

/**
 * La hormiga de plastilina de Kiri (la misma de la landing y del hormiguero
 * del árbol), en SVG: cuerpo de arcilla con luz, patas que caminan, antenas
 * que se mueven y carita. Mira a la derecha; `izquierda` la voltea.
 *
 * `simple` quita el filtro de luz (más liviano) para cuando hay muchas o son
 * muy pequeñas.
 */
export function HormigaArcilla({ size = 44, caminando = true, izquierda = false, simple = false, sombra = "#4F8F6F", className }: {
  size?: number
  caminando?: boolean
  izquierda?: boolean
  simple?: boolean
  sombra?: string
  className?: string
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "")
  const clay = `url(#arcilla${id})`
  const luz = simple ? undefined : `url(#luz${id})`
  // Patas: [x, y, ángulo base]; las de atrás van más oscuras
  const patasAtras: [number, number][] = [[-15, -30], [0, -31], [14, -31]]
  const patasFrente: [number, number][] = [[-20, -28], [-5, -29], [9, -29]]
  return (
    <svg
      viewBox="-70 -104 126 116"
      width={size}
      height={size * (116 / 126)}
      aria-hidden
      className={cn("overflow-visible", !caminando && "kiri-quieta", className)}
      style={izquierda ? { transform: "scaleX(-1)" } : undefined}
    >
      <defs>
        <radialGradient id={`arcilla${id}`} cx=".4" cy=".34" r=".8" fx=".32" fy=".24">
          <stop offset="0" stopColor="#b08c77" />
          <stop offset=".5" stopColor="#8E5B3D" />
          <stop offset="1" stopColor="#70482f" />
        </radialGradient>
        {!simple && (
          <filter id={`luz${id}`} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation="2.4" result="b" />
            <feDiffuseLighting in="b" surfaceScale="2.4" diffuseConstant="1.16" lightingColor="#fff" result="dl">
              <feDistantLight azimuth="225" elevation="58" />
            </feDiffuseLighting>
            <feComposite in="SourceGraphic" in2="dl" operator="arithmetic" k1="1" k2="0" k3="0" k4="0" result="sh" />
            <feSpecularLighting in="b" surfaceScale="2.6" specularConstant=".5" specularExponent="20" lightingColor="#fff" result="s">
              <feDistantLight azimuth="225" elevation="46" />
            </feSpecularLighting>
            <feComposite in="s" in2="SourceGraphic" operator="in" result="s2" />
            <feComposite in="sh" in2="s2" operator="arithmetic" k1="0" k2="1" k3=".55" k4="0" result="lit" />
            <feComposite in="lit" in2="SourceGraphic" operator="in" />
          </filter>
        )}
      </defs>
      <ellipse cx="-8" cy="2" rx="46" ry="7" fill={sombra} opacity="0.3" />
      <g className="kiri-paso">
        {patasAtras.map(([x, y], i) => (
          <g key={`a${i}`} transform={`translate(${x} ${y})`}>
            <g className={i % 2 ? "kiri-pata-b" : "kiri-pata"}>
              <path d="M0 0 Q -7 15 -3 31" stroke="#55321f" strokeWidth="6.5" strokeLinecap="round" fill="none" />
            </g>
          </g>
        ))}
        <ellipse cx="-36" cy="-38" rx="28" ry="22" fill={clay} filter={luz} transform="rotate(-14 -36 -38)" />
        <path d="M-52 -46 q 10 -6 20 -2 M-56 -36 q 12 -6 24 -2" stroke="#714830" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.5" />
        <circle cx="-12" cy="-38" r="7" fill={clay} />
        <ellipse cx="2" cy="-41" rx="15" ry="13" fill={clay} />
        {patasFrente.map(([x, y], i) => (
          <g key={`f${i}`} transform={`translate(${x} ${y})`}>
            <g className={i % 2 ? "kiri-pata" : "kiri-pata-b"}>
              <path d="M0 0 Q -7 15 -3 31" stroke="#5C3622" strokeWidth="7" strokeLinecap="round" fill="none" />
            </g>
          </g>
        ))}
        <g transform="translate(26 -56)">
          <g className="kiri-antena">
            <path d="M-6 -16 Q -16 -32 -26 -38" stroke="#5C3622" strokeWidth="4.5" fill="none" strokeLinecap="round" />
            <path d="M6 -16 Q 14 -32 26 -40" stroke="#5C3622" strokeWidth="4.5" fill="none" strokeLinecap="round" />
            <circle cx="-26" cy="-38" r="5" fill={clay} />
            <circle cx="26" cy="-40" r="5" fill={clay} />
          </g>
          <circle cx="0" cy="0" r="21" fill={clay} filter={luz} />
          <ellipse cx="-2" cy="-3" rx="3.4" ry="4.2" fill="#1C120C" />
          <ellipse cx="11" cy="-3" rx="3.4" ry="4.2" fill="#1C120C" />
          <circle cx="-1" cy="-4.5" r="1.2" fill="#fff" />
          <circle cx="12" cy="-4.5" r="1.2" fill="#fff" />
          <ellipse cx="15" cy="6" rx="5" ry="3" fill="#E58C78" opacity="0.55" />
          <path d="M1 7 Q 6 12 11 7" stroke="#2A160C" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  )
}

/** Ícono de hormiga en una sola tinta (para pestañas y botones). */
export function IconoHormiga({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
      <ellipse cx="6.5" cy="13" rx="4" ry="3.2" fill="currentColor" stroke="none" />
      <circle cx="11.4" cy="12.4" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="16.4" cy="10.6" r="3" fill="currentColor" stroke="none" />
      <path d="M17.5 7.8 Q 18.6 5 20.6 4.2 M15.6 7.8 Q 15 5.2 13.4 4" />
      <path d="M9.6 14 L 8 19 M11.6 14 L 11.6 19.4 M13.4 13.4 L 15.4 18.6" />
    </svg>
  )
}
