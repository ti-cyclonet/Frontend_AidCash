import * as THREE from "three"
import { backOut, lerp, smooth } from "./utilidades"

/**
 * El brote (nivel 2): apenas desaparece la semilla salen de la tierra dos
 * ramitas, una a cada lado, con hojas de verdad. Durante el nivel les van
 * saliendo más hojas, se alargan y en el medio sube el tallo que en el nivel 3
 * ya es el tronco del árbol; ahí las ramitas del piso se encogen y le dejan el
 * lugar a las ramas de arriba.
 */

const LARGO = 1.1, CURVA = 0.34

/** Hoja con quiebre en la nervadura y la punta caída: base en el origen, punta en +y, de frente a +z. */
function hojaGeo() {
  const N = 9, pos: number[] = [], col: number[] = [], idx: number[] = []
  for (let i = 0; i <= N; i++) {
    const u = i / N, w = 0.36 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.85)
    for (const s of [-1, -0.5, 0, 0.5, 1]) {
      const x = s * w
      pos.push(x, u, Math.abs(x) * 0.42 - 0.3 * u * u)
      /* nervadura y base más claras, borde un poco más oscuro: se lee la forma de la hoja */
      const c = (s === 0 ? 1.18 : 1 - 0.16 * Math.abs(s)) * (0.86 + 0.2 * u)
      col.push(c, c, c * 0.94)
    }
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k, b = a + 5; idx.push(a, a + 1, b, a + 1, b + 1, b) }
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx); g.computeVertexNormals(); return g
}

interface HojaBrote { g: THREE.Group; tam: number; desde: number; fase: number; giro: number }

export function crearBrote(root: THREE.Group, ramaGeo: (len: number, rb: number, rt: number, bend: number, rad?: number, seg?: number) => THREE.BufferGeometry) {
  const grupo = new THREE.Group(); root.add(grupo)
  const geo = hojaGeo()
  const matHoja = new THREE.MeshStandardMaterial({ color: 0x78a855, vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, emissive: 0x0a1405 })
  const matTallo = new THREE.MeshStandardMaterial({ color: 0x8a9a4c, roughness: 0.85, emissive: 0x141a08 })
  const verde = new THREE.Color(0x78a855), seca = new THREE.Color(0xa07a45), talloVivo = new THREE.Color(0x6d8a38), talloSeco = new THREE.Color(0x8a6a42)

  function hoja(padre: THREE.Object3D, x: number, y: number, angulo: number, tam: number, desde: number, atras = 0.55, giroY = 0): HojaBrote {
    const g = new THREE.Group(), m = new THREE.Mesh(geo, matHoja)
    m.castShadow = true; m.rotation.set(-atras, giroY, 0); g.add(m)
    g.position.set(x, y, 0.01); g.rotation.z = angulo; padre.add(g)
    return { g, tam, desde, fase: Math.abs(x * 7 + y * 13 + angulo * 3), giro: angulo }
  }

  /* las dos ramitas que salen del piso */
  const ramitas = [-1, 1].map(lado => {
    const pivote = new THREE.Group(); pivote.rotation.z = -lado * 0.68; pivote.rotation.y = lado * 0.12; pivote.position.set(lado * 0.03, 0.02, 0.05)
    const espejo = new THREE.Group(); espejo.scale.x = lado; pivote.add(espejo)
    const tallo = new THREE.Mesh(ramaGeo(LARGO, 0.055, 0.02, CURVA, 7, 7), matTallo); tallo.castShadow = true; espejo.add(tallo)
    grupo.add(pivote)
    const en = (u: number): [number, number] => [lado * CURVA * u * u, LARGO * u]
    /* la ramita se curva hacia afuera: la hoja de la punta sigue esa dirección */
    const punta = -lado * 0.5
    return {
      pivote, espejo, lado,
      hojas: [
        hoja(pivote, ...en(1), punta, 0.62, -0.6),
        hoja(pivote, ...en(0.72), 0.75 - lado * 0.3, 0.52, -0.45), hoja(pivote, ...en(0.72), -0.75 - lado * 0.3, 0.52, -0.3),
        hoja(pivote, ...en(0.42), 0.85 - lado * 0.15, 0.46, 0.18), hoja(pivote, ...en(0.42), -0.85 - lado * 0.15, 0.46, 0.32),
      ],
    }
  })

  /* el cogollo en la punta del tallo del medio y sus pares de hojas */
  const cogollo = new THREE.Group(); grupo.add(cogollo)
  const hojasCogollo = [hoja(cogollo, 0, 0, 0.62, 0.5, -0.25), hoja(cogollo, 0, 0, -0.62, 0.5, -0.12), hoja(cogollo, 0, 0, 0.05, 0.46, 0.1, 0.25), hoja(cogollo, 0, 0, 1.25, 0.5, 0.45, 0.7), hoja(cogollo, 0, 0, -1.25, 0.5, 0.55, 0.7)]
  const pares = [0.42, 0.72].map((u, i) => {
    const g = new THREE.Group(); grupo.add(g)
    return { g, u, hojas: [hoja(g, 0, 0, 1.0, 0.5, 0.4 + i * 0.22), hoja(g, 0, 0, -1.0, 0.5, 0.5 + i * 0.22)] }
  })

  function crecer(hojas: HojaBrote[], p: number, k: number) {
    for (const h of hojas) {
      const s = backOut((p - h.desde) / 0.55) * h.tam * k
      h.g.visible = s > 0.004; h.g.scale.setScalar(Math.max(0.0001, s))
    }
  }

  return {
    /** Las ramitas quedan a los lados de la vista aunque el árbol esté girado. */
    orientar() { grupo.rotation.y = 0.28 - root.rotation.y },
    ponerColor(clara: string, oscura: string) { verde.set(clara).lerp(new THREE.Color(oscura), 0.7).offsetHSL(0, 0.12, 0) },
    /** `G`: crecimiento del árbol; `p`: avance del nivel 2 (0 = recién salido, 1 = empieza el nivel 3). `alto` y `ladoX`: punta del tallo del medio. */
    aplicar(G: number, p: number, seco: number, alto: number, ladoX: number) {
      const kRamitas = lerp(0.85, 1.25, p) * (1 - smooth((G - 2.5) / 1.6)), kTallo = 1 - smooth((p - 0.72) / 0.28)
      grupo.visible = kRamitas > 0.01
      if (!grupo.visible) return
      matHoja.color.copy(verde).lerp(seca, seco * 0.8); matTallo.color.copy(talloVivo).lerp(talloSeco, seco * 0.8)
      for (const r of ramitas) { r.pivote.scale.setScalar(Math.max(0.0001, kRamitas)); crecer(r.hojas, p, 1) }
      cogollo.visible = kTallo > 0.01; cogollo.position.set(ladoX * Math.cos(grupo.rotation.y), alto, ladoX * Math.sin(grupo.rotation.y))
      crecer(hojasCogollo, p, kTallo)
      for (const q of pares) { q.g.visible = kTallo > 0.01; q.g.position.set(cogollo.position.x * q.u * q.u, alto * q.u, cogollo.position.z * q.u * q.u); crecer(q.hojas, p, kTallo) }
    },
    /** Se mecen con el viento y tiemblan cuando se toca la planta. */
    tick(t: number, viento: number, temblor: number) {
      if (!grupo.visible) return
      for (const r of ramitas) r.pivote.rotation.x = Math.sin(t * 1.3 + r.lado) * 0.03 * (0.5 + viento) + temblor * Math.sin(t * 24 + r.lado) * 0.09
      const mover = (h: HojaBrote) => { h.g.rotation.z = h.giro + Math.sin(t * 1.9 + h.fase) * 0.05 * (0.5 + viento) + temblor * Math.sin(t * 29 + h.fase) * 0.16 }
      for (const r of ramitas) r.hojas.forEach(mover)
      hojasCogollo.forEach(mover); for (const q of pares) q.hojas.forEach(mover)
    },
  }
}
