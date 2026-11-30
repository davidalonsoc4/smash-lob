import { loadRapidAudio, type RapidAudioSettings } from "./rapidAudioSettings"
import { getRapidClips, RAPID_COUNTDOWN_CLIPS, rapidClipUrl, type RapidRecordedVoice } from "./rapidVoiceClips"
export type RapidSpeech = Record<string, string>
let context: AudioContext | null = null, enabledFor: string | null = null, generation = 0
const timers = new Set<ReturnType<typeof setTimeout>>(), sources = new Set<AudioScheduledSourceNode>(), samples = new Map<string, AudioBuffer>()
const clipRequests = new Map<string, Promise<AudioBuffer | null>>()
let loading: Promise<void> | null = null
// What was booked ahead for while the app is out of sight, with the moment each announcement starts.
const booked = new Map<AudioScheduledSourceNode, number>()
let keeper: OscillatorNode | null = null
export function rapidAudioEnabled(id: string) { return enabledFor === id }
function later(callback: () => void, delay: number) { const timer = setTimeout(() => { timers.delete(timer); callback() }, delay); timers.add(timer) }
export function cancelRapidPlayback() { generation++; timers.forEach(clearTimeout); timers.clear(); booked.clear(); keeper = null; sources.forEach((source) => { try { source.stop() } catch {} }); sources.clear(); window.speechSynthesis?.cancel() }
export async function enableRapidAudio(id: string) {
  try {
    const Constructor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Constructor) return false
    if (!context || context.state === "closed") { context = new Constructor(); samples.clear(); clipRequests.clear(); loading = null }
    await context.resume()
    if (context.state !== "running") return false
    enabledFor = id
    if (!loading) {
      const decoder = context
      loading = Promise.all(["en", "es"].flatMap((lang) => [1, 2, 3].map(async (number) => {
        const key = `${lang}-${number}`, response = await fetch(`/audio/tournament/${key}.wav`)
        if (!response.ok) throw new Error("sample_unavailable")
        const buffer = await decoder.decodeAudioData(await response.arrayBuffer())
        if (context === decoder) samples.set(key, buffer)
      }))).then(() => {}).catch(() => { loading = null })
    }
    return true
  } catch { return false }
}
export function suspendRapidAudio() { cancelRapidPlayback(); void context?.suspend().catch(() => {}) }
export function disableRapidAudio() { enabledFor = null; suspendRapidAudio() }
function audible(id: string) { return enabledFor === id && context?.state === "running" && !document.hidden }
function level(settings: RapidAudioSettings) { return settings.intensity === "loud" ? .95 : settings.intensity === "normal" ? .4 : .18 }
function track(source: AudioScheduledSourceNode, gain: GainNode) { sources.add(source); source.onended = () => { sources.delete(source); source.disconnect(); gain.disconnect() } }
function tone(settings: RapidAudioSettings, warning = false, countdown = false, at?: number) {
  const nodes: AudioScheduledSourceNode[] = []
  if (!context) return nodes
  const now = at ?? context.currentTime
  const patterns: Record<RapidAudioSettings["sound"], number[][]> = {
    beep: (countdown ? [0] : [0, .16, .32]).map((offset) => [warning ? 660 : 880, offset, .1, .9]),
    bell: [[1046, 0, .9, .65], [1568, 0, .7, .25]], whistle: [[2400, 0, .55, .8]], gong: [[220, 0, 1.2, .6], [440, 0, .9, .25]],
    chime: [[784, 0, .18, .8], [1046, .2, .18, .8], [1318, .4, .3, .8]],
    horn: [[196, 0, .7, .5], [294, 0, .7, .4]], sonar: [[1200, 0, .3, .8], [1200, .45, .3, .8]],
    arcade: [[523, 0, .1, .8], [659, .12, .1, .8], [784, .24, .1, .8], [1046, .36, .2, .8]],
  }
  const notes = patterns[settings.sound]
  for (const [frequency, offset, duration, strength] of notes) {
    const oscillator = context.createOscillator(), gain = context.createGain(), start = now + offset
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0, start); gain.gain.linearRampToValueAtTime(level(settings) * strength, start + .015); gain.gain.linearRampToValueAtTime(0, start + duration)
    oscillator.connect(gain); gain.connect(context.destination); track(oscillator, gain); oscillator.start(start); oscillator.stop(start + duration + .02); nodes.push(oscillator)
  }
  return nodes
}
function languages(settings: RapidAudioSettings, locale: string) { return settings.language === "both" ? ["en", "es"] : [settings.language === "app" ? locale : settings.language] }
function speechVolume(settings: RapidAudioSettings) { return settings.intensity === "soft" ? .5 : settings.intensity === "normal" ? .8 : 1 }
/** Downloads and decodes one recorded clip once; a failure is forgotten so it can be retried. */
function loadClip(voice: RapidRecordedVoice, clip: string) {
  const decoder = context, key = `${voice}/${clip}`
  if (!decoder) return Promise.resolve(null)
  let request = clipRequests.get(key)
  if (!request) {
    request = (async () => {
      const response = await fetch(rapidClipUrl(voice, clip))
      if (!response.ok) throw new Error("clip_unavailable")
      const buffer = await decoder.decodeAudioData(await response.arrayBuffer())
      if (context === decoder) samples.set(key, buffer)
      return buffer
    })().catch(() => { clipRequests.delete(key); return null })
    clipRequests.set(key, request)
  }
  return request
}
/** Fetches ahead of time the countdown and the given announcements in the chosen voice. */
export async function prepareRapidVoice(settings: RapidAudioSettings, locale: string, texts: readonly RapidSpeech[] = []) {
  const voice = settings.voice
  if (voice === "device" || settings.mode === "tone" || !languages(settings, locale).includes("es")) return
  const clips = new Set([...(settings.countdown ? Object.values(RAPID_COUNTDOWN_CLIPS) : []), ...texts.flatMap((text) => getRapidClips(text.es) ?? [])])
  await Promise.all([...clips].map((clip) => loadClip(voice, clip)))
}
function playBuffer(buffer: AudioBuffer, volume: number, at: number, ended?: () => void) {
  if (!context) return
  const source = context.createBufferSource(), gain = context.createGain()
  source.buffer = buffer; gain.gain.setValueAtTime(volume, context.currentTime); source.connect(gain); gain.connect(context.destination); track(source, gain)
  if (ended) { const release = source.onended; source.onended = (event) => { release?.call(source, event); ended() } }
  source.start(at)
  return source
}
/** Plays the recorded version of a Spanish text, or calls `fallback` when it cannot be heard in full. */
function speakRecorded(id: string, voice: RapidRecordedVoice, clips: string[], settings: RapidAudioSettings, token: number, done: () => void, fallback: () => void) {
  void Promise.all(clips.map((clip) => loadClip(voice, clip))).then((buffers) => {
    if (token !== generation || !audible(id) || !context) return
    if (buffers.some((buffer) => !buffer)) { fallback(); return }
    try {
      let at = context.currentTime
      buffers.forEach((buffer, index) => {
        playBuffer(buffer!, speechVolume(settings), at, index === buffers.length - 1 ? done : undefined)
        at += (buffer!.duration || 0) + .25
      })
    } catch { fallback() }
  })
}
function speak(id: string, text: RapidSpeech, locale: string, settings: RapidAudioSettings, token: number) {
  const langs = languages(settings, locale)
  const next = (index: number) => {
    if (token !== generation || !audible(id) || index >= langs.length) return
    const lang = langs[index]
    let advanced = false
    const done = () => { if (!advanced && token === generation) { advanced = true; if (index + 1 < langs.length) later(() => next(index + 1), 600) } }
    const device = () => {
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return
      const utterance = new SpeechSynthesisUtterance(text[lang] ?? text.es)
      utterance.lang = lang === "eu" ? "eu-ES" : lang === "en" ? "en-GB" : "es-ES"
      const voices = window.speechSynthesis.getVoices()
      utterance.voice = voices.find((voice) => voice.lang.toLowerCase().startsWith(lang) && voice.localService) ?? voices.find((voice) => voice.lang.toLowerCase().startsWith(lang)) ?? null
      if (utterance.voice) utterance.lang = utterance.voice.lang
      utterance.volume = speechVolume(settings)
      utterance.onend = done; utterance.onerror = done
      try { window.speechSynthesis.speak(utterance) } catch { done() }
    }
    const clips = lang === "es" && settings.voice !== "device" ? getRapidClips(text.es) : null
    if (clips && settings.voice !== "device") speakRecorded(id, settings.voice, clips, settings, token, done, device)
    else device()
  }
  next(0)
}
export function playRapidAudio(id: string, text: RapidSpeech, locale: string, warning = false, settings = loadRapidAudio()) {
  if (!audible(id)) return
  cancelRapidPlayback()
  try {
    if (settings.mode !== "voice") tone(settings, warning)
    if (settings.mode !== "tone") { const token = generation; later(() => speak(id, text, locale, settings, token), settings.mode === "both" ? 500 : 0) }
  } catch { /* A device audio failure must not affect the tournament clock. */ }
}
function countdownVoice(number: number, locale: string, settings: RapidAudioSettings) {
  const language = languages(settings, locale)[0]
  const recorded = language === "es" && settings.voice !== "device" ? samples.get(`${settings.voice}/${RAPID_COUNTDOWN_CLIPS[number]}`) : undefined
  const buffer = recorded ?? samples.get(`${language === "es" ? "es" : "en"}-${number}`)
  return settings.mode === "tone" || !buffer ? null : { buffer, volume: recorded ? speechVolume(settings) : level(settings) }
}
export function playRapidCountdown(id: string, number: number, locale: string, settings = loadRapidAudio()) {
  if (!audible(id) || !settings.countdown || !context) return
  cancelRapidPlayback()
  try {
    const voice = countdownVoice(number, locale, settings)
    if (!voice) { tone({ ...settings, sound: "beep" }, false, true); return }
    playBuffer(voice.buffer, voice.volume, 0)
  } catch { /* Countdown is optional; the anchored clock keeps running. */ }
}
/** An announcement still to come, `delay` seconds from now. */
export type RapidBookedCue = { delay: number; text: RapidSpeech; warning?: boolean; count?: number }
/** Drops what was booked and has not started; an announcement already sounding finishes. */
export function cancelRapidBooking() {
  const now = context?.currentTime ?? 0
  booked.forEach((at, source) => { if (at > now) { try { source.stop() } catch {} } })
  booked.clear()
  try { keeper?.stop() } catch {}
  keeper = null
}
/**
 * Books every announcement on the audio clock, which keeps running when page timers do not.
 * Only tones and downloaded clips can be booked: the device voice cannot.
 */
export function bookRapidAudio(id: string, cues: readonly RapidBookedCue[], locale: string, settings = loadRapidAudio()) {
  cancelRapidBooking()
  if (enabledFor !== id || context?.state !== "running" || !cues.length) return
  try {
    const now = context.currentTime
    const voice = settings.voice !== "device" && settings.mode !== "tone" && languages(settings, locale).includes("es") ? settings.voice : null
    let last = now
    for (const cue of cues) {
      const at = now + cue.delay, nodes: AudioScheduledSourceNode[] = []
      if (cue.count) {
        if (!settings.countdown) continue
        const spoken = countdownVoice(cue.count, locale, settings)
        if (spoken) nodes.push(playBuffer(spoken.buffer, spoken.volume, at)!)
        else nodes.push(...tone({ ...settings, sound: "beep" }, false, true, at))
      } else {
        const buffers = voice ? getRapidClips(cue.text.es)?.map((clip) => samples.get(`${voice}/${clip}`)) : undefined
        const spoken = buffers?.every(Boolean) ? buffers as AudioBuffer[] : null
        // Where the voice cannot be booked, a tone still marks the moment.
        if (settings.mode !== "voice" || !spoken) nodes.push(...tone(settings, cue.warning, false, at))
        let start = at + (settings.mode === "both" ? .5 : 0)
        for (const buffer of spoken ?? []) { nodes.push(playBuffer(buffer, speechVolume(settings), start)!); start += (buffer.duration || 0) + .25 }
      }
      nodes.forEach((node) => booked.set(node, at))
      last = Math.max(last, at)
    }
    // Too low and faint to be heard; it keeps the app counted as sounding between rounds.
    const hum = context.createOscillator(), gain = context.createGain()
    hum.frequency.value = 30; gain.gain.setValueAtTime(.004, now); hum.connect(gain); gain.connect(context.destination)
    track(hum, gain); hum.start(now); hum.stop(last + 15); keeper = hum
  } catch { /* Booking is a bonus; the clock keeps running. */ }
}
export function previewRapidAudio(id: string, text: RapidSpeech, locale: string, settings: RapidAudioSettings) {
  if (!audible(id)) return
  cancelRapidPlayback()
  if (!settings.countdown) { playRapidAudio(id, text, locale, true, settings); return }
  playRapidCountdown(id, 3, locale, settings)
  later(() => { playRapidCountdown(id, 2, locale, settings); later(() => { playRapidCountdown(id, 1, locale, settings); later(() => playRapidAudio(id, text, locale, true, settings), 1000) }, 1000) }, 1000)
}
