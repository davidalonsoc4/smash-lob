import { usePathname } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef } from "react"
import { useI18n } from "@/i18n/I18nProvider"
import { translateLeagueText } from "@/i18n/leagueText"
import { useRapidClock, useRapidLive } from "@/hooks/useRapidLive"
import { toFollowedTournament } from "@/lib/rapidLiveData"
import { followRapidTournament, readRapidLive, readStoredRapidFollow, reportRapidWake, resumeRapidSound, unfollowRapidTournament, updateRapidTournament, type FollowedTournament } from "@/lib/rapidLiveSession"
import { bookRapidAudio, cancelRapidBooking, playRapidAudio, playRapidCountdown, prepareRapidVoice, suspendRapidAudio, type RapidSpeech } from "@/lib/rapidTournamentAudio"
import { buildRapidCues, getDueRapidCues, getRapidCueAnnouncement, getRapidLiveState, type RapidCue } from "@/lib/rapidTournamentTiming"
import { fetchTournament, getTournamentRefreshDelay, rememberTournamentSnapshot } from "@/lib/tournamentClientData"
import { RapidFloatingClock } from "./RapidFloatingClock"

type TournamentRead = Parameters<typeof toFollowedTournament>[0]
const gone = [401, 403, 404]
// The tabs of a tournament read it themselves; anywhere else it is read from here.
const readsItself = (pathname: string, id: string) => ["", "/calendar", "/standings", "/players"].some((tab) => pathname === `/tournaments/${id}${tab}`)

export function RapidLiveRunner({ restoreId, account, signedOut }: { restoreId: string | null; account?: string; signedOut: boolean }) {
  const { tournament } = useRapidLive()
  useEffect(() => {
    if (!restoreId) return
    let active = true
    void fetchTournament(restoreId, true).then((result) => {
      // Skipped when a screen has already followed one, or the reader closed it meanwhile.
      if (!active || readRapidLive().tournament || readStoredRapidFollow() !== restoreId) return
      if (!result.ok) { if (gone.includes(result.status)) unfollowRapidTournament(restoreId); return }
      const next = toFollowedTournament(result.data as TournamentRead)
      if (next) followRapidTournament(next)
      else unfollowRapidTournament(restoreId)
    })
    return () => { active = false }
  }, [restoreId])
  return tournament ? <FollowedRun key={`${tournament.id}:${tournament.startedAt}`} tournament={tournament} account={account} signedOut={signedOut} /> : null
}

/** One start of one tournament: its alerts, the screen lock, fresh reads and the floating clock. */
function FollowedRun({ tournament, account, signedOut }: { tournament: FollowedTournament; account?: string; signedOut: boolean }) {
  const { locale } = useI18n()
  const pathname = usePathname()
  const { sound, settings, keepAwake } = useRapidLive()
  const { id, startedAt, clockOffset, config, releases, organiser, players } = tournament
  // Read by the ticking clock without restarting it (and its sounds) when a round is generated.
  const releasesRef = useRef(releases)
  useEffect(() => { releasesRef.current = releases }, [releases])
  const running = useCallback((time: number) => getRapidLiveState(startedAt, time, config, releasesRef.current)?.phase !== "ended", [config, startedAt])
  const now = useRapidClock(startedAt, clockOffset, running)
  const phase = getRapidLiveState(startedAt, now, config, releases)
  const active = Boolean(phase && phase.phase !== "ended")
  const previous = useRef(now - (now - Date.parse(startedAt) < 3000 ? 3000 : 0))
  const announced = useRef(new Set<string>())
  const cues = useMemo(() => buildRapidCues(startedAt, settings.countdown, config, releases), [startedAt, settings.countdown, config, releases])
  const cueText = useCallback((cue: RapidCue): RapidSpeech => {
    const message = getRapidCueAnnouncement(cue, config)
    return Object.fromEntries((["es", "en", "eu"] as const).map(lang => [lang, translateLeagueText(lang, message.source).replace("{}", String(message.number ?? ""))]))
  }, [config])
  useEffect(() => {
    const visibility = () => {
      // What fell due while hidden was booked ahead, or missed: it is not announced again.
      previous.current = Date.now() + clockOffset
      if (!document.hidden) void resumeRapidSound()
    }
    if (!document.hidden) void resumeRapidSound()
    document.addEventListener("visibilitychange", visibility)
    return () => { document.removeEventListener("visibilitychange", visibility); suspendRapidAudio() }
  }, [clockOffset])
  useEffect(() => {
    for (const cue of getDueRapidCues(cues, previous.current, now)) {
      if (!announced.current.has(cue.id)) { announced.current.add(cue.id); if (cue.kind === "countdown") playRapidCountdown(id, cue.count!, locale, settings); else playRapidAudio(id, cueText(cue), locale, cue.kind === "two_minutes", settings) }
    }
    previous.current = now
  }, [now, cues, cueText, locale, id, settings])
  // Page timers stop out of sight, so what is still to come is booked on the audio clock.
  useEffect(() => {
    if (!sound) return
    let current = true
    const book = () => {
      if (!document.hidden) { cancelRapidBooking(); return }
      const time = Date.now() + clockOffset
      bookRapidAudio(id, cues.filter((cue) => cue.at > time).map((cue) => ({ delay: (cue.at - time) / 1000, count: cue.count, warning: cue.kind === "two_minutes", text: cue.kind === "countdown" ? {} : cueText(cue) })), locale, settings)
    }
    // Booked again after a read while away, once any new clip it needs has arrived.
    if (document.hidden) { book(); void prepareRapidVoice(settings, locale, cues.filter((cue) => cue.kind !== "countdown").map(cueText)).then(() => { if (current && document.hidden) book() }) }
    document.addEventListener("visibilitychange", book)
    return () => { current = false; document.removeEventListener("visibilitychange", book); cancelRapidBooking() }
  }, [sound, id, cues, cueText, locale, settings, clockOffset])
  // Recorded clips are downloaded before their moment, so announcements start on time.
  useEffect(() => {
    if (sound) void prepareRapidVoice(settings, locale, cues.filter((cue) => cue.kind !== "countdown").map(cueText))
  }, [sound, settings, locale, cues, cueText])
  useEffect(() => {
    if (!organiser || !keepAwake || !active) return
    let cancelled = false, lock: WakeLockSentinel | null = null, requesting = false
    const acquire = async () => {
      if (cancelled || document.hidden || requesting || (lock && !lock.released)) return
      requesting = true
      try {
        if (!navigator.wakeLock) throw new Error("unsupported")
        const result = await navigator.wakeLock.request("screen")
        if (cancelled || document.hidden) { await result.release(); return }
        lock = result; reportRapidWake(true, "")
        result.addEventListener("release", () => { if (!cancelled) reportRapidWake(false, "released") })
      } catch { if (!cancelled) reportRapidWake(false, "failed") }
      finally { requesting = false }
    }
    const visibility = () => { if (document.hidden) void lock?.release().catch(() => {}); else void acquire() }
    // Some browsers only grant the lock after a touch, so any tap retries a missing one.
    const retry = () => { void acquire() }
    void acquire(); document.addEventListener("visibilitychange", visibility); document.addEventListener("pointerdown", retry)
    return () => { cancelled = true; document.removeEventListener("visibilitychange", visibility); document.removeEventListener("pointerdown", retry); void lock?.release().catch(() => {}); reportRapidWake(false) }
  }, [organiser, keepAwake, active])
  const delay = phase && !signedOut ? getTournamentRefreshDelay({ status: "in_progress", phase: phase.phase, organiser: false, players }) : null
  // On its own tabs the screen reads for players, but an organiser's screen waits for the break.
  const covered = readsItself(pathname, id) && !organiser
  useEffect(() => {
    if (!delay) return
    let mounted = true
    const read = () => {
      // Out of sight it only reads while alerts are booked, to call them off if the tournament goes.
      if (document.hidden ? !sound : covered) return
      void fetchTournament(id).then((result) => {
        if (!mounted) return
        if (!result.ok) { if (gone.includes(result.status)) unfollowRapidTournament(id); return }
        const data = result.data as TournamentRead
        const next = toFollowedTournament(data)
        rememberTournamentSnapshot(account, id, { ...data, clockOffset: next?.clockOffset })
        if (next) updateRapidTournament(next)
        else unfollowRapidTournament(id)
      })
    }
    const timer = window.setInterval(read, delay)
    document.addEventListener("visibilitychange", read)
    return () => { mounted = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", read) }
  }, [delay, id, account, sound, covered])
  // The tournament's own Inicio already shows the full clock.
  if (!phase || signedOut || pathname === `/tournaments/${id}`) return null
  return <RapidFloatingClock tournament={tournament} phase={phase} />
}
