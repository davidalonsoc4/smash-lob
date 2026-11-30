// The running tournament this device is following. Its clock and alerts keep going on
// every screen of the app until it ends or the reader closes it.
import { DEFAULT_RAPID_AUDIO, loadRapidAudio, loadRapidKeepAwake, saveRapidAudio, saveRapidKeepAwake, type RapidAudioSettings } from "./rapidAudioSettings"
import { cancelRapidPlayback, disableRapidAudio, enableRapidAudio, rapidAudioEnabled } from "./rapidTournamentAudio"
import { forgetTournamentSnapshot } from "./tournamentClientData"
import type { RapidTournamentConfig } from "./rapidTournament"
import type { RapidRoundReleases } from "./rapidTournamentTiming"

export type FollowedTournament = {
  id: string
  name: string
  accentColor?: string | null
  startedAt: string
  /** Server time minus device time, in milliseconds. */
  clockOffset: number
  config: RapidTournamentConfig
  releases?: RapidRoundReleases
  /** Only who runs the tournament controls alerts and keeps the screen on. */
  organiser: boolean
  players: number
}

export type RapidWakeError = "" | "released" | "failed"

export type RapidLiveSession = {
  tournament: FollowedTournament | null
  sound: boolean
  audioError: boolean
  settings: RapidAudioSettings
  keepAwake: boolean
  awake: boolean
  wakeError: RapidWakeError
}

// Only the identifier is kept, so a reopened app can read the tournament again.
const FOLLOW_KEY = "smash-lob:rapid-follow:v1"
const idle: RapidLiveSession = { tournament: null, sound: false, audioError: false, settings: DEFAULT_RAPID_AUDIO, keepAwake: true, awake: false, wakeError: "" }
let session = idle
const listeners = new Set<() => void>()

function publish(patch: Partial<RapidLiveSession>) {
  session = { ...session, ...patch }
  listeners.forEach((listener) => listener())
}

export function subscribeRapidLive(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function readRapidLive() { return session }
export function readIdleRapidLive() { return idle }

export function readStoredRapidFollow() { try { return localStorage.getItem(FOLLOW_KEY) } catch { return null } }
function storeFollow(id: string | null) {
  try { if (id) localStorage.setItem(FOLLOW_KEY, id); else localStorage.removeItem(FOLLOW_KEY) } catch { /* Following still works while the app stays open. */ }
}

// The clock offset is left out: each read measures it slightly differently.
const signature = (tournament: FollowedTournament) => JSON.stringify({ ...tournament, clockOffset: 0 })

export function followRapidTournament(next: FollowedTournament) {
  const current = session.tournament
  const sameRun = current?.id === next.id && current.startedAt === next.startedAt
  // Keeping the first offset and object stops every read from restarting the clock and its sounds.
  const tournament = sameRun ? signature(current) === signature(next) ? current : { ...next, clockOffset: current.clockOffset } : next
  if (current && current.id !== next.id && rapidAudioEnabled(current.id)) disableRapidAudio()
  const sound = rapidAudioEnabled(next.id)
  if (tournament === current && sound === session.sound) return
  storeFollow(next.id)
  publish(sameRun ? { tournament, sound } : { tournament, sound, audioError: false, awake: false, wakeError: "", settings: loadRapidAudio(), keepAwake: loadRapidKeepAwake() })
}

/** Refreshes the followed tournament; one that was closed or never opened stays that way. */
export function updateRapidTournament(next: FollowedTournament) {
  if (session.tournament?.id === next.id) followRapidTournament(next)
}

/** Stops the clock and silences its alerts. Without an id, whatever is being followed. */
export function unfollowRapidTournament(id?: string) {
  const current = session.tournament
  if (!id || readStoredRapidFollow() === id) storeFollow(null)
  if (!current || (id && current.id !== id)) return
  if (rapidAudioEnabled(current.id)) disableRapidAudio()
  publish({ ...idle })
}

/** A deleted tournament leaves nothing sounding or cached. Another one being followed carries on. */
export function dropDeletedTournament(account: string | null | undefined, id: string) {
  forgetTournamentSnapshot(account, id)
  unfollowRapidTournament(id)
  if (rapidAudioEnabled(id)) disableRapidAudio()
}

/** Turns the alerts on or off. Resolves to whether they are on now. */
export async function toggleRapidSound() {
  const current = session.tournament
  if (!current) return false
  if (session.sound) { disableRapidAudio(); publish({ sound: false }); return false }
  const ok = await enableRapidAudio(current.id)
  if (session.tournament?.id !== current.id) return false
  publish({ sound: ok, audioError: !ok })
  return ok
}

/** Wakes the audio again after the app was hidden or the follower reappeared. */
export async function resumeRapidSound() {
  const current = session.tournament
  if (!current || !rapidAudioEnabled(current.id)) return
  const ok = await enableRapidAudio(current.id)
  if (ok || session.tournament?.id !== current.id) return
  disableRapidAudio(); publish({ sound: false, audioError: true })
}

export function setRapidSettings(settings: RapidAudioSettings) {
  cancelRapidPlayback(); saveRapidAudio(settings); publish({ settings })
}
export function setRapidKeepAwake(keepAwake: boolean) {
  saveRapidKeepAwake(keepAwake); publish({ keepAwake, wakeError: "" })
}
export function reportRapidWake(awake: boolean, wakeError: RapidWakeError = session.wakeError) {
  if (session.tournament && (session.awake !== awake || session.wakeError !== wakeError)) publish({ awake, wakeError })
}
