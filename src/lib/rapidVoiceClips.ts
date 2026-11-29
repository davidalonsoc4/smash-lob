// Recorded Spanish voices. Every announcement is a sequence of these pre-generated clips;
// anything outside the set is spoken by the device voice instead.
export const RAPID_VOICES = ["theo", "mateo", "olivia", "marta"] as const
export type RapidRecordedVoice = (typeof RAPID_VOICES)[number]
export const RAPID_VOICE_MAX_NUMBER = 30
export const RAPID_COUNTDOWN_CLIPS: Readonly<Record<number, string>> = { 3: "tres", 2: "dos", 1: "uno" }

const PHRASES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^Tiempo de torneo finalizado\. Termina el punto en juego(?:\.|$)/, "fin-torneo"],
  [/^Fin de ronda\. Termina el punto en juego(?:\.|$)/, "fin-ronda"],
  [/^Dos minutos de preparación(?:\.|$)/, "preparacion"],
  [/^Quedan dos minutos(?:\.|$)/, "quedan-dos"],
  [/^Avisos sonoros activados(?:\.|$)/, "avisos-activados"],
  [/^Prueba de sonido(?:\.|$)/, "prueba"],
  [/^Tres minutos de cambio(?:\.|$)/, "cambio-3"],
]
const NUMBERED: ReadonlyArray<readonly [RegExp, string]> = [
  [/^Comienza la ronda (\d+)(?:\.|$)/, "ronda"],
  [/^Descanso y cambio: (\d+) minutos(?:\.|$)/, "descanso"],
  [/^Cambio: (\d+) minutos(?:\.|$)/, "cambio"],
  [/^Calentamiento: (\d+) minutos(?:\.|$)/, "calentamiento"],
]

function nextClip(text: string): { clip: string; length: number } | null {
  for (const [pattern, clip] of PHRASES) {
    const match = pattern.exec(text)
    if (match) return { clip, length: match[0].length }
  }
  for (const [pattern, name] of NUMBERED) {
    const match = pattern.exec(text), number = Number(match?.[1])
    if (match && number >= 1 && number <= RAPID_VOICE_MAX_NUMBER) return { clip: `${name}-${number}`, length: match[0].length }
  }
  return null
}

/** Clips that say the whole Spanish text, or null when any part of it was never recorded. */
export function getRapidClips(text: string): string[] | null {
  const clips: string[] = []
  let rest = text.trim()
  while (rest) {
    const next = nextClip(rest)
    if (!next) return null
    clips.push(next.clip)
    rest = rest.slice(next.length).trim()
  }
  return clips.length ? clips : null
}

export function rapidClipUrl(voice: RapidRecordedVoice, clip: string) {
  return `/audio/tournament/voices/${voice}/${clip}.mp3`
}
