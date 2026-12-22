import * as THREE from "three"
import { lerp, rng, smooth, type Rng } from "./utilidades"

/** Clima del jardín: nubes tocables, presets de cielo/luz, lluvia y rayos. */

export type ClimaWX = "clear" | "cloudy" | "rain" | "storm"

interface PresetWX { top: string; bottom: string; cloud: string; sunCol: string; sun: number; hemi: number; wind: number; rain: number; glow: number; cover: number }
const BASE: Record<ClimaWX, PresetWX> = {
  clear: { top: "#4a9bd4", bottom: "#d6ecee", cloud: "#ffffff", sunCol: "#fff0d2", sun: 1.05, hemi: .7, wind: .35, rain: 0, glow: 1, cover: 0 },
  /* obligaciones por vencer: sigue siendo de día y con sol, pero con nubes
     grises que "quieren llover" (sin lluvia); tocarlas muestra cuáles son */
  cloudy: { top: "#5e9cc8", bottom: "#d0e0e6", cloud: "#9ba7af", sunCol: "#fff0d6", sun: .95, hemi: .74, wind: .55, rain: 0, glow: .7, cover: .42 },
  rain: { top: "#76909f", bottom: "#b6c6cb", cloud: "#aab6bc", sunCol: "#dfe7ee", sun: .32, hemi: .6, wind: .8, rain: .65, glow: .08, cover: .75 },
  /* solo con obligaciones vencidas. Más clara que antes: en el celular se veía
     casi negra y no se apreciaba el paisaje; el árbol tiene que seguir viéndose */
  storm: { top: "#5a6d7e", bottom: "#a3b1b9", cloud: "#56616c", sunCol: "#dbe4ee", sun: .62, hemi: 1.02, wind: 1.6, rain: .7, glow: 0, cover: 1 },
}
export interface WXColores { cTop: THREE.Color; cBot: THREE.Color; cCloud: THREE.Color; cSun: THREE.Color; sun: number; hemi: number; wind: number; rain: number; glow: number; cover: number }
export const WX = Object.fromEntries((Object.keys(BASE) as ClimaWX[]).map(k => {
  const w = BASE[k]
  return [k, { cTop: new THREE.Color(w.top), cBot: new THREE.Color(w.bottom), cCloud: new THREE.Color(w.cloud), cSun: new THREE.Color(w.sunCol), sun: w.sun, hemi: w.hemi, wind: w.wind, rain: w.rain, glow: w.glow, cover: w.cover }]
})) as Record<ClimaWX, WXColores>

/** Estado actual del clima, que se acerca suavemente al preset objetivo. */
export function climaActual(w: ClimaWX) {
  const p = WX[w]
  return { top: p.cTop.clone(), bottom: p.cBot.clone(), cloud: p.cCloud.clone(), sunCol: p.cSun.clone(), sun: p.sun, hemi: p.hemi, wind: p.wind, rain: p.rain, glow: p.glow, cover: p.cover }
}
export type ClimaActual = ReturnType<typeof climaActual>

export interface Nube extends THREE.Group {
  userData: { clearX: number; clearZ: number; clearY: number; sobreX: number; sobreZ: number; sobreY: number; sobreS: number; stormX: number; stormZ: number; stormY: number; sp: number; ph: number; sc: number; bump: number }
}

/** Nubes de clima: detrás y arriba del árbol para no taparlo; en tormenta bajan y se oscurecen. */
/* silueta de nube: base pareja, copete al centro y puntas chicas [x, y, z, radio] */
const COPOS = [[0.15, 0.36, 0, 0.78], [-0.62, 0.14, 0.05, 0.6], [0.86, 0.1, 0.02, 0.56], [-1.2, -0.08, 0, 0.4], [1.42, -0.1, 0.04, 0.37], [-0.18, -0.02, 0.42, 0.55], [0.5, -0.06, 0.4, 0.5]]
/** Un copo de la nube. Pide siempre cuatro números del sorteo (en este orden) para no mover el resto de la escena. */
function copo(m: THREE.Mesh, k: number, r: Rng) {
  const [x, y, z, s] = COPOS[k], t = s * (0.9 + r() * 0.22)
  m.scale.set(t * 1.15, t * 0.92, t); m.position.set(x + (r() - .5) * .18, y + (r() - .5) * .1, z + (r() - .5) * .2)
}

export function crearNubes(scene: THREE.Scene, R: Rng) {
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x777777 })
  const cloudsRoot = new THREE.Group(); scene.add(cloudsRoot)
  const clouds: Nube[] = [], cloudHit: THREE.Mesh[] = []
  const cloudGeo = new THREE.SphereGeometry(1, 18, 12)
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group() as Nube, n = 5 + Math.floor(R() * 3)
    for (let k = 0; k < n; k++) { const m = new THREE.Mesh(cloudGeo, cloudMat); copo(m, k, R); g.add(m); cloudHit.push(m) }
    g.userData = { clearX: (i % 2 ? 1 : -1) * (5.5 + R() * 3), clearZ: -4 - R() * 6, clearY: 1.2 + R() * 3.2, sobreX: 0, sobreZ: 0, sobreY: 0, sobreS: 1, stormX: (i - 2) * 2.4, stormZ: -2.5 - R() * 2.5, stormY: -0.2 + (i % 2) * .6, sp: 0.2 + R() * 0.3, ph: R() * 6.28, sc: 0.8 + R() * 0.5, bump: 0 }
    cloudsRoot.add(g); clouds.push(g)
  }
  /* con buen tiempo estas 5 flotan alrededor de la copa, cada una en su propio pedazo
     de cielo (de izquierda a derecha, a distinta altura y distancia) para que nunca se
     monten una sobre otra: [a la derecha, hacia el fondo, altura, tamaño] vistos desde la cámara */
  const CIELO = [[-8.2, 5.5, 0.5, 0.8], [-3.1, 3.2, -0.1, 0.56], [0.9, 7.5, 2.5, 0.62], [3.7, 4.2, 0.9, 0.6], [9.2, 6.5, 0.2, 0.85]]
  const cy = Math.cos(0.28), sy = Math.sin(0.28)
  clouds.forEach((g, i) => {
    const [d, f, alto, tam] = CIELO[i]
    Object.assign(g.userData, { sobreX: d * cy - f * sy, sobreZ: -d * sy - f * cy, sobreY: alto, sobreS: tam })
  })
  /* anillo de nubes sobre la isla para que en tormenta la rodeen por todos lados
     (generador propio para no mover el sorteo de R); las que quedan del lado de
     la cámara van más altas y más lejos para no tapar el árbol */
  const r2 = rng(909), N = 11, haciaCamara = Math.atan2(Math.cos(0.28), Math.sin(0.28))
  for (let i = 0; i < N; i++) {
    const g = new THREE.Group() as Nube, n = 5 + Math.floor(r2() * 3)
    for (let k = 0; k < n; k++) { const m = new THREE.Mesh(cloudGeo, cloudMat); copo(m, k, r2); g.add(m); cloudHit.push(m) }
    const a = i / N * Math.PI * 2 + (r2() - .5) * 0.35
    const dif = Math.abs(Math.atan2(Math.sin(a - haciaCamara), Math.cos(a - haciaCamara))), frente = smooth(1 - dif / 1.3)
    const rad = lerp(5.6, 8, frente) + r2() * 0.8
    g.rotation.y = -a + Math.PI / 2
    g.userData = { clearX: Math.cos(a) * 15, clearZ: Math.sin(a) * 15, clearY: 3 + r2() * 2, sobreX: 0, sobreZ: 0, sobreY: 0, sobreS: 1, stormX: Math.cos(a) * rad, stormZ: Math.sin(a) * rad, stormY: lerp(0.2, 3.4, frente) + r2() * 0.6, sp: 0.15 + r2() * 0.25, ph: r2() * 6.28, sc: 0.85 + r2() * 0.45, bump: 0 }
    cloudsRoot.add(g); clouds.push(g)
  }
  return { cloudMat, clouds, cloudHit }
}

/** Lluvia en líneas, que cae alrededor de toda la isla. */
export function crearLluvia(scene: THREE.Scene) {
  const RN = 1300, rainHead = new Float32Array(RN * 3), rainSpd = new Float32Array(RN), rainPos = new Float32Array(RN * 6)
  for (let i = 0; i < RN; i++) { rainHead[i * 3] = (Math.random() - .5) * 20; rainHead[i * 3 + 1] = Math.random() * 16; rainHead[i * 3 + 2] = (Math.random() - .5) * 20; rainSpd[i] = 17 + Math.random() * 9 }
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3))
  const rainMat = new THREE.LineBasicMaterial({ color: 0xdcecff, transparent: true, opacity: .45, depthWrite: false })
  const rainLines = new THREE.LineSegments(rainGeo, rainMat); rainLines.frustumCulled = false; rainLines.visible = false; scene.add(rainLines)

  function tick(dt: number, rain: number, windS: number, techo: number) {
    const rv = rain > 0.02; rainLines.visible = rv
    if (!rv) return
    const sl = windS * 0.28, fall = 0.85 + rain * 0.4
    for (let i = 0; i < RN; i++) {
      let y = rainHead[i * 3 + 1] - rainSpd[i] * dt * fall, x = rainHead[i * 3] + windS * 2 * dt
      if (y < 0) y += techo; if (y > techo) y = y % techo
      if (x > 10) x -= 20
      rainHead[i * 3] = x; rainHead[i * 3 + 1] = y; const z = rainHead[i * 3 + 2], o = i * 6
      rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z; rainPos[o + 3] = x - sl; rainPos[o + 4] = y + 0.8; rainPos[o + 5] = z
    }
    rainGeo.attributes.position.needsUpdate = true; rainGeo.setDrawRange(0, Math.floor(RN * rain * 0.62) * 2); rainMat.opacity = 0.18 + 0.2 * rain
  }
  return { tick }
}

/** Rayos: un tubo quebrado que cae lejos, detrás de la isla. */
export function crearRayos(scene: THREE.Scene) {
  const boltMat = new THREE.MeshBasicMaterial({ color: 0xf3f0ff, fog: false })
  let boltMesh: THREE.Mesh | null = null, boltLife = 0
  function quitar() { if (boltMesh) { scene.remove(boltMesh); boltMesh.geometry.dispose(); boltMesh = null } }
  function golpe() {
    const a = (Math.random() < .5 ? -1 : 1) * (0.5 + Math.random() * 0.9), d = 7 + Math.random() * 5, bx = Math.sin(a) * d, bz = -Math.abs(Math.cos(a)) * d - 1, pts: THREE.Vector3[] = []
    for (let i = 0; i <= 11; i++) { const k = i / 11; pts.push(new THREE.Vector3(bx + (i % 2 ? 1 : -1) * Math.random() * 1.0 * (k < 1 ? 1 : 0), 16 * (1 - k) + 0.1, bz + (Math.random() - .5) * .8)) }
    quitar()
    boltMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.07, 4, false), boltMat); scene.add(boltMesh); boltLife = 0.2
  }
  function tick(dt: number, t: number) {
    if (boltLife <= 0) return
    boltLife -= dt; if (boltMesh) boltMesh.visible = Math.sin(t * 120) > -0.4
    if (boltLife <= 0) quitar()
  }
  return { golpe, tick, quitar }
}
