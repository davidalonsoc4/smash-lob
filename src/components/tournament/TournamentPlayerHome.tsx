import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { useI18n } from "@/i18n/I18nProvider"
import type { RapidTournamentConfig } from "@/lib/rapidTournament"
import { getRapidLiveState, type RapidRoundReleases } from "@/lib/rapidTournamentTiming"
import type { RankingRow } from "@/lib/tournamentRanking"
import { TournamentClockPanel } from "./TournamentClockPanel"
import type { TournamentData } from "./RapidTournamentPage"
import styles from "./Tournament.module.css"

type Props = {
  tournamentId: string
  data: TournamentData
  config: RapidTournamentConfig
  releases?: RapidRoundReleases
  clockOffset: number
  dynamic: boolean
  generatedRounds: number
  /** Who sits a round out, or null while that cannot be known yet. */
  restingIn: (round: number) => ReadonlyArray<{ id: string }> | null
  rows: RankingRow[]
}

type Turn = { round: TournamentData["rounds"][number]; match?: TournamentData["matches"][number]; state: "match" | "rest" | "pending" }

function useClock(offset: number, running: boolean) {
  const clock = useCallback(() => Date.now() + offset, [offset])
  const [now, setNow] = useState(clock)
  useEffect(() => {
    if (!running) return
    const update = () => setNow(clock())
    const first = window.setTimeout(update, 0), timer = window.setInterval(update, 1000)
    document.addEventListener("visibilitychange", update)
    return () => { window.clearTimeout(first); window.clearInterval(timer); document.removeEventListener("visibilitychange", update) }
  }, [clock, running])
  return now
}

/** A participant's Inicio: the clock and their own matches, with nothing to change. */
export function TournamentPlayerHome({ tournamentId, data, config, releases, clockOffset, dynamic, generatedRounds, restingIn, rows }: Props) {
  const { tx, locale } = useI18n()
  const { tournament } = data
  const selfId = data.access.playerId ?? ""
  const startedAt = tournament.status === "in_progress" ? tournament.startedAt : null
  const now = useClock(clockOffset, Boolean(startedAt))
  const phase = startedAt ? getRapidLiveState(startedAt, now, config, releases) : null
  const time = (value: string) => new Intl.DateTimeFormat(locale === "eu" ? "eu-ES" : locale === "en" ? "en-GB" : "es-ES", { hour: "2-digit", minute: "2-digit" }).format(new Date(value))
  const turns: Turn[] = data.rounds.map((round) => {
    const match = data.matches.find((item) => item.round === round.round && [...item.teamAIds, ...item.teamBIds].includes(selfId))
    const pending = dynamic && round.round > generatedRounds
    const rests = restingIn(round.round)?.some((player) => player.id === selfId)
    return { round, match, state: match ? "match" : rests || !pending ? "rest" : "pending" }
  })
  // From the round on court (or about to be) up to the next one this player plays.
  const from = tournament.status === "draft" ? 1 : phase && phase.phase !== "ended" ? phase.round : null
  const ahead = from === null ? [] : turns.filter((turn) => turn.round.round >= from)
  const current = ahead[0]
  const nextPlayed = ahead.slice(1).findIndex((turn) => turn.state !== "rest")
  const later = ahead.slice(1, nextPlayed < 0 ? undefined : nextPlayed + 2)
  const own = rows.find((row) => row.playerIds.includes(selfId))

  const title = (turn: Turn) => {
    if (turn.state === "rest") return tx(phase && turn === current ? "Descansas esta ronda" : "Descansas")
    // "Next" is the match about to start, or the one after whatever is on court or being sat out.
    const playing = phase?.phase === "playing"
    const next = turn === current ? !playing : playing || current?.state === "rest"
    return tx(next ? "Tu siguiente partido" : "Tu partido")
  }
  const turnCard = (turn: Turn, heading: string) => {
    const { match, round } = turn
    const isTeamA = match?.teamAIds.includes(selfId)
    const partner = match ? (isTeamA ? match.teamA : match.teamB).find((_, index) => (isTeamA ? match.teamAIds : match.teamBIds)[index] !== selfId) : null
    const scored = match && match.scoreA !== null && match.scoreB !== null
    return <section key={round.round} className={`${styles.panel} p-3`} aria-label={`${heading} · ${tx("Ronda")} ${round.round}`}>
      <div className="flex items-baseline justify-between gap-2"><h3 className="type-panel-title font-black">{heading}</h3><span className={`${styles.chip} shrink-0`}>{tx("Ronda")} {round.round}</span></div>
      <p className={`${styles.help} mt-1`}>{time(round.startsAt)}–{time(round.endsAt)}</p>
      {match ? <>
        <p className="mt-2 text-lg font-black break-words">{match.courtName}</p>
        <p className="mt-1 text-sm font-semibold">{tx("Tu compañero")}: <strong>{partner}</strong></p>
        <p className="text-sm font-semibold">{tx("Rivales")}: <strong>{(isTeamA ? match.teamB : match.teamA).join(" / ")}</strong></p>
        {scored ? <p className="mt-2 text-sm font-black">{tx("Resultado")}: {isTeamA ? match.scoreA : match.scoreB}–{isTeamA ? match.scoreB : match.scoreA}</p> : null}
      </> : turn.state === "pending" ? <p className="mt-2 text-sm font-bold">{tx("Partido pendiente de generar")}</p> : null}
    </section>
  }

  return <>
    {tournament.description ? <p className={`${styles.help} break-words`}>{tournament.description}</p> : null}
    {tournament.status === "draft" ? <section className={`${styles.panel} p-3`}><p className="text-sm font-black">{tx("El torneo aún no ha empezado.")}</p><p className={`${styles.help} mt-1`}>{tx(dynamic ? "La primera ronda se genera al iniciar el torneo." : "El sorteo es provisional: puede cambiar antes de empezar.")}</p></section> : null}
    {startedAt && phase ? <TournamentClockPanel phase={phase} startedAt={startedAt} plannedEnd={Date.parse(tournament.startsAt) + config.reservationMinutes * 60_000} config={config} canManage={false} /> : null}
    {tournament.status === "finished" ? <section className={`${styles.panel} p-3`}><p className="text-sm font-black">{tx("Torneo finalizado")}</p>{own ? <p className="mt-1 text-lg font-black">{tx("Tu posición")}: {own.position}.º</p> : null}</section> : null}
    {current && !(dynamic && tournament.status === "draft") ? turnCard(current, title(current)) : null}
    {later.length && !(dynamic && tournament.status === "draft") ? <><h2 className="type-panel-title font-black">{tx("Después")}</h2>{later.map((turn) => turnCard(turn, title(turn)))}</> : null}
    <Link href={`/tournaments/${tournamentId}/standings`} className={`${styles.secondary} w-full`}>{tx("Ver clasificación")}</Link>
  </>
}
