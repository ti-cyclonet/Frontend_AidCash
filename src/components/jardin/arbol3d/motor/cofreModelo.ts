import * as THREE from "three"

/**
 * Los tres cofres de Kiri. Cada uno tiene su propia forma, no solo otro color:
 *  - común: baúl de tablas con herrajes de hierro, remaches, candado y manijas de cuerda.
 *  - raro: cofre azul esmaltado de tapa en facetas, marcos de plata y un zafiro en el cierre.
 *  - legendario: cofre real morado con nervios de oro, patas, perlas, un rubí y una corona encima.
 * Los usan la isla (cofre.ts) y las imágenes de la tienda y los avisos (vistaPrevia.ts).
 */
export type TipoCofre3D = "comun" | "raro" | "legendario"

export interface ModeloCofre {
  g: THREE.Group
  /** Gira en x para abrirse (0 = cerrado) */
  tapa: THREE.Group
  /** Piezas que reciben el toque */
  piezas: THREE.Mesh[]
}

const mate = (color: number, roughness = 0.75) => new THREE.MeshStandardMaterial({ color, roughness })
const metal = (color: number, emissive: number, roughness = 0.28) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.45, emissive })
const gema = (color: number, emissive: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0.15, emissive, flatShading: true })
const caja = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)

/** Media luna (arco de media vuelta) a lo largo de x: nervios y tapas de los lados. */
function arco(r: number, ancho: number, grosor: number, lados = 24, plano = false) {
  const s = new THREE.Shape(), n = lados
  for (let i = 0; i <= n; i++) { const a = Math.PI * i / n, x = Math.cos(a) * r, y = Math.sin(a) * r; if (i) s.lineTo(x, y); else s.moveTo(x, y) }
  if (!plano) for (let i = n; i >= 0; i--) { const a = Math.PI * i / n, q = r - grosor; s.lineTo(Math.cos(a) * q, Math.sin(a) * q) }
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: ancho, bevelEnabled: false, curveSegments: 1 })
  g.translate(0, 0, -ancho / 2); g.rotateY(Math.PI / 2); return g
}

export function crearModeloCofre(tipo: TipoCofre3D): ModeloCofre {
  const g = new THREE.Group(), tapa = new THREE.Group(), piezas: THREE.Mesh[] = []
  const pon = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, padre: THREE.Object3D = g) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; padre.add(m); piezas.push(m); return m
  }
  g.add(tapa)

  if (tipo === "comun") {
    const W = 0.62, H = 0.33, D = 0.42, R = D / 2
    const tablas = [mate(0x9c6636, 0.82), mate(0x86532a, 0.85), mate(0xa9713f, 0.8)], hondo = mate(0x4a2b14, 0.95)
    const hierro = metal(0x5d636b, 0x0c0e11, 0.5), clavo = metal(0xa3aab3, 0x181b1f, 0.35), cuerda = mate(0xd2b27a, 0.95), bronce = metal(0xd09a3c, 0x2c1a04)
    tapa.position.set(0, H, -R)
    pon(caja(W - 0.02, H, D - 0.02), hondo, 0, H / 2, 0)
    /* tablas horizontales con una rendija entre ellas */
    for (let i = 0; i < 3; i++) pon(caja(W, H / 3 - 0.012, D), tablas[i], 0, H / 6 + i * H / 3, 0)
    /* la tapa son tablas puestas en curva */
    const n = 7
    pon(arco(R - 0.012, W - 0.02, 0, 16, true), hondo, 0, 0, R, tapa)
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (i + 0.5) / n, m = pon(caja(W, 0.03, 2 * R * Math.tan(Math.PI / n / 2) - 0.008), tablas[(i + 1) % 3], 0, Math.sin(a) * (R - 0.008), R - Math.cos(a) * (R - 0.008), tapa)
      m.rotation.x = a - Math.PI / 2
    }
    /* dos cinchos de hierro con remaches, por delante y sobre la tapa */
    for (const x of [-0.19, 0.19]) {
      pon(caja(0.065, H + 0.006, D + 0.025), hierro, x, H / 2, 0)
      pon(arco(R + 0.016, 0.065, 0.03), hierro, x, 0, R, tapa)
      for (const y of [0.06, 0.17, 0.27]) pon(new THREE.SphereGeometry(0.013, 8, 6), clavo, x, y, D / 2 + 0.014)
      for (const a of [0.35, 0.8, 1.25]) pon(new THREE.SphereGeometry(0.013, 8, 6), clavo, x, Math.sin(a) * (R + 0.017), R + Math.cos(a) * (R + 0.017), tapa)
    }
    /* cantoneras abajo, candado y manijas de cuerda */
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pon(caja(0.07, 0.07, 0.07), hierro, sx * (W / 2 - 0.022), 0.034, sz * (D / 2 - 0.022))
    pon(caja(0.1, 0.05, 0.02), hierro, 0, H + 0.01, D / 2 + 0.008)
    pon(new THREE.TorusGeometry(0.032, 0.009, 8, 16, Math.PI), clavo, 0, H - 0.03, D / 2 + 0.025)
    pon(caja(0.092, 0.08, 0.035), bronce, 0, H - 0.07, D / 2 + 0.025)
    pon(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 10), hondo, 0, H - 0.065, D / 2 + 0.025).rotation.x = Math.PI / 2
    for (const s of [-1, 1]) { const c = pon(new THREE.TorusGeometry(0.07, 0.014, 8, 18, Math.PI), cuerda, s * (W / 2 + 0.012), H * 0.66, 0); c.rotation.set(Math.PI, Math.PI / 2, 0) }
  } else if (tipo === "raro") {
    const W = 0.6, H = 0.33, D = 0.42, R = D / 2
    const azul = mate(0x2f62d9, 0.32), claro = mate(0x3d74ec, 0.3), noche = mate(0x173a8f, 0.5), plata = metal(0xf2f6fc, 0x47505e, 0.2), zafiro = gema(0x62d6ff, 0x0b6fb0)
    azul.emissive.set(0x061a4a); claro.emissive.set(0x0a2560)
    tapa.position.set(0, H + 0.05, -R)
    /* cuerpo sobre patas de plata */
    pon(caja(W, H, D), azul, 0, H / 2 + 0.05, 0)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      pon(new THREE.CylinderGeometry(0.045, 0.028, 0.06, 6), plata, sx * (W / 2 - 0.035), 0.03, sz * (D / 2 - 0.035))
      pon(caja(0.045, H, 0.045), plata, sx * (W / 2 - 0.008), H / 2 + 0.05, sz * (D / 2 - 0.008))
      pon(new THREE.OctahedronGeometry(0.034), plata, sx * (W / 2 - 0.004), H + 0.05, sz * (D / 2 - 0.004))
    }
    for (const y of [0.066, H + 0.034]) pon(caja(W + 0.03, 0.032, D + 0.03), plata, 0, y, 0)
    /* rombos hundidos a cada lado del cierre */
    for (const x of [-0.18, 0.18]) {
      const marco = pon(caja(0.125, 0.125, 0.012), plata, x, H / 2 + 0.05, D / 2 + 0.004); marco.rotation.z = Math.PI / 4
      const fondo = pon(caja(0.098, 0.098, 0.016), noche, x, H / 2 + 0.05, D / 2 + 0.005); fondo.rotation.z = Math.PI / 4
      pon(new THREE.OctahedronGeometry(0.026), zafiro, x, H / 2 + 0.05, D / 2 + 0.02).scale.z = 0.6
    }
    /* tapa en facetas (cuatro caras), con marcos de plata en las aristas */
    pon(arco(R, W, 0, 4, true), claro, 0, 0, R, tapa)
    for (const x of [-W / 2 + 0.015, W / 2 - 0.015]) pon(arco(R + 0.018, 0.045, 0.04, 4), plata, x, 0, R, tapa)
    for (const a of [Math.PI / 4, Math.PI / 2, Math.PI * 3 / 4]) { const m = pon(caja(W, 0.02, 0.02), plata, 0, Math.sin(a) * R, R + Math.cos(a) * R, tapa); m.rotation.x = Math.PI / 4 }
    pon(caja(W + 0.03, 0.028, 0.03), plata, 0, 0.012, D, tapa)
    /* el zafiro grande hace de cierre */
    pon(new THREE.CylinderGeometry(0.082, 0.082, 0.03, 8), plata, 0, H + 0.02, D / 2 + 0.018).rotation.x = Math.PI / 2
    const z = pon(new THREE.OctahedronGeometry(0.062, 1), zafiro, 0, H + 0.02, D / 2 + 0.036); z.scale.z = 0.75
  } else {
    const W = 0.66, H = 0.35, D = 0.45, R = D / 2, P = 0.07
    const morado = mate(0x6a2fc0, 0.5), vino = mate(0x4a1c93, 0.55), oro = metal(0xffb524, 0x6e3400, 0.2), oroClaro = metal(0xffd872, 0x7a4a08, 0.18), perla = mate(0xfff6e6, 0.2), rubi = gema(0xff3b5c, 0x9c0422)
    morado.emissive.set(0x1c0846); vino.emissive.set(0x12042e); perla.emissive.set(0x6a6258)
    tapa.position.set(0, H + P, -R)
    /* patas en bola y cuerpo con paneles */
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      pon(new THREE.SphereGeometry(0.052, 14, 10), oro, sx * (W / 2 - 0.03), 0.048, sz * (D / 2 - 0.03))
      pon(new THREE.CylinderGeometry(0.032, 0.032, H, 12), oro, sx * (W / 2 - 0.004), H / 2 + P, sz * (D / 2 - 0.004))
      pon(new THREE.SphereGeometry(0.042, 12, 10), oroClaro, sx * (W / 2 - 0.004), H + P, sz * (D / 2 - 0.004))
    }
    pon(caja(W, H, D), morado, 0, H / 2 + P, 0)
    pon(caja(W + 0.045, 0.045, D + 0.045), oro, 0, P + 0.02, 0)
    pon(caja(W + 0.035, 0.035, D + 0.035), oro, 0, H + P - 0.017, 0)
    for (const x of [-0.195, 0.195]) {
      pon(caja(0.17, 0.19, 0.014), oro, x, H / 2 + P, D / 2 + 0.003)
      pon(caja(0.14, 0.16, 0.02), vino, x, H / 2 + P, D / 2 + 0.004)
      /* flor de oro en cada panel */
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, f = pon(new THREE.SphereGeometry(0.02, 10, 8), oroClaro, x + Math.cos(a) * 0.027, H / 2 + P + Math.sin(a) * 0.027, D / 2 + 0.016); f.scale.z = 0.5 }
      pon(new THREE.SphereGeometry(0.013, 8, 6), rubi, x, H / 2 + P, D / 2 + 0.026)
    }
    /* tapa alta con nervios de oro y perlas en el borde */
    pon(arco(R, W, 0, 28, true), morado, 0, 0, R, tapa).scale.y = 1.12
    for (const x of [-W / 2 + 0.02, -0.115, 0.115, W / 2 - 0.02]) pon(arco(R + 0.018, Math.abs(x) > 0.2 ? 0.05 : 0.032, 0.04), oro, x, 0, R, tapa).scale.y = 1.12
    pon(caja(W + 0.035, 0.034, 0.034), oro, 0, 0.016, D, tapa)
    for (let i = 0; i < 9; i++) if (Math.abs(i - 4) > 1) pon(new THREE.SphereGeometry(0.0165, 10, 8), perla, (i - 4) * 0.068, 0.018, D + 0.02, tapa)
    /* cierre con rubí */
    pon(new THREE.CylinderGeometry(0.092, 0.092, 0.032, 24), oro, 0, H + P - 0.025, D / 2 + 0.02).rotation.x = Math.PI / 2
    pon(new THREE.OctahedronGeometry(0.066, 1), rubi, 0, H + P - 0.025, D / 2 + 0.042).scale.z = 0.7
    /* corona sobre la tapa */
    const corona = new THREE.Group(); corona.position.set(0, R * 1.12 + 0.012, R); tapa.add(corona)
    pon(new THREE.CylinderGeometry(0.088, 0.08, 0.045, 20, 1, true), oro, 0, 0.024, 0, corona).material = Object.assign(oro.clone(), { side: THREE.DoubleSide })
    pon(new THREE.TorusGeometry(0.083, 0.01, 8, 24), oroClaro, 0, 0.006, 0, corona).rotation.x = Math.PI / 2
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2 + Math.PI / 2, x = Math.cos(a) * 0.086, z = Math.sin(a) * 0.086
      pon(new THREE.ConeGeometry(0.03, 0.075, 4), oro, x, 0.078, z, corona).rotation.y = -a
      pon(new THREE.SphereGeometry(0.0145, 8, 6), i === 0 ? rubi : perla, x, 0.12, z, corona)
    }
  }

  /* el oro que se ve adentro al abrir */
  const D = tipo === "legendario" ? 0.45 : 0.42, alto = tipo === "legendario" ? 0.42 : tipo === "raro" ? 0.38 : 0.33, ancho = tipo === "legendario" ? 0.66 : tipo === "raro" ? 0.6 : 0.62
  const brillo = new THREE.Mesh(caja(ancho - 0.07, 0.012, D - 0.07), new THREE.MeshBasicMaterial({ color: 0xffe08a })); brillo.position.y = alto + 0.004; g.add(brillo)
  const monedaGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.014, 16), monedaMat = metal(0xffc62e, 0x6a4500, 0.25)
  for (let i = 0; i < 16; i++) {
    const a = i * 2.399, r = 0.045 * Math.sqrt(i), m = new THREE.Mesh(monedaGeo, monedaMat)
    m.position.set(Math.max(-ancho / 2 + 0.09, Math.min(ancho / 2 - 0.09, Math.cos(a) * r * 1.5)), alto + 0.012 + (16 - i) * 0.0012, Math.max(-0.12, Math.min(0.12, Math.sin(a) * r)))
    m.rotation.set(Math.sin(i * 3.1) * 0.35, 0, Math.cos(i * 1.7) * 0.35); g.add(m)
  }
  return { g, tapa, piezas }
}
