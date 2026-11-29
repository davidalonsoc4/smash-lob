import { useI18n } from "@/i18n/I18nProvider"
import type { RapidTournamentConfig } from "@/lib/rapidTournament"
import type { getRapidLiveState } from "@/lib/rapidTournamentTiming"
import styles from "./Tournament.module.css"

export type TournamentPhase = NonNullable<ReturnType<typeof getRapidLiveState>>

export function getTournamentPhaseLabel(phase: TournamentPhase, tx: (text: string) => string) {
  return phase.phase === "preparation" ? tx("Preparación") : phase.phase === "transition" ? tx(phase.generalBreak ? "Descanso general" : "Pausa") : phase.phase === "ended" ? tx("Tiempo de juego terminado") : phase.phase === "waiting" ? `${tx("Esperando la ronda")} ${phase.round}` : `${tx("Ronda")} ${phase.round}`
}

export function formatRemaining(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
}

/** The running clock of a rapid tournament, shared by those who run it and those who play it. */
export function TournamentClockPanel({ phase, startedAt, plannedEnd, config, canManage }: { phase: TournamentPhase; startedAt: string; plannedEnd: number; config: RapidTournamentConfig; canManage: boolean }) {
  const { tx, locale } = useI18n()
  const label = getTournamentPhaseLabel(phase, tx)
  const remaining = formatRemaining(phase.remaining)
  const time = (value: number) => new Intl.DateTimeFormat(locale === "eu" ? "eu-ES" : locale === "en" ? "en-GB" : "es-ES", { hour: "2-digit", minute: "2-digit" }).format(value)
  return <section className={`${styles.panel} ${styles.liveClock}`} aria-label={tx("Temporizador del torneo")}>
    <h2 className="type-panel-title font-black" aria-live="polite">{label}</h2>
    <p className={styles.liveDigits} role="timer" aria-label={tx("Tiempo restante")}>{remaining}</p>
    <p className={styles.help}>{phase.phase === "preparation" ? tx("Preparad las pistas. La primera ronda empezará automáticamente.") : phase.phase === "transition" ? `${tx("Próxima ronda")} ${phase.round} · ${time(phase.until)}` : phase.phase === "playing" ? `${tx("Termina")} ${time(phase.until)} · ${phase.round}/${config.rounds}` : phase.phase === "waiting" ? tx(canManage ? "Anota los resultados y genera la ronda: el reloj arrancará solo." : "La ronda empezará cuando el organizador la genere.") : tx(canManage ? "Puedes seguir registrando resultados y finalizar desde aquí." : "El organizador cerrará el torneo cuando estén todos los resultados.")}</p>
    <progress className={`${styles.progress} mt-3`} max={phase.duration || 1} value={phase.phase !== "ended" ? Math.max(0, phase.duration - phase.remaining) : 1} aria-label={tx("Progreso de la fase")} />
    <p className={`${styles.help} mt-3`}>{tx("Inicio real")} {time(Date.parse(startedAt))} · {tx("Fin previsto")} {time(phase.finish)}</p>
    {phase.finish > plannedEnd ? <p className={`${styles.help} mt-2`}>{tx("El fin previsto supera la hora original de la reserva.")}</p> : null}
  </section>
}
