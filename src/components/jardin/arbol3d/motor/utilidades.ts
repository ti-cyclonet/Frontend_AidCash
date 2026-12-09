import * as THREE from "three"

/** Utilidades del árbol 3D. Las numéricas viven en matematica.ts (sin Three.js). */
import { clamp } from "./matematica"
export { backOut, clamp, hash3, lerp, piece, rng, smooth, vnoise, type Rng } from "./matematica"

/*
 * Texturas con transparencia suave (brillos, partículas, nubes del fondo).
 *
 * Antes se pintaban con degradados de un <canvas> 2D. En el iPhone (WebKit) el
 * canvas guarda los colores premultiplicados por la transparencia, y al subirlo
 * a WebGL los vuelve a dividir: en los bordes casi transparentes eso deja
 * colores al azar, que con el brillo aditivo se veían como puntitos de colores
 * alrededor de las nubes y del sol. Ahora los píxeles se calculan aquí con el
 * color exacto y solo cambia la transparencia, y se suben tal cual (DataTexture),
 * sin pasar por el canvas.
 */
type RGBA = [number, number, number, number]

function leerColor(css: string): RGBA | null {
  const m = css.replace(/\s+/g, "").match(/^rgba?\(([\d.]+),([\d.]+),([\d.]+)(?:,([\d.]+))?\)$/i)
  return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null
}

/** Arma una textura RGBA a partir de una función por píxel (x, y como en un canvas: y crece hacia abajo). */
export function texturaPixeles(w: number, h: number, pixel: (x: number, y: number) => RGBA) {
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    // La fila 0 de una DataTexture es la de abajo: se invierte para que quede como el canvas
    const fila = (h - 1 - y) * w
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = pixel(x + 0.5, y + 0.5), i = (fila + x) * 4
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = Math.round(clamp(a) * 255)
    }
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat)
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

export function glowTex(inner: string, outer: string) {
  const a = leerColor(inner), b = leerColor(outer)
  if (!a || !b) {
    // Formato de color que no se reconoce: se pinta como antes con el canvas
    const c = document.createElement("canvas"); c.width = c.height = 128
    const g = c.getContext("2d")!
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    gr.addColorStop(0, inner); gr.addColorStop(1, outer)
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128)
    return new THREE.CanvasTexture(c)
  }
  return texturaPixeles(128, 128, (x, y) => {
    const t = clamp(Math.hypot(x - 64, y - 64) / 64)
    // Igual que el degradado del canvas: se mezcla en color premultiplicado,
    // así el borde transparente conserva el color de adentro (sin oscurecerse)
    const al = a[3] * (1 - t) + b[3] * t
    if (al <= 0) return [b[3] > 0 ? b[0] : a[0], b[3] > 0 ? b[1] : a[1], b[3] > 0 ? b[2] : a[2], 0]
    const mezcla = (k: number) => Math.round((a[k] * a[3] * (1 - t) + b[k] * b[3] * t) / al)
    return [mezcla(0), mezcla(1), mezcla(2), al]
  })
}

export function lienzo(w: number, h = w) {
  const c = document.createElement("canvas"); c.width = w; c.height = h
  return { c, g: c.getContext("2d")! }
}
