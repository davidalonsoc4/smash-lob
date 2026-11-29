import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useI18n } from "@/i18n/I18nProvider"
import { buildRapidCues, getDueRapidCues, getRapidCueAnnouncement, getRapidLiveState, type RapidCue, type RapidRoundReleases } from "@/lib/rapidTournamentTiming"
import { cancelRapidPlayback, disableRapidAudio, enableRapidAudio, playRapidAudio, playRapidCountdown, previewRapidAudio, rapidAudioEnabled, suspendRapidAudio, type RapidSpeech } from "@/lib/rapidTournamentAudio"
import { loadRapidAudio, loadRapidKeepAwake, saveRapidAudio, saveRapidKeepAwake } from "@/lib/rapidAudioSettings"
import { translateLeagueText } from "@/i18n/leagueText"
import { RapidAudioSettings } from "./RapidAudioSettings"
import type { RapidTournamentConfig } from "@/lib/rapidTournament"
import styles from "./Tournament.module.css"
import Link from "next/link"
import { DialogCloseButton, FloatingDialog } from "@/components/ui/FloatingDialog"
const speechMessage = (source: string, round?: number): RapidSpeech => Object.fromEntries((["es", "en", "eu"] as const).map((lang) => [lang, `${translateLeagueText(lang, source)}${round ? ` ${round}` : ""}`]))
const testMessage = speechMessage("Prueba de sonido. Quedan dos minutos.")
export function RapidTournamentLive({ tournamentId, startedAt, clockOffset, rounds, plannedEnd, config, releases, canManage, actions }: { tournamentId: string; startedAt: string; clockOffset: number; rounds: Record<number, ReactNode>; plannedEnd: number; config: RapidTournamentConfig; releases?: RapidRoundReleases; canManage: boolean; actions?: ReactNode }) {
  const { tx, locale } = useI18n()
  const clock = useCallback(() => Date.now() + clockOffset, [clockOffset])
  const [now, setNow] = useState(clock)
  const [sound, setSound] = useState(() => rapidAudioEnabled(tournamentId))
  const [audioError, setAudioError] = useState(false)
  const [keepAwake, setKeepAwake] = useState(loadRapidKeepAwake)
  const [panelOpen, setPanelOpen] = useState(false)
  const [awake, setAwake] = useState(false)
  const [wakeError, setWakeError] = useState("")
  const [settings, setSettings] = useState(loadRapidAudio)
  const previous = useRef(now - (now - Date.parse(startedAt) < 3000 ? 3000 : 0))
  const announced = useRef(new Set<string>())
  const cues = useMemo(() => buildRapidCues(startedAt, settings.countdown, config, releases), [startedAt, settings.countdown, config, releases])
  const phase = getRapidLiveState(startedAt, now, config, releases)
  // Read by the ticking effect without restarting it (and its sounds) when a round is generated.
  const releasesRef = useRef(releases)
  useEffect(() => { releasesRef.current = releases }, [releases])
  const active = Boolean(phase && phase.phase !== "ended")
  const cueText = useCallback((cue: RapidCue): RapidSpeech => {
    const message = getRapidCueAnnouncement(cue, config)
    return Object.fromEntries((["es", "en", "eu"] as const).map(lang => [lang, translateLeagueText(lang, message.source).replace("{}", String(message.number ?? ""))]))
  }, [config])
  useEffect(() => {
    let timer: number | undefined
    let disposed = false
    const resumeAudio = () => { if (rapidAudioEnabled(tournamentId)) void enableRapidAudio(tournamentId).then((ok) => { if (!disposed && !ok) { disableRapidAudio(); setSound(false); setAudioError(true) } }) }
    const update = () => {
      window.clearTimeout(timer)
      const time = clock(); setNow(time)
      if (!document.hidden && getRapidLiveState(startedAt, time, config, releasesRef.current)?.phase !== "ended") timer = window.setTimeout(update, 1010 - ((time - Date.parse(startedAt)) % 1000))
    }
    const visibility = () => {
      window.clearTimeout(timer)
      update()
      previous.current = clock()
      if (document.hidden) suspendRapidAudio()
      else {
        resumeAudio()
      }
    }
    if (!document.hidden) resumeAudio()
    update()
    document.addEventListener("visibilitychange", visibility)
    return () => { disposed = true; window.clearTimeout(timer); document.removeEventListener("visibilitychange", visibility); suspendRapidAudio() }
  }, [clock, config, startedAt, tournamentId])
  useEffect(() => {
    for (const cue of getDueRapidCues(cues, previous.current, now)) {
      if (!announced.current.has(cue.id)) { announced.current.add(cue.id); if (cue.kind === "countdown") playRapidCountdown(tournamentId, cue.count!, locale, settings); else playRapidAudio(tournamentId, cueText(cue), locale, cue.kind === "two_minutes", settings) }
    }
    previous.current = now
  }, [now, cues, cueText, locale, tournamentId, settings])
  useEffect(() => {
    if (!keepAwake || !active) return
    let cancelled = false, lock: WakeLockSentinel | null = null, requesting = false
    const acquire = async () => {
      if (cancelled || document.hidden || requesting || (lock && !lock.released)) return
      requesting = true
      try {
        if (!navigator.wakeLock) throw new Error("unsupported")
        const result = await navigator.wakeLock.request("screen")
        if (cancelled || document.hidden) { await result.release(); return }
        lock = result; setAwake(true); setWakeError("")
        result.addEventListener("release", () => { if (!cancelled) { setAwake(false); setWakeError(tx("El dispositivo ha liberado la pantalla. Vuelve a activar esta opción si lo necesitas.")) } })
      } catch { if (!cancelled) { setAwake(false); setWakeError(tx("No se ha podido mantener la pantalla encendida. Revisa el ahorro de batería del dispositivo.")) } }
      finally { requesting = false }
    }
    const visibility = () => { if (document.hidden) void lock?.release().catch(() => {}); else void acquire() }
    // Some browsers only grant the lock after a touch, so any tap retries a missing one.
    const retry = () => { void acquire() }
    void acquire(); document.addEventListener("visibilitychange", visibility); document.addEventListener("pointerdown", retry)
    return () => { cancelled = true; document.removeEventListener("visibilitychange", visibility); document.removeEventListener("pointerdown", retry); void lock?.release().catch(() => {}); setAwake(false) }
  }, [keepAwake, active, tx])
  async function toggleSound() {
    if (sound) { disableRapidAudio(); setSound(false); return }
    const ok = await enableRapidAudio(tournamentId)
    setSound(ok); setAudioError(!ok)
    if (ok) playRapidAudio(tournamentId, speechMessage("Avisos sonoros activados"), locale, false, settings)
  }
  if (!phase) return <p role="alert">{tx("No se ha podido recuperar la hora real de inicio.")}</p>
  const label = phase.phase === "preparation" ? tx("Preparación") : phase.phase === "transition" ? tx(phase.generalBreak ? "Descanso general" : "Pausa") : phase.phase === "ended" ? tx("Tiempo de juego terminado") : phase.phase === "waiting" ? `${tx("Esperando la ronda")} ${phase.round}` : `${tx("Ronda")} ${phase.round}`
  const remaining = `${String(Math.floor(phase.remaining / 60)).padStart(2, "0")}:${String(phase.remaining % 60).padStart(2, "0")}`
  const finishedRound = phase.phase === "transition" || phase.phase === "waiting" ? phase.round - 1 : phase.phase === "ended" ? config.rounds : 0
  const time = (value: number) => new Intl.DateTimeFormat(locale === "eu" ? "eu-ES" : locale === "en" ? "en-GB" : "es-ES", { hour: "2-digit", minute: "2-digit" }).format(value)
  return <>
    <section className={`${styles.panel} ${styles.liveClock}`} aria-label={tx("Temporizador del torneo")}>
      <h2 className="type-panel-title font-black" aria-live="polite">{label}</h2>
      <p className={styles.liveDigits} role="timer" aria-label={tx("Tiempo restante")}>{remaining}</p>
      <p className={styles.help}>{phase.phase === "preparation" ? tx("Preparad las pistas. La primera ronda empezará automáticamente.") : phase.phase === "transition" ? `${tx("Próxima ronda")} ${phase.round} · ${time(phase.until)}` : phase.phase === "playing" ? `${tx("Termina")} ${time(phase.until)} · ${phase.round}/${config.rounds}` : phase.phase === "waiting" ? tx(canManage ? "Anota los resultados y genera la ronda: el reloj arrancará solo." : "La ronda empezará cuando el organizador la genere.") : tx(canManage ? "Puedes seguir registrando resultados y finalizar desde aquí." : "El organizador cerrará el torneo cuando estén todos los resultados.")}</p>
      <progress className={`${styles.progress} mt-3`} max={phase.duration || 1} value={active ? Math.max(0, phase.duration - phase.remaining) : 1} aria-label={tx("Progreso de la fase")} />
      <p className={`${styles.help} mt-3`}>{tx("Inicio real")} {time(Date.parse(startedAt))} · {tx("Fin previsto")} {time(phase.finish)}</p>
      {phase.finish > plannedEnd ? <p className={`${styles.help} mt-2`}>{tx("El fin previsto supera la hora original de la reserva.")}</p> : null}
    </section>
    {actions}
    {active ? <><h2 className="type-panel-title font-black">{phase.phase === "playing" ? tx("En juego") : tx("Próximos partidos")} · {tx("Ronda")} {phase.round}</h2>{rounds[phase.round]}</> : null}
    {finishedRound > 0 ? <><h2 className="type-panel-title font-black">{tx("Resultados")} · {tx("Ronda")} {finishedRound}</h2>{rounds[finishedRound]}</> : null}
    <button type="button" className={`${styles.soundFab} app-floating-control grid h-11 w-11 place-items-center rounded-full border border-neutral-200 bg-white/95 text-neutral-600 shadow-lg backdrop-blur transition active:scale-95`} aria-label={`${tx("Avisos y pantalla")} · ${tx(sound ? "Sonido activado" : "Sonido desactivado")}`} title={tx("Avisos y pantalla")} onClick={() => setPanelOpen(true)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6.5 9H3v6h3.5L11 19Z" />{sound ? <path d="M15 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /> : <path d="m15.500 9.500 5 5m0-5-5 5" />}</svg>
    </button>
    {panelOpen ? <FloatingDialog open onClose={() => setPanelOpen(false)} title={tx("Avisos y pantalla")}>
      <div className={`${styles.theme} ${styles.soundPanel}`}>
        <div className="flex items-center justify-between gap-2"><h2>{tx("Avisos y pantalla")}</h2><DialogCloseButton onClick={() => setPanelOpen(false)} /></div>
        <button className={`${sound ? styles.secondary : styles.primary} w-full`} aria-pressed={sound} onClick={() => void toggleSound()}>{sound ? tx("Silenciar avisos") : tx("Activar avisos")}</button>
        {audioError ? <p className={styles.help} role="alert">{tx("No se ha podido activar el sonido. Pulsa Activar avisos para reintentarlo.")}</p> : null}
        <RapidAudioSettings value={settings} previewDisabled={!sound} onPreview={() => previewRapidAudio(tournamentId, testMessage, locale, settings)} onChange={(value) => { cancelRapidPlayback(); setSettings(value); saveRapidAudio(value) }} />
        <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-bold"><span>{tx("Mantener la pantalla encendida")}</span><input type="checkbox" checked={keepAwake} disabled={!active} onChange={(event) => { setKeepAwake(event.target.checked); saveRapidKeepAwake(event.target.checked); setWakeError("") }} /></label>
        {awake ? <p className={styles.help} role="status">{tx("Pantalla encendida mientras el Inicio del torneo esté visible.")}</p> : null}
        {wakeError && keepAwake ? <p className={styles.help} role="status">{wakeError}</p> : null}
        <p className={styles.help}>{tx("Tono y voz según el dispositivo. Los avisos requieren la app visible; con la pantalla bloqueada no están garantizados.")}</p>
        <Link className={styles.secondary} href={`/settings/sounds?returnTo=${encodeURIComponent(`/tournaments/${tournamentId}`)}`}>{tx("Abrir en Ajustes")}</Link>
      </div>
    </FloatingDialog> : null}
  </>
}
