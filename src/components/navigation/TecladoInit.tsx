"use client"

/**
 * El teclado del celular no encoge la página: tapa lo que está pegado abajo.
 * Aquí se mide cuánto tapa (--teclado) y cuánto alto queda a la vista
 * (--alto-visible) para que las hojas suban encima de él. En iPhone hace falta
 * sobre todo cuando el campo toma el foco mientras la hoja todavía va subiendo:
 * Safari no la acomoda y quedaba escondida detrás del teclado.
 */
import { useEffect, useRef } from "react"

/** Menos que esto son las barras del navegador, no un teclado */
const MINIMO = 90

export function TecladoInit() {
  const marco = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const raiz = document.documentElement
    let cuadro = 0
    const medir = () => {
      cuadro = 0
      // Lo fijo se ubica en este marco; Safari a veces además corre la vista (offsetTop) y eso ya cuenta
      const abajo = marco.current?.getBoundingClientRect().bottom ?? window.innerHeight
      const tapa = vv.scale > 1.05 ? 0 : Math.round(abajo - (vv.offsetTop + vv.height))
      raiz.style.setProperty("--teclado", `${tapa > MINIMO ? tapa : 0}px`)
      if (abajo - vv.height > MINIMO && vv.scale <= 1.05) raiz.style.setProperty("--alto-visible", `${Math.round(vv.height)}px`)
      else raiz.style.removeProperty("--alto-visible")
      // Si la hoja quedó más baja, el campo donde escribe sigue a la vista
      const campo = document.activeElement as HTMLElement | null
      const hoja = tapa > MINIMO ? campo?.closest<HTMLElement>(".kiri-hoja") : null
      if (campo && hoja) {
        const c = campo.getBoundingClientRect(), h = hoja.getBoundingClientRect()
        const sobra = c.bottom + 88 - h.bottom
        if (sobra > 0) hoja.scrollTop += sobra
        else if (c.top < h.top + 40) hoja.scrollTop -= h.top + 40 - c.top
      }
    }
    const pedir = () => { if (!cuadro) cuadro = requestAnimationFrame(medir) }
    // Safari a veces avisa antes de terminar de abrirlo: se vuelve a medir
    const relojes: number[] = []
    const alEnfocar = () => { pedir(); for (const ms of [250, 600]) relojes.push(window.setTimeout(pedir, ms)) }
    vv.addEventListener("resize", pedir)
    vv.addEventListener("scroll", pedir)
    document.addEventListener("focusin", alEnfocar)
    document.addEventListener("focusout", alEnfocar)
    pedir()
    return () => {
      vv.removeEventListener("resize", pedir); vv.removeEventListener("scroll", pedir)
      document.removeEventListener("focusin", alEnfocar); document.removeEventListener("focusout", alEnfocar)
      relojes.forEach(clearTimeout); cancelAnimationFrame(cuadro)
    }
  }, [])
  return <div ref={marco} aria-hidden className="pointer-events-none invisible fixed inset-0 -z-50" />
}
