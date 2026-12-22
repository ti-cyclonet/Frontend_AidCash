import * as THREE from "three"

/**
 * Aspectos de los habitantes (tienda del Jardín → Accesorios): ropa para Don
 * Gnomo y el Chanchito y casas para los pájaros. Cada función viste al modelo de
 * habitantes.ts: cambia colores, esconde lo que sobra y agrega las piezas del
 * aspecto en un grupo aparte, que se vacía al cambiar. Las claves son las mismas
 * de CATALOGO en Backend_AidCash/src/lib/economia.ts.
 */
type V = [number, number, number]
const M = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra })
const oro = () => M(0xf2b71f, { metalness: 0.6, roughness: 0.3, emissive: 0x4a3200 })
const esfera = (r: number, ws = 14, hs = 10) => new THREE.SphereGeometry(r, ws, hs)
const cil = (a: number, b: number, h: number, n = 24) => new THREE.CylinderGeometry(a, b, h, n)
function pieza(padre: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, p: V, rot?: V, esc?: V) {
  const m = new THREE.Mesh(geo, mat); m.position.set(...p); if (rot) m.rotation.set(...rot); if (esc) m.scale.set(...esc)
  m.castShadow = true; m.receiveShadow = true; padre.add(m); return m
}
/** Vacía el grupo del aspecto anterior y libera su memoria */
function vaciar(g: THREE.Group) {
  g.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh) return
    m.geometry.dispose(); for (const x of Array.isArray(m.material) ? m.material : [m.material]) x.dispose()
  })
  g.clear()
}
/** Moño: dos conos que se tocan por la punta y el nudo */
function monito(padre: THREE.Object3D, mat: THREE.Material, p: V, t: number, rot: V = [0, 0, 0]) {
  const g = new THREE.Group(); g.position.set(...p); g.rotation.set(...rot); padre.add(g)
  for (const s of [-1, 1]) pieza(g, new THREE.ConeGeometry(t * 0.62, t, 14), mat, [s * t * 0.5, 0, 0], [0, 0, s * Math.PI / 2], [1, 1, 0.55])
  pieza(g, esfera(t * 0.27, 12, 8), mat, [0, 0, 0]); return g
}
function florecita(padre: THREE.Object3D, color: number, p: V, r: number, rot: V = [0, 0, 0]) {
  const g = new THREE.Group(); g.position.set(...p); g.rotation.set(...rot); padre.add(g)
  const petalo = M(color), centro = M(0xffd34d)
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; pieza(g, esfera(r * 0.55, 8, 6), petalo, [Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75, 0], undefined, [1, 1, 0.5]) }
  pieza(g, esfera(r * 0.42, 8, 6), centro, [0, 0, r * 0.25])
}

/* =================================================================== */
/* Don Gnomo                                                            */
/* =================================================================== */
export interface PiezasGnomo {
  cuerpo: THREE.Group; cabeza: THREE.Group
  ropa: THREE.MeshStandardMaterial; gorroM: THREE.MeshStandardMaterial; alaM: THREE.MeshStandardMaterial; barbaM: THREE.MeshStandardMaterial
  /** Ala, cono y pompón del gorro clásico */
  gorro: THREE.Object3D[]; barba: THREE.Object3D[]; cinturon: THREE.Object3D[]
  /** La punta del gorro: ahí se paran los pájaros */
  tope: THREE.Object3D
}
export function crearRoperoGnomo(p: PiezasGnomo) {
  const enCuerpo = new THREE.Group(), enCabeza = new THREE.Group(); p.cuerpo.add(enCuerpo); p.cabeza.add(enCabeza)
  const bigote = (color: number, abre = 0.35) => {
    const m = M(color, { roughness: 0.9 })
    for (const s of [-1, 1]) pieza(enCabeza, esfera(0.034, 12, 8), m, [s * 0.036, -0.042, 0.13], [0, 0, -s * abre], [1.25, 0.5, 0.6])
  }
  return (clave: string) => {
    vaciar(enCuerpo); vaciar(enCabeza)
    const cono = clave !== "granjero" && clave !== "policia" && clave !== "banquero"
    p.gorro.forEach(o => { o.visible = cono })
    p.barba.forEach(o => { o.visible = clave === "clasico" || clave === "granjero" })
    p.cinturon.forEach(o => { o.visible = clave === "clasico" || clave === "policia" })
    p.ropa.color.set(0x4f94dc); p.gorroM.color.set(0xe8574a); p.alaM.color.set(0xc4413a); p.barbaM.color.set(0xfff6e8)
    p.tope.position.set(0.05, 0.33, -0.045)

    if (clave === "gnoma") {
      p.ropa.color.set(0xb56bd0); p.gorroM.color.set(0xef6fa8); p.alaM.color.set(0xd14f8b)
      const pelo = M(0xa4552b, { roughness: 0.85 }), lazo = M(0xef6fa8)
      pieza(enCabeza, esfera(0.146, 22, 16), pelo, [0, 0.008, -0.03])
      for (const s of [-1, 1]) {
        /* trenzas a los lados con su lazo */
        ;[[0.128, -0.05, 0.045, 0.036], [0.136, -0.1, 0.058, 0.033], [0.138, -0.146, 0.066, 0.029]].forEach(([x, y, z, r]) => pieza(enCabeza, esfera(r, 12, 9), pelo, [s * x, y, z]))
        monito(enCabeza, lazo, [s * 0.138, -0.178, 0.072], 0.03)
        for (const k of [0, 1]) pieza(enCabeza, new THREE.BoxGeometry(0.005, 0.02, 0.005), M(0x2b1d17), [s * (0.068 + k * 0.012), 0.062 - k * 0.006, 0.124], [0, 0, -s * (0.5 + k * 0.4)])
      }
      pieza(enCabeza, esfera(0.018, 12, 8), M(0xe0566f), [0, -0.058, 0.124], undefined, [1.25, 0.55, 0.5])
      florecita(enCabeza, 0xfff3f8, [0.085, 0.1, 0.115], 0.03, [0, 0.6, 0])
      /* vestido con delantal */
      pieza(enCuerpo, cil(0.1, 0.182, 0.15), M(0xb56bd0), [0, 0.125, 0])
      pieza(enCuerpo, new THREE.TorusGeometry(0.18, 0.012, 8, 28), M(0xffffff), [0, 0.054, 0], [Math.PI / 2, 0, 0])
      pieza(enCuerpo, new THREE.CylinderGeometry(0.106, 0.18, 0.13, 14, 1, true, -0.5, 1), M(0xfff6ee, { side: THREE.DoubleSide }), [0, 0.13, 0.008])
    } else if (clave === "granjero") {
      p.ropa.color.set(0xcf4a3c); p.barbaM.color.set(0xb0773f)
      const jean = M(0x3f6ea8, { roughness: 0.85 }), paja = M(0xe9c768, { roughness: 0.95 })
      pieza(enCuerpo, new THREE.SphereGeometry(0.147, 22, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), jean, [0, 0.155, 0], undefined, [1, 0.95, 0.94])
      pieza(enCuerpo, new THREE.BoxGeometry(0.12, 0.085, 0.02), jean, [0, 0.185, 0.128], [-0.28, 0, 0])
      for (const s of [-1, 1]) { pieza(enCuerpo, new THREE.BoxGeometry(0.022, 0.09, 0.014), jean, [s * 0.062, 0.235, 0.098], [-0.75, 0, 0]); pieza(enCuerpo, esfera(0.011, 8, 6), oro(), [s * 0.05, 0.212, 0.136]) }
      /* sombrero de paja y una espiga en la boca */
      pieza(enCabeza, cil(0.225, 0.24, 0.018, 30), paja, [0, 0.085, 0], [-0.08, 0, 0])
      pieza(enCabeza, cil(0.098, 0.132, 0.12), paja, [0, 0.15, -0.006], [-0.08, 0, 0])
      pieza(enCabeza, cil(0.133, 0.137, 0.028), M(0xc4413a), [0, 0.105, -0.002], [-0.08, 0, 0])
      pieza(enCabeza, cil(0.004, 0.004, 0.13, 6), M(0x9fae48), [0.075, -0.045, 0.17], [0.9, 0, -0.9])
      pieza(enCabeza, esfera(0.014, 8, 6), M(0xe2b84a), [0.124, -0.012, 0.215], [0, 0, -0.9], [0.8, 1.9, 0.8])
      p.tope.position.set(0, 0.205, -0.01)
    } else if (clave === "policia") {
      p.ropa.color.set(0x2d4f93)
      const marino = M(0x1f386c), negro = M(0x15171d, { roughness: 0.25 }), g = oro()
      pieza(enCabeza, cil(0.139, 0.139, 0.045), negro, [0, 0.088, 0])
      pieza(enCabeza, cil(0.19, 0.142, 0.055, 28), marino, [0, 0.137, -0.004])
      pieza(enCabeza, esfera(0.19, 24, 10), marino, [0, 0.163, -0.004], undefined, [1, 0.16, 1])
      pieza(enCabeza, new THREE.CylinderGeometry(0.135, 0.15, 0.012, 22, 1, false, -Math.PI / 2, Math.PI), negro, [0, 0.07, 0.07], [0.22, 0, 0])
      pieza(enCabeza, cil(0.027, 0.027, 0.014, 5), g, [0, 0.137, 0.163], [Math.PI / 2 - 0.35, 0, 0])
      bigote(0x3a2a20)
      /* placa, botones y hombreras */
      pieza(enCuerpo, cil(0.026, 0.026, 0.012, 6), g, [0.066, 0.2, 0.109], [Math.PI / 2 - 0.35, 0, -0.45])
      for (const y of [0.17, 0.215]) pieza(enCuerpo, esfera(0.01, 8, 6), g, [0, y, y > 0.2 ? 0.118 : 0.131])
      for (const s of [-1, 1]) pieza(enCuerpo, new THREE.BoxGeometry(0.05, 0.014, 0.05), g, [s * 0.118, 0.232, 0.008], [0, 0, -s * 0.5])
      p.tope.position.set(0, 0.185, -0.01)
    } else if (clave === "banquero") {
      p.ropa.color.set(0x343b4b)
      const negro = M(0x20232c, { roughness: 0.45 }), g = oro(), blanco = M(0xffffff)
      pieza(enCabeza, cil(0.19, 0.19, 0.016, 30), negro, [0, 0.082, 0])
      pieza(enCabeza, cil(0.132, 0.118, 0.2, 28), negro, [0, 0.185, -0.004])
      pieza(enCabeza, cil(0.123, 0.121, 0.032, 28), g, [0, 0.108, -0.002])
      bigote(0xf4f1ea, -0.25)
      /* monóculo con su cadena */
      pieza(enCabeza, new THREE.TorusGeometry(0.036, 0.0055, 8, 24), g, [0.054, 0.035, 0.136], [0, 0.3, 0])
      pieza(enCabeza, new THREE.TorusGeometry(0.06, 0.003, 6, 16, Math.PI * 0.6), g, [0.09, -0.035, 0.105], [0, 0.9, -1.9])
      /* pechera, corbatín rojo y cadena del reloj */
      pieza(enCuerpo, esfera(0.075, 16, 12), blanco, [0, 0.19, 0.072], undefined, [0.75, 1, 0.85])
      monito(enCuerpo, M(0xd8362f), [0, 0.226, 0.138], 0.036)
      pieza(enCuerpo, new THREE.TorusGeometry(0.05, 0.005, 6, 18, Math.PI), g, [0.045, 0.135, 0.13], [0.15, 0.3, Math.PI])
      for (const y of [0.15, 0.185]) pieza(enCuerpo, esfera(0.008, 8, 6), negro, [0, y, y > 0.17 ? 0.138 : 0.133])
      p.tope.position.set(0, 0.29, -0.01)
    }
  }
}

/* =================================================================== */
/* Chanchito                                                            */
/* =================================================================== */
export interface PiezasChanchito { cuerpo: THREE.Group; piel: THREE.MeshStandardMaterial; pielOsc: THREE.MeshStandardMaterial; corona: THREE.Object3D }
export function crearRoperoChanchito(p: PiezasChanchito) {
  const puesto = new THREE.Group(); p.cuerpo.add(puesto)
  return (clave: string) => {
    vaciar(puesto)
    p.piel.color.set(0xf3a1b4); p.pielOsc.color.set(0xe07f98)
    for (const m of [p.piel, p.pielOsc]) { m.metalness = 0; m.roughness = 0.75; m.emissive.set(0x000000) }
    p.corona.position.set(0, 0.215, 0.15)
    if (clave === "mono") {
      monito(puesto, M(0xe23d78), [0.1, 0.27, 0.13], 0.1, [0.2, 0.3, -0.35])
      for (const s of [-1, 1]) for (const k of [0, 1]) pieza(puesto, new THREE.BoxGeometry(0.007, 0.034, 0.007), M(0x2a1d22), [s * (0.128 + k * 0.016), 0.152 - k * 0.008, 0.258], [0, 0, -s * (0.45 + k * 0.4)])
      const perla = M(0xfffaf2, { roughness: 0.25 })
      for (let i = 0; i < 9; i++) { const a = Math.PI + (i + 0.5) / 9 * Math.PI; pieza(puesto, esfera(0.022, 10, 8), perla, [Math.cos(a) * 0.2, -0.03 + Math.sin(a) * 0.17, 0.245 - Math.sin(a) * -0.03]) }
    } else if (clave === "heroe") {
      const roja = M(0xd8302f, { side: THREE.DoubleSide, roughness: 0.6 }), azul = M(0x2b5fc4, { roughness: 0.5 })
      /* capa pegada al lomo y que vuela por detrás */
      const geo = new THREE.PlaneGeometry(1, 1, 12, 14), v = geo.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < v.count; i++) {
        const u = v.getX(i), k = 0.5 - v.getY(i), z = -0.05 - k * 0.5, x = u * (0.36 + 0.2 * k)
        const lomo = 0.248 * Math.sqrt(Math.max(0, 1 - (z / 0.319) ** 2 - (x / 0.27) ** 2))
        v.setXYZ(i, x, Math.max(lomo, 0.1 + 0.09 * Math.sin(k * Math.PI * 1.1) - Math.abs(u) * 0.06) + 0.022 + Math.sin(u * 14) * 0.008 * k, z)
      }
      geo.computeVertexNormals(); pieza(puesto, geo, roja, [0, 0, 0])
      pieza(puesto, new THREE.TorusGeometry(0.248, 0.02, 8, 34), roja, [0, 0.0, 0.1], undefined, [1.03, 0.95, 1])
      /* antifaz y medallón */
      for (const s of [-1, 1]) pieza(puesto, new THREE.TorusGeometry(0.044, 0.018, 8, 20), azul, [s * 0.11, 0.12, 0.252], [-0.35, s * 0.4, 0])
      pieza(puesto, new THREE.BoxGeometry(0.12, 0.024, 0.016), azul, [0, 0.128, 0.284], [-0.35, 0, 0])
      pieza(puesto, cil(0.045, 0.045, 0.018, 20), oro(), [0, -0.13, 0.292], [Math.PI / 2 + 0.4, 0, 0])
    } else if (clave === "ejecutivo") {
      const traje = M(0x343b4b), negro = M(0x20232c, { roughness: 0.45 }), g = oro(), rojo = M(0xc7302c)
      pieza(puesto, new THREE.SphereGeometry(0.277, 26, 14, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48), traje, [0, 0, 0], undefined, [1, 0.92, 1.18])
      pieza(puesto, new THREE.BoxGeometry(0.05, 0.13, 0.014), rojo, [0, -0.145, 0.296], [0.5, 0, 0])
      pieza(puesto, esfera(0.032, 10, 8), rojo, [0, -0.078, 0.318])
      for (const s of [-1, 1]) pieza(puesto, new THREE.ConeGeometry(0.04, 0.09, 4), M(0xffffff), [s * 0.05, -0.085, 0.302], [0.3, 0, s * 1.2], [1, 1, 0.4])
      /* gafas y sombrero */
      for (const s of [-1, 1]) pieza(puesto, new THREE.TorusGeometry(0.046, 0.007, 8, 24), g, [s * 0.11, 0.12, 0.28], [-0.2, s * 0.3, 0])
      pieza(puesto, new THREE.BoxGeometry(0.13, 0.01, 0.01), g, [0, 0.135, 0.297])
      const s = new THREE.Group(); s.position.set(0, 0.235, 0.11); s.rotation.x = 0.2; puesto.add(s)
      pieza(s, cil(0.14, 0.14, 0.014, 28), negro, [0, 0, 0]); pieza(s, new THREE.SphereGeometry(0.096, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), negro, [0, 0.005, 0], undefined, [1, 1.05, 1]); pieza(s, cil(0.098, 0.098, 0.024, 26), g, [0, 0.018, 0])
      p.corona.position.set(0, 0.34, 0.13)
    } else if (clave === "oro") {
      p.piel.color.set(0xf0b429); p.pielOsc.color.set(0xd08f14)
      for (const m of [p.piel, p.pielOsc]) { m.metalness = 0.55; m.roughness = 0.26; m.emissive.set(0x3d2700) }
      /* signo pesos en el costado, visible por los dos lados */
      const claro = M(0xfff0b0, { metalness: 0.4, roughness: 0.3 })
      for (const s of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(s * 0.268, 0.02, 0.02); g.rotation.y = s * Math.PI / 2; puesto.add(g)
        pieza(g, cil(0.075, 0.075, 0.016, 26), claro, [0, 0, 0], [Math.PI / 2, 0, 0])
        pieza(g, new THREE.TorusGeometry(0.022, 0.008, 8, 16, Math.PI * 1.35), p.pielOsc.clone(), [0, 0.02, 0.012], [0, 0, 0.35])
        pieza(g, new THREE.TorusGeometry(0.022, 0.008, 8, 16, Math.PI * 1.35), p.pielOsc.clone(), [0, -0.022, 0.012], [0, 0, 0.35 + Math.PI])
        pieza(g, new THREE.BoxGeometry(0.008, 0.12, 0.008), p.pielOsc.clone(), [0, 0, 0.012])
      }
    }
  }
}

/* =================================================================== */
/* Casita de pájaros                                                    */
/* =================================================================== */
export interface PiezasCasita {
  g: THREE.Group; clasica: THREE.Object3D[]; pared: THREE.MeshStandardMaterial; techo: THREE.MeshStandardMaterial; hueco: THREE.Object3D
}
/** Devuelve la función que cambia la casa; `percha` es dónde se paran los pájaros (x a cada lado, y). */
export function crearCasitas(p: PiezasCasita, percha: { x: number; y: number; z: number }) {
  const puesto = new THREE.Group(); p.g.add(puesto)
  return (clave: string) => {
    vaciar(puesto)
    p.clasica.forEach(o => { o.visible = clave !== "faro" && clave !== "castillo" && clave !== "banco" })
    p.pared.color.set(0xd9a86c); p.techo.color.set(0xc8513e); p.hueco.position.z = 0.111
    Object.assign(percha, { x: 0.06, y: 1.2, z: 0.02 })
    if (clave === "flores") {
      p.pared.color.set(0xfde3ec); p.techo.color.set(0x6db58f)
      const colores = [0xff7fa8, 0xffb13d, 0xb18cf0, 0xff6b6b, 0x74c0ff]
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) florecita(puesto, colores[(i + (s > 0 ? 2 : 0)) % 5], [s * (0.035 + i * 0.05), 1.185 - i * 0.034, 0.142], 0.026)
      /* jardinera con matas y enredadera en el poste */
      pieza(puesto, new THREE.BoxGeometry(0.23, 0.04, 0.05), M(0xa8703f), [0, 0.905, 0.128])
      const hoja = M(0x5fae4e)
      for (let i = 0; i < 5; i++) { pieza(puesto, esfera(0.027, 8, 6), hoja, [-0.088 + i * 0.044, 0.93, 0.132]); florecita(puesto, colores[i], [-0.088 + i * 0.044, 0.948, 0.155], 0.017) }
      for (let i = 0; i < 9; i++) pieza(puesto, esfera(0.024, 8, 6), hoja, [Math.cos(i * 1.7) * 0.034, 0.12 + i * 0.085, Math.sin(i * 1.7) * 0.034], [0, i, 0.5], [1.1, 0.5, 0.8])
    } else if (clave === "faro") {
      const rojo = M(0xd8402f), blanco = M(0xfaf6ee), hierro = M(0x2c3440), luz = M(0xffe08a, { emissive: 0xffc23a, emissiveIntensity: 1.1 })
      const r = (y: number) => 0.128 - (y - 0.86) * 0.09
      for (let i = 0; i < 4; i++) { const y0 = 0.86 + i * 0.08; pieza(puesto, cil(r(y0 + 0.08), r(y0), 0.08), i % 2 ? rojo : blanco, [0, y0 + 0.04, 0]) }
      pieza(puesto, cil(0.15, 0.13, 0.022), hierro, [0, 1.19, 0])
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; pieza(puesto, cil(0.004, 0.004, 0.05, 6), hierro, [Math.cos(a) * 0.142, 1.225, Math.sin(a) * 0.142]) }
      pieza(puesto, new THREE.TorusGeometry(0.142, 0.005, 6, 30), hierro, [0, 1.25, 0], [Math.PI / 2, 0, 0])
      pieza(puesto, cil(0.052, 0.052, 0.09), luz, [0, 1.245, 0])
      pieza(puesto, new THREE.ConeGeometry(0.085, 0.09, 24), rojo, [0, 1.335, 0]); pieza(puesto, esfera(0.014, 8, 6), oro(), [0, 1.385, 0])
      p.hueco.position.z = 0.117; Object.assign(percha, { x: 0.112, y: 1.24, z: 0.05 })
    } else if (clave === "castillo") {
      const piedra = M(0xcfc8bb, { roughness: 0.95 }), oscura = M(0xb0a898, { roughness: 0.95 }), techo = M(0x3f66b5), bandera = M(0xe23d4e, { side: THREE.DoubleSide })
      pieza(puesto, new THREE.BoxGeometry(0.28, 0.25, 0.21), piedra, [0, 0.99, 0]); pieza(puesto, new THREE.BoxGeometry(0.32, 0.03, 0.25), oscura, [0, 0.865, 0])
      for (let i = 0; i < 5; i++) for (const z of [-0.092, 0.092]) pieza(puesto, new THREE.BoxGeometry(0.034, 0.04, 0.028), piedra, [-0.1 + i * 0.05, 1.133, z])
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        pieza(puesto, cil(0.044, 0.05, 0.34, 16), oscura, [x * 0.15, 1.03, z * 0.11]); pieza(puesto, new THREE.ConeGeometry(0.062, 0.12, 18), techo, [x * 0.15, 1.258, z * 0.11])
      }
      pieza(puesto, cil(0.004, 0.004, 0.16, 6), M(0x5a3a22), [0, 1.2, -0.06]); pieza(puesto, new THREE.BoxGeometry(0.075, 0.045, 0.004), bandera, [0.04, 1.255, -0.06])
      Object.assign(percha, { x: 0.05, y: 1.165, z: 0.02 })
    } else if (clave === "banco") {
      const marmol = M(0xf4f1ea, { roughness: 0.5 }), sombra = M(0xd6d0c4), g = oro()
      pieza(puesto, new THREE.BoxGeometry(0.27, 0.22, 0.17), sombra, [0, 1.0, -0.005])
      for (const [y, a, z] of [[0.862, 0.36, 0.28], [0.882, 0.33, 0.25]]) pieza(puesto, new THREE.BoxGeometry(a, 0.02, z), marmol, [0, y, 0.01])
      for (const x of [-0.125, -0.068, 0.068, 0.125]) { pieza(puesto, cil(0.014, 0.016, 0.2, 14), marmol, [x, 0.995, 0.11]); for (const y of [0.898, 1.095]) pieza(puesto, new THREE.BoxGeometry(0.042, 0.014, 0.042), marmol, [x, y, 0.11]) }
      pieza(puesto, new THREE.BoxGeometry(0.33, 0.03, 0.26), marmol, [0, 1.118, 0.01])
      /* frontón con su moneda de oro */
      const tri = new THREE.Shape(); tri.moveTo(-0.165, 0); tri.lineTo(0.165, 0); tri.lineTo(0, 0.1); tri.closePath()
      pieza(puesto, new THREE.ExtrudeGeometry(tri, { depth: 0.24, bevelEnabled: false }), marmol, [0, 1.133, -0.11])
      pieza(puesto, cil(0.032, 0.032, 0.012, 22), g, [0, 1.168, 0.134], [Math.PI / 2, 0, 0])
      p.hueco.position.z = 0.084; Object.assign(percha, { x: 0.07, y: 1.215, z: 0.03 })
    }
  }
}
