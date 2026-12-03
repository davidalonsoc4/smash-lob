"use client"

import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { AddToCalendarButton } from "@/components/match/AddToCalendarButton"
import { CourtBookingSheet } from "@/components/match/CourtBookingSheet"
import { MatchResultButton } from "@/components/match/MatchResultButton"
import { BottomSheet } from "@/components/ui/BottomSheet"
import {
  MatchActionsContent,
  MatchActionsTrigger,
  type MatchActionPanel,
} from "@/components/match/MatchActionsMenu"
import { MatchResultForm } from "@/components/match/MatchResultForm"
import { MatchResultConfirmationCard } from "@/components/match/MatchResultConfirmationCard"
import { MatchScheduleForm } from "@/components/match/MatchScheduleForm"
import { MatchReservationConfirmation } from "@/components/match/MatchReservationConfirmation"
import { MatchCoinTossPanel } from "@/components/match/MatchCoinToss"
import { prefetchCoinToss } from "@/lib/matchCoinTossClient"
import { MatchDetailView } from "@/components/match/MatchDetailView"
import { SeasonContextLine } from "@/components/layout/SeasonContextLine"
import { MvpVotingCard } from "@/components/mvp/MvpVotingCard"
import { MatchResultDetails } from "@/components/match/MatchResultDetails"
import { CalendarAddIcon } from "@/components/calendar/CalendarAddIcon"
import { matchPrimaryButton, matchSecondaryButton, matchDestructiveButton } from "@/components/match/matchPanelStyles"
import { getMatchDisplayStatus } from "@/lib/matchLifecycle"
import { getPlayerDisplayName } from "@/lib/players"
import { AppCard } from "@/components/ui/AppCard"
import { BackButton } from "@/components/ui/BackButton"
import { useSeasonSettings } from "@/context/SeasonSettingsProvider"
import { buildSideStatistics } from "@/lib/matchSideRecommendations"
import { getMatchResultConfirmationState } from "@/lib/resultConfirmations"
import { useCurrentUser } from "@/context/CurrentUserProvider"
import { useLeagueAccess } from "@/context/LeagueAccessProvider"
import { useProfilePreload } from "@/hooks/useProfilePreload"
import { leaguePlayerRatingPath } from "@/lib/playerProfileData"
import { useMatchData, type MatchData } from "@/context/MatchDataProvider"
import type { WithCoinToss } from "@/lib/leagueCoinToss"
import { useMvp } from "@/context/MvpProvider"
import { useCurrentLeagueData } from "@/hooks/useCurrentLeagueData"
import { useMatchLeagueContext } from "@/hooks/useMatchLeagueContext"
import { useI18n } from "@/i18n/I18nProvider"
import { getMatchVotingProgress, getPlayerMatchVote, getRoundMvpPlayerIds } from "@/lib/mvp"
import { getRankingDisplayPosition } from "@/lib/rankingOrder"
import {
  findLeagueLocationByScheduleLocation,
  getLeagueLocationCalendarText,
} from "@/lib/leagueLocations"
import { formatShortDate } from "@/lib/rounds"
import {
  calculateBallCustodianAssignment,
  getOpeningRoundBallAllocation,
} from "@/lib/ballCustodianAssignment"
import { subscribeChatRealtime } from "@/lib/chatRealtimeClient"
import { createCoalescedRunner } from "@/lib/coalescedRunner"
import type { MatchChatCoordination } from "@/lib/matchChatCoordination"

export default function MatchDetailPage() {
  const { tx, t, locale } = useI18n()
  const { currentUserId } = useCurrentUser()
  const { canAccessLeague, isLeagueAdmin, isLeagueSpectator, isSuperuser } = useLeagueAccess()
  const {
    clearMatchResult,
    resultConfirmations,
    setMatchResultLocked,
    setMatchResultConfirmation,
    updateMatchSchedule,
    postponeMatch,
    clearMatchSchedule,
    matches: storedMatches,
  } = useMatchData()
  const { playerProfiles, seasonPlayers, getSeasonRoundSettings } = useSeasonSettings()
  const { votes, clearVotesForMatch } = useMvp()
  const params = useParams<{ id: string }>()
  const storedMatch = storedMatches.find(item => item.id === params.id)
  const isResolvingLeague = useMatchLeagueContext(params.id)
  const searchParams = useSearchParams()
  const {
    activeLeague,
    activeSeason,
    roundSettings,
    leaguePlayers,
    rounds,
    players,
    rankingPlayers,
    matches,
  } = useCurrentLeagueData(storedMatch?.seasonId, storedMatch && canAccessLeague(storedMatch.leagueId) ? storedMatch.leagueId : undefined)
  const [isEditingResult, setIsEditingResult] = useState(false)
  const [isClearingResult, setIsClearingResult] = useState(false)
  const [isUpdatingResultLock, setIsUpdatingResultLock] = useState(false)
  const [clearResultError, setClearResultError] = useState<string | null>(null)
  const [matchActionsMenuOpen, setMatchActionsMenuOpen] = useState(false)
  const [resultSheet, setResultSheet] = useState<"register" | "manage" | "vote" | null>(null)
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [courtOpen, setCourtOpen] = useState(() => searchParams.get("focus") === "booking")
  const [openMatchActionPanel, setOpenMatchActionPanel] =
    useState<MatchActionPanel>(null)

  // The toss of the match is asked as soon as the screen opens (in parallel with the rest), not when its card gets drawn.
  const maybeToss = storedMatch?.status === "scheduled" || storedMatch?.status === "scheduling"
  useEffect(() => {
    if (maybeToss) prefetchCoinToss("league", params.id)
  }, [maybeToss, params.id])
  const shouldFocusBooking = searchParams.get("focus") === "booking"
  const match = matches.find((item) => item.id === params.id)
  const matchId = match?.id ?? null
  const [coordination, setCoordination] = useState<MatchChatCoordination | null>(null)
  const [loadedCoordinationMatchId, setLoadedCoordinationMatchId] = useState<string | null>(null)
  useEffect(() => {
    if (!matchId) return
    let active = true
    let realtimeTopic: string | null = null
    let unsubscribeRealtime: () => void = () => undefined

    const refreshCoordination = async () => {
      const response = await fetch(`/api/matches/${encodeURIComponent(matchId)}/coordination`, { cache: "no-store" }).catch(() => null)
      const data = response ? await response.json().catch(() => null) : null
      if (!active || !response?.ok) return
      setCoordination(data?.coordination ?? null)
      setLoadedCoordinationMatchId(matchId)
      const nextTopic = typeof data?.realtimeTopic === "string" ? data.realtimeTopic : null
      if (nextTopic === realtimeTopic) return
      unsubscribeRealtime()
      realtimeTopic = nextTopic
      unsubscribeRealtime = subscribeChatRealtime(realtimeTopic, () => {
        if (!document.hidden) void refreshCoordinationOnce()
      })
    }

    const refreshCoordinationOnce = createCoalescedRunner(refreshCoordination)
    const timer = window.setTimeout(() => void refreshCoordination(), 0)
    return () => {
      active = false
      window.clearTimeout(timer)
      unsubscribeRealtime()
    }
  }, [matchId])
  const round = match
    ? rounds.find((item) => item.round === match.round)
    : undefined
  // The level of the four players is read in advance for their profiles (members only, players with an account).
  useProfilePreload(match && !isLeagueSpectator(match.leagueId)
    ? players.filter(player => player.userId !== null && [...match.teamA, ...match.teamB].includes(player.id)).map(player => leaguePlayerRatingPath(match.leagueId, player.id))
    : [])

  const hasRoundWindow = Boolean(round?.startsAt && round?.endsAt)
  const isPostponed = match?.status === "postponed"
  const openingRoundCreatorPlayerId = activeLeague.createdByUserId
    ? leaguePlayers.find((player) => player.userId === activeLeague.createdByUserId)?.id ?? null
    : null
  const seasonMatches = matches.filter((item) => item.seasonId === activeSeason.id)
  const openingRoundBallAllocation = getOpeningRoundBallAllocation(
    seasonMatches,
    roundSettings.openingRoundEnabled && roundSettings.openingRoundAt
      ? openingRoundCreatorPlayerId
      : null,
  )
  const ballAssignment = match && roundSettings.organizationBallsAssigned
    ? calculateBallCustodianAssignment({
        matches: seasonMatches,
        seasonPlayerIds: players.map((player) => player.id),
        priorityPlayerIds:
          roundSettings.ballsAssignmentMode === "selected"
            ? []
            : roundSettings.ballsAssignmentPriority,
        eligiblePlayerIds:
          roundSettings.ballsAssignmentMode === "selected"
            ? roundSettings.ballsAssignmentCustodianIds ?? []
            : undefined,
        playerNames: Object.fromEntries(players.map((player) => [player.id, player.displayName])),
        ...openingRoundBallAllocation,
      })
    : null
  const ballCustodianId = match ? ballAssignment?.byMatchId[match.id] ?? null : null
  const ballCustodianName = ballCustodianId
    ? players.find((player) => player.id === ballCustodianId)?.displayName ??
      leaguePlayers.find((player) => player.id === ballCustodianId)?.displayName ??
      ballCustodianId
    : null

  function getRoundWindowText() {
    if (!round?.startsAt || !round?.endsAt) {
      return null
    }

    return `${t.rounds.from} ${formatShortDate(round.startsAt, locale)} ${
      t.rounds.to
    } ${formatShortDate(round.endsAt, locale)}`
  }

  function getRoundStatusText() {
    if (!round) {
      return ""
    }

    const labelByStatus = {
      upcoming: t.rounds.statusUpcoming,
      active: t.rounds.statusActive,
      overdue: t.rounds.statusOverdue,
      completed: t.rounds.statusCompleted,
    }

    return labelByStatus[round.status]
  }

  if (!match) {
    return (
      <div className="space-y-4">
        <header className="app-page-header">
          <BackButton fallbackHref="/matches" label={t.common.back} />
          <h1 className="type-page-title">{tx("Partido")}</h1>
        </header>

        <AppCard>
          <p className="font-bold" role="status">{isResolvingLeague ? tx("Cargando...") : t.matchDetail.notFound}</p>
          {!isResolvingLeague ? <Link href="/leagues" className="mt-3 inline-flex min-h-10 items-center underline underline-offset-4">{tx("Ver mis competiciones")}</Link> : null}
        </AppCard>
      </div>
    )
  }


  async function handleClearResult() {
    if (!match || isClearingResult) {
      return
    }

    const confirmed = window.confirm(
      tx("¿Seguro que quieres limpiar el resultado? El partido volverá a quedar pendiente de resultado y se eliminarán los sets guardados.")
    )

    if (!confirmed) {
      return
    }

    setIsClearingResult(true)
    setClearResultError(null)

    const cleared = await clearMatchResult(match.id)

    if (cleared) {
      await clearVotesForMatch(match.id)
    }

    setIsClearingResult(false)

    if (!cleared) {
      setClearResultError(
        "No se ha podido limpiar el resultado. Revisa Supabase o smash-lob-last-supabase-error."
      )
      return
    }

    setIsEditingResult(false)
  }

  async function handleToggleResultLock() {
    if (!match || isUpdatingResultLock) {
      return
    }

    const nextLocked = !match.resultLocked
    const confirmed = window.confirm(
      nextLocked
        ? tx("¿Marcar este resultado como definitivo? Los jugadores ya no podrán confirmarlo, impugnarlo ni editarlo hasta que un admin lo desbloquee.")
        : tx("¿Desbloquear este resultado? Volverá a admitir correcciones según el flujo de confirmación.")
    )

    if (!confirmed) {
      return
    }

    setIsUpdatingResultLock(true)
    setClearResultError(null)
    const saved = await setMatchResultLocked(match.id, nextLocked)
    setIsUpdatingResultLock(false)

    if (!saved) {
      setClearResultError(
        "No se ha podido actualizar el bloqueo del resultado. Revisa Supabase o smash-lob-last-supabase-error."
      )
      return
    }

    setIsEditingResult(false)
  }

  const roundWindowText = getRoundWindowText()
  const roundStatusText = getRoundStatusText()
  const roundMvpPlayerIds = getRoundMvpPlayerIds({
    leagueId: activeLeague.id,
    seasonId: activeSeason.id,
    round: match.round,
    matches,
    votes,
    mvpSystem: roundSettings.mvpSystem,
  })
  const rankingPositions = Object.fromEntries(
    [...match.teamA, ...match.teamB].map((playerId) => [
      playerId,
      getRankingDisplayPosition(rankingPlayers, playerId),
    ]),
  )
  const isMatchParticipant = [...match.teamA, ...match.teamB].includes(
    currentUserId
  )
  const currentResultConfirmation = resultConfirmations.find(
    (confirmation) =>
      confirmation.matchId === match.id &&
      confirmation.playerId === currentUserId
  )
  const isAdmin = isLeagueAdmin(activeLeague.id)
  const confirmationsEnabled = roundSettings.resultConfirmationMode !== "none"
  const resultIsLocked = confirmationsEnabled && match.resultLocked
  const isSeasonUpcoming = activeSeason.status === "upcoming"
  const isPlayerSeasonLocked = isSeasonUpcoming && !isAdmin
  const canMutateSeason = activeSeason.status !== "finished" || isSuperuser
  const mutableAdmin = isAdmin && canMutateSeason
  const canManageMatch = canMutateSeason && !isPlayerSeasonLocked && (isMatchParticipant || isAdmin)
  const canViewCourtBooking = isMatchParticipant || isAdmin
  const hasOpenIncident = match.incidentStatus === "open"
  const canManageSchedule =
    canMutateSeason &&
    !isPlayerSeasonLocked &&
    !hasOpenIncident &&
    (isAdmin || (isMatchParticipant && match.status !== "finished"))
  const isExceptionalResolution = Boolean(
    match.resolutionType &&
      !["continue", "substitute", "reset_result", "played"].includes(
        match.resolutionType,
      ),
  )
  const canEnterResult =
    canManageMatch &&
    !hasOpenIncident &&
    !isExceptionalResolution &&
    (match.status === "scheduled" ||
      (isAdmin && (match.status === "scheduling" || match.status === "postponed")))
  const canEditResultAsParticipant = Boolean(
    isMatchParticipant &&
      !resultIsLocked &&
      (match.resultReportedByPlayerId === currentUserId ||
        currentResultConfirmation?.status === "disputed" ||
        !match.resultReportedByPlayerId)
  )
  const canEditResult =
    canMutateSeason &&
    !isPlayerSeasonLocked &&
    match.status === "finished" &&
    !hasOpenIncident &&
    !isExceptionalResolution &&
    !resultIsLocked &&
    (isAdmin || canEditResultAsParticipant)
  const resultReporterName = match.resultReportedByPlayerId
    ? players.find((player) => player.id === match.resultReportedByPlayerId)
        ?.displayName ?? null
    : null
  const editorReporterPlayerId = isMatchParticipant ? currentUserId : null

  const scheduledLeagueLocation = findLeagueLocationByScheduleLocation({
    locations: activeLeague.locations,
    scheduleLocation: match.location,
  })
  const calendarLocation = getLeagueLocationCalendarText(
    scheduledLeagueLocation,
    match.location
  )
  const hasSchedule = Boolean(
    match.scheduledAt || match.dateLabel || match.location
  )
  const shouldShowSchedulePanel =
    match.status !== "finished" || hasSchedule || isAdmin
  // Without a schedule the panel gives way to a button that opens it in a sheet (same permissions as the panel).
  const scheduleInSheet =
    shouldShowSchedulePanel &&
    canManageSchedule &&
    match.status === "scheduling" &&
    !hasSchedule &&
    !(canMutateSeason && coordination?.status === "awaiting_booking")
  const scheduleEditable = canManageSchedule && hasSchedule && match.status !== "postponed"
  const scheduleFormProps = { matchId: match.id, leagueId: activeLeague.id, seasonId: activeSeason.id, status: match.status, scheduledAt: match.scheduledAt, dateLabel: match.dateLabel, location: match.location, availableLocations: activeLeague.locations, playerIds: [...match.teamA, ...match.teamB], players, roundStartsAt: round?.startsAt ?? null, roundEndsAt: round?.endsAt ?? null, canManage: canManageSchedule, availabilityRecommendationsEnabled: roundSettings.availabilityRecommendationsEnabled }
  const canReportIncident =
    canMutateSeason &&
    !isPlayerSeasonLocked &&
    isMatchParticipant &&
    roundSettings.allowPlayerIncidents
  const canManageSubstitutions =
    canMutateSeason &&
    !isPlayerSeasonLocked &&
    isMatchParticipant &&
    roundSettings.allowPlayerSubstitutions
  const shouldShowResultWorkflow =
    match.status === "finished" &&
    !hasOpenIncident &&
    !isExceptionalResolution &&
    match.rankingCounts !== false

  // The result, its confirmation and the MVP vote live in bottom sheets; a big button under the scoreboard and the ⋯ menu open them.
  const manualMvp = roundSettings.mvpSystem !== "none" && roundSettings.mvpSystem !== "automatic" && roundSettings.mvpSystem !== "automatic_advanced"
  const canVoteMvp = shouldShowResultWorkflow && canMutateSeason && manualMvp && isMatchParticipant && !getMatchVotingProgress({ votes, match }).complete
  const mvpPending = canVoteMvp && !getPlayerMatchVote({ votes, matchId: match.id, voterPlayerId: currentUserId })
  const confirmationState = getMatchResultConfirmationState({ matchId: match.id, participantIds: [...match.teamA, ...match.teamB], reporterPlayerId: match.resultReportedByPlayerId, resultRecordedAt: match.resultRecordedAt, resultLocked: match.resultLocked, confirmations: resultConfirmations, mode: roundSettings.resultConfirmationMode })
  const confirmationPending = shouldShowResultWorkflow && canMutateSeason && confirmationsEnabled && isMatchParticipant && match.resultReportedByPlayerId !== currentUserId && confirmationState.state === "pending" && !currentResultConfirmation
  const hasCourtEntry = (match.status === "scheduled" || match.courtBooking.isReserved) && canViewCourtBooking
  const courtPending = match.courtBooking.transfers.some((transfer) => !transfer.isPaid && (transfer.fromPlayerId === currentUserId || transfer.toPlayerId === currentUserId))
  const showResultManagement = (isMatchParticipant || isAdmin) && shouldShowResultWorkflow
  const canOpenResultManagement = showResultManagement && (canEditResult || mutableAdmin)
  const resultManagement = showResultManagement ? <section data-tour="match-result" className="space-y-3" aria-label={tx("Resultado del partido")}>
      {shouldShowResultWorkflow && canMutateSeason ? (
        <MatchResultConfirmationCard
          matchId={match.id}
          participantIds={[...match.teamA, ...match.teamB]}
          currentUserId={currentUserId}
          reporterPlayerId={match.resultReportedByPlayerId}
          resultRecordedAt={match.resultRecordedAt}
          resultLocked={match.resultLocked}
          mode={roundSettings.resultConfirmationMode}
          confirmations={resultConfirmations}
          onSetStatus={setMatchResultConfirmation}
        />
      ) : null}

      {shouldShowResultWorkflow &&
      !isEditingResult ? (
        <AppCard className="app-match-result-management !p-2.5">
          <div>
            <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-neutral-950">{t.matchResult.registeredTitle}</h2>
            {canEditResult ? (
              <button type="button" onClick={() => setIsEditingResult(true)} disabled={isClearingResult || isUpdatingResultLock} className={`${matchSecondaryButton} shrink-0`}>
                {currentResultConfirmation?.status === "disputed" ? tx("Corregir resultado") : t.matchResult.editButton}
              </button>
            ) : null}
            </div>
          </div>
          <MatchResultDetails
            key={`${match.id}:${resultIsLocked}:${currentResultConfirmation?.status === "disputed"}`}
            initiallyShowInformation={resultIsLocked || currentResultConfirmation?.status === "disputed"}
            information={<p>
            {resultReporterName ? <span className="block">{tx("Informado por")}: {resultReporterName}</span> : null}
              {resultIsLocked
                ? tx("El resultado está fijado como definitivo por la administración.")
                : currentResultConfirmation?.status === "disputed"
                  ? tx("Lo has marcado como incorrecto. Ya puedes corregirlo y pasarás a figurar como la persona que informó el resultado.")
                  : resultReporterName
                    ? tx("Pueden corregirlo quien lo informó, la administración o un jugador que lo marque como incorrecto.")
                    : canEditResult ? t.matchResult.registeredDescription : tx("Resultado guardado.")}
            </p>}
            actions={mutableAdmin ? <div className="grid gap-2">
            {mutableAdmin && confirmationsEnabled ? (
              <button
                type="button"
                onClick={handleToggleResultLock}
                disabled={isClearingResult || isUpdatingResultLock}
                className={matchSecondaryButton}
              >
                {isUpdatingResultLock
                  ? "Guardando..."
                  : resultIsLocked
                    ? tx("Desbloquear resultado")
                    : "Fijar como definitivo"}
              </button>
            ) : null}

            {!resultIsLocked ? (
              <button
                type="button"
                onClick={handleClearResult}
                disabled={isClearingResult || isUpdatingResultLock}
                className={`${matchDestructiveButton} mt-2 w-full`}
              >
                {isClearingResult ? "Limpiando..." : tx("Limpiar resultado")}
              </button>
            ) : null}
          </div> : null}
          />

          {clearResultError ? (
            <p className="mt-2 text-xs font-semibold text-red-600">
              {tx(clearResultError)}
            </p>
          ) : null}
        </AppCard>
      ) : null}

      {canEditResult && isEditingResult ? (
        <MatchResultForm
          matchId={match.id}
          initialSets={match.sets}
          mode="edit"
          requiresThreeSets={roundSettings.requiresThreeSets}
          reportedByPlayerId={editorReporterPlayerId}
          teamAPlayers={match.teamA.map(id => getPlayerDisplayName(id, players))}
          teamBPlayers={match.teamB.map(id => getPlayerDisplayName(id, players))}
          onCancel={() => setIsEditingResult(false)}
          onSaved={async () => {
            await clearVotesForMatch(match.id)
            setIsEditingResult(false)
            setResultSheet(null)
          }}
        />
      ) : null}


  </section> : null

  return (
    <MatchDetailView
      statusVariant="soft"
      backHref="/matches"
      backLabel={t.common.back}
      title={
        <Link
          href={`/round/${match.round}?season=${activeSeason.id}`}
          aria-label={tx(`Abrir resumen de la jornada ${match.round}`)}
          className="inline-flex rounded-lg transition active:opacity-60"
        >
          {t.matches.round} {match.round}
        </Link>
      }
      context={
        <SeasonContextLine
          seasonName={activeSeason.name}
          statusLabel={
            activeSeason.status === "finished"
              ? t.common.finishedSeasonBadge
              : activeSeason.status === "upcoming"
                ? t.rounds.statusUpcoming
                : t.rounds.statusActive
          }
          className="mt-0.5"
        />
      }
      status={match.status}
      isParticipant={isMatchParticipant}
      canRecordResult={canEnterResult}
      scheduledAt={match.scheduledAt}
      resultRecordedAt={match.resultRecordedAt}
      coordinationStatus={loadedCoordinationMatchId === matchId && coordination
        ? coordination.status === "coordinating" || coordination.status === "awaiting_booking" ? coordination.status : null
        : match.coordinationStatus ?? null}
      headerActions={
        <MatchActionsTrigger
          match={match}
          players={players}
          isAdmin={mutableAdmin}
          canReportIncident={canReportIncident}
          canManageSubstitutions={canManageSubstitutions}
          chatHref={isMatchParticipant ? `/match/${match.id}/chat` : null}
          pending={confirmationPending}
          extraItems={[
            ...(canOpenResultManagement ? [{ key: "result", icon: "✏️", label: tx("Editar resultado"), onSelect: () => { setIsEditingResult(canEditResult); setResultSheet("manage") } }] : []),
            ...(canVoteMvp ? [{ key: "mvp", icon: "★", label: tx("Votar MVP"), badge: mvpPending, onSelect: () => setResultSheet("vote") }] : []),
            ...(scheduleEditable ? [{ key: "schedule", icon: "📅", label: tx("Gestionar programación"), onSelect: () => setScheduleOpen(true) }] : []),
            ...(hasCourtEntry ? [{ key: "court", icon: "💶", label: tx("Pista y pagos"), badge: courtPending, onSelect: () => setCourtOpen(true) }] : []),
          ]}
          menuOpen={matchActionsMenuOpen}
          onMenuOpenChange={setMatchActionsMenuOpen}
          onSelectPanel={(panel) => {
            setOpenMatchActionPanel((current) =>
              current === panel ? null : panel
            )
          }}
        />
      }
      beforePairing={
        <>
          {activeSeason.status === "finished" && match.status !== "finished" ? <p className="rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-600">{tx("Los partidos pendientes se conservan como histórico de la temporada terminada.")}</p> : null}

          {isPlayerSeasonLocked ? (
            <AppCard>
              <p className="type-panel-title app-panel-title">{tx("Temporada próximamente")}</p>
              <p className="mt-1 text-xs font-semibold leading-5 text-neutral-500">
                {tx("Esta temporada ya está creada, pero todavía no ha comenzado. En vista de jugador, la programación y los resultados permanecen bloqueados hasta el inicio.")}{" "}</p>
            </AppCard>
          ) : null}
        </>
      }
      resultAction={
        (() => {
          const resultButton = isMatchParticipant || isAdmin
            ? canEnterResult
              ? <MatchResultButton tour="match-result-button" label={tx("Registrar resultado")} onClick={() => setResultSheet("register")} />
              : confirmationPending
                ? <MatchResultButton tour="match-result-button" label={tx("Confirmar resultado")} onClick={() => { setIsEditingResult(false); setResultSheet("manage") }} />
                : null
            : null
          // Scheduling goes before the result, outlined while the result button is the main action.
          const scheduleButton = scheduleInSheet ? <MatchResultButton tour="match-schedule" variant={resultButton ? "secondary" : "primary"} label={tx("Programar partido")} onClick={() => setScheduleOpen(true)} /> : null
          return scheduleButton || resultButton ? <div className="space-y-2">{scheduleButton}{resultButton}</div> : null
        })()
      }
      pairing={{
        showPositionHelp: match.status !== "finished",
        teamA: match.teamA,
        teamB: match.teamB,
        players,
        pointsA: match.pointsA,
        pointsB: match.pointsB,
        sets: match.sets,
        substitutions: match.substitutions,
        highlightedPlayerIds: roundMvpPlayerIds,
        rankingPositions,
        sideStatistics: buildSideStatistics(storedMatches.map(item => ({ ...item, resultCounts: item.rankingCounts !== false && getMatchResultConfirmationState({ matchId: item.id, participantIds: [...item.teamA, ...item.teamB], reporterPlayerId: item.resultReportedByPlayerId, resultRecordedAt: item.resultRecordedAt, resultLocked: item.resultLocked, confirmations: resultConfirmations, mode: getSeasonRoundSettings(item.seasonId).resultConfirmationMode }).countsForRanking })), playerProfiles, seasonPlayers),
      }}
    >
      <div data-tour="match-coin-toss" className="empty:hidden"><MatchCoinTossPanel kind="league" matchId={match.id} knownToss={(storedMatch as WithCoinToss<MatchData> | undefined)?.coinToss} scheduledAt={match.scheduledAt} myTeam={match.teamA.includes(currentUserId) ? 1 : match.teamB.includes(currentUserId) ? 2 : null} canToss={canManageMatch} matchOpen={match.status === "scheduled" || match.status === "scheduling"}
        teamNames={[match.teamA.map(id => getPlayerDisplayName(id, players)).join(" + "), match.teamB.map(id => getPlayerDisplayName(id, players)).join(" + ")]} /></div>

      <MatchActionsContent
        match={match}
        players={players}
        isAdmin={mutableAdmin}
        canReportIncident={canReportIncident}
        canManageSubstitutions={canManageSubstitutions}
        openPanel={openMatchActionPanel}
        onOpenPanelChange={setOpenMatchActionPanel}
      />

      {shouldShowResultWorkflow && canMutateSeason ? (
        <MvpVotingCard
          match={match}
          currentUserId={currentUserId}
          players={players}
          matches={matches}
          mvpSystem={roundSettings.mvpSystem}
        />
      ) : null}

      {resultSheet === "register" && canEnterResult ? (
        <BottomSheet title={tx("Registrar resultado")} onClose={() => setResultSheet(null)} heightClass="h-[88dvh]" dataAttribute="data-result-sheet">
          <MatchResultForm
            matchId={match.id}
            mode="create"
            embedded
            highlighted={getMatchDisplayStatus(match) === "in_progress"}
            requiresThreeSets={roundSettings.requiresThreeSets}
            reportedByPlayerId={editorReporterPlayerId}
            teamAPlayers={match.teamA.map(id => getPlayerDisplayName(id, players))}
            teamBPlayers={match.teamB.map(id => getPlayerDisplayName(id, players))}
            onSaved={() => setResultSheet(null)}
          />
        </BottomSheet>
      ) : null}
      {resultSheet === "manage" && resultManagement ? (
        <BottomSheet title={tx(isEditingResult ? "Editar resultado" : confirmationPending ? "Confirmar resultado" : "Resultado del partido")} onClose={() => { setResultSheet(null); setIsEditingResult(false) }} heightClass="h-[88dvh]" dataAttribute="data-result-sheet">
          {resultManagement}
        </BottomSheet>
      ) : null}
      {resultSheet === "vote" && canVoteMvp ? (
        <BottomSheet title={tx("Votar MVP")} onClose={() => setResultSheet(null)} heightClass="h-[70dvh]" dataAttribute="data-mvp-sheet">
          <MvpVotingCard match={match} currentUserId={currentUserId} players={players} matches={matches} mvpSystem={roundSettings.mvpSystem} part="vote" />
        </BottomSheet>
      ) : null}
      {courtOpen && hasCourtEntry ? (
        <CourtBookingSheet
          key={`${match.id}:${match.courtBooking.isReserved}`}
          onClose={() => setCourtOpen(false)}
          matchId={match.id}
          teamA={match.teamA}
          teamB={match.teamB}
          players={players}
          currentUserId={currentUserId}
          canManage={canManageMatch}
          canManageAllPayments={mutableAdmin}
          booking={match.courtBooking}
          ballPurchasesDisabled={roundSettings.organizationBallsAssigned}
          shouldFocusBooking={shouldFocusBooking}
        />
      ) : null}

      {hasRoundWindow ? (
        <AppCard>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="type-panel-title app-panel-title">{t.rounds.officialWindow}</p>

              {roundWindowText ? (
                <p className="mt-0.5 text-xs font-semibold text-neutral-600">
                  {roundWindowText}
                </p>
              ) : null}
            </div>

            {roundStatusText ? (
              <span className="shrink-0 rounded-full bg-neutral-100 px-2.5 py-1 type-caption font-black text-neutral-700">
                {roundStatusText}
              </span>
            ) : null}
          </div>

          {isPostponed ? (
            <div className="mt-2 rounded-lg bg-orange-100 p-2 text-xs text-orange-900">
              <p className="font-black">{t.rounds.postponedWindowTitle}</p>
              <p className="mt-0.5 font-semibold">
                {t.rounds.postponedWindowDescription}
              </p>
            </div>
          ) : null}
        </AppCard>
      ) : null}

      {scheduleOpen && (scheduleInSheet || scheduleEditable) ? (
        <BottomSheet title={tx(scheduleInSheet ? "Programar partido" : "Gestionar programación")} onClose={() => setScheduleOpen(false)} heightClass="h-[88dvh]" dataAttribute="data-schedule-sheet">
          <MatchScheduleForm embedded manage={!scheduleInSheet} {...scheduleFormProps} canClearSchedule={mutableAdmin && !hasOpenIncident} actions={{ update: async (input) => { const saved = await updateMatchSchedule(match.id, input); if (saved) setScheduleOpen(false); return saved }, postpone: async () => { const saved = await postponeMatch(match.id); if (saved) setScheduleOpen(false); return saved }, clear: async () => { const saved = await clearMatchSchedule(match.id); if (saved) setScheduleOpen(false); return saved } }} />
        </BottomSheet>
      ) : null}

      {shouldShowSchedulePanel && !scheduleInSheet ? (
        <div data-tour="match-schedule"><MatchScheduleForm
          {...scheduleFormProps}
          onManage={scheduleEditable ? () => setScheduleOpen(true) : undefined}
          canClearSchedule={mutableAdmin && !hasOpenIncident}
          coordinationAction={
            canMutateSeason && coordination?.status === "awaiting_booking" ? (
              <MatchReservationConfirmation
                matchId={match.id}
                coordination={coordination}
                locations={activeLeague.locations}
                compact
                onConfirmed={() => {
                  window.location.reload()
                }}
                onInvalidated={() => {
                  window.location.reload()
                }}
              />
            ) : null
          }
          calendarAction={
            match.status === "scheduled" && match.scheduledAt ? (
              <AddToCalendarButton
                leagueName={activeLeague.name}
                seasonName={activeSeason.name}
                round={match.round}
                teamA={match.teamA}
                teamB={match.teamB}
                players={players}
                scheduledAt={match.scheduledAt}
                location={calendarLocation}
                className="min-w-0 flex-1"
                  triggerClassName={matchPrimaryButton + " w-full"}
              ><CalendarAddIcon />{tx("Calendario")}</AddToCalendarButton>
            ) : null
          }
        /></div>
      ) : null}

      {roundSettings.organizationBallsAssigned && ballCustodianName ? (
        <AppCard className="border-amber-100 bg-amber-50/70 p-3">
          <p className="text-xs font-black uppercase tracking-[0.14em] text-amber-800">{tx("Encargado de las bolas")}</p>
          <p className="mt-1 text-sm font-black text-amber-950">{ballCustodianName}</p>
          <p className="mt-1 text-xs font-semibold text-amber-900">{tx("La organización asigna un bote nuevo para este partido.")}</p>
        </AppCard>
      ) : null}

      {match.status === "postponed" && !canEnterResult ? (
        <AppCard>
          <p className="type-panel-title app-panel-title">{t.matchResult.postponedTitle}</p>
          <p className="mt-1 text-xs font-semibold leading-5 text-neutral-500">
            {t.matchResult.postponedDescription}
          </p>
        </AppCard>
      ) : null}

</MatchDetailView>
  )
}
