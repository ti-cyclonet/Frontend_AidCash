import * as THREE from "three"
import { Hgt } from "./terreno"
import { crearModeloCofre, type ModeloCofre, type TipoCofre3D } from "./cofreModelo"
import { backOut, glowTex, smooth } from "./utilidades"

/**
 * Cofre 3D en la isla (a la derecha, fuera de la cerca). Cada tipo tiene su
 * propio diseño (cofreModelo.ts). Mientras espera
 * da saltitos; al tocarlo tiembla hasta que el servidor sortea el premio, y
 * entonces la tapa se abre, sale el destello y saltan monedas. El premio nunca se
 * decide aquí: este módulo solo anima.
 */
export type { TipoCofre3D }

const LUZ: Record<TipoCofre3D, string> = { comun: "rgba(255,214,120,", raro: "rgba(130,200,255,", legendario: "rgba(255,205,90," }

const POS = new THREE.Vector3(2.5, 0, 0.65)
POS.y = Hgt(POS.x, POS.z)

export function crearCofre(world: THREE.Group, estallido: (x: number, y: number, z: number, n: number) => void) {
  const g = new THREE.Group(); g.position.copy(POS); g.rotation.y = -0.5; g.visible = false; world.add(g)
  /* cada cofre se arma la primera vez que sale */
  const modelos: Partial<Record<TipoCofre3D, ModeloCofre>> = {}
  let modelo: ModeloCofre | null = null
  function ponerModelo(k: TipoCofre3D) {
    if (modelo) g.remove(modelo.g)
    modelo = modelos[k] ??= crearModeloCofre(k)
    g.add(modelo.g); modelo.tapa.rotation.x = 0
  }
  const brillo = (k: TipoCofre3D) => glowTex(LUZ[k] + "1)", LUZ[k] + "0)")
  const glowTexs: Record<TipoCofre3D, THREE.Texture> = { comun: brillo("comun"), raro: brillo("raro"), legendario: brillo("legendario") }
  // El destello grande solo se ve al abrir: mientras espera, un halo suave en
  // el piso y unos destellos chiquitos que titilan alrededor de la tapa (antes
  // un brillo enorme encima del cofre lo tapaba y lo hacía ver borroso).
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexs.comun, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }))
  glow.scale.set(1.7, 1.7, 1); glow.position.y = 0.3; glow.visible = false; g.add(glow)
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), new THREE.MeshBasicMaterial({ map: glowTexs.comun, transparent: true, depthWrite: false, opacity: 0.4 }))
  halo.rotation.x = -Math.PI / 2; halo.position.y = 0.012; halo.renderOrder = -1; g.add(halo)
  const chispas = [[-0.34, 0.5, 0.12], [0.36, 0.44, -0.05], [0.05, 0.66, 0.1], [-0.12, 0.38, 0.3], [0.3, 0.72, 0.1], [-0.28, 0.76, 0]].map(([x, y, z], i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexs.comun, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }))
    sp.position.set(x, y, z); sp.scale.setScalar(0.1); g.add(sp)
    return { sp, fase: i * 1.7 }
  })

  /* monedas que saltan al abrir */
  const coinGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.015, 14); coinGeo.rotateX(Math.PI / 2)
  const coinMat = new THREE.MeshStandardMaterial({ color: 0xf2b71f, metalness: 0.6, roughness: 0.3, emissive: 0x5a3c00 })
  const monedas = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(coinGeo, coinMat); m.visible = false; world.add(m); return { m, t: 0, on: false, v: new THREE.Vector3() } })

  /* 0 = escondido, 1 = esperando el toque, 3 = esperando al servidor, 2 = abriéndose */
  let estado = 0, tipo: TipoCofre3D | null = null, pedido: TipoCofre3D | null = null, t = 0, estallo = false, espera = 0
  const p = new THREE.Vector3()

  function aparecer(k: TipoCofre3D) {
    tipo = k; estado = 1; t = 0; estallo = false
    ponerModelo(k)
    for (const m of [glow.material, halo.material, ...chispas.map(c => c.sp.material)]) { m.map = glowTexs[k]; m.needsUpdate = true }
    glow.visible = false; glow.material.opacity = 0; halo.visible = true
    g.visible = true; g.scale.setScalar(0.0001)
  }

  return {
    /** Qué cofre debería estar en la isla (null = ninguno). Si hay uno abriéndose, espera a que termine. */
    mostrar(k: TipoCofre3D | null) {
      pedido = k
      if (estado === 2 || estado === 3) return
      if (!k) { estado = 0; g.visible = false; tipo = null; return }
      if (estado === 0 || tipo !== k) espera = 0.4
    },
    /** true si el toque cayó en el cofre (lo deja temblando hasta que llegue el premio). */
    tocar(ray: THREE.Raycaster): TipoCofre3D | null {
      if (estado !== 1 || !g.visible || !modelo || !ray.intersectObjects(modelo.piezas, false).length) return null
      estado = 3; t = 0
      return tipo
    },
    /** El servidor ya sorteó el premio: se abre la tapa. */
    abrir() { if (estado === 3) { estado = 2; t = 0 } },
    /** No se pudo abrir (sin red, error): vuelve a esperar el toque. */
    cancelar() { if (estado === 3) { estado = 1; t = 0 } },
    /** `puede` = la intro ya terminó y la escena está quieta para mostrarlo. */
    tick(dt: number, puede: boolean) {
      for (const c of monedas) {
        if (!c.on) continue
        c.t += dt; c.v.y -= 7 * dt; c.m.position.addScaledVector(c.v, dt); c.m.rotation.y += dt * 9
        const gy = Hgt(c.m.position.x, c.m.position.z) + 0.03
        if (c.m.position.y < gy) { c.m.position.y = gy; c.v.multiplyScalar(0.3); c.v.y = Math.abs(c.v.y) * 0.4 }
        if (c.t > 1.6) { const s = Math.max(0, 1 - (c.t - 1.6) / 0.4); c.m.scale.setScalar(Math.max(0.0001, s)); if (s <= 0) { c.on = false; c.m.visible = false } }
      }
      if (estado === 0 || (estado === 1 && tipo !== pedido)) {
        if (!pedido || !puede) { if (estado === 1) { estado = 0; g.visible = false } return }
        espera -= dt; if (espera <= 0) aparecer(pedido)
        if (estado === 0) return
      }
      if (!modelo) return
      t += dt
      const lid = modelo.tapa
      if (estado === 1 || estado === 3) {
        const s = Math.min(1, t / 0.45), fuerte = estado === 3
        if (estado === 1) g.scale.setScalar(Math.max(0.0001, 1.35 * backOut(s)))
        const hop = fuerte ? 0 : Math.max(0, Math.sin(t * 2.2)), tiembla = fuerte || Math.sin(t * 1.1) > 0.75 ? 1 : 0
        g.position.y = POS.y + hop * hop * 0.08
        g.rotation.z = Math.sin(t * (fuerte ? 26 : 14)) * (fuerte ? 0.06 : 0.04) * tiembla
        lid.rotation.x = -(fuerte ? 0.09 : 0.05) * Math.max(0, Math.sin(t * 14)) * tiembla
        halo.material.opacity = 0.3 + 0.12 * Math.sin(t * 2.2)
        /* el común casi no brilla; el raro y el legendario titilan más */
        const cuantas = tipo === "comun" ? 2 : tipo === "raro" ? 4 : 6
        for (const [i, c] of chispas.entries()) {
          if (i >= cuantas) { c.sp.material.opacity = 0; continue }
          const v = Math.max(0, Math.sin(t * 2.6 + c.fase))
          c.sp.material.opacity = v * v * 0.95; c.sp.scale.setScalar(0.05 + 0.09 * v)
        }
        return
      }
      /* abriéndose */
      lid.rotation.x = -1.95 * backOut(Math.min(1, t / 0.45)); g.position.y = POS.y; g.rotation.z = 0
      glow.visible = true; glow.material.opacity = 0.95 * smooth(t / 0.25) * (1 - smooth((t - 0.8) / 0.9))
      halo.material.opacity = 0.55 * (1 - smooth((t - 0.6) / 0.8))
      for (const c of chispas) c.sp.material.opacity = 0
      if (t > 0.3 && !estallo) {
        estallo = true; g.updateMatrixWorld(true)
        world.worldToLocal(g.localToWorld(p.set(0, 0.42, 0)))
        estallido(p.x, p.y, p.z, 46)
        for (const c of monedas) {
          const a = Math.random() * 6.28, r = 0.6 + Math.random() * 1.2
          c.on = true; c.t = 0; c.m.visible = true; c.m.scale.setScalar(1); c.m.position.copy(p); c.v.set(Math.cos(a) * r, 2.6 + Math.random() * 1.6, Math.sin(a) * r)
        }
      }
      if (t > 2.4) {
        g.scale.setScalar(Math.max(0.0001, 1.35 * (1 - smooth((t - 2.4) / 0.4))))
        /* si quedan más cofres pendientes, aparece el siguiente */
        if (t > 2.8) { g.visible = false; estado = 0; tipo = null; espera = 0.5 }
      }
    },
  }
}
