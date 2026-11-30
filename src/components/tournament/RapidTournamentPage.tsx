"use client"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useState } from "react"
import { AppCard } from "@/components/ui/AppCard"
import { RapidTournamentCreateForm } from "@/components/tournament/RapidTournamentCreateForm"
import { useI18n } from "@/i18n/I18nProvider"
import { requestTournamentListRefresh } from "@/lib/appRefreshEvents"
import { buildRapidScheduleChecks, calculateRapidStandings, getTournamentChampions, type RapidStanding } from "@/lib/rapidTournament"
import { getRapidLiveState, getRapidReleases } from "@/lib/rapidTournamentTiming"
import { getRapidRoundFollowUp, type RapidRoundFollowUp } from "@/lib/rapidRoundFollowUp"
import { fetchTournament, forgetTournamentSnapshot, getTournamentRefreshDelay, readTournamentSnapshot, rememberTournamentSnapshot } from "@/lib/tournamentClientData"
import { RoundResultsDialog } from "./RoundResultsDialog"
import { readLegacyRapidConfiguration } from "@/lib/tournamentConfiguration"
import { LeagueLogo } from "@/components/league/LeagueLogo"
import { tournamentAccentStyle } from "@/lib/tournamentStyles"
import { calculateMexicanoStandings, predictMexicanoRests } from "@/lib/dynamicMexicano"
import { calculateFixedRapidStandings, fixedTeamsFromPlayers, predictFixedRests } from "@/lib/fixedRapidTournament"
import { TournamentMatchResult as MatchResult } from "./TournamentMatchResult"
import { RapidStandingsTable } from "./RapidStandingsTable"
import { buildRankingRows, getRankingRests } from "@/lib/tournamentRanking"
import styles from "./Tournament.module.css"
import { RapidTournamentLive } from "./RapidTournamentLive"
// Already loaded when a tournament starts to be followed, so its first announcement is on time.
import "./RapidLiveRunner"
import { disableRapidAudio, enableRapidAudio } from "@/lib/rapidTournamentAudio"
import { dropDeletedTournament, followRapidTournament, unfollowRapidTournament, updateRapidTournament } from "@/lib/rapidLiveSession"
import { toFollowedTournament } from "@/lib/rapidLiveData"
import { signIn, useSession } from "next-auth/react"
import { TraditionalTournamentPage } from "./TraditionalTournamentPage"
import type { TraditionalStoredState } from "@/lib/traditionalTournamentState"
import { isTournamentManager, type TournamentViewerRole } from "@/lib/tournamentPermissions"
import { TournamentPlayerHome } from "./TournamentPlayerHome"
export type TournamentData = {
  traditional?: TraditionalStoredState | null
  access: { role: TournamentViewerRole; playerId?: string }
  playersCanView?: boolean
  serverNow?: string
  clockOffset?: number
  canRestartForTesting?: boolean
  tournament: { id: string; name: string; description: string; logoUrl?: string | null; accentColor?: string | null; startsAt: string; startedAt: string | null; courtNames: string[]; status: "draft" | "in_progress" | "finished"; createdByUserId: string; finishedAt: string | null; configuration: Record<string, number | string> }
  players: Array<{ id: string; slot: string; name: string; userId?: string | null; hasAccount?: boolean; pairNumber?: number | null }>
  rounds: Array<{ id: string; round: number; startsAt: string; endsAt: string; releasedAt?: string; status?: "pending" | "generated" | "completed" }>
  matches: Array<{ id: string; round: number; court: number; courtName: string; teamA: [string, string]; teamB: [string, string]; teamAIds: [string, string]; teamBIds: [string, string]; scoreA: number | null; scoreB: number | null }>
}
export type View = "summary" | "calendar" | "standings" | "players"
const buttonClass = "app-action-button inline-flex min-h-11 items-center justify-center rounded-xl border border-neutral-200 bg-white px-3 py-2 text-center text-sm font-black text-neutral-900 active:bg-neutral-100 disabled:opacity-50"
const primaryClass = "inline-flex min-h-11 items-center justify-center rounded-xl bg-neutral-950 px-4 py-2.5 text-sm font-black text-white disabled:opacity-50"
function formatTime(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale === "eu" ? "eu-ES" : locale === "en" ? "en-GB" : "es-ES", { hour: "2-digit", minute: "2-digit" }).format(new Date(value))
}
function formatDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale === "eu" ? "eu-ES" : locale === "en" ? "en-GB" : "es-ES", { dateStyle: "medium" }).format(new Date(value))
}
// Result prompts closed on purpose stay closed while moving between tabs.
const dismissedRoundPrompts = new Set<string>()
function scoreLabel(scoreA: number | null, scoreB: number | null) {
  return scoreA === null || scoreB === null ? "—" : `${scoreA}–${scoreB}`
}
export function RapidTournamentPage({ tournamentId, view }: { tournamentId: string; view: View }) {
  const { tx, locale } = useI18n()
  const router = useRouter()
  const { data: session } = useSession()
  const account = session?.user?.email
  const [data, setData] = useState<TournamentData | null>(() => readTournamentSnapshot<TournamentData>(account, tournamentId))
  const [error, setError] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [busyAction, setBusyAction] = useState("")
  const [clockOffset, setClockOffset] = useState<number | null>(() => data?.clockOffset ?? null)
  const [liveKey, setLiveKey] = useState("")
  const [selectedPlayerId, setSelectedPlayerId] = useState("")
  const [actionError, setActionError] = useState("")
  const [dismissedPrompt, setDismissedPrompt] = useState("")
  const refresh = useCallback(() => setRefreshKey((value) => value + 1), [])
  useEffect(() => {
    let active = true
    // The first read can join one already in flight; later ones must see the latest changes.
    void fetchTournament(tournamentId, refreshKey === 0).then((result) => {
      if (!active) return
      if (!result.ok) {
        // Deleted or closed to this account: its clock and alerts stop too.
        if ([401, 403, 404].includes(result.status)) { dropDeletedTournament(account, tournamentId); setData(null) }
        setError(true); return
      }
      const received = result.data as TournamentData, serverTime = Date.parse(received.serverNow ?? "")
      const offset = Number.isFinite(serverTime) ? serverTime - Date.now() : undefined
      const next = { ...received, clockOffset: offset }
      rememberTournamentSnapshot(account, tournamentId, next)
      if (offset !== undefined) setClockOffset((value) => value ?? offset)
      setData(next); setError(false)
    })
    return () => { active = false }
  }, [account, refreshKey, tournamentId])
  // Both stay stable between reads that do not change them, so the clock and its sounds are not restarted.
  const configurationKey = data && !data.traditional ? JSON.stringify(data.tournament.configuration) : ""
  const releaseKey = configurationKey ? JSON.stringify(data!.rounds.map((round) => ({ round: round.round, releasedAt: round.releasedAt }))) : ""
  const config = useMemo(() => configurationKey ? readLegacyRapidConfiguration(JSON.parse(configurationKey) as Record<string, number | string>) : null, [configurationKey])
  const releases = useMemo(() => configurationKey ? getRapidReleases((JSON.parse(configurationKey) as Record<string, unknown>).format, JSON.parse(releaseKey) as Array<{ round: number; releasedAt?: string }>) : undefined, [configurationKey, releaseKey])
  // Opening the Inicio of a running tournament starts following it; its other tabs keep it fresh.
  useEffect(() => {
    if (!data) return
    const followed = toFollowedTournament(data)
    if (!followed) unfollowRapidTournament(tournamentId)
    else if (view === "summary") followRapidTournament(followed)
    else updateRapidTournament(followed)
  }, [data, view, tournamentId])
  const runningSince = data?.tournament.status === "in_progress" ? data.tournament.startedAt : null
  useEffect(() => {
    if (!runningSince || !config) return
    const update = () => { const state = getRapidLiveState(runningSince, Date.now() + (clockOffset ?? 0), config, releases); setLiveKey(state ? `${state.phase}:${state.round}` : "") }
    const first = window.setTimeout(update, 0), timer = window.setInterval(update, 1000)
    document.addEventListener("visibilitychange", update)
    return () => { window.clearTimeout(first); window.clearInterval(timer); document.removeEventListener("visibilitychange", update) }
  }, [runningSince, config, releases, clockOffset])
  const [livePhase = "", livePhaseRound = "0"] = runningSince ? liveKey.split(":") : []
  const liveRound = Number(livePhaseRound)
  const organising = isTournamentManager(data?.access.role)
  const status = data?.tournament.status
  const refreshDelay = data ? getTournamentRefreshDelay({ status: data.tournament.status, phase: livePhase, organiser: organising, players: data.players.length }) : null
  useEffect(() => {
    if (!status || status === "finished") return
    const visible = () => { if (!document.hidden) refresh() }
    const timer = refreshDelay ? window.setInterval(visible, refreshDelay) : undefined
    document.addEventListener("visibilitychange", visible)
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", visible) }
  }, [status, refreshDelay, refresh])
  const isDynamic = data?.tournament.configuration.format === "dynamic_mexicano"
  const isFixed = !data?.traditional && data?.tournament.configuration.pairing === "fixed"
  const generatedRoundCount = data?.matches.reduce((maximum, match) => Math.max(maximum, match.round), 0) ?? 0
  const fixedRanking = useMemo(() => {
    if (!data || !isFixed) return null
    try {
      const teams = fixedTeamsFromPlayers(data.players), names = new Map(data.players.map(player => [player.id,player.name]))
      return calculateFixedRapidStandings(teams, data.matches, isDynamic ? "dynamic_mexicano" : "balanced_americana", generatedRoundCount).map(row => ({ ...row, name: row.playerIds.map(id => names.get(id) ?? "").join(" / ") }))
    } catch { return null }
  }, [data,isFixed,isDynamic,generatedRoundCount])
  const mexicanoStandings = useMemo(() => data && isDynamic ? isFixed ? fixedRanking ?? [] : calculateMexicanoStandings(data.players, data.matches, generatedRoundCount) : [], [data, generatedRoundCount, isDynamic,isFixed,fixedRanking])
  const standings = useMemo(() => data && !isDynamic ? isFixed ? (fixedRanking ?? []).map((row): RapidStanding => ({ player: row.name, played: row.played, pending: row.pending, wins: row.wins, pointsFor: row.pointsFor, pointsAgainst: row.pointsAgainst, averagePercent: row.averagePercent, globalPercent: row.globalPercent, position: row.position })) : calculateRapidStandings(data.players.map((player) => player.name), data.matches) : [], [data, isDynamic,isFixed,fixedRanking])
  const scoredMatches = data?.matches.filter((match) => match.scoreA !== null && match.scoreB !== null).length ?? 0
  const champions = data ? isDynamic ? data.tournament.status === "finished" ? mexicanoStandings.filter((item) => item.position === 1) : [] : getTournamentChampions(standings, data.tournament.status, scoredMatches, data.matches.length) : []
  const championNames = champions.map((item) => "name" in item ? item.name : item.player)
  const championScore = champions[0] ? "rating" in champions[0] ? champions[0].rating : champions[0].averagePercent : 0
  const selectedPlayer = data?.players.find((player) => player.id === selectedPlayerId) ?? data?.players[0]
  // Who rests in a round still to be generated depends only on who has played before.
  const predictedRests = useMemo(() => {
    if (!data || !isDynamic || data.traditional) return null
    const configuration = data.tournament.configuration
    const input = { history: data.matches, courts: Number(configuration.courts), rounds: Number(configuration.rounds), seed: Number(configuration.generationSeed) || 0 }
    try { return isFixed ? predictFixedRests({ ...input, teams: fixedTeamsFromPlayers(data.players) }) : predictMexicanoRests({ ...input, players: data.players }) }
    catch { return null }
  }, [data, isDynamic, isFixed])
  const followUp = data && !data.traditional && runningSince && isTournamentManager(data.access.role) ? getRapidRoundFollowUp({ phase: livePhase, phaseRound: liveRound, rounds: Number(data.tournament.configuration.rounds), generatedRounds: isDynamic ? generatedRoundCount : data.rounds.length, dynamic: isDynamic, matches: data.matches }) : null
  const promptKey = followUp ? `${tournamentId}:${runningSince}:${followUp.round}:${followUp.mode}` : ""
  const promptDismissed = Boolean(promptKey) && (dismissedPrompt === promptKey || dismissedRoundPrompts.has(promptKey))
  const isPlayer = data?.access.role === "player"
  const closedToPlayers = isPlayer && view !== "summary" && view !== "standings"
  useEffect(() => { if (closedToPlayers) router.replace(`/tournaments/${tournamentId}`) }, [closedToPlayers, router, tournamentId])
  async function performAction(action: "draw" | "start" | "next-round" | "finish" | "restart" | "delete") {
    if (action === "restart" && !window.confirm(tx("Se borrarán todos los resultados y empezarán dos minutos de preparación. Se conservan jugadores y cruces. ¿Reiniciar el torneo?"))) return
    if (action === "delete" && !window.confirm(tx("Se eliminarán definitivamente este torneo, sus jugadores y resultados. ¿Eliminar el torneo?"))) return
    setBusyAction(action); setActionError("")
    try {
      if (action === "start" || action === "restart") await enableRapidAudio(tournamentId)
      const response = await fetch(`/api/tournaments/${encodeURIComponent(tournamentId)}${action === "delete" ? "" : `/${action}`}`, { method: action === "delete" ? "DELETE" : "POST" })
      if (!response.ok) { if (action === "start" || action === "restart") disableRapidAudio(); setActionError(tx(action === "draw" ? "El sorteo está bloqueado porque el torneo ya ha comenzado." : action === "start" ? "No se ha podido iniciar el torneo." : action === "next-round" ? "Completa todos los resultados de la ronda actual antes de generar la siguiente." : action === "finish" ? "Registra todos los resultados antes de finalizar." : "No se ha podido completar la acción. Comprueba tu conexión e inténtalo de nuevo.")); return }
      if (action === "start" || action === "finish" || action === "restart" || action === "delete") requestTournamentListRefresh()
      // The next screen must not paint the state from before this change.
      if (action === "start" || action === "restart") forgetTournamentSnapshot(account, tournamentId)
      if (action === "delete") { dropDeletedTournament(account, tournamentId); router.replace("/leagues"); return }
      if (action === "start" || action === "restart") { refresh(); if (view !== "summary") router.push(`/tournaments/${tournamentId}`) }
      else refresh()
    } catch { if (action === "start" || action === "restart") disableRapidAudio(); setActionError(tx("No se ha podido completar la acción. Comprueba tu conexión e inténtalo de nuevo.")) }
    finally { setBusyAction("") }
  }
  if (!data) return <div className="space-y-3 py-8"><Link href="/leagues" className="app-top-back-control text-sm font-semibold text-neutral-500"><span aria-hidden="true" className="mr-1 inline-block">←</span>{tx("Competiciones")}</Link><AppCard><p role={error ? "alert" : "status"} className="text-sm font-semibold text-neutral-600">{error ? tx("No se ha podido cargar este torneo o no tienes acceso.") : tx("Cargando torneo…")}</p>{error ? <button className={`${buttonClass} mt-3`} onClick={refresh}>{tx("Reintentar")}</button> : null}</AppCard></div>
  if (closedToPlayers) return null
  if (data.traditional) return <TraditionalTournamentPage key={tournamentId} data={data} state={data.traditional} view={view} onRefresh={refresh}/>
  if (isFixed && !fixedRanking) return <AppCard><p role="alert">{tx("Las parejas guardadas no son válidas. Revisa la configuración del torneo.")}</p></AppCard>
  const tournament = data.tournament
  const canManage = isTournamentManager(data.access.role)
  const venue = [...new Set(tournament.courtNames.flatMap((courtName) => {
    const location = courtName.match(/^(.*) · Pista [1-4]$/)?.[1]?.trim()
    return location ? [location] : []
  }))].join(" · ")
  const matchesByRound = (roundNumber: number) => data.matches.filter((match) => match.round === roundNumber)
  const matchCards = (matches: TournamentData["matches"]) => matches.map((match) => <MatchResult key={match.id} tournamentId={tournamentId} match={match} status={tournament.status} onSaved={refresh} canManage={canManage && (!isDynamic || match.round === generatedRoundCount)} />)
  const restingIn = (roundNumber: number) => {
    const pending = isDynamic && roundNumber > generatedRoundCount
    if (pending && !predictedRests) return null
    const playing = new Set(matchesByRound(roundNumber).flatMap((match) => [...match.teamAIds, ...match.teamBIds]))
    return data.players.filter((player) => pending ? predictedRests?.get(roundNumber)?.includes(player.id) : !playing.has(player.id))
  }
  const restBlock = (resting: TournamentData["players"], extra = "") => <div className={`${styles.rest} ${extra}`}><p className={styles.eyebrow}>{tx("Descansan")} · {resting.length}</p><div className={styles.restPlayers}>{resting.map((player) => <span key={player.id}>{player.name}</span>)}</div></div>
  // A round as Inicio shows it: its matches, or that they are still to come, and who sits out.
  const roundOverview = (roundNumber: number) => {
    const resting = restingIn(roundNumber)
    return <div className="space-y-2">{isDynamic && roundNumber > generatedRoundCount ? <p className={styles.help}>{tx("Partidos pendientes de generar")}</p> : matchCards(matchesByRound(roundNumber))}{resting?.length ? restBlock(resting, styles.panel) : null}</div>
  }
  const rankingRests = getRankingRests(data.rounds.map((round) => {
    const matches = matchesByRound(round.round)
    return { round: round.round, restingIds: restingIn(round.round)?.map((player) => player.id) ?? [], scored: matches.length > 0 && matches.every((match) => match.scoreA !== null && match.scoreB !== null) }
  }), tournament.status === "in_progress")
  const closePrompt = () => { dismissedRoundPrompts.add(promptKey); setDismissedPrompt(promptKey) }
  const finishPrompt = (mode: RapidRoundFollowUp["mode"]) => {
    if (mode === "finish") requestTournamentListRefresh()
    closePrompt(); refresh()
  }
  const statusLabel = tournament.status === "draft" ? tx("Borrador") : tournament.status === "in_progress" ? tx("En curso") : tx("Finalizado")
  const currentRoundMatches = data.matches.filter((match) => match.round === generatedRoundCount)
  const currentRoundComplete = currentRoundMatches.length > 0 && currentRoundMatches.every((match) => match.scoreA !== null && match.scoreB !== null)
  const complete = isDynamic ? generatedRoundCount === Number(tournament.configuration.rounds) && currentRoundComplete : data.matches.length > 0 && scoredMatches === data.matches.length
  const canGenerateNextRound = isDynamic && tournament.status === "in_progress" && generatedRoundCount < Number(tournament.configuration.rounds) && currentRoundComplete
  const displayStart = tournament.startedAt ?? tournament.startsAt
  if (!config) return null
  const formatLabel = `${isDynamic ? tx("Torneo rápido · Mexicano dinámico") : tx("Torneo rápido · Americana equilibrada")}${isFixed ? ` · ${tx("Parejas fijas")}` : ""}`
  const expectedMatchCount = Number(config.rounds) * Math.min(Number(config.courts), Math.floor(data.players.length / 4))
  const rawChecks = isDynamic ? { passed: true, allPassed: true, checks: [], players: [] } : buildRapidScheduleChecks(data.players, data.matches, config)
  const auditChecks = rawChecks.checks.map(check => isFixed && check.id === "partners-and-opponents" ? { id: "fixed-pairs", passed: Boolean(fixedRanking) } : check)
  const scheduleChecks = { ...rawChecks, checks: auditChecks, allPassed: auditChecks.every(check => check.passed) }
  const configMatches = data.matches.length
  const checkLabels: Record<string, string> = {
    "complete-calendar": `${configMatches} ${tx("partidos")} · ${data.rounds.length} ${tx("rondas")} · ${tx("sin jugadores duplicados")}`,
    "equal-participation": tx("Participación equilibrada, descansos y minutos por jugador"),
    "breaks-and-streaks": tx("Descansos y rachas de juego equilibrados"),
    "partners-and-opponents": tx("Se minimizan repeticiones de compañeros y rivales"),
    "court-balance": tx("Mismo número de partidos programados en cada pista"),
    "player-court-balance": tx("Reparto de pistas por jugador; puede no ser exacto con pocas rondas"),
    "fixed-pairs": tx("Las parejas se mantienen durante todo el torneo"),
  }
      const scheduleValidation = <section className={`${styles.panel} p-3`} aria-labelledby="schedule-validation"><div className="flex items-center justify-between gap-2"><h2 id="schedule-validation" className="type-panel-title font-black">{tx("Validación del sorteo")}</h2><span className={`${styles.chip} ${scheduleChecks.allPassed ? "text-emerald-800" : scheduleChecks.passed ? "text-amber-800" : "text-red-800"}`}>{scheduleChecks.allPassed ? tx("Todo correcto") : scheduleChecks.passed ? tx("Con observaciones") : tx("Revisar")}</span></div><ul className="mt-2 space-y-1.5">{scheduleChecks.checks.map((check) => <li key={check.id} className="flex items-start gap-2 text-xs font-semibold"><span aria-hidden="true" className={check.passed ? "text-emerald-700" : "text-red-700"}>{check.passed ? "✓" : "!"}</span><span>{checkLabels[check.id]}</span></li>)}</ul><details className="mt-2"><summary className="cursor-pointer text-xs font-bold">{tx("Detalle por jugador")}</summary><div className="mt-2 overflow-x-auto" role="region" aria-label={tx("Detalle por jugador")} tabIndex={0}><table className="w-full min-w-[430px] text-left text-xs"><thead><tr>{[tx("Jugador"),tx("Partidos"),tx("Descansos"),tx("Minutos"),tx("Máx. seguidos"),`${tx("Compañeros")} / ${tx("Rivales")}`,tx("Pistas")].map((label) => <th className="px-1 py-1 font-black" key={label}>{label}</th>)}</tr></thead><tbody>{scheduleChecks.players.map((player) => <tr key={player.id} className="border-t border-neutral-100"><td className="px-1 py-1 font-bold">{player.name}</td><td className="px-1 py-1">{player.played}</td><td className="px-1 py-1">{player.rested}</td><td className="px-1 py-1">{player.playedMinutes}</td><td className="px-1 py-1">{player.maxConsecutivePlayed} / {player.maxConsecutiveRested}</td><td className="px-1 py-1">{player.uniquePartners} / {player.uniqueOpponents}</td><td className="px-1 py-1">{player.courts.slice(0, Math.min(tournament.courtNames.length, Math.floor(data.players.length / 4))).join(" / ")}</td></tr>)}</tbody></table></div><p className="mt-1 text-xs text-neutral-500">{tx("Máx. seguidos: jugando / descansando · Pistas en orden")}</p></details></section>
  const errorNotice = actionError ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{actionError}</p> : null
  const backLink = <Link href="/leagues" className="app-top-back-control text-sm font-semibold text-neutral-500"><span aria-hidden="true" className="mr-1 inline-block">←</span>{tx("Competiciones")}</Link>
  const screenTitle = view === "standings" ? complete ? tx("Clasificación final") : tx("Clasificación provisional") : view === "calendar" ? tx("Rondas y partidos") : view === "players" ? tx("Jugador") : null
  const screenDetail = view === "standings" ? `${tx("Resultados registrados")} · ${scoredMatches}/${isDynamic ? expectedMatchCount : configMatches}` : view === "calendar" ? `${isDynamic ? `${generatedRoundCount}/${config.rounds}` : data.rounds.length} ${tx("rondas")}` : `${data.players.length} ${tx("jugadores")}`
  return <div className={`${styles.theme} ${styles.page}`} style={tournamentAccentStyle(tournament.accentColor)}>
    {/* Like the league screens: the title names the screen and the line under it says which competition it is. */}
    <header className={`app-page-header ${styles.header}`} style={tournament.accentColor ? { borderLeft: `0.25rem solid ${tournament.accentColor}` } : undefined}>{backLink}<div className="flex min-w-0 items-center gap-2">{!screenTitle && tournament.logoUrl ? <LeagueLogo league={tournament} label={tx("Logo del torneo")} size="sm" /> : null}<h1 className={`type-page-title font-black ${styles.headerTitle}`}>{screenTitle ?? tournament.name}</h1></div>{screenTitle ? <><p className={styles.headerCompetition}>{tournament.name}</p><div className={styles.headerContext}><span>{screenDetail}</span></div></> : <><div className={styles.headerContext}><span>{formatDate(displayStart, locale)} · {tournament.startedAt ? `${tx("Inicio real")} ` : ""}{formatTime(displayStart, locale)}</span><span>· {statusLabel}</span></div>{venue ? <p className={styles.headerLocation}>{venue}</p> : null}</>}</header>
    {view === "summary" && isPlayer ? <TournamentPlayerHome tournamentId={tournamentId} data={data} config={config} releases={releases} clockOffset={clockOffset ?? 0} dynamic={Boolean(isDynamic)} generatedRounds={generatedRoundCount} restingIn={restingIn} rows={buildRankingRows({ players: data.players, matches: data.matches, dynamic: Boolean(isDynamic), fixed: Boolean(isFixed) })} /> : null}
    {view === "summary" && !isPlayer ? <>
      {tournament.description ? <p className={`${styles.help} break-words`}>{tournament.description}</p> : null}
      {champions.length ? <AppCard className="border-amber-300 bg-amber-50"><p className="text-xs font-black uppercase tracking-wider text-amber-900">{champions.length > 1 ? tx("Campeones") : tx("Campeón")}</p><p className="mt-1 text-lg font-black">{championNames.join(" · ")}</p><p className="mt-1 text-sm font-bold">{championScore.toFixed(2)}%</p></AppCard> : tournament.status === "finished" ? <AppCard className="border-amber-300 bg-amber-50"><p className="text-xs font-black uppercase tracking-wider text-amber-900">{tx("Campeón")}</p><p className="mt-1 text-lg font-black">{tx("Posición compartida")}</p></AppCard> : null}
      {canManage && tournament.status === "finished" ? <section className={`${styles.panel} p-3 space-y-2`} aria-label={tx("Gestionar torneo finalizado")}><h2 className="type-panel-title font-black">{tx("Gestionar torneo finalizado")}</h2>{data.canRestartForTesting ? <><p className={styles.help}>{tx("Reinicio temporal para pruebas hasta el 25 de octubre. Borra resultados y conserva jugadores y cruces.")}</p><button className={`${styles.secondary} w-full`} disabled={busyAction !== ""} onClick={() => void performAction("restart")}>{busyAction === "restart" ? tx("Iniciando…") : tx("Reiniciar para pruebas")}</button></> : null}{data.access.role === "creator" ? <button className={`${buttonClass} w-full text-red-700`} disabled={busyAction !== ""} onClick={() => void performAction("delete")}>{tx("Eliminar torneo")}</button> : null}</section> : null}
      {tournament.status === "in_progress" ? tournament.startedAt ? <RapidTournamentLive key={tournament.startedAt} tournamentId={tournamentId} startedAt={tournament.startedAt} clockOffset={clockOffset ?? 0} plannedEnd={Date.parse(tournament.startsAt) + config.reservationMinutes * 60_000} config={config} releases={releases} canManage={canManage} rounds={Object.fromEntries(data.rounds.map((round) => [round.round, roundOverview(round.round)]))} actions={<>
        {followUp && promptDismissed ? <button type="button" className={`${styles.primary} w-full`} onClick={() => { dismissedRoundPrompts.delete(promptKey); setDismissedPrompt("") }}>{tx("Anotar resultados de la ronda")} {followUp.round}</button> : null}
        {canManage && canGenerateNextRound ? <button className={`${primaryClass} w-full`} disabled={busyAction !== ""} onClick={() => void performAction("next-round")}>{busyAction === "next-round" ? tx("Generando…") : tx("Generar siguiente ronda")}</button> : null}
        {canManage && complete ? <button className={`${primaryClass} w-full`} disabled={busyAction !== ""} onClick={() => void performAction("finish")}>{busyAction === "finish" ? tx("Finalizando…") : tx("Finalizar torneo")}</button> : null}
        {errorNotice}
      </>} /> : <AppCard><p className="text-sm font-semibold">{tx("No se ha podido recuperar la hora real de inicio.")}</p></AppCard> : null}
      <AppCard><p className="text-xs font-black uppercase tracking-wider text-neutral-500">{formatLabel}</p><p className="mt-2 text-sm font-bold">{data.players.length} {tx("jugadores")} · {tournament.courtNames.length} {tx("pistas")} · {data.rounds.length} {tx("rondas")}</p><p className="mt-1 text-xs font-semibold text-neutral-500">{config.roundMinutes} min + {config.transitionMinutes} min · {config.reservationMinutes} min {tx("de reserva")}</p>{tournament.status === "in_progress" ? <p className="mt-2 text-sm font-black">{tx("Resultados registrados")} · {scoredMatches}/{isDynamic ? expectedMatchCount : configMatches}</p> : null}</AppCard>
      {canManage && tournament.status === "draft" ? <AppCard><p className="text-sm font-black">{tx(isDynamic ? "La primera ronda se generará al iniciar" : "Revisa las rondas antes de empezar")}</p><p className="mt-1 text-xs text-neutral-600">{tx(isDynamic ? "Las siguientes rondas se crearán con los resultados de la anterior." : "Puedes volver a sortear hasta que inicies el torneo.")}</p>{!isDynamic ? <Link href={`/tournaments/${tournamentId}/calendar`} className={`${primaryClass} mt-3 w-full`}>{tx("Revisar rondas")}</Link> : null}<button className={`${buttonClass} mt-2 w-full`} disabled={busyAction !== "" || (!isDynamic && !scheduleChecks.passed)} onClick={() => void performAction("start")}>{busyAction === "start" ? tx("Iniciando…") : tx("Iniciar torneo")}</button></AppCard> : null}
      {canManage && tournament.status === "draft" && !isDynamic ? scheduleValidation : null}
      {tournament.status === "draft" ? <AppCard><p className="mb-2 text-sm font-black">{tx("Próximos partidos")}</p>{isDynamic ? <p className="text-sm text-neutral-500">{tx("La primera ronda se genera al iniciar el torneo.")}</p> : data.rounds[0] ? roundOverview(data.rounds[0].round) : null}</AppCard> : null}
    </> : null}
    {view === "calendar" ? <>
      {canManage && tournament.status === "draft" ? <div className={`${styles.panel} ${styles.draft}`}><p className="text-sm font-black">{tx(isDynamic ? "Rondas dinámicas" : "Sorteo provisional")}</p><p className={`${styles.help} mt-1`}>{tx(isDynamic ? "La primera ronda se genera al iniciar el torneo." : "Puedes volver a sortear antes de empezar.")}</p><div className={`mt-3 grid gap-2 ${isDynamic ? "grid-cols-1" : "grid-cols-2"}`}>{!isDynamic ? <button className={styles.secondary} disabled={busyAction !== ""} onClick={() => void performAction("draw")}>{busyAction === "draw" ? tx("Sorteando…") : tx("Volver a sortear")}</button> : null}<button className={styles.primary} disabled={busyAction !== "" || (!isDynamic && !scheduleChecks.passed)} onClick={() => void performAction("start")}>{busyAction === "start" ? tx("Iniciando…") : tx("Iniciar torneo")}</button></div></div> : null}
      {canManage && tournament.status === "draft" && !isDynamic ? scheduleValidation : null}
      {data.rounds.map((round) => {
        const matches = matchesByRound(round.round)
        const pendingRound = isDynamic && round.round > generatedRoundCount
        const resting = restingIn(round.round)
        return <section key={round.round} aria-labelledby={`round-${round.round}`} className={`${styles.panel} ${styles.round}`}><header className={styles.roundHeader}><div className="flex items-center gap-2"><span className={styles.roundNumber} aria-hidden="true">{round.round}</span><h3 id={`round-${round.round}`} aria-label={`${tx("Ronda")} ${round.round} · ${formatTime(round.startsAt, locale)}–${formatTime(round.endsAt, locale)}`} className="text-sm font-black">{tx("Ronda")} {round.round}</h3></div><p className={`${styles.roundTime} type-caption font-bold`}>{formatTime(round.startsAt, locale)}–{formatTime(round.endsAt, locale)}</p></header><div className={styles.roundMatches}>{pendingRound ? <p className={styles.help}>{tx("Partidos pendientes de generar")}</p> : matchCards(matches)}</div>{resting ? restBlock(resting) : null}</section>
      })}
      {canManage && canGenerateNextRound ? <button className={`${primaryClass} w-full`} disabled={busyAction !== ""} onClick={() => void performAction("next-round")}>{busyAction === "next-round" ? tx("Generando…") : tx("Generar siguiente ronda")}</button> : null}
    </> : null}
    {view === "standings" ? <>
      <RapidStandingsTable title={screenTitle ?? ""} rows={buildRankingRows({ players: data.players, matches: data.matches, dynamic: isDynamic, fixed: isFixed })} restsOf={rankingRests.of} openRound={rankingRests.openRound} selfId={data.access.playerId} dynamic={isDynamic} fixed={isFixed} />
      {champions.length ? <AppCard className="border-amber-300 bg-amber-50"><p className="text-xs font-black uppercase text-amber-900">{champions.length > 1 ? tx("Campeones") : tx("Campeón")}</p><p className="mt-1 text-lg font-black">{championNames.join(" · ")}</p></AppCard> : null}
    </> : null}
    {view === "players" ? <>
      {data.playersCanView && data.players.some((player) => player.userId) ? <p className="text-xs font-semibold text-emerald-800">{tx("Los jugadores vinculados a una cuenta ya ven este torneo en Competiciones.")}</p> : null}
      <label className="block space-y-1"><span className="text-sm font-black">{tx("Selecciona un jugador")}</span><select className="min-h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 font-bold" value={selectedPlayer?.id ?? ""} onChange={(event) => setSelectedPlayerId(event.target.value)}>{data.players.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label>
      {selectedPlayer ? data.rounds.map((round) => {
        const match = matchesByRound(round.round).find((item) => [...item.teamAIds, ...item.teamBIds].includes(selectedPlayer.id))
        if (!match) return <AppCard key={round.round}><p className="text-sm font-black">{tx("Ronda")} {round.round} · {formatTime(round.startsAt, locale)}–{formatTime(round.endsAt, locale)}</p><p className="mt-2 text-sm font-bold text-neutral-600">{tx(isDynamic && round.round > generatedRoundCount && !predictedRests?.get(round.round)?.includes(selectedPlayer.id) ? "Partido pendiente de generar" : "Descansas esta ronda")}</p></AppCard>
        const isTeamA = match.teamAIds.includes(selectedPlayer.id)
        const ownTeam = isTeamA ? match.teamA : match.teamB
        const partner = ownTeam.find((_, index) => (isTeamA ? match.teamAIds : match.teamBIds)[index] !== selectedPlayer.id)
        const rivals = isTeamA ? match.teamB : match.teamA
        const ownScore = isTeamA ? match.scoreA : match.scoreB
        const rivalScore = isTeamA ? match.scoreB : match.scoreA
        return <AppCard key={round.round}><p className="text-sm font-black">{tx("Ronda")} {round.round} · {formatTime(round.startsAt, locale)}–{formatTime(round.endsAt, locale)}</p><p className="mt-2 text-xs font-black uppercase text-neutral-500">{match.courtName}</p><p className="mt-1 text-sm font-bold">{tx("Tu compañero")}: {partner}</p><p className="text-sm font-semibold">{tx("Rivales")}: {rivals.join(" / ")}</p><p className="mt-1 text-sm font-black">{scoreLabel(ownScore, rivalScore)}</p></AppCard>
      }) : null}
    </> : null}
    {followUp && !promptDismissed && view === "summary" ? <RoundResultsDialog key={promptKey} tournamentId={tournamentId} followUp={followUp} matches={matchesByRound(followUp.round)} onClose={closePrompt} onChanged={refresh} onDone={finishPrompt} /> : null}
    {view === "summary" && runningSince ? null : errorNotice}
  </div>
}
type TournamentInvite = { tournament: { id: string; name: string; startsAt: string }; players: Array<{ id: string; name: string }>; expiresAt: string }
export function TournamentInviteFlow({ code }: { code: string }) {
  const { tx, locale } = useI18n()
  const { data: session, status } = useSession()
  const router = useRouter()
  const [invite, setInvite] = useState<TournamentInvite | null>(null)
  const [selectedPlayerId, setSelectedPlayerId] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [linkedOnly, setLinkedOnly] = useState(false)
  const callbackUrl = `/tournament-invite/${encodeURIComponent(code)}`
  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/tournament-invites/${encodeURIComponent(code)}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error("invite_not_found"); return response.json() as Promise<TournamentInvite> })
      .then((result) => { setInvite(result); setSelectedPlayerId(result.players[0]?.id ?? "") })
      .catch(() => { if (!controller.signal.aborted) setError(tx("Esta invitación ha caducado o ya no está disponible.")) })
    return () => controller.abort()
  }, [code, tx])
  async function claim() {
    if (!selectedPlayerId) return
    setBusy(true); setError("")
    try {
      const response = await fetch(`/api/tournament-invites/${encodeURIComponent(code)}/claim`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ playerId: selectedPlayerId }) })
      const result = await response.json().catch(() => null)
      if (!response.ok || typeof result?.tournamentId !== "string") throw new Error("invite_not_available")
      requestTournamentListRefresh()
      // Until the tournament is opened to its players, a participant has no screens to land on.
      if (result.canView === false) setLinkedOnly(true)
      else router.replace(`/tournaments/${result.tournamentId}${result.role === "player" ? "" : "/players"}`)
    } catch { setError(tx("No se ha podido aceptar la invitación. Puede que el jugador ya esté vinculado o que el enlace haya caducado.")) }
    finally { setBusy(false) }
  }
  if (linkedOnly) return <main className="mx-auto flex min-h-[70vh] max-w-md items-center px-4 py-8"><AppCard className="w-full space-y-3"><p className="text-xs font-black uppercase tracking-wider text-neutral-500">{tx("Invitación a torneo")}</p><h1 className="text-xl font-black">{invite?.tournament.name}</h1><p role="status" className="text-sm font-semibold leading-5">{tx("Tu cuenta ya está vinculada a tu nombre en este torneo.")}</p><Link href="/leagues" className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-neutral-950 px-4 text-center font-black text-white">{tx("Mis Competiciones")}</Link></AppCard></main>
  return <main className="mx-auto flex min-h-[70vh] max-w-md items-center px-4 py-8"><AppCard className="w-full space-y-3"><p className="text-xs font-black uppercase tracking-wider text-neutral-500">{tx("Invitación a torneo")}</p>{invite ? <><h1 className="text-xl font-black">{invite.tournament.name}</h1><p className="text-sm leading-5 font-semibold">{tx("Elige tu nombre para vincularlo a tu cuenta. Solo selecciona el perfil que te corresponde.")}</p><p className="text-xs text-neutral-500">{new Intl.DateTimeFormat(locale === "eu" ? "eu-ES" : locale === "en" ? "en-GB" : "es-ES", { dateStyle: "medium", timeStyle: "short" }).format(new Date(invite.tournament.startsAt))}</p>{status === "loading" ? <p role="status" className="text-sm">{tx("Comprobando tu cuenta…")}</p> : session?.user ? <><div className="grid grid-cols-2 gap-2">{invite.players.map((player) => <button key={player.id} type="button" disabled={busy} onClick={() => setSelectedPlayerId(player.id)} className={`min-h-11 rounded-xl px-3 py-2 text-sm font-black ${selectedPlayerId === player.id ? "bg-neutral-950 text-white" : "border border-neutral-200 bg-white text-neutral-800"}`}>{player.name}</button>)}</div><button className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-neutral-950 px-4 text-center font-black text-white disabled:opacity-50" disabled={busy || !selectedPlayerId} onClick={() => void claim()}>{busy ? tx("Aceptando…") : tx("Vincular mi perfil")}</button></> : <button className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-neutral-950 px-4 text-center font-black text-white" onClick={() => void signIn("google", { callbackUrl })}>{tx("Entrar con Google para continuar")}</button>}</> : <p role={error ? "alert" : "status"} className="text-sm font-semibold">{error || tx("Cargando invitación…")}</p>}{error && invite ? <p role="alert" className="text-sm font-semibold text-red-700">{error}</p> : null}</AppCard></main>
}
export { RapidTournamentCreateForm }
