import * as THREE from "three"
import { WATER_Y } from "./terreno"
import { glowTex, rng, texturaPixeles } from "./utilidades"

/** Renderer, cámara, cielo, luces, océano y nubes lejanas. */
export function crearEscena(canvas: HTMLCanvasElement, mobile: boolean) {
  /* Calidad igual en celular y escritorio: con antialias y hasta 2x de resolución.
     Antes en celular se apagaba el antialias (bordes serruchados en hojas y
     ramas) y la resolución podía bajar a 0,9x (se veía borroso). Si el celular
     no da abasto, la resolución adaptable de index.ts baja un poco, pero no de 1,25x. */
  const dpr = window.devicePixelRatio || 1
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" })
  renderer.setPixelRatio(Math.min(dpr, 2))
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(new THREE.Color("#bcd9dc"), 26, 80)
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 300)

  const skyU = { top: { value: new THREE.Color("#3a86b8") }, bottom: { value: new THREE.Color("#cfe6e4") } }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 14), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false,
    vertexShader: "varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
    /* con un tramado muy fino: sin él, el degradado se partía en franjas y manchas (más en celular) */
    fragmentShader: "uniform vec3 top;uniform vec3 bottom;varying float h;void main(){float k=smoothstep(-0.02,0.38,h);float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));gl_FragColor=vec4(mix(bottom,top,k)+(n-0.5)/180.0,1.0);}",
  }))
  scene.add(sky)
  const sunDir = new THREE.Vector3(0.5, 0.62, 0.6).normalize()
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex("rgba(255,240,200,1)", "rgba(255,240,200,0)"), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))
  sunGlow.scale.set(60, 60, 1); sunGlow.position.copy(sunDir).multiplyScalar(100); scene.add(sunGlow)

  /* sol visible: disco, núcleo y halo en el cielo de fondo (el motor lo mueve con la vista) */
  const solTex = glowTex("rgba(255,252,236,1)", "rgba(255,246,210,0)"), haloTex = glowTex("rgba(255,236,190,.55)", "rgba(255,236,190,0)")
  const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: solTex, transparent: true, depthWrite: false, fog: false, toneMapped: false }))
  sunDisc.scale.set(9, 9, 1); scene.add(sunDisc)
  const sunCore = new THREE.Mesh(new THREE.CircleGeometry(2.1, 40), new THREE.MeshBasicMaterial({ color: 0xfffbe8, fog: false, toneMapped: false, transparent: true }))
  scene.add(sunCore)
  const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, fog: false, toneMapped: false }))
  sunHalo.scale.set(34, 34, 1); scene.add(sunHalo)
  const solVisible = { disco: sunDisc, nucleo: sunCore, halo: sunHalo }

  const hemi = new THREE.HemisphereLight(0xdcecf2, 0x56482f, 0.62); scene.add(hemi)
  const sun = new THREE.DirectionalLight(0xfff0d2, 1.05)
  sun.position.copy(sunDir).multiplyScalar(22); sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  const sc = sun.shadow.camera; sc.left = -9; sc.right = 9; sc.top = 11; sc.bottom = -5; sc.near = 4; sc.far = 50
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035
  scene.add(sun); scene.add(sun.target)
  const rim = new THREE.DirectionalLight(0xbfd8ff, 0.28); rim.position.set(-8, 6, -10); scene.add(rim)

  const world = new THREE.Group(); scene.add(world)

  /* océano tranquilo alrededor de la isla, se funde con el horizonte */
  const oceanU = { uTime: { value: 0 }, uSky: skyU.bottom, uBright: { value: 1 }, uSun: { value: sunDir.clone() } }
  const ocean = new THREE.Mesh(new THREE.CircleGeometry(200, 96), new THREE.ShaderMaterial({
    uniforms: oceanU, depthWrite: true,
    vertexShader: "varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.0);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}",
    fragmentShader: [
      "uniform float uTime;uniform vec3 uSky;uniform float uBright;uniform vec3 uSun;varying vec3 wp;",
      "void main(){vec2 p=wp.xz;float t=uTime;",
      " vec3 nr=normalize(vec3(0.05*cos(p.x*0.9+t*0.8)+0.035*cos((p.x+p.y)*0.55+t*0.5)+0.02*cos(p.x*2.3-p.y*1.7+t*1.3),1.0,0.05*cos(p.y*1.1-t*0.6)+0.03*cos((p.x-p.y)*0.8-t*0.7)+0.02*cos(p.y*2.1+p.x*1.4-t*1.1)));",
      " vec3 V=normalize(cameraPosition-wp);float fr=pow(1.0-max(dot(nr,V),0.0),4.0);",
      " float d=length(p-vec2(0.2,-0.1));",
      " vec3 shallow=vec3(0.42,0.82,0.83),deep=vec3(0.13,0.53,0.66);",
      " vec3 col=mix(shallow,deep,smoothstep(5.0,38.0,d));",
      " col=mix(col,uSky,clamp(fr*0.8,0.0,0.8));",
      " vec3 H=normalize(normalize(uSun)+V);float sp=pow(max(dot(nr,H),0.0),220.0);",
      " col+=vec3(1.0,0.97,0.9)*sp*0.8*uBright;",
      " col*=mix(0.74,1.0,smoothstep(1.5,6.2,d));col*=uBright;",
      " float dist=length(cameraPosition-wp);col=mix(col,uSky,smoothstep(45.0,175.0,dist));",
      " gl_FragColor=vec4(col,1.0);}"].join("\n"),
  }))
  ocean.rotation.x = -Math.PI / 2; ocean.position.y = WATER_Y; ocean.renderOrder = -1; scene.add(ocean)

  /* nubes suaves en el fondo: 26 bolitas blancas que se superponen. Se calcula
     la transparencia píxel a píxel (blanco puro) en vez de pintarlas en un canvas:
     en el iPhone el canvas dejaba puntitos de colores en el borde (ver texturaPixeles). */
  const puffTex = (() => {
    const r = rng(55), bolas: [number, number, number][] = []
    for (let i = 0; i < 26; i++) {
      const x = 40 + r() * 176, y = 60 + r() * 30 - Math.abs(x - 128) * 0.12, rad = 18 + r() * 30
      bolas.push([x, y, rad])
    }
    return texturaPixeles(256, 128, (px, py) => {
      let al = 0
      for (const [x, y, rad] of bolas) {
        const d = Math.hypot(px - x, py - y)
        if (d < rad) { const s = 0.55 * (1 - d / rad); al = s + al * (1 - s) } /* se apilan como en el canvas */
      }
      return [255, 255, 255, al]
    })
  })()
  const farClouds: THREE.Sprite[] = []
  for (const q of [[-0.9, 62, 18, 34], [0.35, 80, 26, 44], [1.6, 70, 14, 30], [2.6, 90, 30, 52], [-2.2, 85, 22, 40], [3.6, 75, 12, 28]]) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, fog: false, opacity: 0.95, toneMapped: false }))
    m.position.set(Math.sin(q[0]) * q[1], q[2], -Math.abs(Math.cos(q[0])) * q[1] * 0.6 - q[1] * 0.4); m.scale.set(q[3], q[3] * 0.5, 1); m.renderOrder = -2
    scene.add(m); farClouds.push(m)
  }

  return { renderer, scene, camera, world, skyU, sunDir, sunGlow, solVisible, hemi, sun, oceanU, puffTex, farClouds }
}

export type Escena = ReturnType<typeof crearEscena>
