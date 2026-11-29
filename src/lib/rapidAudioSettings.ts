import { RAPID_VOICES, type RapidRecordedVoice } from "./rapidVoiceClips"
/** `voice` applies to Spanish announcements only; "device" keeps the phone's own voice. */
export type RapidAudioSettings = { sound: "beep" | "bell" | "whistle" | "gong" | "chime" | "horn" | "sonar" | "arcade"; intensity: "soft" | "normal" | "loud"; mode: "both" | "tone" | "voice"; language: "app" | "es" | "en" | "both"; countdown: boolean; voice: RapidRecordedVoice | "device" }
export const RAPID_AUDIO_KEY = "smash-lob:rapid-audio:v1"
export const DEFAULT_RAPID_AUDIO: RapidAudioSettings = { sound: "beep", intensity: "loud", mode: "both", language: "app", countdown: true, voice: "theo" }
export function parseRapidAudio(value: unknown): RapidAudioSettings {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {}
  const choice = <T extends string>(key: string, allowed: readonly T[], fallback: T) => allowed.includes(raw[key] as T) ? raw[key] as T : fallback
  return { sound: choice("sound", ["beep", "bell", "whistle", "gong", "chime", "horn", "sonar", "arcade"], "beep"), intensity: choice("intensity", ["soft", "normal", "loud"], "loud"), mode: choice("mode", ["both", "tone", "voice"], "both"), language: choice("language", ["app", "es", "en", "both"], "app"), countdown: typeof raw.countdown === "boolean" ? raw.countdown : true, voice: choice("voice", [...RAPID_VOICES, "device"], "theo") }
}
// The screen stays on while following a tournament unless this device opted out.
const RAPID_AWAKE_KEY = "smash-lob:rapid-keep-awake:v1"
export function loadRapidKeepAwake() { try { return localStorage.getItem(RAPID_AWAKE_KEY) !== "off" } catch { return true } }
export function saveRapidKeepAwake(on: boolean) { try { localStorage.setItem(RAPID_AWAKE_KEY, on ? "on" : "off") } catch { /* The choice still applies to this screen. */ } }
export function loadRapidAudio(): RapidAudioSettings { try { return parseRapidAudio(JSON.parse(localStorage.getItem(RAPID_AUDIO_KEY) ?? "null")) } catch { return { ...DEFAULT_RAPID_AUDIO } } }
export function saveRapidAudio(settings: RapidAudioSettings) { try { localStorage.setItem(RAPID_AUDIO_KEY, JSON.stringify(parseRapidAudio(settings))) } catch { /* Preferences still apply for this screen when storage is unavailable. */ } }
