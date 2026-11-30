// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { DEFAULT_RAPID_AUDIO, loadRapidAudio, parseRapidAudio, saveRapidAudio } from "@/lib/rapidAudioSettings"
import { getRapidClips, RAPID_COUNTDOWN_CLIPS, RAPID_VOICE_MAX_NUMBER, RAPID_VOICES, rapidClipUrl } from "@/lib/rapidVoiceClips"
import { buildRapidCues, getRapidCueAnnouncement } from "@/lib/rapidTournamentTiming"

let audio: typeof import("@/lib/rapidTournamentAudio")
const spoken: SpeechSynthesisUtterance[] = [], gains: number[] = [], played = vi.fn(), stop = vi.fn(), cancel = vi.fn()
const starts = () => played.mock.calls.map(([at]) => at as number)
const voices = [{ voiceURI: "es-test", lang: "es-ES", localService: true }, { voiceURI: "en-test", lang: "en-GB", localService: true }]
class AudioStub {
  state = "suspended"; currentTime = 0; destination = {}
  async resume() { this.state = "running" }
  async suspend() { this.state = "suspended" }
  createOscillator() { return { frequency: { value: 0 }, connect() {}, disconnect() {}, start: played, stop, onended: null } }
  createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime(value: number) { gains.push(value) } }, connect() {}, disconnect() {} } }
  async decodeAudioData() { return {} }
  createBufferSource() { return { connect() {}, disconnect() {}, start: played, stop, buffer: null, onended: null } }
}
describe("rapid tournament audio preferences and sequencing", () => {
  beforeEach(async () => {
    vi.useFakeTimers(); vi.resetModules(); spoken.length = 0; gains.length = 0; played.mockClear(); stop.mockClear(); cancel.mockClear(); localStorage.clear()
    Object.defineProperty(document, "hidden", { value: false, configurable: true })
    vi.stubGlobal("AudioContext", AudioStub)
    vi.stubGlobal("SpeechSynthesisUtterance", class { text: string; constructor(text: string) { this.text = text } })
    vi.stubGlobal("speechSynthesis", { getVoices: () => voices, cancel, speak: (utterance: SpeechSynthesisUtterance) => spoken.push(utterance) })
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })))
    audio = await import("@/lib/rapidTournamentAudio")
    await audio.enableRapidAudio("tournament")
    await vi.runAllTimersAsync()
  })
  afterEach(() => { audio.disableRapidAudio(); vi.useRealTimers(); vi.unstubAllGlobals() })
  it("validates stored choices and recovers from corrupt or unavailable storage", () => {
    expect(parseRapidAudio({ sound: "invalid", intensity: 99, countdown: "true" })).toEqual(DEFAULT_RAPID_AUDIO)
    saveRapidAudio({ ...DEFAULT_RAPID_AUDIO, language: "both", sound: "gong", countdown: false })
    expect(loadRapidAudio()).toMatchObject({ language: "both", sound: "gong", countdown: false })
    expect(parseRapidAudio({ sound: "sonar", voiceEs: "old-device-voice", voiceEn: "old-voice" })).toEqual({ ...DEFAULT_RAPID_AUDIO, sound: "sonar" })
    localStorage.setItem("smash-lob:rapid-audio:v1", "{")
    expect(loadRapidAudio()).toEqual(DEFAULT_RAPID_AUDIO)
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw Error("blocked") })
    expect(loadRapidAudio()).toEqual(DEFAULT_RAPID_AUDIO)
  })
  it("speaks English then Spanish after completion and a 600 ms pause, using automatic device voices", async () => {
    const settings = { ...DEFAULT_RAPID_AUDIO, mode: "voice" as const, language: "both" as const }
    audio.playRapidAudio("tournament", { en: "Round three starts", es: "Comienza la ronda tres" }, "es", false, settings)
    await vi.advanceTimersByTimeAsync(0)
    expect(spoken).toHaveLength(1); expect(spoken[0]).toMatchObject({ lang: "en-GB", voice: voices[1], volume: 1 })
    await vi.advanceTimersByTimeAsync(2000); expect(spoken).toHaveLength(1)
    spoken[0].onend?.call(spoken[0], new Event("end") as SpeechSynthesisEvent)
    await vi.advanceTimersByTimeAsync(599); expect(spoken).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1); expect(spoken[1]).toMatchObject({ lang: "es-ES", text: "Comienza la ronda tres", voice: voices[0] })
  })
  it("cancels the second language when muted, hidden, or replaced by a new cue", async () => {
    for (const action of ["mute", "hidden", "new"] as const) {
      await audio.enableRapidAudio("tournament"); spoken.length = 0
      Object.defineProperty(document, "hidden", { value: false, configurable: true })
      audio.playRapidAudio("tournament", { en: "First", es: "Second" }, "es", false, { ...DEFAULT_RAPID_AUDIO, mode: "voice", language: "both" })
      await vi.advanceTimersByTimeAsync(0); spoken[0].onend?.call(spoken[0], new Event("end") as SpeechSynthesisEvent)
      if (action === "mute") audio.disableRapidAudio()
      else if (action === "hidden") { Object.defineProperty(document, "hidden", { value: true, configurable: true }); audio.suspendRapidAudio() }
      else audio.playRapidAudio("tournament", { es: "Replacement" }, "es", false, { ...DEFAULT_RAPID_AUDIO, mode: "voice" })
      await vi.advanceTimersByTimeAsync(2000)
      expect(spoken.map((item) => item.text)).not.toContain("Second")
    }
  })
  it("supports all eight sounds, stronger bounded gain, tone-only and voice-only modes", async () => {
    for (const sound of ["beep", "bell", "whistle", "gong", "chime", "horn", "sonar", "arcade"] as const) {
      played.mockClear(); audio.playRapidAudio("tournament", { es: "Test" }, "es", false, { ...DEFAULT_RAPID_AUDIO, mode: "tone", sound })
      expect(played).toHaveBeenCalled(); expect(spoken).toHaveLength(0)
    }
    expect(Math.max(...gains)).toBeGreaterThan(.18); expect(Math.max(...gains)).toBeLessThan(1)
    played.mockClear(); audio.playRapidCountdown("tournament", 3, "es", { ...DEFAULT_RAPID_AUDIO, mode: "tone" }); expect(played).toHaveBeenCalledTimes(1)
    played.mockClear(); audio.playRapidAudio("tournament", { es: "Test" }, "es", false, { ...DEFAULT_RAPID_AUDIO, mode: "voice" })
    await vi.advanceTimersByTimeAsync(0); expect(played).not.toHaveBeenCalled(); expect(spoken[0].voice).toEqual(voices[0])
  })
  it("previews three prepared numbers before the message and cancels pending preview steps", async () => {
    played.mockClear(); audio.previewRapidAudio("tournament", { es: "Test" }, "es", { ...DEFAULT_RAPID_AUDIO, mode: "voice" })
    expect(played).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2000); expect(played).toHaveBeenCalledTimes(3); expect(spoken).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(1001); expect(spoken[0].text).toBe("Test")
    spoken.length = 0; audio.previewRapidAudio("tournament", { es: "Cancelled" }, "es", DEFAULT_RAPID_AUDIO)
    audio.disableRapidAudio(); await vi.advanceTimersByTimeAsync(5000); expect(spoken).toHaveLength(0)
  })
  it("records every Spanish announcement a tournament can make, up to thirty rounds or minutes", () => {
    for (const config of [
      { rounds: 30, roundMinutes: 16, transitionMinutes: 0, preparationMinutes: 2 },
      { rounds: 4, roundMinutes: 16, transitionMinutes: 1, preparationMinutes: 30 },
      { rounds: 4, roundMinutes: 16, transitionMinutes: 3, preparationMinutes: 5, generalBreakAfterRound: 2, generalBreakMinutes: 15 },
    ]) {
      for (const cue of buildRapidCues("2026-11-29T10:00:00.000Z", false, config)) {
        const { source, number } = getRapidCueAnnouncement(cue, config)
        const text = source.replace("{}", String(number ?? ""))
        expect(getRapidClips(text), text).not.toBeNull()
      }
    }
    expect(getRapidClips("Fin de ronda. Termina el punto en juego. Comienza la ronda 3")).toEqual(["fin-ronda", "ronda-3"])
    expect(getRapidClips("Fin de ronda. Termina el punto en juego. Descanso y cambio: 15 minutos.")).toEqual(["fin-ronda", "descanso-15"])
    expect(getRapidClips("Prueba de sonido. Quedan dos minutos.")).toEqual(["prueba", "quedan-dos"])
    expect(getRapidClips("Avisos sonoros activados")).toEqual(["avisos-activados"])
    expect(getRapidClips("Comienza la ronda 31")).toBeNull()
    expect(getRapidClips("Quedan dos minutos y algo más")).toBeNull()
  })
  it("ships every recorded clip for each voice, with a countdown that fits inside a second", () => {
    const series = ["ronda", "cambio", "descanso", "calentamiento"].flatMap((name) => Array.from({ length: RAPID_VOICE_MAX_NUMBER }, (_, index) => `${name}-${index + 1}`))
    const clips = ["preparacion", "quedan-dos", "avisos-activados", "prueba", "tres", "dos", "uno", "fin-ronda", "fin-torneo", ...series]
    for (const voice of RAPID_VOICES) {
      expect(readdirSync(`public/audio/tournament/voices/${voice}`).sort()).toEqual(clips.map((clip) => `${clip}.mp3`).sort())
      for (const clip of clips) {
        const mp3 = readFileSync(`public${rapidClipUrl(voice, clip)}`)
        expect(mp3.toString("ascii", 0, 3), `${voice}/${clip}`).toBe("ID3")
        expect(mp3.length, `${voice}/${clip}`).toBeGreaterThan(2000)
        // 64 kbit/s mono, so one second is about 8000 bytes.
        if (Object.values(RAPID_COUNTDOWN_CLIPS).includes(clip)) expect(mp3.length, `${voice}/${clip}`).toBeLessThan(8000)
      }
    }
  })
  it("plays the chosen recorded voice for Spanish and keeps the device voice for English", async () => {
    vi.mocked(fetch).mockClear(); played.mockClear()
    const settings = { ...DEFAULT_RAPID_AUDIO, mode: "voice" as const, language: "both" as const, voice: "olivia" as const }
    audio.playRapidAudio("tournament", { en: "Round 3 starts", es: "Comienza la ronda 3" }, "es", false, settings)
    await vi.advanceTimersByTimeAsync(0)
    expect(spoken).toHaveLength(1); expect(fetch).not.toHaveBeenCalled()
    spoken[0].onend?.call(spoken[0], new Event("end") as SpeechSynthesisEvent)
    await vi.advanceTimersByTimeAsync(600)
    expect(fetch).toHaveBeenCalledWith("/audio/tournament/voices/olivia/ronda-3.mp3")
    expect(played).toHaveBeenCalledTimes(1); expect(spoken).toHaveLength(1)
  })
  it("uses the recorded countdown once prepared, without downloading it twice", async () => {
    vi.mocked(fetch).mockClear(); played.mockClear()
    await audio.prepareRapidVoice(DEFAULT_RAPID_AUDIO, "es", [{ es: "Quedan dos minutos" }])
    await audio.prepareRapidVoice(DEFAULT_RAPID_AUDIO, "es", [{ es: "Quedan dos minutos" }])
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url).sort()).toEqual(["dos", "quedan-dos", "tres", "uno"].map((clip) => `/audio/tournament/voices/theo/${clip}.mp3`))
    audio.playRapidCountdown("tournament", 3, "es", DEFAULT_RAPID_AUDIO)
    expect(played).toHaveBeenCalledTimes(1); expect(gains).toHaveLength(0)
  })
  it("downloads nothing when no recorded voice would be heard", async () => {
    vi.mocked(fetch).mockClear()
    for (const [settings, locale] of [[{ ...DEFAULT_RAPID_AUDIO, voice: "device" as const }, "es"], [{ ...DEFAULT_RAPID_AUDIO, mode: "tone" as const }, "es"], [DEFAULT_RAPID_AUDIO, "eu"]] as const) await audio.prepareRapidVoice(settings, locale, [{ es: "Quedan dos minutos" }])
    expect(fetch).not.toHaveBeenCalled()
  })
  it("falls back to the device voice when a recorded clip cannot be loaded, and retries it later", async () => {
    vi.mocked(fetch).mockClear()
    vi.mocked(fetch).mockResolvedValueOnce({ ok: false } as Response)
    const settings = { ...DEFAULT_RAPID_AUDIO, mode: "voice" as const }
    audio.playRapidAudio("tournament", { es: "Quedan dos minutos" }, "es", false, settings)
    await vi.advanceTimersByTimeAsync(0)
    expect(spoken.map((item) => item.text)).toEqual(["Quedan dos minutos"])
    spoken.length = 0; audio.playRapidAudio("tournament", { es: "Quedan dos minutos" }, "es", false, settings)
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch).toHaveBeenCalledTimes(2); expect(spoken).toHaveLength(0)
  })
  it("books what is still to come on the audio clock while the app is out of sight", async () => {
    const settings = { ...DEFAULT_RAPID_AUDIO, language: "es" as const }
    const cues: import("@/lib/rapidTournamentAudio").RapidBookedCue[] = [{ delay: 1, count: 3, text: {} }, { delay: 4, text: { es: "Comienza la ronda 2" } }, { delay: 600, warning: true, text: { es: "Quedan dos minutos" } }]
    await audio.prepareRapidVoice(settings, "es", cues.filter((cue) => !cue.count).map((cue) => cue.text))
    Object.defineProperty(document, "hidden", { value: true, configurable: true })
    played.mockClear(); stop.mockClear()
    audio.bookRapidAudio("tournament", cues, "es", settings)
    // Countdown clip; then three beeps and the voice half a second later for each message; then the faint hum.
    expect(starts().map((at) => Math.round(at * 100) / 100)).toEqual([1, 4, 4.16, 4.32, 4.5, 600, 600.16, 600.32, 600.5, 0])
    expect(spoken).toHaveLength(0)
    stop.mockClear(); audio.cancelRapidBooking()
    // Every booked sound and the hum are called off.
    expect(stop).toHaveBeenCalledTimes(10)
  })
  it("marks with a tone what the device voice cannot say ahead, and books nothing while silenced", async () => {
    const cues = [{ delay: 5, text: { en: "Round 2 starts", es: "Comienza la ronda 2" } }]
    for (const [settings, locale] of [[{ ...DEFAULT_RAPID_AUDIO, mode: "voice" as const, voice: "device" as const }, "es"], [{ ...DEFAULT_RAPID_AUDIO, mode: "voice" as const }, "en"]] as const) {
      played.mockClear(); audio.bookRapidAudio("tournament", cues, locale, settings)
      expect(starts()).toEqual([5, 5.16, 5.32, 0])
    }
    audio.disableRapidAudio(); played.mockClear()
    audio.bookRapidAudio("tournament", cues, "es", DEFAULT_RAPID_AUDIO)
    expect(played).not.toHaveBeenCalled()
  })
  it("ships bounded countdown samples shorter than one second and loads them only once", async () => {
    for (const lang of ["en", "es"]) for (const number of [1, 2, 3]) {
      const wav = readFileSync(`public/audio/tournament/${lang}-${number}.wav`)
      expect(wav.toString("ascii", 0, 4)).toBe("RIFF")
      expect(wav.readUInt16LE(20)).toBe(1); expect(wav.readUInt16LE(22)).toBe(1)
      const duration = wav.readUInt32LE(40) / wav.readUInt32LE(28)
      expect(duration).toBeGreaterThan(.1); expect(duration).toBeLessThan(.5)
      let peak = 0; for (let offset = 44; offset < wav.length; offset += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(offset)))
      expect(peak).toBeLessThanOrEqual(28000); expect(peak).toBeGreaterThan(27000)
    }
    await audio.enableRapidAudio("tournament")
    expect(fetch).toHaveBeenCalledTimes(6)
  })
})
