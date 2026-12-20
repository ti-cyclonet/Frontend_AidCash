/**
 * Grabadora del dictado para donde el reconocimiento de voz del navegador no
 * sirve: la app de iPhone (WKWebView) y Kiri instalado en la pantalla de
 * inicio del iPhone responden "service-not-allowed" aunque el micrófono tenga
 * permiso. Ahí se graba el audio y la IA de Kiri lo escucha directamente
 * (Gemini entiende el audio: acentos, "luca", "palo", nombres propios).
 *
 * También da el nivel de la voz en vivo (0..1) para animar la pantalla y
 * termina sola cuando la persona deja de hablar.
 */

export interface Grabacion {
  /** Termina y entrega el audio (null si no se grabó nada) */
  detener: () => Promise<{ base64: string; mimeType: string } | null>
  /** Termina sin entregar nada */
  cancelar: () => void
}

/** ¿Se puede grabar audio en este navegador? */
export function puedeGrabar(): boolean {
  return typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof window.MediaRecorder !== "undefined"
}

/**
 * ¿Conviene grabar en vez de usar el reconocimiento del navegador?
 * En iPhone dentro de la app (Capacitor) o instalada como app, el
 * reconocimiento del navegador no funciona.
 */
export function debeGrabar(): boolean {
  if (typeof window === "undefined" || !puedeGrabar()) return false
  const w = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean }; SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }
  const sinReconocimiento = !(w.SpeechRecognition || w.webkitSpeechRecognition)
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  const nativa = !!w.Capacitor?.isNativePlatform?.()
  const instalada = (navigator as unknown as { standalone?: boolean }).standalone === true || window.matchMedia?.("(display-mode: standalone)").matches
  return sinReconocimiento || (ios && (nativa || instalada))
}

function tipoAudio(): string {
  const opciones = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac", "audio/ogg;codecs=opus"]
  return opciones.find(t => MediaRecorder.isTypeSupported?.(t)) ?? ""
}

function aBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "")
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

/**
 * Empieza a grabar. Llama a `onNivel` ~20 veces por segundo con el volumen
 * (0..1) y a `onSilencio` cuando la persona habló y luego calló ~2,2 s.
 * Lanza un error con `name === "NotAllowedError"` si no hay permiso.
 */
export async function iniciarGrabacion(opts: { onNivel?: (n: number) => void; onSilencio?: () => void; maxMs?: number } = {}): Promise<Grabacion> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  const mime = tipoAudio()
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined)
  const trozos: Blob[] = []
  rec.ondataavailable = e => { if (e.data.size) trozos.push(e.data) }

  // Nivel de la voz para la animación y para saber cuándo calló
  let ctx: AudioContext | null = null
  let raf = 0
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    ctx = new AC()
    const fuente = ctx.createMediaStreamSource(stream)
    const analizador = ctx.createAnalyser()
    analizador.fftSize = 512
    fuente.connect(analizador)
    const datos = new Uint8Array(analizador.fftSize)
    let hablo = false
    let desdeSilencio = 0
    let ultimo = performance.now()
    let ultimoAviso = 0
    const paso = (t: number) => {
      analizador.getByteTimeDomainData(datos)
      let suma = 0
      for (let i = 0; i < datos.length; i++) { const v = (datos[i] - 128) / 128; suma += v * v }
      const nivel = Math.min(1, Math.sqrt(suma / datos.length) * 4)
      const dt = t - ultimo
      ultimo = t
      if (nivel > 0.12) { hablo = true; desdeSilencio = 0 } else if (hablo) desdeSilencio += dt
      if (hablo && desdeSilencio > 2200) { opts.onSilencio?.(); hablo = false }
      if (t - ultimoAviso > 50) { opts.onNivel?.(nivel); ultimoAviso = t }
      raf = requestAnimationFrame(paso)
    }
    raf = requestAnimationFrame(paso)
  } catch { /* sin nivel: igual graba */ }

  const maximo = setTimeout(() => opts.onSilencio?.(), opts.maxMs ?? 60000)
  rec.start(250)

  const apagar = () => {
    clearTimeout(maximo)
    cancelAnimationFrame(raf)
    stream.getTracks().forEach(t => t.stop())
    ctx?.close().catch(() => {})
  }

  return {
    detener: () => new Promise(resolve => {
      if (rec.state === "inactive") { apagar(); resolve(null); return }
      rec.onstop = async () => {
        apagar()
        const blob = new Blob(trozos, { type: rec.mimeType || mime || "audio/webm" })
        if (blob.size < 1500) { resolve(null); return }
        try {
          resolve({ base64: await aBase64(blob), mimeType: (blob.type || "audio/webm").split(";")[0] })
        } catch { resolve(null) }
      }
      try { rec.stop() } catch { apagar(); resolve(null) }
    }),
    cancelar: () => {
      rec.onstop = null
      try { if (rec.state !== "inactive") rec.stop() } catch { /* ya paró */ }
      apagar()
    },
  }
}
