import { useCallback, useState, type ReactNode } from "react"
import { useI18n } from "@/i18n/I18nProvider"
import { useRapidClock, useRapidLive } from "@/hooks/useRapidLive"
import { getRapidLiveState, type RapidRoundReleases } from "@/lib/rapidTournamentTiming"
import { prepareRapidVoice, previewRapidAudio, rapidAudioEnabled } from "@/lib/rapidTournamentAudio"
import { setRapidKeepAwake, setRapidSettings } from "@/lib/rapidLiveSession"
import { rapidSpeech, switchRapidAlerts } from "@/lib/rapidAnnouncements"
import { RapidAudioSettings } from "./RapidAudioSettings"
import { TournamentClockPanel } from "./TournamentClockPanel"
import type { RapidTournamentConfig } from "@/lib/rapidTournament"
import styles from "./Tournament.module.css"
import Link from "next/link"
import { DialogCloseButton, FloatingDialog } from "@/components/ui/FloatingDialog"

const testMessage = rapidSpeech("Prueba de sonido. Quedan dos minutos.")

/** The organiser's running Inicio. The alerts themselves live in the app-wide follower. */
export function RapidTournamentLive({ tournamentId, startedAt, clockOffset, rounds, plannedEnd, config, releases, canManage, actions }: { tournamentId: string; startedAt: string; clockOffset: number; rounds: Record<number, ReactNode>; plannedEnd: number; config: RapidTournamentConfig; releases?: RapidRoundReleases; canManage: boolean; actions?: ReactNode }) {
  const { tx, locale } = useI18n()
  const session = useRapidLive()
  const following = session.tournament?.id === tournamentId
  const sound = following ? session.sound : rapidAudioEnabled(tournamentId)
  const { settings, keepAwake } = session
  const [panelOpen, setPanelOpen] = useState(false)
  const running = useCallback((time: number) => getRapidLiveState(startedAt, time, config, releases)?.phase !== "ended", [config, releases, startedAt])
  const now = useRapidClock(startedAt, clockOffset, running)
  const phase = getRapidLiveState(startedAt, now, config, releases)
  const active = Boolean(phase && phase.phase !== "ended")
  async function preview() {
    await prepareRapidVoice(settings, locale, [testMessage])
    previewRapidAudio(tournamentId, testMessage, locale, settings)
  }
  if (!phase) return <p role="alert">{tx("No se ha podido recuperar la hora real de inicio.")}</p>
  const finishedRound = phase.phase === "transition" || phase.phase === "waiting" ? phase.round - 1 : phase.phase === "ended" ? config.rounds : 0
  return <>
    <TournamentClockPanel phase={phase} startedAt={startedAt} plannedEnd={plannedEnd} config={config} canManage={canManage} />
    {actions}
    {active ? <><h2 className="type-panel-title font-black">{phase.phase === "playing" ? tx("En juego") : tx("Próximos partidos")} · {tx("Ronda")} {phase.round}</h2>{rounds[phase.round]}</> : null}
    {finishedRound > 0 ? <><h2 className="type-panel-title font-black">{tx("Resultados")} · {tx("Ronda")} {finishedRound}</h2>{rounds[finishedRound]}</> : null}
    <button type="button" className={`${styles.soundFab} app-floating-control grid h-11 w-11 place-items-center rounded-full border border-neutral-200 bg-white/95 text-neutral-600 shadow-lg backdrop-blur transition active:scale-95`} aria-label={`${tx("Avisos y pantalla")} · ${tx(sound ? "Sonido activado" : "Sonido desactivado")}`} title={tx("Avisos y pantalla")} onClick={() => setPanelOpen(true)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6.5 9H3v6h3.5L11 19Z" />{sound ? <path d="M15 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /> : <path d="m15.500 9.500 5 5m0-5-5 5" />}</svg>
    </button>
    {panelOpen ? <FloatingDialog open onClose={() => setPanelOpen(false)} title={tx("Avisos y pantalla")}>
      <div className={`${styles.theme} ${styles.soundPanel}`}>
        <div className="flex items-center justify-between gap-2"><h2>{tx("Avisos y pantalla")}</h2><DialogCloseButton onClick={() => setPanelOpen(false)} /></div>
        <button className={`${sound ? styles.secondary : styles.primary} w-full`} aria-pressed={sound} disabled={!following} onClick={() => void switchRapidAlerts(locale)}>{sound ? tx("Silenciar avisos") : tx("Activar avisos")}</button>
        {following && session.audioError ? <p className={styles.help} role="alert">{tx("No se ha podido activar el sonido. Pulsa Activar avisos para reintentarlo.")}</p> : null}
        <RapidAudioSettings value={settings} previewDisabled={!sound} onPreview={() => void preview()} onChange={setRapidSettings} />
        <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-bold"><span>{tx("Mantener la pantalla encendida")}</span><input type="checkbox" checked={keepAwake} disabled={!active} onChange={(event) => setRapidKeepAwake(event.target.checked)} /></label>
        {session.awake ? <p className={styles.help} role="status">{tx("Pantalla encendida mientras sigues el torneo.")}</p> : null}
        {session.wakeError && keepAwake ? <p className={styles.help} role="status">{session.wakeError === "released" ? tx("El dispositivo ha liberado la pantalla. Vuelve a activar esta opción si lo necesitas.") : tx("No se ha podido mantener la pantalla encendida. Revisa el ahorro de batería del dispositivo.")}</p> : null}
        <p className={styles.help}>{tx("Fuera de la app suenan los tonos y las voces en castellano, no la voz del dispositivo. No cierres la app: algunos móviles pueden cortarlos.")}</p>
        <Link className={styles.secondary} href={`/settings/sounds?returnTo=${encodeURIComponent(`/tournaments/${tournamentId}`)}`}>{tx("Abrir en Ajustes")}</Link>
      </div>
    </FloatingDialog> : null}
  </>
}
