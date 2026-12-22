import * as THREE from "three"
import { crearArbol, crearPiezasFruta, GX } from "./arbol"
import { crearCerca, RADIO_CERCA } from "./cerca"
import { crearCapullos } from "./capullos"
import { crearCofre, type TipoCofre3D } from "./cofre"
import { crearHabitantes, type ClaveHabitante, type EventoIsla, type FinanzasIsla } from "./habitantes"
import { ACCESORIOS, EQUIPADO_INICIAL, type Equipado } from "./especies"
import { crearCamara } from "./camara"
import { climaActual, crearLluvia, crearNubes, crearRayos, WX, type ClimaWX } from "./clima"
import { crearEfectos } from "./efectos"
import { crearPremio } from "./premio"
import { crearEscena } from "./escena"
import { crearPaisaje } from "./paisaje"
import { crearMariposas } from "./fauna"
import { crearHormigas, type GastoHormiga3D } from "./hormigas"
import { consumirBordillo, consumirColinas, crearDetallesIsla, crearIsla, TEX } from "./isla"
import { Hgt } from "./terreno"
import { clamp, lerp, piece, rng, smooth } from "./utilidades"

/**
 * Motor del árbol Kiri 3D (Three.js). Solo dibuja y anima: el nivel, el
 * progreso, el clima y los frutos llegan desde la app, y la XP la decide el
 * servidor. Port del prototipo docs/arbol-3d/arbol-kiri-3d.html.
 */

export type { GastoHormiga3D, Equipado, TipoCofre3D, ClaveHabitante, EventoIsla, FinanzasIsla }
export type ClimaArbol = "sol" | "nubes" | "tormenta"

export interface EstadoArbol3D {
  /** 1–6 */
  nivel: number
  /** Progreso dentro del nivel, 0–1 */
  progreso: number
  clima: ClimaArbol
  /** Regadera visible y echando agua */
  regando: boolean
  /** Ingreso registrado: luz dorada que nutre el árbol */
  ingreso: boolean
  /** Salud del jardín 0–100: con salud baja las hojas se secan */
  salud: number
  /** Manzanas colgando: se caen con la sacudida del día y vuelven al día siguiente */
  manzanasArbol: boolean
  /** Avance del fondo de emergencia (0–100): levanta la cerca */
  fondo: number
  /** Lo que los habitantes de la isla muestran: ahorro del mes y racha */
  finanzas: FinanzasIsla
}

export interface FrutoArbol3D { indice: number; dorado: boolean; cosechado: boolean }

export interface SonidosArbol {
  hojas: () => void
  trueno: (retrasoSeg: number) => void
  golpe: () => void
  pop: () => void
  riego: () => void
  lluvia: (intensidad: number) => void
}

export interface OpcionesMotor {
  estado: EstadoArbol3D
  /** Especie, color de hojas y accesorios puestos */
  equipado?: Partial<Equipado>
  /** Habitantes que el usuario tiene en su isla */
  habitantes?: string[]
  sonidos: SonidosArbol
  formatearMonto: (monto: number) => string
  /** Etiqueta de la hormiga que frena la cerca */
  textoProtegido: string
  /** Globito de Don Gnomo al tocarlo */
  textoHola?: string
  /** Globito del gnomo Policía cuando hay un gasto hormiga */
  textoAlto?: string
  alTocarArbol: () => void
  alTocarNubes: () => void
  alCosechar: (indice: number, dorado: boolean, x: number, y: number) => void
  alTocarHormiga: (gasto: GastoHormiga3D | null) => void
  alTerminarHormigas: (total: number, frenados: number) => void
  /** La cerca acaba de quedar completa (no se avisa al cargar) */
  alCompletarCerca: () => void
  /** Tocaron el cofre: la app pide el premio al servidor y luego llama a abrirCofre() o cancelarCofre() */
  alTocarCofre: (tipo: TipoCofre3D) => void
  /** Tocaron un habitante (la app muestra lo que significa o abre su pantalla) */
  alTocarHabitante: (clave: ClaveHabitante) => void
  /** Tocaron un capullo de la racha (la app explica qué son) */
  alTocarCapullo?: () => void
}

export interface MotorArbol3D {
  /** Arranca la animación cuando la página ya tiene los datos reales (el árbol sale ya en su tamaño) */
  iniciar: (e: EstadoArbol3D) => void
  actualizar: (e: Partial<EstadoArbol3D>) => void
  /** Toque normal (fuerte = false) o sacudida del combo, que tumba las manzanas */
  sacudir: (fuerte: boolean) => void
  gastoHormiga: (lista: GastoHormiga3D[]) => void
  /** Premio de la sacudida: cae un fruto dorado y se abre; `alAbrir` da el punto de la escena (0–1) donde se abrió */
  premio: (grande: boolean, alAbrir: (x: number, y: number) => void) => void
  subirNivel: () => void
  ponerFrutos: (frutos: FrutoArbol3D[] | null) => void
  /** Cambia la especie, el color de hojas o los accesorios al momento */
  equipar: (e: Partial<Equipado>) => void
  /** Cofre pendiente que se muestra en la isla (null = ninguno) */
  mostrarCofre: (tipo: TipoCofre3D | null) => void
  abrirCofre: () => void
  cancelarCofre: () => void
  /** Qué habitantes hay en la isla */
  ponerHabitantes: (lista: string[]) => void
  /** Algo pasó en la app (ahorro, pago, riego de un amigo…): los habitantes lo muestran */
  eventoIsla: (e: EventoIsla) => void
  /** Capullos de la racha que cuelgan del árbol (máx. 4 a la vista) */
  ponerCapullos: (n: number) => void
  /** Un capullo salvó la racha: se abre y sale una mariposa */
  abrirCapullo: () => void
  destruir: () => void
}

/* "nubes" = obligaciones por vencer: nublado sin lluvia; la lluvia y los rayos solo con vencidas */
const WX_DE: Record<ClimaArbol, ClimaWX> = { sol: "clear", nubes: "cloudy", tormenta: "storm" }

/** Precarga una textura (máx. 2,5 s); null si no llega, y la isla la pide después. */
function cargarImagen(src: string) {
  return new Promise<HTMLImageElement | null>(res => {
    const im = new Image(), t = window.setTimeout(() => res(null), 2500)
    im.onload = () => { window.clearTimeout(t); res(im) }
    im.onerror = () => { window.clearTimeout(t); res(null) }
    im.src = src
  })
}

export async function crearMotorArbol(canvas: HTMLCanvasElement, op: OpcionesMotor): Promise<MotorArbol3D> {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches, motion = reduce ? 0.5 : 1
  const mobile = matchMedia("(pointer:coarse)").matches || innerWidth < 700
  const R = rng(7741)
  const est: EstadoArbol3D = { ...op.estado }
  /* la construcción se reparte en varias tareas para no congelar la página mientras carga */
  const pausa = () => new Promise<void>(r => window.setTimeout(r, 0))

  /* misma secuencia de construcción que el prototipo (comparten el generador R) */
  const esc = crearEscena(canvas, mobile)
  const { renderer, scene, camera, world, skyU, sunGlow, solVisible, hemi, sun, oceanU, farClouds } = esc
  const imgTierra = await cargarImagen(TEX + "farm_soil_diff.jpg")
  const isla = crearIsla(esc, R, imgTierra)
  await pausa()
  consumirColinas(R)
  const { cloudMat, clouds, cloudHit } = crearNubes(scene, R)
  const fruta = crearPiezasFruta()
  const arbol = crearArbol(world, R, fruta)
  await pausa()
  const { root, roots, branches, leaves, apples, seedG, halfR, halfL, leafU, toqueFacil } = arbol
  const flies = crearMariposas(scene)
  consumirBordillo(R)
  const detalles = crearDetallesIsla(esc, isla, arbol.flowerTex, arbol.barkMat, R)
  const fuente = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif"
  const hormigas = crearHormigas(world, isla, arbol, detalles.flowerSp, {
    formatear: op.formatearMonto, fuente, pop: () => op.sonidos.pop(), alTerminar: (total, frenados) => op.alTerminarHormigas(total, frenados),
    cercaCompleta: () => cerca.completa(), radioCerca: RADIO_CERCA, textoProtegido: op.textoProtegido,
  })
  const { sprouts, fallU, mist } = detalles.completar()
  const efectos = crearEfectos(scene, arbol.texturaHojas, arbol.flowerTex, leafU.uSeco, fruta)
  const premio = crearPremio(scene, fruta, efectos, efectos.hojaGeo, arbol.texturaHojas, Hgt, () => golpe())
  efectos.setSuelo(hormigas.groundY)
  const cerca = crearCerca(world, isla.bd, efectos.chispas)
  cerca.ponerFondo(est.fondo); cerca.fijar()
  const cofre = crearCofre(world, efectos.estallido)
  const capullos = crearCapullos(scene, world, arbol, efectos.chispas)
  const habitantes = crearHabitantes({
    world, chispas: efectos.chispas, alturaArbol: () => arbol.treeTop(Gd), fuente, textoHola: op.textoHola ?? "¡Hola!", textoAlto: op.textoAlto ?? "¡Alto!", alRegar: () => op.sonidos.riego(),
    /* punto de la corteza a la altura y: se busca la altura relativa del tronco que cae ahí */
    troncoEn: (a, y, out) => {
      let u = 0.3
      for (let i = 0; i < 4; i++) { arbol.trunkPoint(a, u, out); if (out.y > 0.01) u = clamp(u * y / out.y, 0.02, 0.95) }
      return arbol.trunkPoint(a, u, out)
    },
  })
  habitantes.poner(op.habitantes ?? [])
  await pausa()
  const lluvia = crearLluvia(scene)
  const paisaje = crearPaisaje(scene)
  const rayos = crearRayos(scene)
  const { blades, bd, NB, NF, stems, grassMat, grassDry, grassWet, soilMat, soilDry, soilWet, contact, waterTex } = isla
  const flowerSp = detalles.flowerSp

  /* ---------- estado ---------- */
  const climaWX = () => WX_DE[est.clima]
  let weather: ClimaWX = climaWX()
  const cur = climaActual(weather)
  let windS = .35, wet = 0, flash = 0, nextBolt = 1.4, shakeAmp = 0, popV = 0, pop = 0
  let treeS = 0.4, Gd = 0, sView = 0.4, t = 0, audAcc = 0, instant = true, intro = true
  let seco = 0, secoAcc = 0, ingresoK = 0, ultimoGolpe = 0
  const tmpA = new THREE.Color(), tmpB = new THREE.Color(), WHITE = new THREE.Color(0xdfe8ff), GOLD = new THREE.Color(0xffc861)
  /* ---------- hora del día: la isla sigue el reloj del usuario ----------
   * De noche el cielo se vuelve azul profundo con estrellas, el sol pasa a ser
   * la luna y la luz baja (sin dejar de ver el árbol); al amanecer y al
   * atardecer todo toma luz dorada. Para probar otra hora: localStorage
   * "kiri_hora_prueba" = "21.5". */
  const NOCHE_TOP = new THREE.Color(0x0d1c3a), NOCHE_BOT = new THREE.Color(0x2a3d63), DORADO_TOP = new THREE.Color(0x6a78b8), DORADO_BOT = new THREE.Color(0xf6b07c)
  const LUNA = new THREE.Color(0xa9bdff), NARANJA = new THREE.Color(0xffa45c), NUCLEO_SOL = new THREE.Color(0xfffbe8), NUCLEO_LUNA = new THREE.Color(0xe4ebff)
  const horaActual = () => {
    try { const p = Number(localStorage.getItem("kiri_hora_prueba")); if (localStorage.getItem("kiri_hora_prueba") && Number.isFinite(p)) return ((p % 24) + 24) % 24 } catch { /* sin storage */ }
    const d = new Date(); return d.getHours() + d.getMinutes() / 60
  }
  const nocheDe = (h: number) => h >= 7.5 && h <= 17.5 ? 0 : h >= 20 || h <= 5 ? 1 : h > 17.5 ? smooth((h - 17.5) / 2.5) : 1 - smooth((h - 5) / 2.5)
  const doradoDe = (h: number) => Math.max(0, 1 - Math.abs(h - 18.3) / 1.5) + 0.75 * Math.max(0, 1 - Math.abs(h - 6.3) / 1.3)
  let hora = horaActual(), horaAcc = 0, noche = nocheDe(hora), dorado = doradoDe(hora)
  const vTmp = new THREE.Vector3(), sTmp = new THREE.Vector3(), solPos = new THREE.Vector3()
  const dummy = new THREE.Object3D()
  const timers = new Set<number>()
  const despues = (ms: number, fn: () => void) => { const id = window.setTimeout(() => { timers.delete(id); fn() }, ms); timers.add(id) }
  /* ---------- especie, color y accesorios ---------- */
  const eq: Equipado = { ...EQUIPADO_INICIAL }
  function equipar(e: Partial<Equipado>) {
    const antes = { ...eq }; Object.assign(eq, e)
    const cambia = (k: keyof Equipado) => antes[k] !== eq[k] || !equipado
    if (cambia("especie")) {
      arbol.construir(eq.especie)
      apples.forEach(a => { a.grow = est.manzanasArbol ? 1 : 0 })
      if (equipado && arrancado) { popV = 4; efectos.burstSparks(Math.max(treeS, .3)) }
    }
    if (cambia("color") || cambia("especie")) { arbol.ponerColor(eq.color); efectos.ponerTexturaHojas(arbol.texturaHojas); premio.ponerTexturaHojas(arbol.texturaHojas) }
    if (cambia("hormiguero")) hormigas.ponerAspecto(ACCESORIOS.hormiguero[eq.hormiguero] ?? ACCESORIOS.hormiguero.arena)
    if (cambia("cerca")) cerca.ponerAspecto(eq.cerca in ACCESORIOS.cerca ? eq.cerca : "blanca")
    if (cambia("regadera")) efectos.ponerRegadera(eq.regadera in ACCESORIOS.regadera ? eq.regadera : "azul")
    if (cambia("frutos") || cambia("especie")) {
      /* "auto" = la manzana con el color de la especie; el resto son modelos (accesorios3d.ts) */
      fruta.fruitMat.color.set(arbol.especie.fruta.color)
      fruta.ponerModelo(eq.frutos in ACCESORIOS.frutos ? eq.frutos : "auto")
    }
    if (cambia("aspectoGnomo")) habitantes.vestir("gnomo", eq.aspectoGnomo)
    if (cambia("aspectoChanchito")) habitantes.vestir("chanchito", eq.aspectoChanchito)
    if (cambia("aspectoPajaros")) habitantes.vestir("pajaros", eq.aspectoPajaros)
    equipado = true
  }
  let equipado = false
  equipar(op.equipado ?? {})

  const emergido = () => sView >= 1
  const golpe = () => { if (t - ultimoGolpe > 0.07) { ultimoGolpe = t; op.sonidos.golpe() } }

  function strike() {
    flash = reduce ? 0.3 : 1; despues(130, () => { flash = Math.max(flash, reduce ? 0.2 : 0.7) })
    rayos.golpe()
    const dl = 0.35 + Math.random() * 0.9; op.sonidos.trueno(dl); despues(dl * 1000, () => { shakeAmp = Math.max(shakeAmp, 0.25) })
  }

  /* ---------- sacudir ---------- */
  function sueltaHojas(n: number, petalos: boolean) {
    let tries = 0, done = 0
    while (done < n && tries < 90) {
      tries++
      const L = leaves[Math.floor(Math.random() * leaves.length)]
      if (L.s * L.branch.vis < 0.35) continue
      L.g.getWorldPosition(vTmp); const k = L.r * root.scale.x * L.s
      efectos.spawnLeaf(vTmp.x + (Math.random() - .5) * k, vTmp.y + (Math.random() - .5) * k * .6, vTmp.z + (Math.random() - .5) * k, petalos && Math.random() < .25); done++
    }
  }
  function shake(strength: number, fuerte: boolean) {
    shakeAmp = Math.min(1.6, shakeAmp + strength)
    root.updateMatrixWorld(true)
    /* la semilla todavía no tiene hojas: ni hojas que caigan ni sonido de hojas */
    if (sView < 1) return
    op.sonidos.hojas()
    /* el brote suelta un par de hojitas de sus ramitas */
    if (Gd < 1.6) { for (let i = 0; i < 2; i++) efectos.spawnLeaf((Math.random() - .5) * 1.1, 0.5 + Math.random() * .4, 0.2 + Math.random() * .3, false); return }
    sueltaHojas(Math.floor(4 + strength * 7 * Math.min(1, treeS * 1.5)), Gd > 8.4)
    /* la sacudida del día tumba todas las manzanas; vuelven al día siguiente */
    if (fuerte && Gd > 7.6) {
      for (const a of apples) {
        if (a.grow < 0.95) continue
        a.mesh.getWorldPosition(vTmp); a.mesh.getWorldScale(sTmp); efectos.spawnApple(vTmp.x, vTmp.y, vTmp.z, sTmp.x); a.grow = 0
      }
    }
  }

  /* ---------- cámara y toques ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
  const camara = crearCamara(canvas, camera, (cx, cy) => {
    const rc = canvas.getBoundingClientRect(); ndc.set(((cx - rc.left) / rc.width) * 2 - 1, -((cy - rc.top) / rc.height) * 2 + 1); ray.setFromCamera(ndc, camera)
    const fruto = efectos.tocarFruto(ray)
    if (fruto) { op.alCosechar(fruto.indice, fruto.dorado, cx, cy); return }
    const cofreTocado = cofre.tocar(ray)
    if (cofreTocado) { op.sonidos.pop(); op.alTocarCofre(cofreTocado); return }
    if (capullos.tocar(ray)) { op.sonidos.pop(); op.alTocarCapullo?.(); return }
    const habitante = habitantes.tocar(ray)
    if (habitante) { op.sonidos.pop(); op.alTocarHabitante(habitante); return }
    if (weather !== "clear" && ray.intersectObjects(cloudHit, false).length) { clouds.forEach(c => { c.userData.bump = 1 }); op.alTocarNubes(); return }
    const hormiga = hormigas.tocarHormiga(ray)
    if (hormiga !== undefined) { op.alTocarHormiga(hormiga); return }
    if (hormigas.tocarHormiguero(ray)) { op.sonidos.pop(); return }
    const blancos = Gd < 3.8 ? [...arbol.hitMeshes, toqueFacil] : arbol.hitMeshes
    if (ray.intersectObjects(blancos, false).length) { shake(1, false); op.alTocarArbol() }
  })

  function resize() {
    const p = canvas.parentElement; if (!p) return
    const w = Math.max(1, p.clientWidth), h = Math.max(1, p.clientHeight)
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix()
  }

  /* ---------- fluidez ----------
   * Resolución adaptable: si el celular no alcanza ~45 fps se baja la resolución
   * de a poco (y se sube si sobra). En reposo se dibuja a 30 fps (el viento se ve
   * igual y el celular no se calienta); con un toque, arrastre, lluvia o cualquier
   * efecto vuelve a 60 fps unos segundos. */
  /* en celular nunca baja de 1,25x: por debajo el árbol se ve borroso (pedido del usuario: misma calidad que en escritorio) */
  const dprMax = Math.min(window.devicePixelRatio || 1, 2), dprMin = Math.min(dprMax, mobile ? 1.25 : 1)
  let dpr = dprMax, turboHasta = 0, medida = 0, cuadros = 0, holgura = 0
  const animar = (seg = 6) => { turboHasta = Math.max(turboHasta, performance.now() + seg * 1000) }
  const alInteractuar = () => animar()
  canvas.addEventListener("pointerdown", alInteractuar); canvas.addEventListener("pointermove", alInteractuar); canvas.addEventListener("wheel", alInteractuar, { passive: true })
  function ajustarCalidad(intervaloMs: number) {
    medida += intervaloMs; cuadros++
    if (medida < 1500) return
    const prom = medida / cuadros; medida = 0; cuadros = 0
    if (prom > 22 && dpr > dprMin) { dpr = Math.max(dprMin, dpr - 0.25); holgura = 0; renderer.setPixelRatio(dpr); resize() }
    else if (prom < 17.5 && dpr < dprMax) { if (++holgura >= 4) { holgura = 0; dpr = Math.min(dprMax, dpr + 0.25); renderer.setPixelRatio(dpr); resize() } }
    else holgura = 0
  }
  const ro = new ResizeObserver(resize); if (canvas.parentElement) ro.observe(canvas.parentElement); resize()

  function targetS() {
    const L = est.nivel
    const p = L >= 6 ? 0.9 : clamp(est.progreso)
    return clamp((L - 1) + p, 0, 6)
  }

  /* ---------- bucle ---------- */
  let last = performance.now(), raf = 0, enVista = true, vivo = true, arrancado = false
  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    const intervalo = now - last
    const turbo = intro || now < turboHasta || cur.rain > 0.25 || est.regando || flash > 0 || capullos.activo || habitantes.activo()
    /* pantallas de 90/120 Hz: tope de 60 fps aunque haya movimiento */
    if (intervalo < (turbo ? 1000 / 70 : 1000 / 31)) return
    if (turbo && !intro) ajustarCalidad(intervalo)
    const dt = Math.min(0.05, intervalo / 1000); last = now; t += dt

    /* clima */
    const w = climaWX()
    if (w !== weather) { if (w === "storm") nextBolt = 1.4; weather = w }
    const W = WX[weather], k = 1 - Math.exp(-dt * (instant ? 40 : 1.5))
    cur.top.lerp(W.cTop, k); cur.bottom.lerp(W.cBot, k); cur.cloud.lerp(W.cCloud, k); cur.sunCol.lerp(W.cSun, k)
    cur.sun = lerp(cur.sun, W.sun, k); cur.hemi = lerp(cur.hemi, W.hemi, k); cur.wind = lerp(cur.wind, W.wind, k)
    cur.rain = lerp(cur.rain, W.rain, k); cur.glow = lerp(cur.glow, W.glow, k); cur.cover = lerp(cur.cover, W.cover, k)
    const gust = 0.5 + 0.5 * Math.sin(t * 0.37) * Math.sin(t * 0.91 + 2)
    windS = cur.wind * (0.72 + 0.5 * gust)
    if (weather === "storm") { nextBolt -= dt; if (nextBolt <= 0) { strike(); nextBolt = 5 + Math.random() * 4 } }
    flash = Math.max(0, flash - dt * 3.4)
    rayos.tick(dt, t)
    ingresoK = lerp(ingresoK, est.ingreso ? 1 : 0, 1 - Math.exp(-dt * 2))
    horaAcc += dt; if (horaAcc > 30) { horaAcc = 0; hora = horaActual() }
    const kh = instant ? 1 : 1 - Math.exp(-dt * 0.6)
    noche = lerp(noche, nocheDe(hora), kh); dorado = lerp(dorado, doradoDe(hora) * (1 - cur.cover * 0.7), kh)
    tmpA.copy(cur.top).lerp(NOCHE_TOP, noche * 0.92).lerp(DORADO_TOP, dorado * 0.45).lerp(WHITE, flash * 0.5)
    tmpB.copy(cur.bottom).lerp(NOCHE_BOT, noche * 0.88).lerp(DORADO_BOT, dorado * 0.55).lerp(WHITE, flash * 0.55)
    skyU.top.value.copy(tmpA); skyU.bottom.value.copy(tmpB); (scene.fog as THREE.Fog).color.copy(tmpB)
    /* de noche baja la luz, pero el árbol se sigue viendo (luz de luna fría) */
    /* nublado o tormenta de noche: un poco más de luz ambiente, si no el celular lo mostraba casi negro */
    hemi.intensity = (cur.hemi + ingresoK * 0.12) * (1 - 0.42 * noche) + cur.cover * noche * 0.3 + flash * 1.3
    sun.intensity = (cur.sun + ingresoK * 0.45) * (1 - 0.6 * noche) + flash * 0.35
    sun.color.copy(cur.sunCol).lerp(LUNA, noche * 0.85).lerp(NARANJA, dorado * 0.5).lerp(GOLD, ingresoK * 0.55)
    sunGlow.material.opacity = Math.max(cur.glow * (1 - noche * 0.85), ingresoK)
    /* el sol visible se apaga con lluvia y tormenta; de noche es la luna */
    solVisible.disco.material.opacity = solVisible.halo.material.opacity = (solVisible.nucleo.material as THREE.MeshBasicMaterial).opacity = cur.glow
    ;(solVisible.nucleo.material as THREE.MeshBasicMaterial).color.copy(NUCLEO_SOL).lerp(NUCLEO_LUNA, noche)
    solVisible.disco.scale.setScalar(9 * (1 - 0.3 * noche)); solVisible.halo.scale.setScalar(34 * (1 - 0.45 * noche)); solVisible.nucleo.scale.setScalar(1 - 0.25 * noche)
    sunGlow.scale.setScalar(60 * (1 + 0.3 * ingresoK * (1 + 0.08 * Math.sin(t * 2.2))))
    /* de noche las nubes conservan su color (blancas, grises u oscuras): solo bajan un poco */
    cloudMat.color.copy(cur.cloud).multiplyScalar(1 - 0.18 * noche); cloudMat.emissive.copy(cloudMat.color).multiplyScalar(lerp(0.62, 0.42, clamp(cur.cover * 2)) + 0.1 * noche)

    /* crecimiento suavizado */
    let sT = targetS(); if (intro) { if (t < 1.3) sT = 0.4; else if (Math.abs(sT - sView) < 0.01) intro = false }
    sView += intro ? Math.sign(sT - sView) * Math.min(Math.abs(sT - sView), dt * (0.35 + 0.9 * Math.min(1, Math.abs(sT - sView)))) : (sT - sView) * (1 - Math.exp(-dt * (instant ? 40 : 2.4)))
    if (Math.abs(sT - sView) < 0.0008) sView = sT
    const G = sView >= 1 ? piece(sView, [1, 2, 3, 4, 5, 6], GX) : 0
    Gd = G
    /* el brote sale en cuanto la semilla desaparece bajo la tierra (mismo tramo que `gone`):
       al empezar el nivel 2 sus dos ramitas ya están completas, nunca queda la tierra vacía */
    const emerge = smooth((sView - 0.965) / 0.035)
    treeS = piece(G, [0, 1.9, 3.8, 6.2, 10], [.74, .72, .76, .88, 1])
    /* salud baja: hojas cafés y menos copa, sin quedar pelado; se recupera si la salud sube */
    const secoObj = est.salud < 65 ? clamp((65 - est.salud) / 40) : 0
    seco = lerp(seco, secoObj, 1 - Math.exp(-dt * 0.8))
    leafU.uSeco.value = seco
    arbol.applyGrowth(G, seco, clamp(sView - 1))
    popV += (-95 * pop - 9 * popV) * dt; pop += popV * dt
    shakeAmp *= Math.exp(-dt * 2.1); if (shakeAmp < 0.002) shakeAmp = 0
    root.visible = emerge > 0.01; root.scale.setScalar(Math.max(0.0001, treeS * emerge * (1 + pop * 0.14)))
    roots.scale.setScalar(Math.max(0.0001, smooth((G - 1.6) / 2.2)))
    root.rotation.z = -(windS * 0.014) + Math.sin(t * 22) * shakeAmp * 0.01; root.rotation.x = Math.cos(t * 19 + 1) * shakeAmp * 0.007
    leafU.uTime.value = t; leafU.uWind.value = windS * motion + shakeAmp * 1.2

    /* semilla: con la XP del nivel 1 se va enterrando (sin abrirse); al llegar al
       nivel 2 desaparece bajo la tierra y sale el brote */
    const entierro = smooth(clamp(sView)), gone = smooth((sView - 0.96) / 0.05)
    seedG.visible = gone < 0.999; seedG.scale.setScalar(Math.max(0.0001, 1.75 * (1 - gone * 0.6)))
    seedG.position.y = -0.17 - entierro * 1.05 - gone * 0.4
    const wob = (sView < 0.95 ? Math.sin(t * 2.4) * 0.015 : 0) + shakeAmp * Math.sin(t * 30) * 0.06
    halfR.rotation.z = -0.03 + wob; halfL.rotation.z = 0.03 - wob; halfR.position.x = 0; halfL.position.x = 0
    /* zona de toque fácil para semilla y brote */
    const alto = arbol.treeTop(G) * Math.max(.5, Math.min(1, emerge + .3))
    toqueFacil.scale.setScalar(Math.max(0.8, alto * 0.55)); toqueFacil.position.y = Math.max(0.45, alto * 0.45)

    contact.scale.setScalar(1.5 + treeS * 2.8 * Math.max(emerge, 0.25)); (contact.material as THREE.MeshBasicMaterial).opacity = 0.2 + 0.32 * clamp(cur.sun / 1.05)
    /* humedad */
    wet = clamp(wet + ((cur.rain > 0.3 || est.regando) ? 0.35 : -0.025) * dt, 0, 1)
    soilMat.color.copy(soilDry).lerp(soilWet, wet); grassMat.color.copy(grassDry).lerp(grassWet, wet)

    /* ramas */
    const gm = (0.5 + windS * 1.0) * motion
    for (const b of branches) {
      const d = b.depth; if (!b.pivot.visible) continue
      const amp = (0.004 + 0.006 * d) * gm
      const sh = shakeAmp * Math.sin(t * (23 + d) + d * 0.7 + b.phase * .3) * (0.012 + 0.011 * d)
      b.pivot.rotation.x = b.base.x + Math.sin(t * (1.15 + 0.12 * d) + b.phase) * amp + sh
      b.pivot.rotation.z = b.base.z + Math.cos(t * (0.95 + 0.1 * d) + b.phase * 1.3) * amp + sh * 0.6
    }
    for (const L of leaves) {
      if (L.s <= 0.002 || !L.branch.pivot.visible) { L.g.visible = false; L.g.scale.setScalar(0.0001); continue }
      L.g.visible = true; L.g.scale.setScalar(L.s * (1 + shakeAmp * 0.07 * Math.sin(t * 31 + L.seed)))
    }
    arbol.brote.tick(t, windS * motion, shakeAmp)
    capullos.tick(dt, t, G, windS * motion)
    /* manzanas: crecen solas mientras hoy no se haya sacudido el árbol */
    for (const a of apples) { if (!est.manzanasArbol) a.grow = 0; else if (a.grow < 1) a.grow = Math.min(1, a.grow + dt / 22) }
    /* árbol seco: de vez en cuando se le cae una hoja café */
    if (seco > 0.15 && G >= 1.9 && !intro) {
      secoAcc += dt; if (secoAcc > 2.6 - 1.4 * seco) { secoAcc = 0; root.updateMatrixWorld(true); sueltaHojas(1 + (Math.random() < seco ? 1 : 0), false) }
    }

    /* jardín según el nivel */
    const Lv = est.nivel, idx = clamp(Lv, 1, 6) - 1
    const nb = Math.min(NB, [0.3, 0.42, 0.58, 0.74, 0.88, 1][idx] * NB | 0), nf = Math.min(NF, [0, 6, 14, 24, 40, 60][idx])
    blades.count = nb; stems.count = nf; flowerSp.count = nf
    const lean = windS * 0.06
    for (let i = 0; i < nb; i++) {
      const b = bd[i]; dummy.position.set(b.x, b.y || 0, b.z)
      dummy.rotation.set(Math.cos(t * 1.3 + b.ph) * 0.06 * windS * motion, b.yaw, -(lean * 1.5 + Math.sin(t * (1.6 + b.f) + b.ph) * 0.08 * (0.4 + windS) * motion), "ZXY")
      dummy.scale.set(b.w || 1, b.h * (1 - 0.15 * wet), b.w || 1); dummy.updateMatrix(); blades.setMatrixAt(i, dummy.matrix)
    }
    blades.instanceMatrix.needsUpdate = true
    for (const f of flies) {
      /* Mariposas: llegan con 5 días de racha y se quedan mientras la racha siga (se esconden en la tormenta) */
      const u = f.userData, on = (est.finanzas?.racha ?? 0) >= 5 && weather !== "storm" && cur.rain < 0.7
      u.k = Math.max(0, Math.min(1, u.k + (on ? dt : -dt) * 1.2)); f.visible = u.k > 0.01; if (!f.visible) continue
      f.scale.setScalar(0.62 * u.k)
      const fp = (tt: number) => { const a = tt * 0.5 * u.sp + u.ph; return [Math.cos(a) * u.R, u.h + Math.sin(tt * 1.3 + u.ph) * 0.4 + Math.sin(a * 2) * 0.3, Math.sin(a * 1.3) * u.R * 0.8] }
      const lift = u.low ? 0 : arbol.treeTop(G) * 0.25, dip = -1.4 * smooth((Math.sin(t * 0.27 + u.ph * 1.7) - 0.55) / 0.45)
      const p = fp(t), q2 = fp(t + 0.06); f.position.set(p[0], Math.max(0.55 + Hgt(p[0], p[2]), p[1] + lift + dip), p[2])
      f.rotation.set(0, Math.atan2(q2[0] - p[0], q2[2] - p[2]), (q2[1] - p[1]) * -2)
      const fl = 0.2 + 0.95 * Math.sin(t * 22 + u.ph); u.wr.rotation.z = fl; u.wl.rotation.z = -fl
    }

    /* nubes */
    const baseY = Math.max(3.2, arbol.treeTop(G) * Math.max(.55, Math.min(1, emerge + .4))) + 0.6
    clouds.forEach((c, i) => {
      /* las 5 primeras viven repartidas alrededor de la copa (blancas sin pendientes, grises si algo
         vence pronto, oscuras en tormenta); el anillo solo aparece con mal tiempo */
      const u = c.userData, arriba = i < 5
      /* con cielo nublado cada una sigue en su lugar (solo se pone gris y crece un poco); solo
         la tormenta de verdad las junta y trae el anillo que rodea la isla */
      const cv = smooth((cur.cover - 0.45) / 0.5)
      c.position.x = lerp(arriba ? u.sobreX : u.clearX, u.stormX, cv) + Math.sin(t * u.sp + u.ph) * (arriba ? 0.35 : 0.5 + windS * 0.4)
      c.position.z = lerp(arriba ? u.sobreZ : u.clearZ, u.stormZ, cv)
      c.position.y = baseY + lerp(arriba ? u.sobreY : u.clearY, u.stormY, cv) + Math.sin(t * 0.6 + u.ph) * 0.12
      u.bump = Math.max(0, u.bump - dt * 1.6)
      c.scale.setScalar((arriba ? lerp(u.sobreS * (1 + 0.35 * clamp(cur.cover / 0.42)), 0.8 * u.sc, cv) : lerp(0.75, 0.8, cv) * u.sc) * (1 + u.bump * 0.18 * Math.sin(u.bump * 14)))
      c.visible = cv > 0.03 || arriba
    })

    lluvia.tick(dt, cur.rain, windS, baseY + 0.4)
    efectos.tick({ dt, t, windS, holding: est.regando, ingreso: est.ingreso || premio.activo, altura: arbol.treeTop(G) * 0.8 + 0.6, golpe, alRegar: () => op.sonidos.riego() })

    premio.tick(dt)

    sprouts.visible = Lv >= 3
    fallU.uTime.value = t; { const ms = 1 + 0.06 * Math.sin(t * 2.3); mist.scale.set(2.6 * ms, 1.2 * ms, 1) }
    cerca.tick(dt, !instant); cofre.tick(dt, !intro && t > 2.5); habitantes.tick(dt, t, { fin: est.finanzas, ingreso: est.ingreso, regando: est.regando, lluvia: cur.rain, noche, nivel: est.nivel }); hormigas.tick(dt); waterTex.offset.y -= dt * 0.08; waterTex.offset.x += dt * 0.01
    oceanU.uTime.value = t; oceanU.uBright.value = (0.55 + 0.45 * clamp(cur.sun / 1.05)) * (1 - 0.5 * noche) + flash * 0.3
    for (const fc of farClouds) { fc.material.color.copy(cur.cloud).multiplyScalar(1 - 0.5 * noche); fc.material.opacity = 0.95 * (1 - cur.cover * 0.5) }
    paisaje.tick(dt, t, noche, cur.cover)

    /* cámara: encuadra el árbol según su tamaño */
    camara.encuadrar(dt, alto + 0.4, intro, instant)
    /* el sol acompaña la vista: arriba a la derecha, sobre el horizonte */
    {
      const yaw = Math.atan2(-camera.position.x, -camera.position.z) - 0.26, el = 0.065, D = 95
      solPos.set(camera.position.x + Math.sin(yaw) * Math.cos(el) * D, camera.position.y + Math.sin(el) * D, camera.position.z + Math.cos(yaw) * Math.cos(el) * D)
      solVisible.disco.position.copy(solPos); solVisible.halo.position.copy(solPos); solVisible.nucleo.position.copy(solPos); solVisible.nucleo.lookAt(camera.position)
    }

    audAcc += dt; if (audAcc > 0.25) { audAcc = 0; op.sonidos.lluvia(cur.rain) }
    instant = false
    renderer.render(scene, camera)
  }

  /* el bucle se pausa fuera de pantalla o con la pestaña oculta */
  function reanudar() { if (!vivo || !arrancado || raf || !enVista || document.hidden) return; last = performance.now(); raf = requestAnimationFrame(frame) }
  function pausar() { if (raf) { cancelAnimationFrame(raf); raf = 0 } op.sonidos.lluvia(0) }
  const io = new IntersectionObserver(e => { enVista = e[0]?.isIntersecting ?? true; if (enVista) reanudar(); else pausar() })
  io.observe(canvas)
  const vis = () => { if (document.hidden) pausar(); else reanudar() }
  document.addEventListener("visibilitychange", vis)
  /* los shaders se compilan mientras la página espera sus datos */
  await pausa()
  resize(); camara.encuadrar(1, 1, true, true); renderer.compile(scene, camera)

  return {
    iniciar(e) {
      if (arrancado) return
      Object.assign(est, e)
      cerca.ponerFondo(est.fondo); cerca.fijar()
      weather = climaWX(); Object.assign(cur, climaActual(weather)); nextBolt = 1.4
      apples.forEach(a => { a.grow = est.manzanasArbol ? 1 : 0 })
      /* El árbol aparece ya en su tamaño real: antes cada vez que se entraba
         volvía a salir de la semilla y crecía, y eso hacía sentir lenta la carga */
      sView = targetS(); intro = false
      arrancado = true; t = 0; instant = true; animar(8); reanudar()
    },
    actualizar(e) {
      const fondoAntes = est.fondo
      if (arrancado && e.clima === "sol" && est.clima !== "sol") habitantes.evento("celebrar")
      /* clima, crecimiento o cerca cambian con transición: se ve a 60 fps */
      animar(5)
      Object.assign(est, e)
      if (e.fondo !== undefined && e.fondo !== fondoAntes) {
        const completa = cerca.ponerFondo(est.fondo)
        if (!arrancado) cerca.fijar()
        else if (e.fondo > fondoAntes) { op.sonidos.pop(); if (completa) op.alCompletarCerca() }
      }
    },
    sacudir(fuerte) { animar(); shake(fuerte ? 1.6 : 1, fuerte) },
    /* cada hormiga camina un buen rato: se mantiene a 60 fps mientras dura el desfile */
    gastoHormiga(lista) { animar(14 + lista.length * 6); hormigas.gastoHormiga(lista); habitantes.evento("hormiga") },
    premio(grande, alAbrir) {
      animar(7)
      premio.lanzar(emergido() ? arbol.treeTop(Gd) : 0, grande, p => {
        popV = grande ? 5 : 3.5; op.sonidos.pop(); habitantes.evento("celebrar")
        vTmp.copy(p).project(camera)
        alAbrir((vTmp.x + 1) / 2, (1 - vTmp.y) / 2)
      })
    },
    subirNivel() { animar(); popV = 4; efectos.burstSparks(Math.max(treeS, .3)); habitantes.evento("celebrar") },
    eventoIsla(e) { animar(4); habitantes.evento(e) },
    ponerFrutos(frutos) { efectos.ponerFrutos(frutos) },
    equipar(e) { animar(3); equipar(e) },
    mostrarCofre(tipo) { animar(3); cofre.mostrar(tipo) },
    abrirCofre() { animar(5); cofre.abrir() },
    ponerHabitantes(lista) { animar(3); habitantes.poner(lista) },
    cancelarCofre() { cofre.cancelar() },
    ponerCapullos(n) { animar(3); capullos.poner(n) },
    abrirCapullo() { animar(10); capullos.abrir() },
    destruir() {
      vivo = false; pausar(); io.disconnect(); ro.disconnect(); document.removeEventListener("visibilitychange", vis)
      timers.forEach(id => window.clearTimeout(id)); timers.clear()
      canvas.removeEventListener("pointerdown", alInteractuar); canvas.removeEventListener("pointermove", alInteractuar); canvas.removeEventListener("wheel", alInteractuar)
      camara.destruir(); rayos.quitar()
      const texturas = new Set<THREE.Texture>()
      scene.traverse(o => {
        const m = o as THREE.Mesh
        if (m.geometry) m.geometry.dispose()
        const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []
        for (const mat of mats) {
          for (const v of Object.values(mat)) if (v instanceof THREE.Texture) texturas.add(v)
          mat.dispose()
        }
      })
      texturas.forEach(tx => tx.dispose())
      renderer.dispose(); renderer.forceContextLoss()
    },
  }
}
