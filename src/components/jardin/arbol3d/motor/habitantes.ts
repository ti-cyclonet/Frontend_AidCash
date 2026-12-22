import * as THREE from "three"
import { crearCasitas, crearRoperoChanchito, crearRoperoGnomo } from "./aspectos"
import { Hgt } from "./terreno"
import { clamp, glowTex, lerp, lienzo, smooth } from "./utilidades"

/**
 * Habitantes de la isla: personajes y objetos con vida que se compran en la
 * tienda y reaccionan a las finanzas REALES del usuario. La isla funciona como
 * un tablero que se entiende sin leer números:
 *  - Chanchito (alcancía): engorda con el ahorro del mes; cada ahorro le cae una
 *    moneda (o se la trae Don Gnomo). De noche duerme, con lluvia se alegra, con
 *    un gasto hormiga se asusta y con la meta del mes cumplida lleva corona.
 *  - Don Gnomo: carga la racha en un cartel y camina por la isla. Barre las hojas
 *    secas al pagar una obligación, lleva la moneda al chanchito al ahorrar,
 *    riega el árbol cuando un amigo lo riega, celebra y saluda. Con la racha en
 *    cero se sienta en un hongo con el farol apagado; de noche duerme en una
 *    hamaca (árbol grande) o en el pasto tapado con una hoja (árbol pequeño).
 *  - Casita de pájaros: al registrar un ingreso los pájaros vuelan cantando
 *    alrededor del árbol (y si está Don Gnomo, se lo llevan a dar una vuelta).
 *    De día visitan la copa, el gorro del gnomo o el lomo del chanchito; de noche
 *    o con lluvia se quedan en su casita.
 * Cada uno se puede vestir con los aspectos de la tienda (aspectos.ts). Dos traen
 * algo propio: con un gasto hormiga el gnomo Policía corre al hormiguero y grita
 * "¡Alto!", y el Banquero lanza monedas al aire cuando ahorras o te entra plata.
 * Solo anima: nada de esto da XP ni monedas.
 */
export type ClaveHabitante = "chanchito" | "gnomo" | "pajaros"
/** Cosas que pasan en la app y los habitantes muestran */
export type EventoIsla = "ahorro" | "riegoAmigo" | "pago" | "celebrar" | "hormiga"

export interface FinanzasIsla {
  /** Ahorro del mes contra su meta (0–1; más de 1 = meta cumplida) */
  ahorroPct: number
  /** Días de racha */
  racha: number
}

interface EstadoVivo {
  fin: FinanzasIsla; ingreso: boolean; regando: boolean
  /** 0–1: cuánto llueve */ lluvia: number
  /** 0–1: qué tan de noche es */ noche: number
  /** Nivel del árbol (1–6) */ nivel: number
}

type V3 = THREE.Vector3
interface ApiChanchito { ranura: (out: V3) => V3; lomo: (out: V3) => V3; recibirMoneda: () => void; saltar: () => void }
interface ApiGnomo { volando: () => number; agarre: (lado: number, out: V3) => V3; sombrero: (out: V3) => V3 | null }
interface Registro { chanchito: () => ApiChanchito | null; gnomo: () => ApiGnomo | null; pajaros: () => boolean }

interface ContextoBase {
  world: THREE.Group
  chispas: (x: number, y: number, z: number, n: number) => void
  /** Altura de la copa (los pájaros vuelan a su alrededor) */
  alturaArbol: () => number
  /** Punto de la corteza mirando hacia el ángulo `a` (en la isla) a la altura `y` */
  troncoEn: (a: number, y: number, out: V3) => V3
  fuente: string
  textoHola: string
  textoAlto: string
  /** Don Gnomo empezó a echar agua */
  alRegar: () => void
}
interface Contexto extends ContextoBase { reg: Registro }

interface Habitante {
  g: THREE.Group
  hit: THREE.Object3D[]
  tick: (dt: number, t: number, s: EstadoVivo) => void
  tocar: () => void
  extra?: THREE.Object3D[]
  evento?: (e: EventoIsla) => void
  /** Se está moviendo: el motor pasa a 60 fps */
  activo?: () => boolean
  chanchito?: ApiChanchito
  gnomo?: ApiGnomo
  /** Le pone un aspecto de la tienda */
  vestir: (clave: string) => void
  /** Para la vista previa: qué se mira (en la isla), de qué tamaño y qué sobra en la foto */
  retrato: () => { centro: V3; tam: number; ocultar: THREE.Object3D[] }
}

/* ---------- piezas comunes ---------- */
const M = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra })
function malla(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, padre?: THREE.Object3D) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true
  padre?.add(m); return m
}
const esfera = (r: number, ws = 14, hs = 10) => new THREE.SphereGeometry(r, ws, hs)
/** Pone el grupo sobre el terreno mirando hacia (mx, mz). */
function ubicar(g: THREE.Group, x: number, z: number, mx: number, mz: number) {
  g.position.set(x, Hgt(x, z), z); g.rotation.y = Math.atan2(mx - x, mz - z)
}
/* hacia dónde mira la cámara de frente (los personajes saludan al usuario) */
const CAM: [number, number] = [0.6, 9]
const haciaCamara = (x: number, z: number) => Math.atan2(CAM[0] - x, CAM[1] - z)
/** Acerca un ángulo a otro por el lado corto */
function girar(a: number, b: number, k: number) {
  let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2
  return a + d * k
}
const acercar = (v: number, obj: number, paso: number) => v < obj ? Math.min(obj, v + paso) : Math.max(obj, v - paso)

function spriteTexto(txt: string, color: string, fuente: string, escala = 0.32) {
  const { c, g } = lienzo(128, 128)
  g.font = `900 92px ${fuente}`; g.textAlign = "center"; g.textBaseline = "middle"
  g.lineWidth = 10; g.strokeStyle = "rgba(255,255,255,0.9)"; g.strokeText(txt, 64, 70)
  g.fillStyle = color; g.fillText(txt, 64, 70)
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }))
  s.scale.setScalar(escala); return s
}

/** Globito de diálogo con un texto corto ("¡Hola!") */
function burbuja(txt: string, fuente: string) {
  const { c, g } = lienzo(256, 128)
  const x = 10, y = 8, w = 236, h = 84, r = 38
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r)
  g.lineTo(122, y + h); g.lineTo(100, 122); g.lineTo(98, y + h)
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath()
  g.fillStyle = "#ffffff"; g.fill(); g.lineWidth = 4; g.strokeStyle = "rgba(27,67,50,0.25)"; g.stroke()
  g.fillStyle = "#1B4332"; g.textAlign = "center"; g.textBaseline = "middle"
  let tam = 54; g.font = `900 ${tam}px ${fuente}`
  while (g.measureText(txt).width > 210 && tam > 26) { tam -= 4; g.font = `900 ${tam}px ${fuente}` }
  g.fillText(txt, 128, y + h / 2 + 2)
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, depthTest: false }))
  s.renderOrder = 21; s.scale.set(0.36, 0.18, 1); return s
}

/* =================================================================== */
/* Chanchito: alcancía que engorda con el ahorro del mes                */
/* =================================================================== */
function chanchito(cx: Contexto): Habitante {
  const g = new THREE.Group(); ubicar(g, 3.0, 1.95, CAM[0], CAM[1]); g.scale.setScalar(0.8)
  const rosa = M(0xf3a1b4), rosaO = M(0xe07f98), negro = M(0x2a1d22, { roughness: 0.35 })
  const oro = M(0xf2b71f, { metalness: 0.6, roughness: 0.3, emissive: 0x4a3200 })
  const cuerpo = new THREE.Group(); cuerpo.position.y = 0.3; g.add(cuerpo)
  const panza = malla(esfera(0.27, 20, 16), rosa, 0, 0, 0, cuerpo); panza.scale.set(1, 0.92, 1.18)
  const hocico = malla(new THREE.CylinderGeometry(0.1, 0.11, 0.08, 18), rosaO, 0, 0.02, 0.33, cuerpo); hocico.rotation.x = Math.PI / 2
  for (const s of [-1, 1]) malla(esfera(0.018, 8, 6), negro, s * 0.036, 0.03, 0.372, cuerpo)
  const ojos = [-1, 1].map(s => malla(esfera(0.03, 10, 8), negro, s * 0.11, 0.12, 0.25, cuerpo))
  for (const s of [-1, 1]) { const o = malla(new THREE.ConeGeometry(0.07, 0.13, 4), rosaO, s * 0.14, 0.25, 0.08, cuerpo); o.rotation.set(0.35, 0, -s * 0.45) }
  for (const [x, z] of [[-0.14, 0.16], [0.14, 0.16], [-0.14, -0.16], [0.14, -0.16]]) malla(new THREE.CylinderGeometry(0.05, 0.056, 0.15, 10), rosaO, x, -0.22, z, cuerpo)
  const cola = malla(new THREE.TorusGeometry(0.045, 0.013, 6, 14, Math.PI * 1.6), rosaO, 0, 0.06, -0.33, cuerpo)
  malla(new THREE.BoxGeometry(0.13, 0.012, 0.03), negro, 0, 0.248, -0.02, cuerpo)
  /* corona dorada: meta de ahorro del mes cumplida */
  const corona = new THREE.Group(); corona.position.set(0, 0.215, 0.15); corona.rotation.x = 0.45; corona.visible = false; cuerpo.add(corona)
  malla(new THREE.CylinderGeometry(0.075, 0.065, 0.05, 14, 1, true), M(0xf2b71f, { metalness: 0.6, roughness: 0.3, emissive: 0x4a3200, side: THREE.DoubleSide }), 0, 0.025, 0, corona)
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; malla(esfera(0.017, 8, 6), oro, Math.cos(a) * 0.072, 0.062, Math.sin(a) * 0.072, corona) }
  /* la pila de monedas de al lado crece con el ahorro del mes */
  const pila = new THREE.Group(); pila.position.set(0.42, 0, 0.06); g.add(pila)
  const moneda = new THREE.CylinderGeometry(0.07, 0.07, 0.022, 18)
  const monedas = Array.from({ length: 6 }, (_, i) => { const m = malla(moneda, oro, (i % 2) * 0.014, 0.012 + i * 0.024, 0, pila); m.visible = false; return m })
  const cae = malla(moneda, oro, 0, 2.2, 0, g); cae.visible = false; cae.rotation.x = Math.PI / 2
  const zeta = spriteTexto("z", "#5b6ea8", cx.fuente, 0.18); zeta.visible = false; zeta.material.depthTest = false; zeta.renderOrder = 20; g.add(zeta)
  const vestir = crearRoperoChanchito({ cuerpo, piel: rosa, pielOsc: rosaO, corona })
  let gordura = 0.9, salto = 0, caida = -1, altoCaida = 2.2, susto = 0, sueno = 0, gozo = 0, ingresoAntes = false
  const aux = new THREE.Vector3()
  const enIsla = (local: V3, out: V3) => { cuerpo.localToWorld(out.copy(local)); return cx.world.worldToLocal(out) }
  const api: ApiChanchito = {
    ranura: out => enIsla(aux.set(0, 0.26, -0.02), out),
    lomo: out => enIsla(aux.set(0, 0.25, -0.1), out),
    recibirMoneda() { caida = 0; altoCaida = 0.5 },
    saltar() { salto = 1 },
  }
  return {
    g, hit: [panza, hocico], extra: [zeta], chanchito: api, vestir,
    retrato: () => ({ centro: g.position.clone().setY(g.position.y + 0.3), tam: 0.36, ocultar: [pila] }),
    tocar() { salto = 1 },
    evento(e) {
      /* sin Don Gnomo la moneda le cae del cielo; con él, se la trae */
      if (e === "ahorro" && !cx.reg.gnomo()) { caida = 0; altoCaida = 2.2 }
      if (e === "hormiga") susto = 1.4
      if (e === "celebrar") salto = 1
    },
    activo: () => salto > 0 || caida >= 0 || susto > 0,
    tick(dt, t, s) {
      gordura = lerp(gordura, 0.85 + 0.4 * clamp(s.fin.ahorroPct), 1 - Math.exp(-dt * 2))
      sueno = acercar(sueno, s.noche > 0.55 ? 1 : 0, dt * 0.8)
      gozo = acercar(gozo, s.lluvia > 0.3 && sueno < 0.5 ? 1 : 0, dt * 1.5)
      const sd = smooth(sueno)
      cuerpo.scale.set(gordura, gordura * (1 + Math.sin(t * (2.2 - 1.2 * sd)) * (0.015 + 0.015 * sd)), gordura)
      const n = Math.round(clamp(s.fin.ahorroPct) * 6); monedas.forEach((m, i) => { m.visible = i < n })
      corona.visible = s.fin.ahorroPct >= 1; corona.rotation.y += dt * 0.5
      if (s.ingreso && !ingresoAntes) salto = 1
      ingresoAntes = s.ingreso
      if (caida >= 0) {
        caida += dt; const k = Math.min(1, caida / (0.3 + 0.45 * altoCaida / 2.2))
        cae.visible = k < 1; cae.position.set(0, 0.3 + 0.25 * gordura + altoCaida * (1 - k * k), -0.02); cae.rotation.y += dt * 12
        if (k >= 1) { caida = -1; salto = 1; cx.chispas(g.position.x, g.position.y + 0.6, g.position.z, 12) }
      }
      const base = 0.3 - 0.07 * sd
      if (salto > 0) {
        salto = Math.max(0, salto - dt * 1.8); const k = 1 - salto
        cuerpo.position.y = base + Math.sin(k * Math.PI) * 0.18; cuerpo.rotation.z = Math.sin(k * Math.PI * 2) * 0.12
      } else {
        /* con lluvia salta feliz en el barro */
        cuerpo.position.y = base + gozo * Math.abs(Math.sin(t * 6)) * 0.05
        cuerpo.rotation.z = gozo * Math.sin(t * 6) * 0.1
      }
      /* gasto hormiga: tiembla del susto */
      if (susto > 0) { susto = Math.max(0, susto - dt); cuerpo.position.x = Math.sin(t * 55) * 0.025 * Math.min(1, susto * 2) } else cuerpo.position.x = 0
      for (const o of ojos) o.scale.y = Math.max(0.12, 1 - 0.88 * sd)
      cola.rotation.z = Math.sin(t * (6 + gozo * 8)) * 0.3 * (1 - sd * 0.8)
      zeta.visible = sd > 0.6
      if (zeta.visible) { const k = (t * 0.4) % 1; zeta.position.set(0.12 + k * 0.15, 0.62 + k * 0.4, 0.2); zeta.material.opacity = Math.sin(k * Math.PI) }
    },
  }
}

/* =================================================================== */
/* Don Gnomo: la racha en su cartel, y un ayudante que camina la isla   */
/* =================================================================== */
type TareaGnomo = "alto" | "moneda" | "regar" | "barrer" | "pasear" | "celebrar" | "volar"
const DURACION: Record<TareaGnomo, number> = { moneda: 1.6, regar: 5.5, alto: 2.6, barrer: 3.6, pasear: 3.4, celebrar: 1.7, volar: 6.6 }
const VEL = 1.4, RADIO_CAMINO = 1.95, RADIO_CERCA = 1.72

/* Estilo tierno (cabeza grande, ojos con brillo, cachetes y barba de algodón). Su
 * casa (cartel, hongo y farol) queda a la izquierda de la isla. */
function gnomo(cx: Contexto): Habitante {
  const ESC = 1.55
  const g = new THREE.Group(); ubicar(g, -2.95, -0.55, CAM[0], CAM[1]); g.scale.setScalar(ESC)
  const gn = new THREE.Group(); gn.scale.setScalar(ESC); cx.world.add(gn)
  const rojo = M(0xe8574a, { roughness: 0.55 }), rojoOsc = M(0xc4413a, { roughness: 0.6 }), azul = M(0x4f94dc, { roughness: 0.6 })
  const piel = M(0xffd8bf, { roughness: 0.65 }), crema = M(0xfff6e8, { roughness: 0.95 }), cafe = M(0x8a5a34)
  const blanco = M(0xffffff, { roughness: 0.25 }), negro = M(0x2b1d17, { roughness: 0.25 }), rubor = M(0xff9fb0, { roughness: 0.8 })
  const oro = M(0xf5c542, { metalness: 0.4, roughness: 0.4 })
  const barbaM = M(0xfff6e8, { roughness: 0.95 })
  const cuerpo = new THREE.Group(); gn.add(cuerpo)
  /* cuerpo redondito con cinturón y botas */
  malla(esfera(0.14, 20, 16), azul, 0, 0.15, 0, cuerpo).scale.set(1, 0.95, 0.92)
  const cinturon = malla(new THREE.TorusGeometry(0.126, 0.017, 8, 28), cafe, 0, 0.13, 0, cuerpo); cinturon.rotation.x = Math.PI / 2
  const hebilla = malla(new THREE.BoxGeometry(0.05, 0.04, 0.02), oro, 0, 0.13, 0.128, cuerpo)
  const botas: THREE.Mesh[] = []
  for (const s of [-1, 1]) { const bota = malla(esfera(0.055, 12, 10), cafe, s * 0.065, 0.028, 0.045, cuerpo); bota.scale.set(1, 0.65, 1.3); botas.push(bota) }
  /* brazos con hombro: saluda, barre, riega y sube los brazos al celebrar */
  const brazos = [-1, 1].map(s => {
    const b = new THREE.Group(); b.position.set(s * 0.12, 0.2, 0.01); cuerpo.add(b)
    malla(esfera(0.045, 12, 10), azul, s * 0.015, -0.03, 0.01, b)
    const mano = new THREE.Group(); mano.position.set(s * 0.03, -0.085, 0.04); b.add(mano)
    malla(esfera(0.034, 12, 10), piel, 0, 0, 0, mano)
    return { b, mano }
  })
  const [brazoI, brazoD] = brazos
  /* la regadera va en la mano izquierda, que al regar queda del lado de la cámara; lo demás en la derecha */
  const monedaMano = malla(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 16), M(0xf2b71f, { metalness: 0.6, roughness: 0.3, emissive: 0x4a3200 }), 0, 0.01, 0.045, brazoD.mano)
  monedaMano.rotation.x = Math.PI / 2; monedaMano.visible = false
  const regadera = new THREE.Group(); regadera.visible = false; regadera.scale.setScalar(2.1); brazoI.mano.add(regadera)
  const lata = M(0xffbe2e, { metalness: 0.3, roughness: 0.45 })
  malla(new THREE.CylinderGeometry(0.05, 0.056, 0.09, 14), lata, 0, -0.02, 0.07, regadera)
  const pico = malla(new THREE.CylinderGeometry(0.008, 0.012, 0.13, 8), lata, 0, 0.01, 0.15, regadera); pico.rotation.x = 1.05
  const puntaPico = new THREE.Object3D(); puntaPico.position.set(0, 0.065, 0); pico.add(puntaPico)
  const asa = malla(new THREE.TorusGeometry(0.035, 0.008, 6, 12, Math.PI), lata, 0, 0.03, 0.06, regadera); asa.rotation.y = Math.PI / 2
  const escoba = new THREE.Group(); escoba.visible = false; escoba.scale.setScalar(1.2); brazoD.mano.add(escoba)
  malla(new THREE.CylinderGeometry(0.011, 0.011, 0.44, 6), M(0x9a6a3c), 0, -0.17, 0, escoba)
  malla(new THREE.ConeGeometry(0.075, 0.12, 10), M(0xe2c06a, { roughness: 0.95 }), 0, -0.42, 0, escoba)
  /* paraguas a rayas en la mano izquierda: sale cuando llueve */
  const paraguas = new THREE.Group(); paraguas.position.set(-0.15, 0.115, 0.06); paraguas.visible = false; cuerpo.add(paraguas)
  const mangoM = M(0x5a3a22, { roughness: 0.5 })
  malla(new THREE.CylinderGeometry(0.009, 0.009, 0.8, 8), mangoM, 0, 0.4, 0, paraguas)
  const gancho = malla(new THREE.TorusGeometry(0.028, 0.009, 6, 14, Math.PI), mangoM, 0.028, 0, 0, paraguas); gancho.rotation.z = Math.PI
  const tela = new THREE.Group(); tela.position.y = 0.8; paraguas.add(tela)
  const telaA = M(0xffc93c, { roughness: 0.6, side: THREE.DoubleSide }), telaB = M(0x3fb6a8, { roughness: 0.6, side: THREE.DoubleSide })
  for (let i = 0; i < 8; i++) malla(new THREE.SphereGeometry(0.36, 4, 7, i * Math.PI / 4, Math.PI / 4, 0, 1.12), i % 2 ? telaB : telaA, 0, -0.15, 0, tela)
  malla(esfera(0.018, 8, 6), mangoM, 0, 0.22, 0, tela)
  /* cabeza grande: ojos con brillo, cachetes, nariz de botón y barba esponjosa */
  const cabezaG = new THREE.Group(); cabezaG.position.y = 0.35; cuerpo.add(cabezaG)
  const cabeza = malla(esfera(0.135, 22, 18), piel, 0, 0, 0, cabezaG)
  const barba: THREE.Mesh[] = []
  for (const [x, y, z, r] of [[0, -0.075, 0.085, 0.072], [-0.065, -0.05, 0.07, 0.058], [0.065, -0.05, 0.07, 0.058], [0, -0.125, 0.06, 0.06], [-0.04, -0.115, 0.055, 0.05], [0.04, -0.115, 0.055, 0.05]]) barba.push(malla(esfera(r, 14, 10), barbaM, x, y, z, cabezaG))
  malla(esfera(0.03, 14, 10), M(0xffaf96), 0, -0.005, 0.135, cabezaG)
  const ojos = [-1, 1].map(s => {
    const o = new THREE.Group(); o.position.set(s * 0.052, 0.035, 0.115); cabezaG.add(o)
    malla(esfera(0.027, 14, 10), blanco, 0, 0, 0, o).scale.z = 0.55
    malla(esfera(0.018, 12, 10), negro, 0, -0.003, 0.011, o).scale.z = 0.6
    malla(esfera(0.0065, 8, 6), blanco, 0.007, 0.007, 0.022, o)
    return o
  })
  for (const s of [-1, 1]) malla(esfera(0.024, 12, 10), rubor, s * 0.088, -0.012, 0.1, cabezaG).scale.set(1, 0.55, 0.5)
  /* gorro rojo con ala y pompón, un poco ladeado */
  const ala = malla(new THREE.TorusGeometry(0.13, 0.024, 10, 28), rojoOsc, 0, 0.07, 0, cabezaG); ala.rotation.x = Math.PI / 2
  const gorro = malla(new THREE.ConeGeometry(0.138, 0.27, 22), rojo, 0.012, 0.2, -0.012, cabezaG); gorro.rotation.set(-0.14, 0, -0.16)
  const pompon = malla(esfera(0.036, 12, 10), crema, 0.05, 0.33, -0.045, cabezaG)
  const ponerRopa = crearRoperoGnomo({ cuerpo, cabeza: cabezaG, ropa: azul, gorroM: rojo, alaM: rojoOsc, barbaM, gorro: [ala, gorro, pompon], barba, cinturon: [cinturon, hebilla], tope: pompon })
  let aspecto = "clasico"
  /* hoja grande que usa de cobija cuando duerme en el pasto */
  const manta = new THREE.Group(); manta.visible = false; gn.add(manta)
  const hojaM = M(0x5fae4e, { roughness: 0.7, side: THREE.DoubleSide })
  malla(esfera(1, 20, 12), hojaM, 0, 0, 0, manta).scale.set(0.2, 0.03, 0.21)
  const nervio = malla(new THREE.CylinderGeometry(0.006, 0.006, 0.4, 6), M(0x3f7f35), 0, 0.03, 0, manta); nervio.rotation.x = Math.PI / 2
  malla(new THREE.CylinderGeometry(0.008, 0.01, 0.1, 6), M(0x3f7f35), 0, 0.01, 0.25, manta).rotation.x = Math.PI / 2
  /* las z y el globito de saludo */
  const zetas = [0, 1, 2].map(i => {
    const z = spriteTexto("z", "#5b6ea8", cx.fuente, 0.14 + i * 0.03); z.visible = false
    z.material.depthTest = false; z.renderOrder = 20; gn.add(z); return z
  })
  const hola = burbuja(cx.textoHola, cx.fuente); hola.visible = false; gn.add(hola)
  const alto = burbuja(cx.textoAlto, cx.fuente); alto.visible = false; gn.add(alto)

  /* ---------- la casa: cartel con la racha, hongo y farol ---------- */
  const cartel = new THREE.Group(); cartel.position.set(0.56, 0, 0.05); g.add(cartel)
  malla(new THREE.BoxGeometry(0.038, 0.68, 0.038), cafe, 0, 0.34, 0, cartel)
  /* lienzo al doble de resolución: el número se lee nítido aunque el cartel sea pequeño en pantalla */
  const { c, g: ctx } = lienzo(512, 320), tex = new THREE.CanvasTexture(c)
  const madera = M(0xc89a63), frente = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })
  const tabla = malla(new THREE.BoxGeometry(0.8, 0.5, 0.032), [madera, madera, madera, madera, frente, madera], 0, 0.88, 0.02, cartel)
  let rachaPintada = -1
  function pintar(n: number) {
    rachaPintada = n
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    ctx.fillStyle = "#ecc994"; ctx.fillRect(0, 0, 256, 160); ctx.strokeStyle = "#8a5a30"; ctx.lineWidth = 10; ctx.strokeRect(5, 5, 246, 150)
    ctx.fillStyle = n > 0 ? "#f07a1a" : "#a9927a"
    ctx.beginPath(); ctx.moveTo(62, 128); ctx.bezierCurveTo(22, 120, 26, 70, 58, 30); ctx.bezierCurveTo(62, 62, 82, 62, 80, 44); ctx.bezierCurveTo(104, 76, 106, 120, 62, 128); ctx.fill()
    ctx.fillStyle = n > 0 ? "#ffd34d" : "#cdbba6"; ctx.beginPath(); ctx.ellipse(64, 106, 13, 19, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = "#5a3418"; ctx.textAlign = "center"; ctx.textBaseline = "middle"
    ctx.font = `900 ${n > 99 ? 70 : 96}px ${cx.fuente}`; ctx.fillText(String(n), 170, 66)
    ctx.font = `800 32px ${cx.fuente}`; ctx.fillText(n === 1 ? "día" : "días", 170, 128)
    tex.needsUpdate = true
  }
  /* hongo: con la racha en cero se sienta aquí, triste */
  const HONGO = new THREE.Vector3(-0.44, 0, 0.04)
  const hongo = new THREE.Group(); hongo.position.copy(HONGO); g.add(hongo)
  malla(new THREE.CylinderGeometry(0.05, 0.066, 0.16, 12), crema, 0, 0.08, 0, hongo)
  const sombreroH = malla(new THREE.SphereGeometry(0.15, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(0xd9443b, { roughness: 0.5 }), 0, 0.145, 0, hongo); sombreroH.scale.y = 0.55
  const bajo = malla(new THREE.CircleGeometry(0.148, 20), M(0xf3e3c7, { side: THREE.DoubleSide }), 0, 0.146, 0, hongo); bajo.rotation.x = Math.PI / 2
  for (const [a, e] of [[0.3, 0.55], [1.6, 0.4], [2.7, 0.62], [3.9, 0.45], [5.1, 0.58], [0, 0.05]]) {
    const r = 0.15 * Math.sin(Math.PI / 2 - e * 1.2), y = 0.145 + 0.15 * 0.55 * Math.cos(Math.PI / 2 - e * 1.2)
    malla(esfera(0.02, 8, 6), crema, Math.cos(a) * r, y, Math.sin(a) * r, hongo).scale.y = 0.5
  }
  /* farol: prendido mientras haya racha, apagado con la racha en cero */
  const farol = new THREE.Group(); farol.position.set(-0.72, 0, 0.16); g.add(farol)
  const hierro = M(0x3b3330, { metalness: 0.5, roughness: 0.5 })
  malla(new THREE.BoxGeometry(0.09, 0.02, 0.09), hierro, 0, 0.01, 0, farol)
  const vidrio = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.3, transparent: true, opacity: 0.85 })
  malla(new THREE.CylinderGeometry(0.034, 0.034, 0.09, 12), vidrio, 0, 0.065, 0, farol)
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) malla(new THREE.BoxGeometry(0.008, 0.1, 0.008), hierro, x * 0.034, 0.065, z * 0.034, farol)
  malla(new THREE.ConeGeometry(0.06, 0.05, 4), hierro, 0, 0.135, 0, farol).rotation.y = Math.PI / 4
  malla(new THREE.TorusGeometry(0.02, 0.005, 6, 12), hierro, 0, 0.17, 0, farol)
  const brilloFarol = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex("rgba(255,214,120,1)", "rgba(255,170,60,0)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  brilloFarol.position.y = 0.065; brilloFarol.scale.setScalar(0.34); farol.add(brilloFarol)

  /* ---------- hamaca entre el tronco y un poste (de noche, con árbol grande) ---------- */
  const hamaca = new THREE.Group(); hamaca.visible = false; cx.world.add(hamaca)
  const SAG = 0.26, curva = (x: number) => -SAG * 4 * x * (1 - x)
  const telaHamaca = (() => {
    const { c: cv, g: gc } = lienzo(64, 64)
    const cols = ["#e8574a", "#fff2d6", "#3fb6a8", "#fff2d6", "#f5c542", "#fff2d6"]
    cols.forEach((col, i) => { gc.fillStyle = col; gc.fillRect(0, i * 64 / cols.length, 64, 64 / cols.length + 1) })
    const geo = new THREE.PlaneGeometry(0.7, 0.5, 20, 6), p = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) { const X = 0.5 + p.getX(i), Z = p.getY(i); p.setXYZ(i, X, curva(X) + 1.6 * Z * Z, Z) }
    geo.computeVertexNormals()
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(cv), roughness: 0.9, side: THREE.DoubleSide }))
    m.castShadow = true; m.receiveShadow = true; return m
  })()
  hamaca.add(telaHamaca)
  const cuerdaM = M(0xd8c3a0, { roughness: 1 })
  for (const x0 of [0, 1]) for (const z of [-0.25, 0.25]) {
    const x1 = x0 === 0 ? 0.15 : 0.85
    const tubo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(x0, 0, 0), new THREE.Vector3((x0 + x1) / 2, curva((x0 + x1) / 2) * 0.6 + 0.02, z * 0.5), new THREE.Vector3(x1, curva(x1) + 1.6 * z * z, z)]), 6, 0.008, 5)
    hamaca.add(new THREE.Mesh(tubo, cuerdaM))
  }
  const nudo = malla(esfera(0.035, 8, 6), cuerdaM); hamaca.add(nudo)
  const poste = malla(new THREE.CylinderGeometry(0.035, 0.045, 1, 8), M(0x7a5532)); poste.visible = false; cx.world.add(poste)
  const ANG_POSTE = Math.PI * 0.89, POSTE = new THREE.Vector3(Math.cos(ANG_POSTE) * 1.6, 0, Math.sin(ANG_POSTE) * 1.6)
  const ancla = new THREE.Vector3(), anclaB = new THREE.Vector3(), camaHamaca = new THREE.Vector3()
  let hamacaY = 0.5, yawHamaca = 0, anclaEn = 0
  function armarHamaca() {
    /* el ángulo de la corteza no coincide con el de la isla: se toma el punto del tronco más cercano al poste */
    const yA = 0.74
    let mejor = Infinity
    for (let k = 0; k < 12; k++) {
      cx.troncoEn(k / 12 * Math.PI * 2, yA, anclaB)
      const d = Math.hypot(anclaB.x - POSTE.x, anclaB.z - POSTE.z)
      if (d < mejor) { mejor = d; ancla.copy(anclaB) }
    }
    ancla.y = yA
    const dx = POSTE.x - ancla.x, dz = POSTE.z - ancla.z, L = Math.max(0.6, Math.hypot(dx, dz))
    hamaca.position.copy(ancla); hamaca.rotation.y = Math.atan2(-dz, dx); hamaca.scale.set(L, 1, 1)
    const yP = Hgt(POSTE.x, POSTE.z); poste.position.set(POSTE.x, (yP + yA + 0.08) / 2, POSTE.z); poste.scale.y = yA + 0.08 - yP
    /* el gnomo acostado a lo largo de la hamaca, en la mitad */
    camaHamaca.set(ancla.x + dx * 0.5, 0, ancla.z + dz * 0.5)
    hamacaY = yA - SAG - 0.03; yawHamaca = Math.atan2(-dx, -dz)
  }

  /* ---------- lugares ---------- */
  const enCasa = (local: V3) => { g.updateMatrix(); return local.clone().applyMatrix4(g.matrix).setY(0) }
  const CASA = enCasa(new THREE.Vector3(0, 0, 0)), SILLA = enCasa(HONGO), CAMA = new THREE.Vector3(-2.42, 0, 0.12)
  /* riega de perfil, al frente y a la izquierda del tronco: así la regadera y el agua se ven completas */
  const REGAR = new THREE.Vector3(-1.25, 0, 0.78), RIEGA_A = new THREE.Vector3(-0.1, 0, 0.95), ARBOL = new THREE.Vector3(0, 0, 0)
  const MONTON = new THREE.Vector3(Math.cos(1.5) * 1.5, 0, Math.sin(1.5) * 1.5), BARRER = new THREE.Vector3(Math.cos(1.05) * 1.6, 0, Math.sin(1.05) * 1.6)
  const PASEOS: { p: V3; mirar: V3; quien?: "chanchito" | "pajaros" }[] = [
    { p: new THREE.Vector3(0.91, 0, 1.62), mirar: new THREE.Vector3(1.55, 0, 2.75) },
    { p: new THREE.Vector3(-1.05, 0, 1.75), mirar: new THREE.Vector3(-2.55, 0, 2.05) },
    { p: new THREE.Vector3(0.15, 0, 1.3), mirar: ARBOL },
    { p: new THREE.Vector3(2.6, 0, 1.6), mirar: new THREE.Vector3(3.0, 0, 1.95), quien: "chanchito" },
    { p: new THREE.Vector3(1.5, 0, -0.75), mirar: new THREE.Vector3(1.95, 0, -1.05), quien: "pajaros" },
  ]
  /* camino: sale al anillo de afuera de la cerca, lo recorre por el lado corto y entra al destino */
  function planear(desde: V3, hasta: V3): V3[] {
    if (Math.hypot(desde.x - hasta.x, desde.z - hasta.z) < 1.3) return [hasta.clone()]
    const a0 = Math.atan2(desde.z, desde.x), a1 = Math.atan2(hasta.z, hasta.x)
    let da = a1 - a0; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2
    const pts: V3[] = [], n = Math.max(1, Math.ceil(Math.abs(da) / 0.3))
    for (let i = 0; i <= n; i++) { const a = a0 + da * i / n; pts.push(new THREE.Vector3(Math.cos(a) * RADIO_CAMINO, 0, Math.sin(a) * RADIO_CAMINO)) }
    pts.push(hasta.clone()); return pts
  }

  /* hojas secas que barre al pagar una obligación y gotas de su regadera */
  const hojaSeca = [M(0xe0892f, { side: THREE.DoubleSide }), M(0xf2b33d, { side: THREE.DoubleSide }), M(0xc8662a, { side: THREE.DoubleSide })]
  const hojas = Array.from({ length: 8 }, (_, i) => {
    const m = malla(esfera(0.085, 8, 6), hojaSeca[i % 3]); m.scale.set(1, 0.14, 0.6); m.visible = false; cx.world.add(m)
    return { m, x: 0, z: 0, y: 0, dir: new THREE.Vector3(), rot: 0, cae: 0 }
  })
  let hojasVivas = false
  const gotaM = new THREE.MeshStandardMaterial({ color: 0x8fd4ff, emissive: 0x2a7fc0, emissiveIntensity: 0.5, roughness: 0.1, transparent: true, opacity: 0.92 })
  const gotas = Array.from({ length: 34 }, () => { const m = new THREE.Mesh(esfera(0.042, 8, 6), gotaM); m.visible = false; cx.world.add(m); return { m, v: new THREE.Vector3(), viva: false } })
  let gotaT = 0, sonoAgua = false
  /* monedas que lanza el Banquero */
  const platas = Array.from({ length: 12 }, () => { const m = malla(monedaMano.geometry, monedaMano.material as THREE.Material); m.visible = false; cx.world.add(m); return { m, v: new THREE.Vector3(), viva: false } })
  function lanzarMonedas() {
    for (const p of platas) {
      const a = Math.random() * Math.PI * 2, f = 0.35 + Math.random() * 0.5
      p.m.position.set(pos.x, Hgt(pos.x, pos.z) + 0.55, pos.z); p.v.set(Math.cos(a) * f, 2.3 + Math.random() * 1.1, Math.sin(a) * f); p.viva = p.m.visible = true
    }
  }

  /* ---------- estado ---------- */
  const pos = CASA.clone(); let yaw = haciaCamara(pos.x, pos.z)
  let modo: "quieto" | "camino" | "hacer" = "quieto"
  const cola: TareaGnomo[] = []
  let tarea: TareaGnomo | null = null, tT = 0, ruta: V3[] = []
  let destino = CASA, mirar: V3 | null = null, paseo = PASEOS[0]
  let wSent = 0, wAcost = 0, dormir = false, tipoCama: "hamaca" | "manta" = "manta"
  let saludo = 0, paseoEn = 10 + Math.random() * 10, rachaAntes = -1, parpadeo = 2.5, abierto = 0, quiereParaguas = false
  let monedaEntregada = false
  const volarDesde = new THREE.Vector3(), cabezaW = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3()
  let ultimo: EstadoVivo | null = null

  const volando = () => tarea === "volar" && modo === "hacer" ? smooth(Math.min(1, tT / 0.6)) * smooth(Math.min(1, (DURACION.volar - tT) / 0.6)) : 0
  const api: ApiGnomo = {
    volando,
    agarre(lado, out) { (lado < 0 ? brazoI : brazoD).mano.getWorldPosition(out); cx.world.worldToLocal(out); out.y += 0.08; return out },
    sombrero(out) {
      if (wAcost > 0.2 || volando() > 0) return null
      pompon.getWorldPosition(out); cx.world.worldToLocal(out); out.y += 0.03; return out
    },
  }

  function encolar(t: TareaGnomo, primero = false) {
    if (cola.length >= 4 || (t === "celebrar" && (cola.includes("celebrar") || tarea === "celebrar"))) return
    if (primero) cola.unshift(t); else cola.push(t)
  }
  function empezar(t: TareaGnomo) {
    tarea = t; tT = 0; monedaEntregada = false; mirar = null
    if (t === "celebrar" || t === "volar") { modo = "hacer"; volarDesde.copy(pos); if (aspecto === "banquero") lanzarMonedas(); return }
    if (t === "moneda") {
      const ch = cx.reg.chanchito()
      if (!ch) { tarea = null; encolar("celebrar", true); return }
      ch.ranura(tmp).setY(0); mirar = tmp.clone()
      destino = tmp.clone().add(tmp2.copy(tmp).multiplyScalar(-1).setY(0).normalize().multiplyScalar(0.42))
    } else if (t === "regar") { destino = REGAR; mirar = RIEGA_A; sonoAgua = false }
    else if (t === "alto") { destino = PASEOS[1].p; mirar = PASEOS[1].mirar }
    else if (t === "barrer") {
      destino = BARRER; mirar = MONTON
      /* caen unas hojas secas del árbol y quedan en un montón */
      hojasVivas = true
      hojas.forEach((h, i) => {
        const a = i / hojas.length * Math.PI * 2 + Math.random() * 0.5, r = 0.08 + Math.random() * 0.2
        h.x = MONTON.x + Math.cos(a) * r; h.z = MONTON.z + Math.sin(a) * r; h.y = Hgt(h.x, h.z) + 0.015
        h.dir.set(Math.cos(a), 0, Math.sin(a)); h.rot = Math.random() * 6; h.cae = 1.1 + Math.random() * 0.9 + i * 0.12
        h.m.visible = true; h.m.scale.set(1, 0.14, 0.6)
      })
    } else if (t === "pasear") { destino = paseo.p; mirar = paseo.mirar }
    ruta = planear(pos, destino); modo = "camino"
  }

  return {
    g, hit: [cabeza, gorro, tabla, sombreroH, ...barba],
    extra: [gn, hamaca, poste, ...hojas.map(h => h.m), ...gotas.map(d => d.m), ...platas.map(p => p.m)],
    gnomo: api,
    vestir(clave) { aspecto = clave; ponerRopa(clave) },
    retrato: () => ({ centro: gn.position.clone().setY(gn.position.y + 0.34 * ESC), tam: 0.36 * ESC, ocultar: [g] }),
    tocar() { saludo = 2 },
    evento(e) {
      if (e === "ahorro") encolar(cx.reg.chanchito() ? "moneda" : "celebrar")
      else if (e === "riegoAmigo") encolar("regar")
      else if (e === "pago") encolar("barrer")
      else if (e === "celebrar") encolar("celebrar")
      /* el Policía sale a detener a la hormiga */
      else if (e === "hormiga" && aspecto === "policia") encolar("alto", true)
    },
    activo: () => modo !== "quieto" || cola.length > 0 || saludo > 0 || (wSent > 0.01 && wSent < 0.99) || (wAcost > 0.01 && wAcost < 0.99),
    tick(dt, t, s) {
      const racha = Math.max(0, Math.round(s.fin.racha))
      if (racha !== rachaPintada) pintar(racha)
      if (rachaAntes >= 0 && racha > rachaAntes) encolar("celebrar")
      rachaAntes = racha
      /* ingreso: con pájaros en la isla se lo llevan a dar una vuelta; solo, celebra */
      if (s.ingreso && !ultimo?.ingreso) encolar(cx.reg.pajaros() ? "volar" : "celebrar", true)
      ultimo = s

      /* ---- dónde descansa según la hora, el árbol y la racha ---- */
      if (s.noche > 0.6) dormir = true; else if (s.noche < 0.4) dormir = false
      const hamacaVisible = dormir && s.nivel >= 4
      hamaca.visible = hamacaVisible; poste.visible = hamacaVisible
      if (hamacaVisible && (anclaEn -= dt) <= 0) { anclaEn = 1.5; armarHamaca() }
      const descanso: "pie" | "hongo" | "hamaca" | "manta" = dormir ? (s.nivel >= 4 ? "hamaca" : "manta") : racha === 0 ? "hongo" : "pie"
      if (descanso === "hamaca" || descanso === "manta") tipoCama = descanso
      const lugar = descanso === "hamaca" ? camaHamaca : descanso === "manta" ? CAMA : descanso === "hongo" ? SILLA : CASA
      const parado = wSent < 0.06 && wAcost < 0.06

      /* ---- qué está haciendo ---- */
      if (modo === "quieto") {
        if (cola.length) { if (parado) empezar(cola.shift()!) }
        else if (Math.hypot(pos.x - lugar.x, pos.z - lugar.z) > 0.06) { if (parado) { tarea = null; ruta = planear(pos, lugar); modo = "camino" } }
        else if (descanso === "pie" && s.lluvia < 0.3 && (paseoEn -= dt) <= 0) {
          paseoEn = 14 + Math.random() * 16
          const opciones = PASEOS.filter(p => !p.quien || (p.quien === "chanchito" ? !!cx.reg.chanchito() : cx.reg.pajaros()))
          paseo = opciones[Math.floor(Math.random() * opciones.length)]; encolar("pasear")
        }
      }
      let yawObj = yaw
      if (modo === "camino") {
        const obj = ruta[0], dx = obj.x - pos.x, dz = obj.z - pos.z, d = Math.hypot(dx, dz), paso = VEL * dt
        if (d <= paso) {
          pos.x = obj.x; pos.z = obj.z; ruta.shift()
          if (!ruta.length) { if (tarea) { modo = "hacer"; tT = 0; if (tarea === "moneda" && aspecto === "banquero") lanzarMonedas() } else modo = "quieto" }
        } else { pos.x += dx / d * paso; pos.z += dz / d * paso; yawObj = Math.atan2(dx, dz) }
      }
      if (modo === "hacer" && tarea) {
        tT += dt
        if (tT >= DURACION[tarea]) {
          if (tarea === "celebrar" || tarea === "barrer") cx.chispas(pos.x, Hgt(pos.x, pos.z) + 0.9, pos.z, 14)
          if (tarea === "volar") pos.copy(volarDesde)
          tarea = null; modo = "quieto"; mirar = null
        }
      }
      if (modo === "hacer" && mirar) yawObj = Math.atan2(mirar.x - pos.x, mirar.z - pos.z)
      else if (modo === "quieto" && !cola.length) yawObj = descanso === "hamaca" ? yawHamaca : descanso === "manta" ? haciaCamara(pos.x, pos.z) + Math.PI / 2 : haciaCamara(pos.x, pos.z)
      yaw = girar(yaw, yawObj, 1 - Math.exp(-dt * 7))

      /* ---- pose: de pie, sentado en el hongo o acostado ---- */
      const enLugar = modo === "quieto" && !cola.length && Math.hypot(pos.x - lugar.x, pos.z - lugar.z) <= 0.06
      wSent = acercar(wSent, enLugar && descanso === "hongo" ? 1 : 0, dt * 2.2)
      wAcost = acercar(wAcost, enLugar && (descanso === "hamaca" || descanso === "manta") ? 1 : 0, dt * 1.6)
      const ws = smooth(wSent), wa = smooth(wAcost), caminando = modo === "camino"
      const fase = t * 10
      let x = pos.x, z = pos.z, y = Hgt(x, z)
      /* salta la cerca del fondo de emergencia cuando la cruza */
      const r = Math.hypot(x, z); if (caminando) y += 0.16 * smooth(1 - Math.abs(r - RADIO_CERCA) / 0.2)
      if (tipoCama === "hamaca") y = lerp(y, hamacaY, wa)
      cuerpo.position.set(0, (caminando ? Math.abs(Math.sin(fase)) * 0.03 : Math.abs(Math.sin(t * 2)) * 0.008 * (1 - ws - wa)) + 0.205 * ws + 0.15 * wa, 0.24 * wa)
      cuerpo.rotation.set(-Math.PI / 2 * wa, 0, caminando ? Math.sin(fase) * 0.05 : 0)
      botas.forEach((b, i) => {
        const sgn = i ? 1 : -1, pasoB = caminando ? Math.sin(fase + (i ? Math.PI : 0)) * 0.045 : 0
        b.position.set(sgn * 0.065, lerp(0.028, -0.04, ws), lerp(0.045 + pasoB, 0.15, ws))
      })
      brazoI.b.rotation.set(caminando ? Math.sin(fase) * 0.5 : 0, 0, 0)
      brazoD.b.rotation.set(caminando ? -Math.sin(fase) * 0.5 : 0, 0, 0)
      cabezaG.rotation.set(0.3 * ws, 0, Math.sin(t * 1.1) * 0.05 * (1 - wa))
      monedaMano.visible = tarea === "moneda" && !monedaEntregada
      regadera.visible = tarea === "regar"; escoba.visible = tarea === "barrer"
      regadera.rotation.x = 0; escoba.rotation.set(0, 0, 0)

      /* ---- animación de cada tarea ---- */
      if (modo === "hacer" && tarea) {
        const k = tT / DURACION[tarea]
        if (tarea === "moneda") {
          const sube = Math.sin(Math.min(1, k * 1.6) * Math.PI)
          brazoD.b.rotation.x = -1.5 * sube
          if (!monedaEntregada && k > 0.45) { monedaEntregada = true; cx.reg.chanchito()?.recibirMoneda() }
        } else if (tarea === "regar") {
          /* levanta la regadera y la inclina: sale un chorro continuo hacia la raíz */
          const vierte = smooth(clamp(tT / 0.5)) * smooth(clamp((DURACION.regar - tT) / 0.5))
          brazoI.b.rotation.x = -2 * vierte; brazoI.b.rotation.z = -0.3 * vierte
          regadera.rotation.x = 2.4 * vierte + Math.sin(t * 3) * 0.08
          if (vierte > 0.9 && !sonoAgua) { sonoAgua = true; cx.alRegar() }
          for (gotaT -= dt; vierte > 0.9 && gotaT <= 0; gotaT += 0.022) {
            const gt = gotas.find(d => !d.viva)
            if (gt) {
              puntaPico.getWorldPosition(gt.m.position); cx.world.worldToLocal(gt.m.position)
              gt.v.set(RIEGA_A.x - gt.m.position.x, 0, RIEGA_A.z - gt.m.position.z).normalize().multiplyScalar(0.55 + Math.random() * 0.45); gt.v.x += (Math.random() - 0.5) * 0.12; gt.v.z += (Math.random() - 0.5) * 0.12; gt.v.y = 0.25
              gt.viva = true; gt.m.visible = true
            }
          }
        } else if (tarea === "barrer") {
          brazoD.b.rotation.x = -0.75; brazoI.b.rotation.x = -0.75; brazoI.b.rotation.z = -0.35
          escoba.rotation.set(-0.9, 0, Math.sin(tT * 8) * 0.5)
        } else if (tarea === "alto") {
          brazoD.b.rotation.x = -1.75 + Math.sin(tT * 9) * 0.06; cabezaG.rotation.x = 0.12
        } else if (tarea === "pasear") {
          cabezaG.rotation.y = Math.sin(tT * 2.2) * 0.45
          if (paseo.quien === "chanchito") { brazoD.b.rotation.x = tT < 1.3 ? -1.1 + Math.sin(tT * 12) * 0.18 : 0; if (tT - dt < 0.4 && tT >= 0.4) cx.reg.chanchito()?.saltar() }
          if (paseo.quien === "pajaros") cabezaG.rotation.x = -0.35
        } else if (tarea === "celebrar") {
          cuerpo.position.y += Math.abs(Math.sin(k * Math.PI * 3)) * 0.13; cuerpo.rotation.y = smooth(k) * Math.PI * 2
          brazoD.b.rotation.z = 2.5; brazoI.b.rotation.z = -2.5
        } else if (tarea === "volar") {
          /* los pájaros lo levantan, le dan la vuelta al árbol y lo bajan donde estaba */
          /* por fuera de la copa para que se vea */
          const alto = Math.max(1.3, cx.alturaArbol() * 0.55), a = t * 0.9 + Math.PI / 2, R = 2.5
          tmp.set(Math.cos(a) * R, alto, Math.sin(a) * R)
          const D = DURACION.volar, sube = smooth(Math.min(1, tT / 1.4)), baja = smooth(Math.min(1, (D - tT) / 1.4))
          tmp2.set(volarDesde.x, Hgt(volarDesde.x, volarDesde.z), volarDesde.z)
          const w = Math.min(sube, baja)
          x = lerp(tmp2.x, tmp.x, w); z = lerp(tmp2.z, tmp.z, w); y = lerp(tmp2.y, tmp.y, w) + Math.sin(w * Math.PI) * 0.3
          pos.x = x; pos.z = z
          yaw = girar(yaw, a + Math.PI, w)
          brazoD.b.rotation.z = 2.7; brazoI.b.rotation.z = -2.7
          botas.forEach((b, i) => { b.position.y = 0.028 - 0.03 * w; b.position.z = 0.045 + Math.sin(t * 6 + i * 2) * 0.05 * w })
        }
      }
      /* gotas de la regadera */
      for (const d of gotas) {
        if (!d.viva) { d.m.visible = false; continue }
        d.v.y -= 5 * dt; d.m.position.addScaledVector(d.v, dt)
        if (d.m.position.y < Hgt(d.m.position.x, d.m.position.z)) { d.viva = false; d.m.visible = false }
      }
      for (const p of platas) {
        if (!p.viva) { p.m.visible = false; continue }
        p.v.y -= 5.5 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 9; p.m.rotation.z += dt * 6
        if (p.v.y < 0 && p.m.position.y < Hgt(p.m.position.x, p.m.position.z)) { p.viva = false; p.m.visible = false }
      }
      /* hojas secas: caen, esperan en el montón y la escoba las saca (desaparecen) */
      if (!hojasVivas) for (const h of hojas) h.m.visible = false
      else {
        const k = tarea === "barrer" && modo === "hacer" ? tT / DURACION.barrer : 0
        let quedan = false
        for (const h of hojas) {
          if (!h.m.visible) continue
          h.cae = Math.max(0, h.cae - dt)
          const barrida = smooth(clamp(k * 1.3 - 0.15))
          h.m.position.set(h.x + h.dir.x * barrida * 0.7, h.y + h.cae * 0.9 + Math.sin(barrida * Math.PI) * 0.08, h.z + h.dir.z * barrida * 0.7)
          h.m.rotation.set(Math.sin(t * 3 + h.rot) * 0.4 * Math.min(1, h.cae), h.rot + barrida * 3, 0)
          const sc = 1 - barrida; h.m.scale.set(Math.max(0.001, sc), 0.14 * Math.max(0.001, sc), 0.6 * Math.max(0.001, sc))
          if (barrida >= 0.999) h.m.visible = false; else quedan = true
        }
        hojasVivas = quedan
      }

      /* ---- saludo: levanta la mano con un globito (si duerme, abre los ojos) ---- */
      if (saludo > 0) {
        saludo = Math.max(0, saludo - dt)
        if (wa < 0.5) brazoD.b.rotation.z = 2.3 + Math.sin(t * 14) * 0.35
        else cabezaG.rotation.x = -0.25
        cabezaG.getWorldPosition(cabezaW); gn.worldToLocal(cabezaW)
        hola.visible = true; hola.position.set(cabezaW.x + 0.12, cabezaW.y + 0.3, cabezaW.z + 0.05)
        const pop = smooth(Math.min(1, (2 - saludo) / 0.2)) * smooth(Math.min(1, saludo / 0.25)); hola.scale.set(0.36 * pop + 0.001, 0.18 * pop + 0.001, 1)
      } else hola.visible = false
      alto.visible = tarea === "alto" && modo === "hacer"
      if (alto.visible) {
        cabezaG.getWorldPosition(cabezaW); gn.worldToLocal(cabezaW); alto.position.set(cabezaW.x, cabezaW.y + 0.34, cabezaW.z + 0.05)
        const pop = smooth(Math.min(1, tT / 0.2)) * smooth(Math.min(1, (DURACION.alto - tT) / 0.25)); alto.scale.set(0.42 * pop + 0.001, 0.21 * pop + 0.001, 1)
      }

      /* ---- ojos: parpadea; triste en el hongo; dormido cerrados ---- */
      parpadeo -= dt; if (parpadeo < 0) parpadeo = 2.5 + Math.random() * 3
      const dormido = wa > 0.5 && saludo <= 0
      const ojoAbierto = dormido ? 0.08 : (parpadeo < 0.12 ? 0.12 : 1) * (1 - 0.45 * ws)
      for (const o of ojos) o.scale.y = Math.max(0.08, ojoAbierto)
      zetas.forEach((zz, i) => {
        zz.visible = dormido && wa > 0.8
        if (!zz.visible) return
        cabezaG.getWorldPosition(cabezaW); gn.worldToLocal(cabezaW)
        const k = ((t * 0.45 + i / 3) % 1)
        zz.position.set(cabezaW.x + 0.02 + k * 0.22, cabezaW.y + 0.12 + k * 0.4, cabezaW.z + 0.1); zz.material.opacity = Math.sin(k * Math.PI)
      })
      manta.visible = tipoCama === "manta" && wa > 0.02
      if (manta.visible) { manta.position.set(0, 0.255, 0.07); manta.scale.set(wa, 1, wa); manta.rotation.x = Math.sin(t * 1.3) * 0.02 }

      /* ---- paraguas: se abre al empezar a llover y se guarda cuando escampa ---- */
      if (s.lluvia > 0.3) quiereParaguas = true; else if (s.lluvia < 0.12) quiereParaguas = false
      const puedeParaguas = wa < 0.3 && tarea !== "volar" && tarea !== "regar" && tarea !== "barrer" && tarea !== "celebrar"
      abierto = clamp(abierto + (quiereParaguas && puedeParaguas ? dt : -dt) / 0.9)
      paraguas.visible = abierto > 0.01
      if (paraguas.visible) {
        const sale = smooth(clamp(abierto / 0.35)), abre = smooth(clamp((abierto - 0.3) / 0.7))
        paraguas.scale.setScalar(Math.max(0.001, sale))
        tela.scale.set(lerp(0.16, 1, abre), lerp(1.45, 1, abre), lerp(0.16, 1, abre)); tela.position.y = lerp(0.62, 0.8, abre)
        paraguas.rotation.set(0, 0, -0.2 + Math.sin(t * 1.4) * 0.025)
      }

      /* ---- farol: prendido con racha, apagado con la racha en cero ---- */
      const prendido = racha > 0
      vidrio.color.set(prendido ? 0xffe6a0 : 0x555555); vidrio.emissive.set(prendido ? 0xffb733 : 0x000000)
      vidrio.emissiveIntensity = prendido ? 0.9 + 0.6 * s.noche + Math.sin(t * 7) * 0.08 : 0
      brilloFarol.visible = prendido; brilloFarol.material.opacity = 0.35 + 0.55 * s.noche
      cartel.rotation.z = Math.sin(t * 1.3) * 0.04

      gn.position.set(x, y, z); gn.rotation.y = yaw
    },
  }
}


/* =================================================================== */
/* Casita de pájaros: cantan alrededor del árbol cuando entra un ingreso */
/* =================================================================== */
function pajaros(cx: Contexto): Habitante {
  const g = new THREE.Group(); ubicar(g, 1.95, -1.05, CAM[0], CAM[1])
  const madera = M(0xd9a86c), techoM = M(0xc8513e), oscuro = M(0x2a1c12)
  malla(new THREE.CylinderGeometry(0.022, 0.03, 0.9, 8), M(0x7a5532), 0, 0.45, 0, g)
  const casa = malla(new THREE.BoxGeometry(0.24, 0.22, 0.22), madera, 0, 1.0, 0, g)
  const tejas = [-1, 1].map(s => { const r = malla(new THREE.BoxGeometry(0.18, 0.022, 0.28), techoM, s * 0.075, 1.15, 0, g); r.rotation.z = -s * 0.62; return r })
  const hueco = new THREE.Mesh(new THREE.CircleGeometry(0.045, 18), oscuro); hueco.position.set(0, 1.02, 0.111); g.add(hueco)
  const percha = malla(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 6), M(0xd9a86c), 0, 0.95, 0.14, g); percha.rotation.x = Math.PI / 2
  const parada = { x: 0.06, y: 1.2, z: 0.02 }
  const vestir = crearCasitas({ g, clasica: [casa, ...tejas], pared: madera, techo: techoM, hueco }, parada)
  /* dos pajaritos que viven en el techo y salen a volar */
  const colores: [number, number][] = [[0x4da3e0, 0xdcefff], [0xf5c542, 0xfff4cf]]
  const aves = colores.map(([c1, c2], i) => {
    const a = new THREE.Group(); cx.world.add(a)
    const cuerpoAve = malla(esfera(0.055, 12, 10), M(c1), 0, 0, 0, a); cuerpoAve.scale.set(1, 0.9, 1.3)
    malla(esfera(0.04, 10, 8), M(c2), 0, -0.01, 0.03, a).scale.set(0.9, 0.8, 0.9)
    malla(esfera(0.04, 12, 10), M(c1), 0, 0.05, 0.05, a)
    const pico = malla(new THREE.ConeGeometry(0.012, 0.035, 6), M(0xf08a24), 0, 0.045, 0.1, a); pico.rotation.x = Math.PI / 2
    for (const s of [-1, 1]) malla(esfera(0.008, 6, 4), M(0x111111), s * 0.022, 0.065, 0.08, a)
    const alas = [-1, 1].map(s => { const w = malla(esfera(0.04, 8, 6), M(c1), s * 0.05, 0.01, -0.005, a); w.scale.set(0.35, 0.18, 0.9); return w })
    malla(new THREE.BoxGeometry(0.04, 0.008, 0.06), M(c1), 0, 0.01, -0.08, a)
    return { a, alas, lado: i === 0 ? -1 : 1, fase: i * Math.PI, ph: Math.random() * 10 }
  })
  const notas = Array.from({ length: 6 }, (_, i) => { const n = spriteTexto(i % 2 ? "♪" : "♫", i % 2 ? "#3a7bd5" : "#e08a00", cx.fuente, 0.24); n.visible = false; cx.world.add(n); return { n, t: 9 } })
  const percheP = new THREE.Vector3(), tmp = new THREE.Vector3(), agarre = new THREE.Vector3(), huecoP = new THREE.Vector3(), meta = new THREE.Vector3()
  /* de día, de vez en cuando un pájaro visita la copa, el gorro del gnomo, el chanchito o el estanque */
  type Visita = { ave: number; t: number; destino: (out: V3) => V3 | null }
  let vuelo = 0, ingresoAntes = false, notaT = 0, dentro = 0, visita: Visita | null = null, proxVisita = 8 + Math.random() * 8
  const ultimoDestino = new THREE.Vector3()
  function elegirVisita(): Visita {
    const opciones: ((out: V3) => V3 | null)[] = [
      out => out.set(0.25, cx.alturaArbol() + 0.08, 0.3),
      out => out.set(0.95, Hgt(0.95, 1.7) + 0.06, 1.7),
    ]
    const gnomo = cx.reg.gnomo(), ch = cx.reg.chanchito()
    if (gnomo) opciones.push(out => gnomo.sombrero(out), out => gnomo.sombrero(out))
    if (ch) opciones.push(out => ch.lomo(out).setY(out.y + 0.04))
    return { ave: Math.floor(Math.random() * aves.length), t: 0, destino: opciones[Math.floor(Math.random() * opciones.length)] }
  }
  return {
    g, hit: [casa, hueco], extra: [...aves.map(v => v.a), ...notas.map(n => n.n)], vestir,
    retrato: () => ({ centro: g.position.clone().setY(g.position.y + 1.06), tam: 0.29, ocultar: [] }),
    tocar() { vuelo = Math.max(vuelo, 3.5) },
    evento(e) { if (e === "celebrar") vuelo = Math.max(vuelo, 3.5) },
    activo: () => vuelo > 0 || visita !== null,
    tick(dt, t, s) {
      if (s.ingreso && !ingresoAntes) vuelo = 9
      ingresoAntes = s.ingreso
      vuelo = Math.max(0, vuelo - dt)
      const gnomo = cx.reg.gnomo(), wv = gnomo ? gnomo.volando() : 0
      /* de noche o con lluvia se quedan en su casita */
      const guardados = (s.noche > 0.55 || s.lluvia > 0.3) && vuelo <= 0 && wv <= 0
      dentro = acercar(dentro, guardados ? 1 : 0, dt * 1.5)
      if (!visita && dentro < 0.05 && vuelo <= 0 && wv <= 0 && (proxVisita -= dt) <= 0) { proxVisita = 12 + Math.random() * 14; visita = elegirVisita() }
      if (visita && (vuelo > 0 || wv > 0 || guardados)) visita = null
      const alto = Math.max(1.6, cx.alturaArbol() * 0.75 + 0.4)
      g.localToWorld(huecoP.set(0, 1.02, 0.08)); cx.world.worldToLocal(huecoP)
      aves.forEach((v, i) => {
        g.localToWorld(percheP.set(v.lado * parada.x, parada.y, parada.z)); cx.world.worldToLocal(percheP)
        let aleteo = 0
        if (vuelo > 0 || wv > 0) {
          const a = t * 1.25 + v.fase, R = 1.45 + 0.25 * Math.sin(t * 0.7 + v.fase)
          tmp.set(Math.cos(a) * R, alto + Math.sin(t * 2 + v.fase) * 0.25, Math.sin(a) * R)
          /* entra y sale del círculo suavemente */
          const k = vuelo > 0 ? smooth(Math.min(1, (9 - vuelo) / 0.8)) * smooth(Math.min(1, vuelo / 0.9)) : 0
          v.a.position.lerpVectors(percheP, tmp, k)
          /* con Don Gnomo, lo llevan de las manos */
          if (wv > 0 && gnomo) v.a.position.lerp(gnomo.agarre(v.lado, agarre), wv)
          v.a.rotation.set(0, a + Math.PI, 0.25)
          aleteo = 1
        } else if (visita && visita.ave === i) {
          visita.t += dt
          const D = 7.5, ida = smooth(Math.min(1, visita.t / 1.3)), vuelta = smooth(Math.min(1, (D - visita.t) / 1.3))
          const dst = visita.destino(meta)
          if (dst) ultimoDestino.copy(dst)
          else if (visita.t < D - 1.3) visita.t = D - 1.3
          const w = Math.min(ida, vuelta)
          v.a.position.lerpVectors(percheP, ultimoDestino, w); v.a.position.y += Math.sin(w * Math.PI) * 0.5
          const enDestino = ida >= 1 && vuelta >= 1
          v.a.rotation.set(0, enDestino ? Math.sin(t * 0.9 + v.ph) * 0.8 + 0.4 : Math.atan2(ultimoDestino.x - percheP.x, ultimoDestino.z - percheP.z) + (visita.t > D / 2 ? Math.PI : 0), 0)
          if (enDestino) v.a.position.y += Math.max(0, Math.sin(t * 2.6 + v.ph)) ** 8 * 0.04
          aleteo = enDestino ? 0 : 1
          if (visita.t >= D) visita = null
        } else {
          const salto = Math.max(0, Math.sin(t * 2.6 + v.ph)) ** 8 * 0.05
          v.a.position.set(percheP.x, percheP.y + salto, percheP.z).lerp(huecoP, smooth(dentro))
          v.a.rotation.set(0, g.rotation.y + Math.sin(t * 0.9 + v.ph) * 0.8 * (1 - dentro), 0)
        }
        v.a.scale.setScalar(Math.max(0.001, 1 - smooth(dentro) * 0.999))
        v.a.visible = dentro < 0.99
        for (const w of v.alas) w.rotation.z = aleteo ? Math.sin(t * 34 + v.ph) * 0.9 * (w.position.x > 0 ? 1 : -1) : 0
      })
      /* notas musicales mientras vuelan */
      notaT -= dt
      if ((vuelo > 0.8 || wv > 0.5) && notaT <= 0) {
        notaT = 0.45; const libre = notas.find(n => n.t >= 1.6)
        if (libre) { const v = aves[Math.floor(Math.random() * aves.length)]; libre.t = 0; libre.n.position.copy(v.a.position); libre.n.visible = true }
      }
      for (const n of notas) {
        if (n.t >= 1.6) { n.n.visible = false; continue }
        n.t += dt; n.n.position.y += dt * 0.35; n.n.material.opacity = Math.sin(Math.min(1, n.t / 1.6) * Math.PI)
      }
    },
  }
}

const FABRICAS: Record<ClaveHabitante, (cx: Contexto) => Habitante> = { chanchito, gnomo, pajaros }

/** Crea los habitantes bajo demanda (solo los que el usuario tiene en su isla). */
export function crearHabitantes(base: ContextoBase) {
  const vivos = new Map<ClaveHabitante, Habitante>()
  let visibles = new Set<ClaveHabitante>()
  const hit: THREE.Object3D[] = [], dueno = new Map<THREE.Object3D, ClaveHabitante>()
  const activo = (k: ClaveHabitante) => visibles.has(k) ? vivos.get(k) ?? null : null
  /* cada personaje puede ver a los otros para interactuar (moneda al chanchito, pájaros que cargan al gnomo…) */
  const reg: Registro = {
    chanchito: () => activo("chanchito")?.chanchito ?? null,
    gnomo: () => activo("gnomo")?.gnomo ?? null,
    pajaros: () => !!activo("pajaros"),
  }
  const cx: Contexto = { ...base, reg }
  const aspectos: Partial<Record<ClaveHabitante, string>> = {}
  /* los extras (pájaros, notas, zetas, hamaca) los vuelve a esconder su propio tick si no tocan */
  function mostrar(h: Habitante, v: boolean) { h.g.visible = v; for (const e of h.extra ?? []) e.visible = v }
  return {
    poner(lista: string[]) {
      visibles = new Set(lista.filter((k): k is ClaveHabitante => k in FABRICAS))
      for (const k of visibles) {
        if (vivos.has(k)) continue
        const h = FABRICAS[k](cx)
        if (!h.g.parent) cx.world.add(h.g)
        vivos.set(k, h)
        if (aspectos[k]) h.vestir(aspectos[k])
        for (const o of h.hit) { hit.push(o); dueno.set(o, k) }
      }
      for (const [k, h] of vivos) mostrar(h, visibles.has(k))
    },
    /** Aspecto de la tienda; si el habitante aún no está en la isla, se lo pone al llegar */
    vestir(k: ClaveHabitante, aspecto: string) { if (aspectos[k] === aspecto) return; aspectos[k] = aspecto; vivos.get(k)?.vestir(aspecto) },
    /** Clave del habitante tocado (o null). */
    tocar(ray: THREE.Raycaster): ClaveHabitante | null {
      const golpes = ray.intersectObjects(hit.filter(o => visibles.has(dueno.get(o)!)), false)
      if (!golpes.length) return null
      const k = dueno.get(golpes[0].object)!
      vivos.get(k)?.tocar()
      return k
    },
    /** Algo pasó en la app (ahorro, pago, riego de un amigo…): cada habitante reacciona a su manera */
    evento(e: EventoIsla) { for (const [k, h] of vivos) if (visibles.has(k)) h.evento?.(e) },
    activo(): boolean { for (const [k, h] of vivos) if (visibles.has(k) && h.activo?.()) return true; return false },
    tick(dt: number, t: number, s: EstadoVivo) {
      for (const [k, h] of vivos) if (visibles.has(k)) h.tick(dt, t, s)
    },
  }
}

/** Un habitante solo, vestido y quieto, para la foto de la tienda (vistaPrevia.ts). */
export function retratoHabitante(clave: ClaveHabitante, aspecto: string) {
  const world = new THREE.Group(), nadie: Registro = { chanchito: () => null, gnomo: () => null, pajaros: () => false }
  const h = FABRICAS[clave]({
    world, reg: nadie, chispas: () => {}, alturaArbol: () => 3, troncoEn: (_a, y, out) => out.set(0, y, 0),
    fuente: "sans-serif", textoHola: "", textoAlto: "", alRegar: () => {},
  })
  if (!h.g.parent) world.add(h.g)
  h.vestir(aspecto)
  h.tick(0.016, 1, { fin: { ahorroPct: 0.6, racha: 1 }, ingreso: false, regando: false, lluvia: 0, noche: 0, nivel: 3 })
  const r = h.retrato(); r.ocultar.forEach(o => { o.visible = false })
  return { world, centro: r.centro, tam: r.tam, frente: new THREE.Vector3(CAM[0] - r.centro.x, 0, CAM[1] - r.centro.z).normalize() }
}
