import * as THREE from "three"
import type { PiezasFruta } from "./arbol"
import { backOut, clamp, smooth, texturaPixeles } from "./utilidades"

/**
 * El premio de sacudir el árbol: de la copa cae un fruto dorado, rebota en el
 * pasto, sube girando mientras se llena de luz y se abre en un remolino de
 * hojas doradas y destellos. En ese momento la app muestra lo que ganó.
 * Con la semilla o el brote (todavía no hay copa) el fruto brota de la tierra.
 */

const HOJAS = 30
/** Delante del árbol, del lado de la cámara. */
const FRENTE = Math.atan2(Math.cos(0.28), Math.sin(0.28)), RADIO = 1.55

/** Rayos suaves alrededor de un centro (se ve como luz, no como un dibujo). */
function rayosTex() {
  return texturaPixeles(256, 256, (x, y) => {
    const dx = (x - 128) / 128, dy = (y - 128) / 128, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx)
    const rayo = Math.pow(0.5 + 0.5 * Math.cos(a * 9), 3) * 0.7 + Math.pow(0.5 + 0.5 * Math.cos(a * 5 + 1.3), 5) * 0.5
    const borde = Math.pow(clamp(1 - r), 1.6)
    return [255, 214, 110, clamp(rayo * borde * 0.75 + Math.pow(clamp(1 - r * 2.1), 2) * 0.9)]
  })
}

interface Chispas {
  chispas: (x: number, y: number, z: number, n: number) => void
  estallido: (x: number, y: number, z: number, n: number) => void
}
interface HojaVuelo { m: THREE.Mesh; a: number; r: number; vr: number; y: number; vy: number; giro: THREE.Vector3; retraso: number; tam: number }

export function crearPremio(scene: THREE.Scene, fruta: PiezasFruta, efectos: Chispas, hojaGeo: THREE.BufferGeometry, hojaTex: THREE.Texture, sueloY: (x: number, z: number) => number, golpe: () => void) {
  const g = new THREE.Group(); g.visible = false; scene.add(g)
  const fruto = fruta.nuevo(true); fruto.castShadow = true; g.add(fruto)
  const luz = new THREE.Sprite(new THREE.SpriteMaterial({ map: rayosTex(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, opacity: 0 }))
  luz.renderOrder = 5; g.add(luz)
  const mats = [0xffe08a, 0xffc23d, 0xd9f08a].map(color => new THREE.MeshStandardMaterial({ map: hojaTex, color, side: THREE.DoubleSide, roughness: 0.6, emissive: new THREE.Color(color).multiplyScalar(0.42), transparent: true }))
  const hojas: HojaVuelo[] = Array.from({ length: HOJAS }, (_, i) => {
    const m = new THREE.Mesh(hojaGeo, mats[i % 3]); m.visible = false; scene.add(m)
    return { m, a: 0, r: 0, vr: 0, y: 0, vy: 0, giro: new THREE.Vector3(), retraso: 0, tam: 1 }
  })

  const px = Math.cos(FRENTE) * RADIO, pz = Math.sin(FRENTE) * RADIO
  type Fase = "nada" | "cae" | "sube" | "abre"
  let fase: Fase = "nada", t = 0, y = 0, vy = 0, piso = 0, desdeY = 0, rebotes = 0, grande = false, avisar: ((p: THREE.Vector3) => void) | null = null
  const punto = new THREE.Vector3()

  function lanzar(altoArbol: number, premioGrande: boolean, alAbrir: (p: THREE.Vector3) => void) {
    grande = premioGrande; avisar = alAbrir; fase = "cae"; t = 0; rebotes = 0
    piso = sueloY(px, pz) + 0.3
    /* con copa cae desde ella; sin copa salta desde la tierra */
    if (altoArbol > 2.2) { y = Math.max(2.2, altoArbol * 0.62); vy = 0 } else { y = piso - 0.35; vy = 5.4 }
    g.position.set(px, y, pz); g.visible = true
    fruto.visible = true; fruto.scale.setScalar(0.001); fruto.rotation.set(0, 0, 0.3)
    luz.material.opacity = 0
  }

  function abrir() {
    fase = "abre"; t = 0; fruto.visible = false
    efectos.estallido(px, y, pz, grande ? 70 : 42); efectos.chispas(px, y, pz, 16)
    const n = grande ? HOJAS : 18
    hojas.forEach((h, i) => {
      h.m.visible = i < n; if (i >= n) return
      h.a = i / n * Math.PI * 2 + Math.random() * 0.4; h.r = 0.08; h.vr = 1.1 + Math.random() * 1.1; h.y = y; h.vy = 1.5 + Math.random() * 1.7
      h.giro.set((Math.random() - .5) * 6, (Math.random() - .5) * 6, (Math.random() - .5) * 6); h.retraso = Math.random() * 0.12; h.tam = 0.75 + Math.random() * 0.5
      h.m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); h.m.scale.setScalar(0.001)
    })
    punto.set(px, y, pz); avisar?.(punto); avisar = null
  }

  function tick(dt: number) {
    if (fase === "nada") return
    t += dt
    if (fase === "cae") {
      fruto.scale.setScalar(2.1 * backOut(t / 0.28))
      vy -= 15 * dt; y += vy * dt; fruto.rotation.z += dt * 2.6
      if (y <= piso && vy < 0) {
        y = piso; vy = -vy * 0.42; rebotes++; golpe(); efectos.chispas(px, y - 0.2, pz, 6)
        if (rebotes >= 3 || vy < 1) { fase = "sube"; t = 0; desdeY = y }
      }
      luz.material.opacity = Math.min(0.35, t * 0.6); luz.scale.setScalar(1.7)
    } else if (fase === "sube") {
      /* toma impulso, sube girando y la luz crece hasta abrirlo */
      const k = clamp(t / 0.75), s = smooth(k)
      y = desdeY - 0.08 * Math.sin(Math.min(1, k * 4) * Math.PI) + 1.15 * s
      fruto.rotation.y += dt * (4 + 22 * k); fruto.rotation.z *= 1 - Math.min(1, dt * 6)
      fruto.scale.setScalar(2.1 * (1 + 0.45 * s + 0.05 * Math.sin(t * 50) * k))
      luz.material.opacity = 0.35 + 0.6 * s; luz.scale.setScalar(1.7 + 2.4 * s); luz.material.rotation += dt * 1.4
      if (k >= 1) { g.position.y = y; abrir(); return }
    } else {
      const k = clamp(t / 2.3)
      luz.material.rotation += dt * 0.7
      luz.scale.setScalar((grande ? 6.6 : 5.2) * backOut(t / 0.35)); luz.material.opacity = 0.95 * (1 - smooth(t / 1.7))
      for (const h of hojas) {
        if (!h.m.visible) continue
        const e = t - h.retraso; if (e < 0) continue
        /* remolino: salen en espiral hacia arriba y después caen meciéndose */
        h.a += dt * (2.6 * (1 - k) + 0.4); h.r += h.vr * dt * (1 - 0.75 * k)
        h.vy = Math.max(-0.75, h.vy - 2.7 * dt); h.y = Math.max(piso - 0.22, h.y + h.vy * dt)
        h.m.position.set(px + Math.cos(h.a) * h.r, h.y, pz + Math.sin(h.a) * h.r)
        const vuelo = h.y > piso - 0.2 ? 1 : 0
        h.m.rotation.x += h.giro.x * dt * vuelo; h.m.rotation.y += h.giro.y * dt * vuelo; h.m.rotation.z += h.giro.z * dt * vuelo
        h.m.scale.setScalar(Math.max(0.001, h.tam * backOut(e / 0.25) * (1 - smooth((t - 2.1) / 0.6))))
      }
      if (t > 2.75) { fase = "nada"; g.visible = false; for (const h of hojas) h.m.visible = false }
    }
    g.position.y = y
  }

  return {
    lanzar, tick,
    /** Mientras dura, del suelo suben motas de luz alrededor del árbol. */
    get activo() { return fase === "sube" || (fase === "abre" && t < 0.7) },
    ponerTexturaHojas(tex: THREE.Texture) { mats.forEach(m => { m.map = tex }) },
  }
}
