"use client"

// Phone test, PRE and local only: what each device keeps doing outside the app.
// It decides how the tournament clock can follow the organiser there.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { BackButton } from "@/components/ui/BackButton"
import styles from "@/components/tournament/Tournament.module.css"

const DURATION = 180
const RATE = 22050
const CUES = Array.from({ length: 9 }, (_, index) => ({ number: index + 1, at: (index + 1) * 20 }))

type Test = "A" | "B"
type DocumentPip = { requestWindow(options: { width: number; height: number }): Promise<Window> }
type ExtendedVideo = HTMLVideoElement & { autoPictureInPicture?: boolean; webkitSupportsPresentationMode?: (mode: string) => boolean; webkitSetPresentationMode?: (mode: string) => void; webkitPresentationMode?: string }

const documentPip = () => (window as unknown as { documentPictureInPicture?: DocumentPip }).documentPictureInPicture
const reason = (error: unknown) => error instanceof Error ? `${error.name}: ${error.message}` : String(error)
const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`

function describeDevice() {
  const video = document.createElement("video") as ExtendedVideo
  const yes = (value: unknown) => value ? "sí" : "no"
  const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone
  return [
    `Navegador: ${navigator.userAgent}`,
    `App instalada: ${yes(installed)}`,
    `Ventana flotante de página: ${yes(documentPip())}`,
    `Ventana flotante de vídeo: ${yes(document.pictureInPictureEnabled)}`,
    `Ventana flotante de Safari: ${yes(video.webkitSupportsPresentationMode?.("picture-in-picture"))}`,
    `Sesión de audio: ${yes("audioSession" in navigator)}`,
    `Controles multimedia: ${yes("mediaSession" in navigator)}`,
    `Pantalla encendida: ${yes("wakeLock" in navigator)}`,
  ].join("\n")
}
const never = () => () => {}
const noDevice = () => ""

// Asks the system to treat the alerts as media, so silence switches and locks respect them.
function askForPlayback(log: (text: string) => void) {
  const audioSession = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
  if (!audioSession) return
  try { audioSession.type = "playback" } catch (error) { log(`Sesión de audio rechazada · ${reason(error)}`) }
}

function toWav(samples: Float32Array, rate: number) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const text = (offset: number, value: string) => { for (let index = 0; index < value.length; index++) view.setUint8(offset + index, value.charCodeAt(index)) }
  text(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); text(8, "WAVE"); text(12, "fmt ")
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, "data"); view.setUint32(40, samples.length * 2, true)
  for (let index = 0; index < samples.length; index++) view.setInt16(44 + index * 2, Math.max(-1, Math.min(1, samples[index])) * 0x7fff, true)
  return new Blob([view.buffer], { type: "audio/wav" })
}

function drawClock(canvas: HTMLCanvasElement, time: string, label: string) {
  const paint = canvas.getContext("2d")
  if (!paint) return
  paint.fillStyle = "#0b1220"; paint.fillRect(0, 0, canvas.width, canvas.height)
  paint.textAlign = "center"; paint.textBaseline = "middle"
  paint.fillStyle = "#a8c0e0"; paint.font = "700 24px system-ui, sans-serif"; paint.fillText(label, canvas.width / 2, 40)
  paint.fillStyle = "#ffffff"; paint.font = "900 84px system-ui, sans-serif"; paint.fillText(time, canvas.width / 2, 112)
}

export function TimerLab() {
  const device = useSyncExternalStore(never, describeDevice, noDevice)
  const [entries, setEntries] = useState<string[]>([])
  const [track, setTrack] = useState("")
  const [run, setRun] = useState<{ test: Test; startedAt: number } | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [copied, setCopied] = useState(false)
  const clips = useRef<ArrayBuffer[]>([])
  const context = useRef<AudioContext | null>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const floating = useRef<Window | null>(null)
  const log = useCallback((text: string) => setEntries((list) => [...list, `${new Date().toLocaleTimeString("es-ES")} · ${text}`]), [])

  // Everything is prepared beforehand: playing and floating must happen inside the tap.
  useEffect(() => {
    let active = true, url = ""
    void (async () => {
      try {
        const files = await Promise.all(CUES.map(async (cue) => {
          const response = await fetch(`/audio/tournament/voices/theo/ronda-${cue.number}.mp3`)
          if (!response.ok) throw new Error(`audio ${response.status}`)
          return response.arrayBuffer()
        }))
        const offline = new OfflineAudioContext(1, RATE * (DURATION + 4), RATE)
        const buffers = await Promise.all(files.map((file) => offline.decodeAudioData(file.slice(0))))
        buffers.forEach((buffer, index) => { const source = offline.createBufferSource(); source.buffer = buffer; source.connect(offline.destination); source.start(CUES[index].at) })
        const rendered = await offline.startRendering()
        if (!active) return
        url = URL.createObjectURL(toWav(rendered.getChannelData(0), RATE))
        clips.current = files; setTrack(url)
      } catch (error) { if (active) log(`No se ha podido preparar el audio · ${reason(error)}`) }
    })()
    return () => { active = false; if (url) URL.revokeObjectURL(url) }
  }, [log])

  useEffect(() => {
    const element = video.current as ExtendedVideo | null, surface = canvas.current
    if (!element || !surface) return
    drawClock(surface, clock(DURATION), "Prueba")
    const stream = surface.captureStream?.(5)
    if (!stream) return
    element.srcObject = stream; element.muted = true; element.autoPictureInPicture = true
    void element.play().catch(() => {})
    const entered = () => log("Ventana flotante abierta")
    const left = () => log("Ventana flotante cerrada")
    const safari = () => log(`Safari cambia la ventana a «${element.webkitPresentationMode}»`)
    element.addEventListener("enterpictureinpicture", entered)
    element.addEventListener("leavepictureinpicture", left)
    element.addEventListener("webkitpresentationmodechanged", safari)
    // Probes whether the system offers to float it on its own when the app is left.
    try {
      navigator.mediaSession?.setActionHandler("enterpictureinpicture" as MediaSessionAction, () => {
        log("El sistema pide la ventana flotante al salir")
        void element.requestPictureInPicture?.().catch((error) => log(`Ventana automática rechazada · ${reason(error)}`))
      })
    } catch { /* Not every browser knows this action. */ }
    return () => {
      element.removeEventListener("enterpictureinpicture", entered)
      element.removeEventListener("leavepictureinpicture", left)
      element.removeEventListener("webkitpresentationmodechanged", safari)
      try { navigator.mediaSession?.setActionHandler("enterpictureinpicture" as MediaSessionAction, null) } catch { /* Same as above. */ }
      stream.getTracks().forEach((item) => item.stop())
      floating.current?.close()
    }
  }, [log])

  useEffect(() => {
    const visibility = () => log(document.hidden ? "Has salido de la app o bloqueado la pantalla" : `Has vuelto a la app${context.current ? ` · motor de sonido ${context.current.state}` : ""}${audio.current && !audio.current.paused ? ` · pista en el segundo ${Math.round(audio.current.currentTime)}` : ""}`)
    const frozen = () => log("El sistema congela la página")
    const thawed = () => log("El sistema reanuda la página")
    document.addEventListener("visibilitychange", visibility); document.addEventListener("freeze", frozen); document.addEventListener("resume", thawed)
    return () => { document.removeEventListener("visibilitychange", visibility); document.removeEventListener("freeze", frozen); document.removeEventListener("resume", thawed) }
  }, [log])

  const stop = useCallback(() => {
    void context.current?.close().catch(() => {}); context.current = null
    audio.current?.pause()
    setRun(null); setElapsed(0)
  }, [])
  useEffect(() => stop, [stop])

  // One ticker draws the window and notices when the system stopped the page.
  useEffect(() => {
    let last = Date.now()
    const tick = () => {
      const now = Date.now()
      if (run && now - last > 2500) log(`La página estuvo parada ${Math.round((now - last) / 1000)} s`)
      last = now
      const seconds = run ? Math.floor((now - run.startedAt) / 1000) : 0
      const time = clock(Math.max(0, DURATION - seconds)), next = CUES.find((cue) => cue.at > seconds)
      const label = !run ? "Prueba" : next ? `Prueba ${run.test} · viene Ronda ${next.number}` : `Prueba ${run.test} · fin`
      if (canvas.current) drawClock(canvas.current, time, label)
      const view = floating.current?.document.getElementById("lab-clock")
      if (view) view.textContent = time
      if (!run) return
      setElapsed(seconds)
      if (run.test === "B" && "mediaSession" in navigator) {
        try { navigator.mediaSession.setPositionState({ duration: DURATION + 4, position: Math.min(seconds, DURATION + 4), playbackRate: 1 }) } catch { /* Position is optional. */ }
      }
      if (seconds >= DURATION + 4) { log(`Prueba ${run.test} terminada`); stop() }
    }
    const timer = window.setInterval(tick, 500)
    return () => window.clearInterval(timer)
  }, [run, log, stop])

  function begin(test: Test) {
    setElapsed(0); setRun({ test, startedAt: Date.now() }); log(`Empieza la prueba ${test}`)
  }
  async function startScheduled() {
    stop(); askForPlayback(log)
    try {
      const engine = new AudioContext()
      context.current = engine
      engine.onstatechange = () => log(`Motor de sonido: ${engine.state}`)
      void engine.resume()
      const buffers = await Promise.all(clips.current.map((file) => engine.decodeAudioData(file.slice(0))))
      if (context.current !== engine) return
      const base = engine.currentTime
      buffers.forEach((buffer, index) => {
        const source = engine.createBufferSource()
        source.buffer = buffer; source.connect(engine.destination)
        source.onended = () => { if (context.current === engine) log(`A: el móvil da por reproducido «Ronda ${CUES[index].number}»`) }
        source.start(base + CUES[index].at)
      })
      begin("A")
    } catch (error) { log(`La prueba A no ha podido empezar · ${reason(error)}`) }
  }
  function startTrack() {
    stop(); askForPlayback(log)
    const element = audio.current
    if (!element) return
    element.currentTime = 0
    element.play().then(() => {
      begin("B")
      if ("mediaSession" in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: "Prueba del contador", artist: "Smash & Lob" })
    }, (error) => log(`La prueba B no ha podido empezar · ${reason(error)}`))
  }
  async function openWindow() {
    const element = video.current as ExtendedVideo | null
    try {
      const pip = documentPip()
      if (pip) {
        const view = await pip.requestWindow({ width: 260, height: 150 })
        floating.current = view
        view.document.body.setAttribute("style", "margin:0;display:grid;place-items:center;height:100vh;background:#0b1220;color:#fff;font:900 56px system-ui,sans-serif")
        const text = view.document.createElement("div")
        text.id = "lab-clock"; text.textContent = clock(Math.max(0, DURATION - elapsed))
        view.document.body.append(text)
        view.addEventListener("pagehide", () => { floating.current = null; log("Ventana flotante cerrada") })
        log("Ventana flotante abierta")
        return
      }
      if (!element) return
      void element.play().catch(() => {})
      if (document.pictureInPictureEnabled && element.requestPictureInPicture) await element.requestPictureInPicture()
      else if (element.webkitSupportsPresentationMode?.("picture-in-picture")) element.webkitSetPresentationMode?.("picture-in-picture")
      else log("Este navegador no ofrece ventana flotante")
    } catch (error) { log(`La ventana flotante no se ha abierto · ${reason(error)}`) }
  }
  const report = [device, "", ...entries].join("\n")
  async function copy() {
    try { await navigator.clipboard.writeText(report); setCopied(true) } catch (error) { log(`No se ha podido copiar · ${reason(error)}`) }
  }

  return <div className={`${styles.theme} compact-page space-y-4`}>
    <header className="app-page-header"><BackButton fallbackHref="/settings/sounds" label="Volver" /><h1 className="type-page-title mt-0.5 font-black">Prueba en segundo plano</h1><p className={styles.help}>Solo en PRE. Sirve para saber qué sigue funcionando en este móvil al salir de la app.</p></header>
    <section className={`${styles.panel} space-y-2 p-3`}>
      <h2 className="type-panel-title font-black">Cómo probar</h2>
      <ol className={`${styles.help} list-decimal space-y-1 pl-5`}>
        <li>Sube el volumen y empieza la prueba A. Cada 20 segundos oirás «Ronda 1», «Ronda 2»… hasta la 9.</li>
        <li>Nada más empezar, vete a otra app. Apunta qué números oyes.</li>
        <li>Repite la prueba A bloqueando la pantalla.</li>
        <li>Haz lo mismo con la prueba B.</li>
        <li>Con música puesta, mira si se corta o baja al sonar los avisos.</li>
        <li>Empieza una prueba, abre la ventana flotante y sal de la app: ¿se ve y sigue contando?</li>
        <li>Vuelve, copia el informe y envíalo junto con lo que has oído.</li>
      </ol>
    </section>
    <section className={`${styles.panel} space-y-3 p-3`}>
      <p className={styles.liveDigits} role="timer" aria-label="Tiempo de la prueba">{clock(Math.max(0, DURATION - elapsed))}</p>
      <p className={styles.help} role="status">{run ? `Prueba ${run.test} en marcha.` : track ? "Lista para empezar." : "Preparando el audio…"}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={styles.primary} disabled={!track} onClick={() => void startScheduled()}>Empezar prueba A</button>
        <button type="button" className={styles.primary} disabled={!track} onClick={startTrack}>Empezar prueba B</button>
        <button type="button" className={styles.secondary} onClick={() => void openWindow()}>Abrir ventana flotante</button>
        <button type="button" className={styles.secondary} disabled={!run} onClick={() => { stop(); log("Prueba parada") }}>Parar</button>
      </div>
      <video ref={video} className="w-full rounded-xl" playsInline muted aria-label="Vista de la ventana flotante" />
      <canvas ref={canvas} width={320} height={180} hidden />
      <audio ref={audio} src={track || undefined} preload="auto" onPause={() => { if (run?.test === "B") log(`La pista se ha pausado en el segundo ${Math.round(audio.current?.currentTime ?? 0)}`) }} onPlay={() => { if (run?.test === "B") log("La pista sigue sonando") }} />
    </section>
    <section className={`${styles.panel} space-y-2 p-3`}>
      <h2 className="type-panel-title font-black">Informe</h2>
      <button type="button" className={`${styles.secondary} w-full`} onClick={() => void copy()}>{copied ? "Informe copiado" : "Copiar informe"}</button>
      <textarea className={`${styles.field} min-h-48 w-full`} style={{ fontSize: ".75rem", fontWeight: 500 }} aria-label="Informe de la prueba" readOnly value={report} />
    </section>
  </div>
}
