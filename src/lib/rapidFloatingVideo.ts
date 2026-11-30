// The tournament clock drawn into a video: what a phone lets float over other apps.
// A floating window opens only from a tap; leaving the app from full screen floats by itself.

export type RapidFloatingFrame = { label: string; time: string }
type Stage = { video: HTMLVideoElement; canvas: HTMLCanvasElement; picture: MediaStream; engine: AudioContext | null }
type Frame = () => RapidFloatingFrame | null

const HIDDEN = "position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none"
const SHOWN = "background:#0b1220;object-fit:contain"
let stage: Stage | null = null
let frame: Frame = () => null
let ticker: number | undefined

export function canFloatRapidWindow() { return Boolean(document.pictureInPictureEnabled && HTMLCanvasElement.prototype.captureStream) }
export function canShowRapidFullscreen() { return Boolean(document.fullscreenEnabled && HTMLCanvasElement.prototype.captureStream) }

function paint() {
  const content = frame()
  // The tournament is no longer followed: nothing is left to show.
  if (!content) { closeRapidFloating(); return }
  const surface = stage?.canvas, brush = surface?.getContext("2d")
  if (!surface || !brush) return
  brush.fillStyle = "#0b1220"; brush.fillRect(0, 0, surface.width, surface.height)
  brush.textAlign = "center"; brush.textBaseline = "middle"
  brush.fillStyle = "#a8c0e0"; brush.font = "700 48px system-ui, sans-serif"; brush.fillText(content.label, surface.width / 2, 80, surface.width - 32)
  brush.fillStyle = "#ffffff"; brush.font = "900 184px system-ui, sans-serif"; brush.fillText(content.time, surface.width / 2, 228, surface.width - 32)
}

function shown() { return Boolean(stage && (document.pictureInPictureElement === stage.video || document.fullscreenElement === stage.video)) }

// Back to a silent, unseen video once it neither floats nor fills the screen.
function settle() {
  if (!stage || shown()) return
  window.clearInterval(ticker); ticker = undefined
  const { video, picture, engine } = stage
  video.style.cssText = HIDDEN
  if (engine) { stage.engine = null; void engine.close().catch(() => {}); video.muted = true; video.srcObject = picture; void video.play().catch(() => {}) }
}

/** Builds the video before any tap: a floating window can only open if it is already playing. */
export function prepareRapidFloating(next: Frame) {
  frame = next
  if (stage || (!canFloatRapidWindow() && !canShowRapidFullscreen())) return
  const canvas = document.createElement("canvas"), video = document.createElement("video")
  canvas.width = 640; canvas.height = 360
  const picture = canvas.captureStream?.(5)
  if (!picture) return
  video.muted = true; video.playsInline = true; video.tabIndex = -1; video.srcObject = picture
  video.setAttribute("aria-hidden", "true"); video.setAttribute("data-floating-video", ""); video.style.cssText = HIDDEN
  // Playback keeps reporting while page timers are slowed down.
  video.addEventListener("timeupdate", () => { if (shown()) paint() })
  video.addEventListener("leavepictureinpicture", () => settle())
  // A live clock has no pause: the system's pause button must not freeze it.
  video.addEventListener("pause", () => { if (shown()) void video.play().catch(() => {}) })
  document.addEventListener("fullscreenchange", () => settle())
  document.body.append(video)
  stage = { video, canvas, picture, engine: null }
  paint()
  void video.play().catch(() => {})
}

function start() {
  window.clearInterval(ticker)
  ticker = window.setInterval(paint, 500)
  paint()
}

export async function openRapidWindow() {
  if (!stage) return false
  const { video } = stage
  try {
    start()
    void video.play().catch(() => {})
    if (video.readyState < 1) await new Promise((resolve) => video.addEventListener("loadedmetadata", resolve, { once: true }))
    await video.requestPictureInPicture()
    return true
  } catch { settle(); return false }
}

export async function openRapidFullscreen() {
  if (!stage) return false
  const { video, picture } = stage
  try {
    // Phones float a full-screen video on leaving only while it plays with sound: a hum too faint to hear.
    if (!stage.engine) {
      const engine = new AudioContext(), output = engine.createMediaStreamDestination()
      const hum = engine.createOscillator(), level = engine.createGain()
      hum.frequency.value = 30; level.gain.value = .004; hum.connect(level); level.connect(output); hum.start()
      void engine.resume()
      stage.engine = engine
      video.srcObject = new MediaStream([...picture.getVideoTracks(), ...output.stream.getAudioTracks()])
      video.muted = false
    }
    start()
    video.style.cssText = SHOWN
    void video.play().catch(() => {})
    await video.requestFullscreen()
    return true
  } catch { settle(); return false }
}

export function closeRapidFloating() {
  if (!stage) return
  if (document.pictureInPictureElement === stage.video) void document.exitPictureInPicture().catch(() => {})
  if (document.fullscreenElement === stage.video) void document.exitFullscreen().catch(() => {})
  window.clearInterval(ticker); ticker = undefined
}
