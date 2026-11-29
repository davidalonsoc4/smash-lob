import { getRapidPauseMinutes, RAPID_TOURNAMENT, type RapidBreakConfig, type RapidTournamentConfig } from "./rapidTournament"
export const PREPARATION_MS = RAPID_TOURNAMENT.preparationMinutes * 60_000
type Round = { round: number; startsAt: string; endsAt: string }
export type RapidTournamentTimingConfig = Pick<RapidTournamentConfig, "rounds" | "roundMinutes" | "transitionMinutes" | "preparationMinutes"> & RapidBreakConfig
const defaultTiming: RapidTournamentTimingConfig = RAPID_TOURNAMENT
/** Dynamic tournaments only: when each round was generated (ms). A round never starts before it exists. */
export type RapidRoundReleases = Readonly<Record<number, number>>
/** Margin between generating a late round and its start, so its countdown can be heard. */
export const RAPID_RELEASE_LEAD_MS = 10_000
export function getRapidReleases(format: unknown, rounds: readonly { round: number; releasedAt?: string | null }[]): RapidRoundReleases | undefined {
  if (format !== "dynamic_mexicano") return undefined
  return Object.fromEntries(rounds.flatMap((round) => { const at = Date.parse(round.releasedAt ?? ""); return Number.isFinite(at) ? [[round.round, at]] : [] }))
}
export function buildRapidTimeline(startedAt: string, config: RapidTournamentTimingConfig = defaultTiming, releases?: RapidRoundReleases, now = -Infinity) {
  const first = Date.parse(startedAt) + config.preparationMinutes * 60_000
  let previousEnd = first
  return Array.from({ length: config.rounds }, (_, index) => {
    const round = index + 1
    const planned = round === 1 ? first : previousEnd + getRapidPauseMinutes(round - 1, config) * 60_000
    const releasedAt = releases?.[round]
    const released = !releases || releasedAt !== undefined
    // A round that is still missing once its slot has passed can only start from now on.
    const start = round === 1 || !releases ? planned : Math.max(planned, releasedAt === undefined ? now : releasedAt + RAPID_RELEASE_LEAD_MS)
    previousEnd = start + config.roundMinutes * 60_000
    return { round, planned, start, end: previousEnd, released }
  })
}
export function getEffectiveRapidRounds<T extends Round>(rounds: readonly T[], anchor: string, config: RapidTournamentTimingConfig = defaultTiming, releases?: RapidRoundReleases, now?: number) {
  const timeline = buildRapidTimeline(anchor, config, releases, now)
  return rounds.map((round) => {
    const slot = timeline[round.round - 1]
    return slot ? { ...round, startsAt: new Date(slot.start).toISOString(), endsAt: new Date(slot.end).toISOString() } : { ...round }
  })
}
export type RapidCue = { id: string; at: number; kind: "preparation" | "start" | "two_minutes" | "end" | "finished" | "countdown"; round: number; count?: number; standalone?: boolean }
export function buildRapidCues(startedAt: string, countdown = false, config: RapidTournamentTimingConfig = defaultTiming, releases?: RapidRoundReleases): RapidCue[] {
  const start = Date.parse(startedAt)
  // Rounds still to be generated have no time yet, so they announce nothing.
  const rounds = buildRapidTimeline(startedAt, config, releases).filter((round) => round.released)
  const cues: RapidCue[] = [...(config.preparationMinutes > 0 ? [{ id: "preparation", at: start, kind: "preparation" as const, round: 1 }] : []), ...rounds.flatMap((round): RapidCue[] => [
    { id: `start-${round.round}`, at: round.start, kind: "start", round: round.round, ...(releases ? { standalone: true } : {}) },
    ...(config.roundMinutes > 2 ? [{ id: `two-${round.round}`, at: round.end - 120_000, kind: "two_minutes" as const, round: round.round }] : []),
    // Dynamic rounds can wait for the next one, so their end is always announced.
    ...(releases || round.round === config.rounds || getRapidPauseMinutes(round.round,config) > 0 ? [{ id: `end-${round.round}`, at: round.end, kind: round.round === config.rounds ? "finished" as const : "end" as const, round: round.round }] : []),
  ])]
  if (countdown) for (const cue of [...cues]) if (cue.kind === "start" || cue.kind === "end" || cue.kind === "finished") for (const count of [3, 2, 1]) cues.push({ id: `count-${cue.id}-${count}`, at: cue.at - count * 1000, kind: "countdown", round: cue.round, count })
  return cues.filter(cue => cue.at >= start).sort((a, b) => a.at - b.at)
}
export function getDueRapidCues(cues: readonly RapidCue[], previous: number, now: number) {
  return cues.filter((cue) => cue.at > previous && cue.at <= now && now - cue.at < (cue.kind === "countdown" ? 1000 : 3001))
}
export function getRapidCueAnnouncement(cue: RapidCue, config: RapidTournamentTimingConfig) {
  if (cue.kind === "preparation") return { source: config.preparationMinutes === 2 ? "Dos minutos de preparación" : "Calentamiento: {} minutos.", number: config.preparationMinutes === 2 ? undefined : config.preparationMinutes }
  if (cue.kind === "start") return { source: !cue.standalone && cue.round > 1 && getRapidPauseMinutes(cue.round-1,config) === 0 ? "Fin de ronda. Termina el punto en juego. Comienza la ronda {}" : "Comienza la ronda {}", number: cue.round }
  if (cue.kind === "two_minutes") return { source: "Quedan dos minutos" }
  if (cue.kind === "finished") return { source: "Tiempo de torneo finalizado. Termina el punto en juego." }
  const pause = getRapidPauseMinutes(cue.round,config)
  if (pause > config.transitionMinutes) return { source: "Fin de ronda. Termina el punto en juego. Descanso y cambio: {} minutos.", number: pause }
  if (config.transitionMinutes === 0) return { source: "Fin de ronda. Termina el punto en juego." }
  return { source: config.transitionMinutes === 3 ? "Fin de ronda. Termina el punto en juego. Tres minutos de cambio." : "Fin de ronda. Termina el punto en juego. Cambio: {} minutos.", number: config.transitionMinutes === 3 ? undefined : config.transitionMinutes }
}
export function getRapidLiveState(startedAt: string, now: number, config: RapidTournamentTimingConfig = defaultTiming, releases?: RapidRoundReleases) {
  const start = Date.parse(startedAt)
  if (!Number.isFinite(start)) return null
  const timeline = buildRapidTimeline(startedAt, config, releases, now)
  const first = timeline[0].start, finish = timeline[timeline.length - 1].end
  let phase: "preparation" | "playing" | "transition" | "waiting" | "ended" = "ended", round = config.rounds, from = finish, until = finish, generalBreak = false
  if (now < first) { phase = "preparation"; round = 1; from = start; until = first }
  else for (const [index, slot] of timeline.entries()) {
    if (!slot.released && now >= slot.planned) { phase = "waiting"; round = slot.round; from = slot.planned; until = now; break }
    if (now < slot.start) { phase = "transition"; round = slot.round; from = timeline[index - 1].end; until = slot.start; generalBreak = getRapidPauseMinutes(index, config) > config.transitionMinutes; break }
    if (now < slot.end) { phase = "playing"; round = slot.round; from = slot.start; until = slot.end; break }
  }
  return { phase, round, from, until, finish, generalBreak, remaining: Math.max(0, Math.ceil((until - now) / 1000)), duration: (until - from) / 1000 }
}
