import * as THREE from "three"
import type { Arbol } from "./arbol"
import { fabricaMariposas, type Mariposa } from "./fauna"
import { clamp, smooth } from "./matematica"
import { Hgt } from "./terreno"

/**
 * Capullos de la racha: cuelgan de un hilo en las ramas principales del árbol,
 * uno por cada capullo que le queda al usuario (máx. 4 a la vista). En semilla
 * y brote todavía no hay ramas: descansan en el piso, junto a la planta, del
 * lado contrario al hormiguero. Si un día
 * no entra, un capullo se abre y sale una mariposa: su racha sigue. Este
 * módulo solo anima; cuántos hay lo decide el servidor (lib/capullos.ts).
 */
const MAX_VISIBLES = 4
const AMARILLOS = ["#ffd36b", "#f08a24", "#fff3d0"] as const
/** Desde qué crecimiento cuelgan de las ramas (antes, en el piso) */
const G_RAMAS = 1.9
/** En el piso: ángulo (desde +x hacia +z) y distancia al centro; fuera de la semilla abierta y del hormiguero */
const PISO: [number, number][] = [[1.3, 1.08], [0.95, 1.18], [0.6, 1.1], [0.28, 1.2], [0.8, 0.98]]

export function crearCapullos(scene: THREE.Scene, world: THREE.Group, arbol: Arbol, chispas: (x: number, y: number, z: number, n: number) => void) {
  /* capullo: huso de seda con anillos de hilo, colgado de un hilo fino */
  const perfil = Array.from({ length: 14 }, (_, i) => {
    const u = i / 13
    return new THREE.Vector2(Math.max(0.002, Math.sin(Math.PI * Math.pow(u, 0.85)) * 0.085 * (1 - 0.25 * u)), -u * 0.34)
  })
  const cuerpoGeo = new THREE.LatheGeometry(perfil, 18)
  const seda = new THREE.MeshStandardMaterial({ color: 0xf1e2bd, roughness: 0.7, emissive: 0x4a3a1c })
  const sedaBrillo = new THREE.MeshStandardMaterial({ color: 0xf7efdc, roughness: 0.5, emissive: 0x3a3018 })
  const anilloGeo = new THREE.TorusGeometry(1, 0.08, 5, 18)
  const hiloGeo = new THREE.CylinderGeometry(0.006, 0.006, 1, 4); hiloGeo.translate(0, -0.5, 0)
  const hiloMat = new THREE.MeshBasicMaterial({ color: 0xf5efe0, transparent: true, opacity: 0.85 })
  const hit: THREE.Mesh[] = []

  interface Capullo { g: THREE.Group; cuerpo: THREE.Group; hilo: THREE.Mesh; k: number; fase: number; rama: number; u: number; abriendo: number; suelo: boolean }
  const lista: Capullo[] = Array.from({ length: MAX_VISIBLES + 1 }, (_, i) => {
    const g = new THREE.Group(), cuerpo = new THREE.Group()
    const hilo = new THREE.Mesh(hiloGeo, hiloMat); g.add(hilo); g.add(cuerpo)
    const m = new THREE.Mesh(cuerpoGeo, seda); m.castShadow = true; cuerpo.add(m); hit.push(m)
    for (const [y, r] of [[-0.07, 0.066], [-0.14, 0.08], [-0.21, 0.072], [-0.27, 0.05]] as const) {
      const a = new THREE.Mesh(anilloGeo, sedaBrillo); a.rotation.x = Math.PI / 2 + (i % 2 ? 0.25 : -0.25); a.position.y = y; a.scale.setScalar(r); cuerpo.add(a)
    }
    g.visible = false; world.add(g)
    return { g, cuerpo, hilo, k: 0, fase: i * 1.7, rama: i, u: 0.5 + (i % 3) * 0.07, abriendo: -1, suelo: false }
  })

  let quiere = 0
  const P = new THREE.Vector3(), Q = new THREE.Vector3()

  /* la mariposa que sale del capullo */
  const nuevaMariposa = fabricaMariposas(scene)
  let mariposa: Mariposa | null = null
  let vuelo = -1
  const origen = new THREE.Vector3()

  /** Ramas donde cuelgan: las principales (y las siguientes si no alcanzan) */
  function ramas() {
    const r = arbol.branches.filter(b => b.depth === 1)
    return r.length >= MAX_VISIBLES ? r : [...r, ...arbol.branches.filter(b => b.depth === 2)]
  }

  return {
    hit,
    /** Cuántos capullos le quedan (los de la semana + los ganados) */
    poner(n: number) { quiere = Math.max(0, Math.min(MAX_VISIBLES, Math.floor(n))) },
    /** Un capullo salvó la racha: se sacude, se abre y sale una mariposa */
    abrir() {
      const c = lista[MAX_VISIBLES]
      c.abriendo = 0; c.k = 1
    },
    tocar(ray: THREE.Raycaster) { return ray.intersectObjects(hit, false).some(h => (h.object.parent?.parent as THREE.Object3D | undefined)?.visible) },
    tick(dt: number, t: number, G: number, viento: number) {
      const rs = ramas(), alto = arbol.treeTop(G)
      /* tamaño en la isla: crece un poco con el árbol */
      const tam = clamp(alto / 3.6, 1.1, 2)
      lista.forEach((c, i) => {
        const extra = i === MAX_VISIBLES
        const suelo = G < G_RAMAS
        const b = rs.length ? rs[(i * 2 + 1) % rs.length] : undefined
        const enRama = !!b && b.pivot.visible && b.vis > 0.6
        const on = (suelo || enRama) && (extra ? c.abriendo >= 0 : i < quiere)
        /* al pasar del piso a la rama (o al revés) se esconde y vuelve a salir en su sitio */
        if (c.suelo !== suelo) { if (c.k > 0.01) { c.k = clamp(c.k - dt * 3); c.g.scale.setScalar(Math.max(0.0001, c.g.scale.x * 0.8)); return } c.suelo = suelo }
        c.k = clamp(c.k + (on ? dt : -dt) * 1.5)
        c.g.visible = c.k > 0.01 && (suelo || !!b)
        if (!c.g.visible) return
        let s = backOutSuave(c.k)
        if (suelo) {
          /* acostado en el piso, se mece un poquito como si respirara */
          const [a, r] = PISO[i], x = Math.cos(a) * r, z = Math.sin(a) * r, tamPiso = 1.5
          c.g.position.set(x, Hgt(x, z) + 0.075 * tamPiso, z)
          c.hilo.scale.set(1, 0.0001, 1)
          c.cuerpo.position.y = 0.17
          c.g.rotation.set(0, -a + 0.5 + (i % 2) * 0.6, Math.PI / 2 + Math.sin(t * 1.3 + c.fase) * 0.05)
          s *= tamPiso
        } else {
          /* punto de la rama (mismo cálculo que la corteza en arbol.trunkPoint) */
          const u = extra ? 0.58 : c.u
          P.set(arbol.thick * b!.bend * u * u, u * b!.len, 0); b!.pivot.localToWorld(P); world.worldToLocal(P)
          c.g.position.copy(P)
          const largo = 0.2 + (i % 3) * 0.06
          c.hilo.scale.set(1, largo, 1)
          c.cuerpo.position.y = -largo
          /* cuelga derecho y se mece con el viento */
          c.g.rotation.set(Math.sin(t * 1.4 + c.fase) * 0.08 * (0.5 + viento), 0, Math.cos(t * 1.1 + c.fase) * 0.1 * (0.5 + viento))
          s *= tam
        }
        if (extra && c.abriendo >= 0) {
          c.abriendo += dt
          const a = c.abriendo
          /* tiembla 1,4 s, se abre y sale la mariposa */
          c.cuerpo.rotation.z = a < 1.4 ? Math.sin(a * 38) * 0.18 * smooth(a / 0.3) : 0
          if (a >= 1.4 && vuelo < 0) {
            c.cuerpo.getWorldPosition(origen); origen.y += c.suelo ? 0.15 : -0.12 * tam
            chispas(origen.x, origen.y, origen.z, 14)
            mariposa = mariposa ?? nuevaMariposa(...AMARILLOS)
            mariposa.visible = true; vuelo = 0
          }
          if (a >= 1.4) s *= Math.max(0, 1 - (a - 1.4) * 3)
          if (a > 2) { c.abriendo = -1; c.k = 0; c.cuerpo.rotation.z = 0 }
        }
        c.g.scale.setScalar(Math.max(0.0001, s))
      })
      /* vuelo de la mariposa: sube en espiral alrededor de la copa y se va */
      if (mariposa && vuelo >= 0) {
        vuelo += dt
        const d = vuelo, ang = d * 1.6, rad = 0.4 + d * 0.55
        Q.set(origen.x + Math.cos(ang) * rad - 0.4, origen.y + d * 0.55 + Math.sin(d * 3) * 0.15, origen.z + Math.sin(ang) * rad)
        mariposa.lookAt(Q.x + (Q.x - mariposa.position.x), Q.y, Q.z + (Q.z - mariposa.position.z))
        mariposa.position.copy(Q)
        mariposa.scale.setScalar(0.62 * smooth(d / 0.5) * (1 - smooth((d - 6) / 1.5)))
        const fl = 0.2 + 0.95 * Math.sin(t * 24); mariposa.userData.wr.rotation.z = fl; mariposa.userData.wl.rotation.z = -fl
        if (d > 7.5) { mariposa.visible = false; vuelo = -1 }
      }
    },
    get activo() { return vuelo >= 0 || lista[MAX_VISIBLES].abriendo >= 0 },
  }
}

/** Aparece con un rebotecito sin pasarse mucho */
function backOutSuave(k: number) { const x = clamp(k); return x * x * (2.7 * x - 1.7) * 0.5 + x * 0.5 }
