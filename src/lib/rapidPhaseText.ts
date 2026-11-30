import type { getRapidLiveState } from "./rapidTournamentTiming"

export type TournamentPhase = NonNullable<ReturnType<typeof getRapidLiveState>>

export function getTournamentPhaseLabel(phase: TournamentPhase, tx: (text: string) => string) {
  return phase.phase === "preparation" ? tx("Preparación") : phase.phase === "transition" ? tx(phase.generalBreak ? "Descanso general" : "Pausa") : phase.phase === "ended" ? tx("Tiempo de juego terminado") : phase.phase === "waiting" ? `${tx("Esperando la ronda")} ${phase.round}` : `${tx("Ronda")} ${phase.round}`
}

export function formatRemaining(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
}
