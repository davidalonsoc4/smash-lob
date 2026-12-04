import { NextResponse } from "next/server"
import { buildUserAvatarLookup, resolvePlayerAvatarUrl } from "@/lib/avatarResolution"
import { normalizeDominantHand, normalizePreferredPlayerSide } from "@/lib/accountProfile"
import { getPlayerPreviewTraits } from "@/lib/playerPreviewTraits"
import { normalizeLeagueLocations } from "@/lib/leagueLocations"
import { buildMatchChatCoordination } from "@/lib/matchChatCoordination"
import { LEAGUE_ACCESS_SCOPE_HEADER } from "@/lib/competitionOverview"
import { buildLeagueOverview, emptyLeagueOverview } from "@/lib/serverLeagueOverview"
import { mapSupabaseMatch } from "@/lib/supabaseMatches"
import { COIN_TOSS_FIELDS, toCoinToss, type CoinTossRow } from "@/lib/serverMatchCoinToss"
import { coinTossForViewer, type WithCoinToss } from "@/lib/leagueCoinToss"
import type { CoinToss } from "@/lib/matchCoinToss"
import { readLeagueMatchSnapshot } from "@/lib/serverLeagueMatchSnapshot"
import { requireAuthenticatedAppUser } from "@/lib/serverAuth"
import { logServerEvent } from "@/lib/serverLog"
import { normalizeSeasonRegistrationFee } from "@/lib/seasonRegistration"
import { getPreseasonAccessPhase, redactPreseasonMatch } from "@/lib/preseasonSecrets"
import { getEffectiveRevealedThroughRound, redactProgressiveMatch } from "@/lib/progressiveCalendar"
import {
  activateDueScheduledSeasons,
  prepareScheduledSeasonCalendars,
} from "@/lib/serverScheduledSeason"
import type { MatchData } from "@/context/MatchDataProvider"
import type {
  SeasonRoundSettings,
  SeasonSnapshot,
} from "@/context/SeasonSettingsProvider"
import type {
  League,
  LeagueMemberRole,
  PlayerProfile,
  Season,
  SeasonPlayer,
  UserLeagueMembership,
} from "@/data/fakeData"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type SupabaseQueryError = {
  code?: string
  message?: string
  details?: string
  hint?: string
}

function buildLeagueSnapshotFailure(
  stage: string,
  error: SupabaseQueryError
) {
  console.error(`[api/access] league snapshot failed at ${stage}`, {
    code: error.code ?? null,
    message: error.message ?? null,
    details: error.details ?? null,
    hint: error.hint ?? null,
  })

  return NextResponse.json(
    { error: "league_snapshot_failed" },
    { status: 500 }
  )
}

function toRole(role: unknown): LeagueMemberRole {
  return role === "creator" || role === "admin" || role === "player"
    ? role
    : "player"
}

function mapLeague(league: Record<string, unknown>): League {
  return {
    modality: league.modality === "fixed_pairs" ? "fixed_pairs" : "individual",
    id: String(league.id),
    slug: String(league.slug),
    name: String(league.name),
    description: typeof league.description === "string" ? league.description : "",
    activeSeasonId:
      typeof league.active_season_id === "string" ? league.active_season_id : "",
    inviteCode: String(league.invite_code),
    joinMode: league.join_mode === "open" ? "open" : "closed",
    locations: normalizeLeagueLocations(league.locations),
    logoUrl: typeof league.logo_url === "string" ? league.logo_url : null,
    accentColor: typeof league.accent_color === "string" ? league.accent_color : "#D7A544",
    statusColorsEnabled: league.status_colors_enabled !== false,
    showRankingAvatars: league.show_ranking_avatars !== false,
    showHistoricalProfileStats: league.show_historical_profile_stats === true,
    recommendations:
      typeof league.recommendations === "string" ? league.recommendations : "",
    createdByUserId:
      typeof league.created_by_user_id === "string"
        ? league.created_by_user_id
        : null,
  }
}

export async function GET(request: Request) {
  const authResult = await requireAuthenticatedAppUser()

  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    )
  }

  const {
    supabase,
    user: { id: userId, email, isSuperuser, isAppAdmin, canCreateLeagues, isLightCreator },
  } = authResult.actor
  const requestedAdminContext = new URL(request.url).searchParams.get("context") === "admin"
  const overviewOnly = !requestedAdminContext && request.headers.get(LEAGUE_ACCESS_SCOPE_HEADER) === "overview"

  const [ownMembershipResult, spectatorResult] = await Promise.all([
    supabase
      .from("league_memberships")
      .select("user_id,league_id,player_id,role,experience_mode")
      .eq("user_id", userId),
    supabase
      .from("league_spectators")
      .select("league_id")
      .eq("user_id", userId),
  ])

  if (ownMembershipResult.error) {
    return buildLeagueSnapshotFailure("own_league_memberships", ownMembershipResult.error)
  }
  if (spectatorResult.error) {
    return buildLeagueSnapshotFailure("league_spectators", spectatorResult.error)
  }

  const ownMemberships: UserLeagueMembership[] = (ownMembershipResult.data ?? []).map(
    (membership) => ({
      userId: email,
      leagueId: membership.league_id,
      playerId: membership.player_id ?? "",
      role: toRole(membership.role),
      experienceMode:
        membership.experience_mode === "player" || membership.experience_mode === "player_experience"
          ? membership.experience_mode
          : "admin",
    })
  )
  const memberLeagueIds = new Set(
    ownMemberships.map((membership) => membership.leagueId)
  )
  const spectatorLeagueIds = Array.from(
    new Set(
      (spectatorResult.data ?? [])
        .map((row) => row.league_id)
        .filter((leagueId): leagueId is string => typeof leagueId === "string")
    )
  )
  const effectiveSpectatorLeagueIds = spectatorLeagueIds.filter(
    (leagueId) => !memberLeagueIds.has(leagueId)
  )
  const accessibleLeagueIds = new Set([
    ...memberLeagueIds,
    ...effectiveSpectatorLeagueIds,
  ])

  if (!isSuperuser && accessibleLeagueIds.size === 0) {
    const emptySeasonSnapshot: SeasonSnapshot = {
      seasons: [],
      playerProfiles: [],
      seasonPlayers: [],
      seasonSettings: [],
      activeSeasonIds: {},
    }

    return NextResponse.json({
      isSuperuser,
      isAppAdmin,
      canCreateLeagues,
      isLightCreator,
      leagues: [],
      memberships: ownMemberships,
      spectatorLeagueIds: effectiveSpectatorLeagueIds,
      ...(overviewOnly ? { overview: emptyLeagueOverview } : { matches: [], seasonSnapshot: emptySeasonSnapshot }),
    }, { headers: { "Cache-Control": "no-store" } })
  }

  const leaguesQuery = supabase
    .from("leagues")
    .select(
      "id,modality,slug,name,description,invite_code,join_mode,active_season_id,locations,logo_url,accent_color,recommendations,status_colors_enabled,show_ranking_avatars,show_historical_profile_stats,created_by_user_id"
    )

  if (!isSuperuser) {
    leaguesQuery.in("id", Array.from(accessibleLeagueIds))
  }

  const { data: leagueRows, error: leaguesError } = await leaguesQuery

  if (leaguesError) {
    return buildLeagueSnapshotFailure("leagues", leaguesError)
  }

  const leagues = (leagueRows ?? []).map((league) => mapLeague(league))
  const leagueIds = leagues.map((league) => league.id)

  if (leagueIds.length === 0) {
    const emptySeasonSnapshot: SeasonSnapshot = {
      seasons: [],
      playerProfiles: [],
      seasonPlayers: [],
      seasonSettings: [],
      activeSeasonIds: {},
    }

    return NextResponse.json({
      isSuperuser,
      isAppAdmin,
      canCreateLeagues,
      isLightCreator,
      leagues,
      memberships: isSuperuser ? [] : ownMemberships,
      spectatorLeagueIds: effectiveSpectatorLeagueIds,
      ...(overviewOnly ? { overview: emptyLeagueOverview } : { matches: [], seasonSnapshot: emptySeasonSnapshot }),
    }, { headers: { "Cache-Control": "no-store" } })
  }

  try {
    await prepareScheduledSeasonCalendars({ actor: authResult.actor, leagueIds })
  } catch (scheduledPrepareError) {
    logServerEvent("warn", "scheduled-season-calendar-prepare-failed", {
      errorCode:
        scheduledPrepareError instanceof Error
          ? scheduledPrepareError.message
          : "unknown",
    })
  }

  try {
    await activateDueScheduledSeasons({ actor: authResult.actor, leagueIds })
  } catch (scheduledStartError) {
    logServerEvent("warn", "scheduled-season-activation-failed", {
      errorCode: scheduledStartError instanceof Error ? scheduledStartError.message : "unknown",
    })
  }

  const emptyRows = { data: [], error: null }
  const [
    seasonsResult,
    playersResult,
    seasonPlayersResult,
    settingsResult,
    matchesResult,
    matchSubstitutionsResult,
    leagueMembershipsResult,
    preseasonSecretSettingsResult,
    coinTossesResult,
  ] = await Promise.all([
    supabase
      .from("seasons")
      .select("id,league_id,name,status,total_rounds,completed_rounds,created_at")
      .order("created_at", { ascending: true })
      .in("league_id", leagueIds),
    supabase
      .from("players")
      .select("id,league_id,slug,display_name,avatar_initials,avatar_url,competitive_avatar_url")
      .in("league_id", leagueIds),
    supabase
      .from("season_players")
      .select("season_id,player_id,pair_number,status,joined_from_round,replaces_player_id,replaced_from_round,replaced_by_player_id,seasons!inner(league_id)")
      .in("seasons.league_id", leagueIds),
    supabase
      .from("season_settings")
      .select(
        "league_id,season_id,round_window_mode,season_starts_at,scheduled_start_at,round_window_days,requires_three_sets,mvp_system,result_confirmation_mode,manual_active_round,manual_completed_rounds,registration_fee,roster_mode,player_capacity,registration_open,roster_completed_at,schedule_mode,calendar_mode,allow_player_incidents,allow_player_substitutions,availability_recommendations_enabled,organization_balls_assigned,balls_assignment_priority,balls_assignment_mode,balls_assignment_custodian_ids,calendar_visibility_mode,revealed_through_round,opening_round_enabled,opening_round_at,opening_round_location"
      )
      .in("league_id", leagueIds),
    readLeagueMatchSnapshot(supabase, leagueIds, overviewOnly),
    overviewOnly ? emptyRows : supabase
      .from("match_substitutions")
      .select(
        "id,league_id,season_id,match_id,original_player_id,substitute_player_id,substitution_type"
      )
      .in("league_id", leagueIds),
    overviewOnly ? ownMembershipResult : supabase
      .from("league_memberships")
      .select("user_id,league_id,player_id,role,experience_mode")
      .in("league_id", leagueIds),
    supabase
      .from("season_settings")
      .select("season_id,preseason_secret_days_before")
      .in("league_id", leagueIds),
    // The coin tosses of the matches of these leagues: they travel with the matches, so the card of the toss does not need a request of its own.
    overviewOnly ? emptyRows : supabase
      .from("match_coin_tosses")
      .select(`match_id,${COIN_TOSS_FIELDS},matches!inner(league_id)`)
      .in("matches.league_id", leagueIds),
  ])

  const snapshotFailures: Array<[string, SupabaseQueryError | null]> = [
    ["seasons", seasonsResult.error],
    ["players", playersResult.error],
    ["season_players", seasonPlayersResult.error],
    ["season_settings", settingsResult.error],
    ["matches", matchesResult.error],
    ["match_substitutions", matchSubstitutionsResult.error],
    ["league_memberships", leagueMembershipsResult.error],
  ]
  const firstSnapshotFailure = snapshotFailures.find(([, error]) => Boolean(error))

  if (firstSnapshotFailure?.[1]) {
    return buildLeagueSnapshotFailure(
      firstSnapshotFailure[0],
      firstSnapshotFailure[1]
    )
  }

  const preseasonSecretDaysBySeasonId = new Map(
    (preseasonSecretSettingsResult.error ? [] : preseasonSecretSettingsResult.data ?? []).map((settings) => [
      String(settings.season_id),
      typeof settings.preseason_secret_days_before === "number"
        ? settings.preseason_secret_days_before
        : null,
    ]),
  )

  const linkedUserIds = Array.from(
    new Set(
      (leagueMembershipsResult.data ?? [])
        .map((membership) => membership.user_id)
        .filter((candidate): candidate is string => typeof candidate === "string")
    )
  )
  const schedulingRows = overviewOnly ? [] : (matchesResult.data ?? []).filter((match) => match.status === "scheduling"), schedulingIds = schedulingRows.map((match) => String(match.id))
  const [proposalsResult, { data: avatarUsers, error: avatarUsersError }] = await Promise.all([
    schedulingIds.length ? supabase.from("match_chat_messages").select("id,match_id,kind,payload").in("match_id", schedulingIds).in("kind", ["date_proposal", "location_proposal"]) : emptyRows,
    !overviewOnly && linkedUserIds.length ? supabase.from("app_users").select("id,display_name,avatar_url,preferred_side,dominant_hand").in("id", linkedUserIds) : emptyRows,
  ])
  if (proposalsResult.error) return buildLeagueSnapshotFailure("match_chat_messages", proposalsResult.error)
  const proposalIds = (proposalsResult.data ?? []).map((message) => String(message.id)), responsesResult = proposalIds.length ? await supabase.from("match_chat_proposal_responses").select("message_id,user_id,option_key,response").in("message_id", proposalIds) : { data: [], error: null }
  if (responsesResult.error) return buildLeagueSnapshotFailure("match_chat_proposal_responses", responsesResult.error)
  const userByLeaguePlayer = new Map((leagueMembershipsResult.data ?? []).filter((item) => item.player_id && item.user_id).map((item) => [`${item.league_id}:${item.player_id}`, String(item.user_id)]))
  const messagesByMatchId = Map.groupBy(proposalsResult.data ?? [], (message) => message.match_id)
  const responsesByMessageId = Map.groupBy(responsesResult.data ?? [], (response) => response.message_id)
  const coordinationStatusByMatchId = new Map(schedulingRows.map((match) => {
    const participantIds = [...(Array.isArray(match.team_a) ? match.team_a : []), ...(Array.isArray(match.team_b) ? match.team_b : [])].map(String)
    const coordination = buildMatchChatCoordination({
      matchStatus: String(match.status),
      participants: participantIds.map((playerId) => ({ userId: userByLeaguePlayer.get(`${match.league_id}:${playerId}`) ?? null })),
      messages: (messagesByMatchId.get(match.id) ?? []).map((message) => ({
        id: String(message.id),
        kind: String(message.kind),
        payload: message.payload,
        responses: (responsesByMessageId.get(message.id) ?? []).map((response) => ({
          userId: String(response.user_id),
          optionKey: String(response.option_key),
          response: String(response.response),
        })),
      })),
    })
    const { status } = coordination
    return [String(match.id), status === "coordinating" || status === "awaiting_booking" ? status : null] as const
  }))

  if (avatarUsersError) {
    return NextResponse.json({ error: "avatar_lookup_failed" }, { status: 500 })
  }

  const preferredSideByUserId = new Map((avatarUsers ?? []).map((user) => [user.id, normalizePreferredPlayerSide(user.preferred_side)]))
  const dominantHandByUserId = new Map((avatarUsers ?? []).map((user) => [user.id, normalizeDominantHand(user.dominant_hand)]))
  const userAvatarLookup = buildUserAvatarLookup(
    (avatarUsers ?? []).map((user) => ({
      id: user.id,
      displayName: user.display_name,
      avatarUrl: typeof user.avatar_url === "string" ? user.avatar_url : null,
    }))
  )
  const membershipByPlayerId = new Map(
    (leagueMembershipsResult.data ?? [])
      .filter((membership) => typeof membership.player_id === "string")
      .map((membership) => [membership.player_id as string, membership])
  )

  const seasons: Season[] = (seasonsResult.data ?? []).map((season) => ({
    createdAt: season.created_at,
    id: season.id,
    leagueId: season.league_id,
    name: season.name,
    status:
      season.status === "finished"
        ? "finished"
        : season.status === "upcoming"
          ? "upcoming"
          : "active",
    totalRounds: season.total_rounds,
    completedRounds: season.completed_rounds,
  }))
  const playerProfiles: PlayerProfile[] = (playersResult.data ?? []).map(
    (player) => {
      const membership = membershipByPlayerId.get(player.id)
      const previewTraits = getPlayerPreviewTraits(player.id, membership?.user_id)

      return {
        id: player.id,
        leagueId: player.league_id,
        slug: player.slug,
        displayName: player.display_name,
        avatarInitials: player.avatar_initials,
        userId: membership?.user_id ?? null,
        preferredSide: membership?.user_id ? preferredSideByUserId.get(membership.user_id) ?? null : previewTraits.preferredSide,
        dominantHand: membership?.user_id ? dominantHandByUserId.get(membership.user_id) ?? null : previewTraits.dominantHand,
        avatarUrl: resolvePlayerAvatarUrl({
          competitiveAvatarUrl:
            typeof player.competitive_avatar_url === "string"
              ? player.competitive_avatar_url
              : null,
          linkedUserId: membership?.user_id ?? null,
          users: userAvatarLookup,
        }),
      }
    }
  )
  const seasonPlayers: SeasonPlayer[] = (seasonPlayersResult.data ?? []).map(
    (seasonPlayer) => ({
      pairNumber: seasonPlayer.pair_number ?? null,
      seasonId: seasonPlayer.season_id,
      playerId: seasonPlayer.player_id,
      status: seasonPlayer.status === "withdrawn" ? "withdrawn" : "active",
      joinedFromRound:
        typeof seasonPlayer.joined_from_round === "number"
          ? seasonPlayer.joined_from_round
          : null,
      replacesPlayerId:
        typeof seasonPlayer.replaces_player_id === "string"
          ? seasonPlayer.replaces_player_id
          : null,
      replacedFromRound:
        typeof seasonPlayer.replaced_from_round === "number"
          ? seasonPlayer.replaced_from_round
          : null,
      replacedByPlayerId:
        typeof seasonPlayer.replaced_by_player_id === "string"
          ? seasonPlayer.replaced_by_player_id
          : null,
    })
  )
  const seasonSettings: SeasonRoundSettings[] = (
    settingsResult.data ?? []
  ).map((settings) => ({
    leagueId: settings.league_id,
    seasonId: settings.season_id,
    roundWindowMode:
      settings.round_window_mode === "fixed-days" ? "fixed-days" : "none",
    seasonStartsAt: settings.season_starts_at,
    scheduledStartAt:
      typeof settings.scheduled_start_at === "string"
        ? settings.scheduled_start_at
        : null,
    preseasonSecretDaysBefore:
      preseasonSecretDaysBySeasonId.get(String(settings.season_id)) ?? null,
    calendarVisibilityMode:
      settings.calendar_visibility_mode === "progressive" ? "progressive" : "full",
    revealedThroughRound:
      typeof settings.revealed_through_round === "number"
        ? settings.revealed_through_round
        : 0,
    openingRoundEnabled: settings.opening_round_enabled === true,
    openingRoundAt:
      typeof settings.opening_round_at === "string" ? settings.opening_round_at : null,
    openingRoundLocation:
      typeof settings.opening_round_location === "string" ? settings.opening_round_location : null,
    roundWindowDays: settings.round_window_days,
    requiresThreeSets: settings.requires_three_sets,
    mvpSystem:
      settings.mvp_system === "none" ||
      settings.mvp_system === "automatic_advanced" ||
      settings.mvp_system === "voting"
        ? settings.mvp_system
        : "automatic",
    resultConfirmationMode:
      settings.result_confirmation_mode === "required" ||
      settings.result_confirmation_mode === "none"
        ? settings.result_confirmation_mode
        : "optional",
    manualActiveRound:
      typeof settings.manual_active_round === "number"
        ? settings.manual_active_round
        : null,
    manualCompletedRounds: Array.isArray(settings.manual_completed_rounds)
      ? settings.manual_completed_rounds.filter(
          (round): round is number => typeof round === "number"
        )
      : [],
    registrationFee: normalizeSeasonRegistrationFee(settings.registration_fee),
    rosterMode:
      settings.roster_mode === "self_registration"
        ? "self_registration"
        : "fixed",
    playerCapacity:
      typeof settings.player_capacity === "number"
        ? settings.player_capacity
        : null,
    registrationOpen: Boolean(settings.registration_open),
    rosterCompletedAt:
      typeof settings.roster_completed_at === "string"
        ? settings.roster_completed_at
        : null,
    scheduleMode:
      settings.schedule_mode === "double" || settings.schedule_mode === "extended"
        ? settings.schedule_mode
        : "single",
    calendarMode: settings.calendar_mode === "manual" ? "manual" : "balanced",
    allowPlayerIncidents: settings.allow_player_incidents !== false,
    allowPlayerSubstitutions: settings.allow_player_substitutions !== false,
    availabilityRecommendationsEnabled:
      settings.availability_recommendations_enabled === true,
    organizationBallsAssigned: settings.organization_balls_assigned === true,
    ballsAssignmentPriority: Array.isArray(settings.balls_assignment_priority)
      ? settings.balls_assignment_priority.filter((playerId): playerId is string => typeof playerId === "string")
      : [],
    ballsAssignmentMode: settings.balls_assignment_mode === "selected" ? "selected" : "priority",
    ballsAssignmentCustodianIds: Array.isArray(settings.balls_assignment_custodian_ids)
      ? settings.balls_assignment_custodian_ids.filter((playerId): playerId is string => typeof playerId === "string")
      : [],
  }))
  const substitutionsByMatchId = new Map<
    string,
    NonNullable<MatchData["substitutions"]>
  >()

  for (const substitution of matchSubstitutionsResult.data ?? []) {
    const item = {
      id: substitution.id,
      leagueId: substitution.league_id,
      seasonId: substitution.season_id,
      matchId: substitution.match_id,
      originalPlayerId: substitution.original_player_id,
      substitutePlayerId: substitution.substitute_player_id,
      type:
        substitution.substitution_type === "permanent"
          ? ("permanent" as const)
          : ("single" as const),
    }
    const currentItems = substitutionsByMatchId.get(item.matchId) ?? []
    currentItems.push(item)
    substitutionsByMatchId.set(item.matchId, currentItems)
  }

  const seasonById = new Map(seasons.map((season) => [season.id, season]))
  const settingsBySeasonId = new Map(
    seasonSettings.map((settings) => [settings.seasonId, settings]),
  )
  const leagueById = new Map(leagues.map((league) => [league.id, league]))
  const ownMembershipByLeagueId = new Map(
    ownMemberships.map((membership) => [membership.leagueId, membership]),
  )
  // The tosses, by match. If they could not be read, no match says anything about its toss (the card asks for it on its own).
  const tossByMatchId = new Map<string, CoinToss>()
  for (const row of (coinTossesResult.data ?? []) as Array<CoinTossRow & { match_id: string | null }>) {
    if (row.match_id) tossByMatchId.set(row.match_id, toCoinToss(row))
  }
  const knownTosses = coinTossesResult.error || overviewOnly ? null : tossByMatchId
  const withCoinToss = (match: MatchData): MatchData => {
    const coinToss = coinTossForViewer({ match, membership: ownMembershipByLeagueId.get(match.leagueId), isSpectator: effectiveSpectatorLeagueIds.includes(match.leagueId), tosses: knownTosses })
    if (coinToss === undefined) return match
    const withToss: WithCoinToss<MatchData> = { ...match, coinToss }
    return withToss
  }
  const canSeeCompetitionAdminData = (leagueId: string) => {
    const membership = ownMembershipByLeagueId.get(leagueId)
    if (!membership) return isSuperuser
    if (membership.role !== "creator" && membership.role !== "admin") return false
    if (membership.experienceMode === "player") return false
    if (membership.experienceMode === "player_experience") return requestedAdminContext
    return true
  }

  const hydratedMatches: MatchData[] = (matchesResult.data ?? []).map((match) => {
    const mappedMatch = mapSupabaseMatch(match)
    return {
      ...mappedMatch,
      coordinationStatus: coordinationStatusByMatchId.get(mappedMatch.id) ?? null,
      substitutions: substitutionsByMatchId.get(mappedMatch.id) ?? [],
    }
  })
  const matchesBySeasonId = new Map<string, MatchData[]>()
  for (const match of hydratedMatches) {
    const current = matchesBySeasonId.get(match.seasonId) ?? []
    current.push(match)
    matchesBySeasonId.set(match.seasonId, current)
  }

  const revealedBySeasonId = new Map<string, number>()
  const now = new Date()
  const matches: MatchData[] = hydratedMatches.map((hydratedMatch) => {
    const season = seasonById.get(hydratedMatch.seasonId)
    const settings = settingsBySeasonId.get(hydratedMatch.seasonId)
    const league = leagueById.get(hydratedMatch.leagueId)
    const canSeePreparedDetails = canSeeCompetitionAdminData(hydratedMatch.leagueId)

    if (
      !canSeePreparedDetails &&
      season?.status === "upcoming" &&
      settings?.scheduledStartAt &&
      league
    ) {
      const phase = getPreseasonAccessPhase({
        status: season.status,
        scheduledStartAt: settings.scheduledStartAt,
        secretDaysBefore: settings.preseasonSecretDaysBefore,
        now: now.getTime(),
      })
      if (phase !== "active") {
        return redactPreseasonMatch({
          match: hydratedMatch,
          phase,
          leagueLocations: league.locations,
        })
      }
    }

    if (
      !canSeePreparedDetails &&
      season &&
      settings?.calendarVisibilityMode === "progressive"
    ) {
      let revealedThrough = revealedBySeasonId.get(season.id)
      if (revealedThrough === undefined) {
        revealedThrough = getEffectiveRevealedThroughRound({ seasonStatus: season.status, totalRounds: season.totalRounds, settings, matches: matchesBySeasonId.get(season.id) ?? [], now })
        revealedBySeasonId.set(season.id, revealedThrough)
      }
      if (hydratedMatch.round > revealedThrough) {
        return redactProgressiveMatch(hydratedMatch)
      }
    }

    return withCoinToss(hydratedMatch)
  })
  const memberships: UserLeagueMembership[] = (
    leagueMembershipsResult.data ?? []
  )
    .map((membership) => ({
      userId:
        membership.user_id === userId
          ? email
          : "__claimed__",
      leagueId: membership.league_id,
      playerId: membership.player_id ?? "",
      role: toRole(membership.role),
      experienceMode:
        membership.experience_mode === "player" || membership.experience_mode === "player_experience"
          ? membership.experience_mode
          : "admin",
    }))

  const seasonSnapshot = {
    seasons, playerProfiles, seasonPlayers, seasonSettings,
    activeSeasonIds: Object.fromEntries(leagues.map(league => [league.id, league.activeSeasonId])),
  }
  const payload = {
    isSuperuser,
    isAppAdmin,
    canCreateLeagues,
    isLightCreator,
    leagues,
    memberships,
    spectatorLeagueIds: effectiveSpectatorLeagueIds,
    ...(overviewOnly
      ? { overview: buildLeagueOverview({ leagues, memberships: ownMemberships, matches, snapshot: seasonSnapshot, now }) }
      : { matches, seasonSnapshot }),
  }
  const body = JSON.stringify(payload)
  const responseBytes = Buffer.byteLength(body)

  if (responseBytes > 1024 * 1024) {
    logServerEvent("warn", "access_snapshot_over_budget", {
      operation: "access_snapshot",
      outcome: "over_budget",
      userId,
      responseBytes,
    })
  }

  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Smash-Lob-Snapshot-Bytes": String(responseBytes),
    },
  })
}
