import "server-only"
import { randomUUID } from "node:crypto"

import type { AuthenticatedAppUser } from "@/lib/serverAuth"
import { mapSupabaseMatch, matchSelect } from "@/lib/supabaseMatches"
import {
  createScheduledLeagueLocationValue,
  findLeagueLocationByScheduleLocation,
  getLeagueLocationCompactText,
  getScheduleLocationDisplayText,
  getScheduleLocationFallbackText,
  normalizeLeagueLocation,
  normalizeLeagueLocations,
} from "@/lib/leagueLocations"
import {
  type PersonalMatchItem,
  type PersonalMatchParticipantDraft,
  type PersonalMatchParticipant,
  type PersonalMatchPerson,
  type PersonalMatchSet,
  type PersonalMatchStatus,
  getPersonalMatchEventAt,
  sortPersonalMatchParticipants,
} from "@/lib/personalMatches"
import { deduplicatePersonalMatchPeople } from "@/lib/personalMatchPeople"
import { loadFavoriteIds, loadFriendIds, loadPeople } from "@/lib/serverFriends"
import { canManagePersonalMatch } from "@/lib/personalMatchPermissions"
import { MATCH_IN_PROGRESS_WINDOW_MS } from "@/lib/matchLifecycle"
const PENDING_RESULT_WINDOW_MS = 7 * 24 * 3_600_000
import {
  normalizeDominantHand,
  normalizePreferredPlayerSide,
  type DominantHand,
  type PreferredPlayerSide,
} from "@/lib/accountProfile"
import { getEmptyCourtBooking, normalizeCourtBooking } from "@/lib/courtBooking"
import { isMissingPersonalLocationColumnsError } from "@/lib/serverPersonalLocationSchema"

type PersonalMatchPersonRecord = PersonalMatchPerson & {
  userId: string | null
  sourcePlayerId: string | null
}

type PersonalMatchRow = {
  id: string
  created_by_user_id: string | null
  played_at: string
  location_name: string | null
  location_id: string | null
  location_court: string | null
  location_snapshot: unknown
  sets: unknown
  status: string | null
  result_recorded_at: string | null
}

type ParticipantRow = {
  id: string
  match_id: string
  team: number
  slot: number
  user_id: string | null
  source_player_id: string | null
  display_name: string
}

type PersonalMatchBookingRow = {
  match_id: string
  is_reserved: boolean
  booking_reservations: unknown
  booking_transfers: unknown
  booking_updated_at: string | null
}

type HistoryIndexRow = {
  source: string
  match_id: string
  event_at: string | null
}

function isHistoryIndexRow(row: unknown): row is HistoryIndexRow {
  if (!row || typeof row !== "object") return false

  const candidate = row as Partial<HistoryIndexRow>
  return (
    (candidate.source === "friendly" || candidate.source === "league") &&
    typeof candidate.match_id === "string" &&
    (candidate.event_at === null || typeof candidate.event_at === "string")
  )
}

type LeagueMembershipRow = {
  league_id: string
  player_id: string | null
}

type ParticipantMembershipRow = {
  player_id: string | null
  user_id: string | null
}

type LeagueRow = {
  id: string
  name: string
  locations: unknown
}

type SeasonRow = {
  id: string
  name: string
}

type PlayerRow = {
  id: string
  league_id: string
  display_name: string
}

function uniqueStrings(values: Array<string | null | undefined>) {
  return [...new Set(values.filter((value): value is string => Boolean(value)))]
}

function normalizeSelfName(user: AuthenticatedAppUser["user"]) {
  return (
    user.displayName?.trim() ||
    [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
    user.email.split("@")[0] ||
    "Jugador"
  )
}

function normalizeSets(value: unknown): PersonalMatchSet[] {
  if (!Array.isArray(value)) return []

  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null
      const a = Number((item as { a?: unknown }).a)
      const b = Number((item as { b?: unknown }).b)
      return Number.isInteger(a) && Number.isInteger(b) ? { a, b } : null
    })
    .filter((item): item is PersonalMatchSet => Boolean(item))
}

function normalizePersonalStatus(value: unknown, sets: PersonalMatchSet[]): PersonalMatchStatus {
  if (value === "scheduled") return "scheduled"
  if (value === "finished") return "finished"
  return sets.length > 0 ? "finished" : "scheduled"
}

// People you can put in a friendly: whoever shares a league with you, plus your friends (who may share none).
export async function loadAccessiblePersonalMatchPeople(
  actor: AuthenticatedAppUser,
): Promise<PersonalMatchPersonRecord[]> {
  const [leaguePeople, friendIds, favoriteIds] = await Promise.all([
    loadLeaguePersonalMatchPeople(actor),
    loadFriendIds(actor.supabase, actor.user.id),
    loadFavoriteIds(actor.supabase, actor.user.id),
  ])
  const friendSet = new Set(friendIds)
  const known = new Set(leaguePeople.map((person) => person.userId).filter(Boolean))
  const missing = friendIds.filter((id) => !known.has(id))
  // The @username of everyone listed, so the picker can search by it. League mates and friends are already visible to the person.
  const knownIds = leaguePeople.flatMap((person) => (person.userId ? [person.userId] : []))
  const profiles = await loadPeople(actor.supabase, [...knownIds, ...missing])
  const people = leaguePeople.map((person) => {
    const friend = Boolean(person.userId && friendSet.has(person.userId))
    return { ...person, handle: person.userId ? profiles.get(person.userId)?.handle ?? null : null, isFriend: friend, isFavorite: friend && favoriteIds.has(person.userId ?? "") }
  })
  for (const id of missing) {
    const profile = profiles.get(id)
    if (!profile) continue
    people.push({ key: `user:${id}`, displayName: profile.displayName, avatarUrl: profile.avatarUrl, sourceLeagueNames: [], isSelf: false, isFriend: true, isFavorite: favoriteIds.has(id), handle: profile.handle, userId: id, sourcePlayerId: null })
  }
  return people.sort((left, right) => {
    if (left.isSelf !== right.isSelf) return left.isSelf ? -1 : 1
    return left.displayName.localeCompare(right.displayName, "es", { sensitivity: "base" })
  })
}

async function loadLeaguePersonalMatchPeople(
  actor: AuthenticatedAppUser,
): Promise<PersonalMatchPersonRecord[]> {
  const { supabase, user } = actor
  const [membershipResult, spectatorResult] = await Promise.all([
    supabase
      .from("league_memberships")
      .select("league_id")
      .eq("user_id", user.id),
    supabase
      .from("league_spectators")
      .select("league_id")
      .eq("user_id", user.id),
  ])

  if (membershipResult.error || spectatorResult.error) {
    throw new Error("personal_match_people_access_lookup_failed")
  }

  const leagueIds = uniqueStrings([
    ...(membershipResult.data ?? []).map((item) => item.league_id),
    ...(spectatorResult.data ?? []).map((item) => item.league_id),
  ])
  const selfRecord: PersonalMatchPersonRecord = {
    key: `user:${user.id}`,
    displayName: normalizeSelfName(user),
    avatarUrl: user.avatarUrl,
    sourceLeagueNames: [],
    isSelf: true,
    userId: user.id,
    sourcePlayerId: null,
  }

  if (leagueIds.length === 0) {
    return [selfRecord]
  }

  const [playersResult, membershipsResult, leaguesResult] = await Promise.all([
    supabase
      .from("players")
      .select("id,league_id,display_name")
      .in("league_id", leagueIds),
    supabase
      .from("league_memberships")
      .select("league_id,player_id,user_id")
      .in("league_id", leagueIds),
    supabase.from("leagues").select("id,name,locations").in("id", leagueIds),
  ])

  if (playersResult.error || membershipsResult.error || leaguesResult.error) {
    throw new Error("personal_match_people_lookup_failed")
  }

  const userIds = uniqueStrings(
    (membershipsResult.data ?? []).map((membership) => membership.user_id),
  )
  let appUsers: Array<{
    id: string
    display_name: string | null
    avatar_url: string | null
  }> = []

  if (userIds.length > 0) {
    const appUsersResult = await supabase
      .from("app_users")
      .select("id,display_name,avatar_url")
      .in("id", userIds)

    if (appUsersResult.error) {
      throw new Error("personal_match_people_user_lookup_failed")
    }

    appUsers = (appUsersResult.data ?? []) as typeof appUsers
  }

  const membershipByPlayerId = new Map(
    (membershipsResult.data ?? [])
      .filter(
        (membership) =>
          typeof membership.player_id === "string" &&
          typeof membership.user_id === "string",
      )
      .map((membership) => [membership.player_id as string, membership.user_id as string]),
  )
  const appUserById = new Map(
    appUsers.map((appUser) => [appUser.id, appUser]),
  )
  const leagueNameById = new Map(
    (leaguesResult.data ?? []).map((league) => [league.id, league.name]),
  )
  const peopleByKey = new Map<string, PersonalMatchPersonRecord>([
    [selfRecord.key, selfRecord],
  ])

  for (const player of playersResult.data ?? []) {
    if (
      typeof player.id !== "string" ||
      typeof player.league_id !== "string" ||
      typeof player.display_name !== "string"
    ) {
      continue
    }

    const userId = membershipByPlayerId.get(player.id) ?? null
    const key = userId ? `user:${userId}` : `player:${player.id}`
    const appUser = userId ? appUserById.get(userId) : null
    const displayName =
      appUser?.display_name?.trim() || player.display_name.trim() || "Jugador"
    const leagueName = leagueNameById.get(player.league_id)
    const existing = peopleByKey.get(key)

    if (existing) {
      if (leagueName && !existing.sourceLeagueNames.includes(leagueName)) {
        existing.sourceLeagueNames.push(leagueName)
      }
      if (!existing.sourcePlayerId) existing.sourcePlayerId = player.id
      continue
    }

    peopleByKey.set(key, {
      key,
      displayName,
      avatarUrl:
        typeof appUser?.avatar_url === "string" ? appUser.avatar_url : null,
      sourceLeagueNames: leagueName ? [leagueName] : [],
      isSelf: userId === user.id,
      userId,
      sourcePlayerId: player.id,
    })
  }

  return [...peopleByKey.values()].sort((left, right) => {
    if (left.isSelf !== right.isSelf) return left.isSelf ? -1 : 1
    return left.displayName.localeCompare(right.displayName, "es", {
      sensitivity: "base",
    })
  })
}

export function publicPersonalMatchPeople(people: PersonalMatchPersonRecord[]) {
  return deduplicatePersonalMatchPeople(people).map((person) => ({
    key: person.key,
    displayName: person.displayName,
    avatarUrl: person.avatarUrl,
    sourceLeagueNames: person.sourceLeagueNames,
    isSelf: person.isSelf,
    isFriend: person.isFriend === true,
    isFavorite: person.isFavorite === true,
    handle: person.handle ?? null,
  }))
}

export function resolvePersonalMatchPerson(
  people: PersonalMatchPersonRecord[],
  key: string,
) {
  return people.find((person) => person.key === key) ?? null
}


type ResolvedPersonalMatchParticipant = {
  team: 1 | 2
  slot: 1 | 2
  user_id: string | null
  source_player_id: string | null
  display_name: string
}

export async function resolvePersonalMatchParticipantDrafts(
  actor: AuthenticatedAppUser,
  drafts: PersonalMatchParticipantDraft[],
  existingParticipants: ReadonlyArray<
    Pick<ParticipantRow, "user_id" | "source_player_id" | "display_name">
  > = [],
): Promise<ResolvedPersonalMatchParticipant[]> {
  const people = await loadAccessiblePersonalMatchPeople(actor)

  // Existing linked players may belong to a different league than the editor.
  // Preserve their exact account/player identity instead of turning them into names.
  for (const existing of existingParticipants) {
    if (!existing.user_id && !existing.source_player_id) continue
    const key = getParticipantPersonKey({
      userId: existing.user_id,
      sourcePlayerId: existing.source_player_id,
      displayName: existing.display_name,
    })
    if (people.some((person) => person.key === key)) continue
    people.push({
      key,
      displayName: existing.display_name,
      avatarUrl: null,
      sourceLeagueNames: [],
      isSelf: existing.user_id === actor.user.id,
      userId: existing.user_id,
      sourcePlayerId: existing.source_player_id,
    })
  }

  const usedPersonKeys = new Set<string>()
  let includesCurrentUser = false

  const participants = drafts.map((draft): ResolvedPersonalMatchParticipant => {
    if (!draft.personKey) {
      return {
        team: draft.team,
        slot: draft.slot,
        user_id: null,
        source_player_id: null,
        display_name: draft.displayName.trim(),
      }
    }

    if (usedPersonKeys.has(draft.personKey)) {
      throw new Error("duplicate_personal_match_person")
    }
    usedPersonKeys.add(draft.personKey)

    const person = resolvePersonalMatchPerson(people, draft.personKey)
    if (!person) throw new Error("invalid_personal_match_person")
    if (person.userId === actor.user.id) includesCurrentUser = true

    return {
      team: draft.team,
      slot: draft.slot,
      user_id: person.userId,
      source_player_id: person.sourcePlayerId,
      display_name: person.displayName,
    }
  })

  if (!includesCurrentUser) {
    throw new Error("personal_match_requires_current_user")
  }

  return participants
}

export type ReplacedParticipants = {
  /** People that were in the match and no longer are (with the id their payments were recorded under). */
  removed: Array<{ id: string; displayName: string; userId: string | null }>
  /** People that were not in the match and now are. */
  added: Array<{ id: string; displayName: string }>
}

// Participants keep their id when the same person stays in the match (even in another slot or pair): the
// payments, debts and transfers of the court booking are recorded under that id.
export async function replacePersonalMatchParticipants(
  actor: AuthenticatedAppUser,
  matchId: string,
  drafts: PersonalMatchParticipantDraft[],
): Promise<ReplacedParticipants> {
  const originalResult = await actor.supabase
    .from("personal_match_participants")
    .select("id,team,slot,user_id,source_player_id,display_name")
    .eq("match_id", matchId)

  if (originalResult.error) {
    throw new Error("personal_match_participants_lookup_failed")
  }

  const originalParticipants = originalResult.data ?? []
  const participants = await resolvePersonalMatchParticipantDrafts(
    actor,
    drafts,
    originalParticipants,
  )
  const deleteResult = await actor.supabase
    .from("personal_match_participants")
    .delete()
    .eq("match_id", matchId)

  if (deleteResult.error) {
    throw new Error("personal_match_participants_update_failed")
  }

  const keyOf = (row: { user_id: string | null; source_player_id: string | null; display_name: string }) =>
    getParticipantPersonKey({ userId: row.user_id, sourcePlayerId: row.source_player_id, displayName: row.display_name })
  const originalByKey = new Map(originalParticipants.map((row) => [keyOf(row), row]))
  const keptIds = new Set<string>()
  const rowsToInsert = participants.map((participant) => {
    const original = originalByKey.get(keyOf(participant))
    // Every row carries an explicit id: a bulk insert whose rows have different keys turns the missing id into null.
    if (original && !keptIds.has(original.id)) keptIds.add(original.id)
    else return { id: randomUUID(), match_id: matchId, ...participant }
    return { id: original.id, match_id: matchId, ...participant }
  })
  const insertResult = await actor.supabase
    .from("personal_match_participants")
    .insert(rowsToInsert)
    .select("id,user_id,source_player_id,display_name")

  if (!insertResult.error) {
    const originalIds = new Set(originalParticipants.map((row) => row.id))
    return {
      removed: originalParticipants.filter((row) => !keptIds.has(row.id)).map((row) => ({ id: row.id, displayName: row.display_name, userId: row.user_id })),
      added: (insertResult.data ?? []).filter((row) => !originalIds.has(row.id)).map((row) => ({ id: row.id, displayName: row.display_name })),
    }
  }

  await actor.supabase
    .from("personal_match_participants")
    .delete()
    .eq("match_id", matchId)

  if (originalParticipants.length > 0) {
    await actor.supabase.from("personal_match_participants").insert(
      originalParticipants.map((participant) => ({
        id: participant.id,
        match_id: matchId,
        team: participant.team,
        slot: participant.slot,
        user_id: participant.user_id,
        source_player_id: participant.source_player_id,
        display_name: participant.display_name,
      })),
    )
  }

  throw new Error("personal_match_participants_update_failed")
}

export function getParticipantPersonKey({
  userId,
  sourcePlayerId,
  displayName,
}: {
  userId: string | null
  sourcePlayerId: string | null
  displayName: string
}) {
  if (userId) return `user:${userId}`
  if (sourcePlayerId) return `player:${sourcePlayerId}`
  const normalized = displayName.trim().toLocaleLowerCase("es-ES").replace(/\s+/g, " ")
  return `external:${normalized || "jugador"}`
}

function mapPersonalMatch(
  row: PersonalMatchRow,
  participantRows: ParticipantRow[],
  currentUserId: string,
  accountMetadataByUserId: Map<
    string,
    {
      avatarUrl: string | null
      preferredSide: PreferredPlayerSide | null
      dominantHand: DominantHand | null
    }
  > = new Map(),
  bookingByMatchId: Map<string, PersonalMatchBookingRow> = new Map(),
  sourcePlayerLeagueById: Map<string, string> = new Map(),
): PersonalMatchItem {
  const sets = normalizeSets(row.sets)
  const participants = sortPersonalMatchParticipants(
    participantRows
      .filter((participant) => participant.match_id === row.id)
      .map(
        (participant): PersonalMatchParticipant => ({
          team: participant.team === 2 ? 2 : 1,
          slot: participant.slot === 2 ? 2 : 1,
          displayName: participant.display_name,
          isCurrentUser: participant.user_id === currentUserId,
          personKey: getParticipantPersonKey({
            userId: participant.user_id,
            sourcePlayerId: participant.source_player_id,
            displayName: participant.display_name,
          }),
          profilePlayerId: participant.source_player_id,
          profileLeagueId: participant.source_player_id
            ? sourcePlayerLeagueById.get(participant.source_player_id) ?? null
            : null,
          avatarUrl: participant.user_id
            ? accountMetadataByUserId.get(participant.user_id)?.avatarUrl ?? null
            : null,
          preferredSide: participant.user_id
            ? accountMetadataByUserId.get(participant.user_id)?.preferredSide ?? null
            : null,
          dominantHand: participant.user_id
            ? accountMetadataByUserId.get(participant.user_id)?.dominantHand ?? null
            : null,
          bookingParticipantId: participant.id,
        }),
      ),
  )
  const status = normalizePersonalStatus(row.status, sets)
  const snapshotLocation = normalizeLeagueLocation(row.location_snapshot)
  const structuredLocation = snapshotLocation
    ? {
        ...snapshotLocation,
        selectedCourt: row.location_court ?? snapshotLocation.selectedCourt ?? null,
      }
    : null
  const scheduleLocation = structuredLocation
    ? createScheduledLeagueLocationValue(
        structuredLocation,
        structuredLocation.selectedCourt,
      )
    : row.location_name

  return {
    id: row.id,
    origin: "friendly",
    status,
    scheduledAt: row.played_at,
    resultRecordedAt: row.result_recorded_at,
    locationName:
      getScheduleLocationDisplayText(structuredLocation) ??
      getScheduleLocationDisplayText(row.location_name),
    scheduleLocation,
    sets,
    participants,
    canManage: canManagePersonalMatch(
      currentUserId,
      row.created_by_user_id,
      participants.some((participant) => participant.isCurrentUser),
    ),
    canDelete: row.created_by_user_id === currentUserId,
    leagueId: null,
    leagueName: null,
    seasonId: null,
    seasonName: null,
    round: null,
    courtBooking: (() => {
      const bookingRow = bookingByMatchId.get(row.id)
      if (!bookingRow) return getEmptyCourtBooking()
      const reservationPayload =
        bookingRow.booking_reservations &&
        typeof bookingRow.booking_reservations === "object"
          ? (bookingRow.booking_reservations as {
              reservations?: unknown
              ballPurchases?: unknown
            })
          : {}
      return normalizeCourtBooking({
        isReserved: bookingRow.is_reserved,
        reservations: Array.isArray(reservationPayload.reservations)
          ? reservationPayload.reservations
          : [],
        ballPurchases: Array.isArray(reservationPayload.ballPurchases)
          ? reservationPayload.ballPurchases
          : [],
        transfers: Array.isArray(bookingRow.booking_transfers)
          ? bookingRow.booking_transfers
          : [],
        updatedAt: bookingRow.booking_updated_at,
      })
    })(),
  }
}

async function loadLeagueMemberships(actor: AuthenticatedAppUser) {
  const result = await actor.supabase
    .from("league_memberships")
    .select("league_id,player_id")
    .eq("user_id", actor.user.id)

  if (result.error) throw new Error("personal_matches_memberships_lookup_failed")

  return (result.data ?? []).filter(
    (row): row is LeagueMembershipRow =>
      typeof row.league_id === "string" &&
      (typeof row.player_id === "string" || row.player_id === null),
  )
}

async function loadPersonalRows(
  actor: AuthenticatedAppUser,
  ids: string[],
  options: { includeAvatars?: boolean } = {},
) {
  if (ids.length === 0) return [] as PersonalMatchItem[]

  const [matchesResult, participantsResult, bookingsResult] = await Promise.all([
    actor.supabase
      .from("personal_matches")
      .select("id,created_by_user_id,played_at,location_name,location_id,location_court,location_snapshot,sets,status,result_recorded_at")
      .in("id", ids),
    actor.supabase
      .from("personal_match_participants")
      .select("id,match_id,team,slot,user_id,source_player_id,display_name")
      .in("match_id", ids),
    actor.supabase
      .from("personal_match_bookings")
      .select("match_id,is_reserved,booking_reservations,booking_transfers,booking_updated_at")
      .in("match_id", ids),
  ])

  let rows: PersonalMatchRow[]
  if (isMissingPersonalLocationColumnsError(matchesResult.error)) {
    const fallbackMatches = await actor.supabase
      .from("personal_matches")
      .select("id,created_by_user_id,played_at,location_name,sets,status,result_recorded_at")
      .in("id", ids)
    if (fallbackMatches.error) {
      throw new Error("personal_matches_lookup_failed")
    }
    rows = (fallbackMatches.data ?? []).map((row) => ({
      ...row,
      location_id: null,
      location_court: null,
      location_snapshot: null,
    })) as PersonalMatchRow[]
  } else {
    if (matchesResult.error) {
      throw new Error("personal_matches_lookup_failed")
    }
    rows = (matchesResult.data ?? []) as PersonalMatchRow[]
  }

  if (
    participantsResult.error ||
    (bookingsResult.error &&
      bookingsResult.error.code !== "42P01" &&
      bookingsResult.error.code !== "PGRST205")
  ) {
    throw new Error("personal_matches_lookup_failed")
  }
  const participantRows = (participantsResult.data ?? []) as ParticipantRow[]
  const bookingByMatchId = new Map(
    ((bookingsResult.data ?? []) as PersonalMatchBookingRow[]).map((booking) => [
      booking.match_id,
      booking,
    ]),
  )
  const participantUserIds = uniqueStrings(
    participantRows.map((participant) => participant.user_id),
  )
  const sourcePlayerIds = uniqueStrings(
    participantRows.map((participant) => participant.source_player_id),
  )
  const sourcePlayerLeagueById = new Map<string, string>()
  const accountMetadataByUserId = new Map<
    string,
    {
      avatarUrl: string | null
      preferredSide: PreferredPlayerSide | null
      dominantHand: DominantHand | null
    }
  >()

  if (options.includeAvatars) {
    const [appUsersResult, sourcePlayersResult] = await Promise.all([
      participantUserIds.length > 0
        ? actor.supabase
            .from("app_users")
            .select("id,avatar_url,preferred_side,dominant_hand")
            .in("id", participantUserIds)
        : Promise.resolve({ data: [], error: null }),
      sourcePlayerIds.length > 0
        ? actor.supabase
            .from("players")
            .select("id,league_id")
            .in("id", sourcePlayerIds)
        : Promise.resolve({ data: [], error: null }),
    ])

    if (appUsersResult.error || sourcePlayersResult.error) {
      throw new Error("personal_matches_avatar_lookup_failed")
    }

    for (const appUser of appUsersResult.data ?? []) {
      if (typeof appUser.id !== "string") continue
      accountMetadataByUserId.set(appUser.id, {
        avatarUrl:
          typeof appUser.avatar_url === "string" ? appUser.avatar_url : null,
        preferredSide: normalizePreferredPlayerSide(appUser.preferred_side),
        dominantHand: normalizeDominantHand(appUser.dominant_hand),
      })
    }
    for (const player of sourcePlayersResult.data ?? []) {
      if (typeof player.id === "string" && typeof player.league_id === "string") {
        sourcePlayerLeagueById.set(player.id, player.league_id)
      }
    }
  }

  const mappedById = new Map(
    rows.map((row) => [
      row.id,
      mapPersonalMatch(
        row,
        participantRows,
        actor.user.id,
        accountMetadataByUserId,
        bookingByMatchId,
        sourcePlayerLeagueById,
      ),
    ]),
  )

  return ids.flatMap((id) => {
    const item = mappedById.get(id)
    return item ? [item] : []
  })
}

async function loadLeagueRows(
  actor: AuthenticatedAppUser,
  ids: string[],
  memberships: LeagueMembershipRow[],
  options: { includeAvatars?: boolean } = {},
) {
  if (ids.length === 0) return [] as PersonalMatchItem[]

  const matchesResult = await actor.supabase
    .from("matches")
    .select(matchSelect)
    .in("id", ids)

  if (matchesResult.error) throw new Error("personal_matches_league_lookup_failed")

  const mappedMatches = (matchesResult.data ?? []).map((row) =>
    mapSupabaseMatch(row as Record<string, unknown>),
  )
  const leagueIds = uniqueStrings(mappedMatches.map((match) => match.leagueId))
  const participantIds = uniqueStrings(
    mappedMatches.flatMap((match) => [...match.teamA, ...match.teamB]),
  )

  const seasonIds = uniqueStrings(mappedMatches.map((match) => match.seasonId))
  const [leaguesResult, seasonsResult, playersResult, participantMembershipsResult] =
    await Promise.all([
      leagueIds.length > 0
        ? actor.supabase.from("leagues").select("id,name,locations").in("id", leagueIds)
        : Promise.resolve({ data: [] as LeagueRow[], error: null }),
      seasonIds.length > 0
        ? actor.supabase.from("seasons").select("id,name").in("id", seasonIds)
        : Promise.resolve({ data: [] as SeasonRow[], error: null }),
      participantIds.length > 0
        ? actor.supabase
            .from("players")
            .select("id,league_id,display_name")
            .in("id", participantIds)
        : Promise.resolve({ data: [] as PlayerRow[], error: null }),
      participantIds.length > 0
        ? actor.supabase
            .from("league_memberships")
            .select("player_id,user_id")
            .in("player_id", participantIds)
        : Promise.resolve({ data: [] as ParticipantMembershipRow[], error: null }),
    ])

  if (
    leaguesResult.error ||
    seasonsResult.error ||
    playersResult.error ||
    participantMembershipsResult.error
  ) {
    throw new Error("personal_matches_league_people_lookup_failed")
  }

  const leagueRows = (leaguesResult.data ?? []) as LeagueRow[]
  const leagueNameById = new Map(
    leagueRows.map((league) => [league.id, league.name]),
  )
  const seasonNameById = new Map(
    ((seasonsResult.data ?? []) as SeasonRow[]).map((season) => [season.id, season.name]),
  )
  const leagueLocationsById = new Map(
    leagueRows.map((league) => [league.id, normalizeLeagueLocations(league.locations)]),
  )
  const playerById = new Map(
    ((playersResult.data ?? []) as PlayerRow[]).map((player) => [player.id, player]),
  )
  const userIdByPlayerId = new Map(
    ((participantMembershipsResult.data ?? []) as ParticipantMembershipRow[])
      .filter(
        (membership) =>
          typeof membership.player_id === "string" &&
          typeof membership.user_id === "string",
      )
      .map((membership) => [membership.player_id as string, membership.user_id as string]),
  )
  const participantUserIds = uniqueStrings([...userIdByPlayerId.values()])
  const avatarUrlByUserId = new Map<string, string | null>()

  if (options.includeAvatars && participantUserIds.length > 0) {
    const appUsersResult = await actor.supabase
      .from("app_users")
      .select("id,avatar_url")
      .in("id", participantUserIds)

    if (appUsersResult.error) {
      throw new Error("personal_matches_league_avatar_lookup_failed")
    }

    for (const appUser of appUsersResult.data ?? []) {
      if (typeof appUser.id !== "string") continue
      avatarUrlByUserId.set(
        appUser.id,
        typeof appUser.avatar_url === "string" ? appUser.avatar_url : null,
      )
    }
  }
  const ownPlayerIds = new Set(
    memberships.flatMap((membership) =>
      membership.player_id ? [membership.player_id] : [],
    ),
  )
  const itemById = new Map<string, PersonalMatchItem>()

  for (const match of mappedMatches) {
    const participants: PersonalMatchParticipant[] = [
      ...match.teamA.map((playerId, index) => {
        const userId = userIdByPlayerId.get(playerId) ?? null
        return {
          team: 1 as const,
          slot: index === 0 ? (1 as const) : (2 as const),
          displayName: playerById.get(playerId)?.display_name ?? "Jugador",
          isCurrentUser: ownPlayerIds.has(playerId),
          personKey: userId ? `user:${userId}` : `player:${playerId}`,
          profilePlayerId: playerId,
          profileLeagueId: match.leagueId,
          avatarUrl: userId ? avatarUrlByUserId.get(userId) ?? null : null,
        }
      }),
      ...match.teamB.map((playerId, index) => {
        const userId = userIdByPlayerId.get(playerId) ?? null
        return {
          team: 2 as const,
          slot: index === 0 ? (1 as const) : (2 as const),
          displayName: playerById.get(playerId)?.display_name ?? "Jugador",
          isCurrentUser: ownPlayerIds.has(playerId),
          personKey: userId ? `user:${userId}` : `player:${playerId}`,
          profilePlayerId: playerId,
          profileLeagueId: match.leagueId,
          avatarUrl: userId ? avatarUrlByUserId.get(userId) ?? null : null,
        }
      }),
    ]

    const leagueLocations = leagueLocationsById.get(match.leagueId) ?? []
    const matchedLocation = findLeagueLocationByScheduleLocation({
      locations: leagueLocations,
      scheduleLocation: match.location,
    })
    const locationName = matchedLocation
      ? getLeagueLocationCompactText(matchedLocation)
      : getScheduleLocationFallbackText(match.location)

    itemById.set(match.id, {
      id: match.id,
      origin: "league",
      status: match.status === "finished" ? "finished" : "scheduled",
      scheduledAt: match.scheduledAt,
      resultRecordedAt: match.resultRecordedAt,
      locationName,
      sets: match.sets,
      participants: sortPersonalMatchParticipants(participants),
      canManage: false,
      canDelete: false,
      leagueId: match.leagueId,
      leagueName: leagueNameById.get(match.leagueId) ?? "Liga",
      seasonId: match.seasonId,
      seasonName: seasonNameById.get(match.seasonId) ?? "Temporada",
      round: match.round,
    })
  }

  return ids.flatMap((id) => {
    const item = itemById.get(id)
    return item ? [item] : []
  })
}

async function loadScheduledFriendlyIndex(
  actor: AuthenticatedAppUser,
  period: "past" | "future" | [from: number, to: number],
) {
  const participantsResult = await actor.supabase
    .from("personal_match_participants")
    .select("match_id")
    .eq("user_id", actor.user.id)

  if (participantsResult.error) throw new Error("personal_matches_schedule_index_failed")

  const matchIds = uniqueStrings(
    (participantsResult.data ?? []).map((row) => row.match_id),
  )
  if (matchIds.length === 0) return [] as HistoryIndexRow[]

  const now = new Date().toISOString()
  let matchesQuery = actor.supabase
    .from("personal_matches")
    .select("id,played_at,status")
    .in("id", matchIds)
    .eq("status", "scheduled")

  matchesQuery = period === "future"
    ? matchesQuery.gte("played_at", now).order("played_at", { ascending: true })
    : Array.isArray(period)
      ? matchesQuery.gte("played_at", new Date(period[0]).toISOString()).lt("played_at", new Date(period[1]).toISOString()).order("played_at", { ascending: true })
      : matchesQuery.lt("played_at", new Date(Date.now() - PENDING_RESULT_WINDOW_MS).toISOString()).order("played_at", { ascending: false })

  const matchesResult = await matchesQuery
  if (matchesResult.error) throw new Error("personal_matches_schedule_index_failed")

  return (matchesResult.data ?? []).flatMap((row) =>
    typeof row.id === "string" && typeof row.played_at === "string"
      ? [{ source: "friendly", match_id: row.id, event_at: row.played_at }]
      : [],
  )
}

// Friendlies and league matches of the person that started inside the window: in play (the two hours after the start) or waiting for a result.
async function loadWindowIndex(actor: AuthenticatedAppUser, memberships: LeagueMembershipRow[], window: [from: number, to: number]) {
  const playerIds = new Set(memberships.flatMap((membership) => (membership.player_id ? [membership.player_id] : [])))
  const friendly = await loadScheduledFriendlyIndex(actor, window)
  if (playerIds.size === 0) return friendly
  const iso = (time: number) => new Date(time).toISOString()
  const result = await actor.supabase.from("matches").select("id,team_a,team_b,scheduled_at").in("league_id", uniqueStrings(memberships.map((membership) => membership.league_id))).eq("status", "scheduled").is("result_recorded_at", null).gte("scheduled_at", iso(window[0])).lt("scheduled_at", iso(window[1]))
  if (result.error) throw new Error("personal_matches_window_index_failed")
  const league = (result.data ?? []).filter((row) => [...(row.team_a ?? []), ...(row.team_b ?? [])].some((id: string) => playerIds.has(id))).map((row) => ({ source: "league", match_id: row.id as string, event_at: row.scheduled_at as string }))
  return [...league, ...friendly].sort((a, b) => Date.parse(a.event_at ?? "") - Date.parse(b.event_at ?? ""))
}

async function loadHistoryIndex(
  actor: AuthenticatedAppUser,
  offset: number,
  limit: number,
  exclude: Set<string>,
) {
  // Keep using the server RPC for completed Liga/friendly history, but augment it
  // with past scheduled friendlies directly. This makes the gap-free dashboard
  // work even during the short deployment window before the v1.10.18 migration
  // reaches the linked database.
  const requiredRpcRows = Math.max(1, offset + limit + exclude.size)
  const rpcRows: HistoryIndexRow[] = []
  let rpcOffset = 0

  while (rpcRows.length < requiredRpcRows) {
    const pageLimit = Math.min(100, requiredRpcRows - rpcRows.length)
    const result = await actor.supabase.rpc("server_list_user_match_history", {
      p_user_id: actor.user.id,
      p_limit: pageLimit,
      p_offset: rpcOffset,
    })

    if (result.error) throw new Error("personal_matches_history_index_failed")
    const pageRows = ((result.data ?? []) as unknown[]).filter(isHistoryIndexRow)
    rpcRows.push(...pageRows)
    rpcOffset += pageRows.length
    if (pageRows.length < pageLimit) break
  }

  const scheduledPastRows = await loadScheduledFriendlyIndex(actor, "past")
  const mergedByKey = new Map<string, HistoryIndexRow>()
  for (const row of [...rpcRows, ...scheduledPastRows]) {
    if (exclude.has(`${row.source}:${row.match_id}`)) continue
    mergedByKey.set(`${row.source}:${row.match_id}`, row)
  }

  return [...mergedByKey.values()]
    .sort((left, right) => {
      const leftTime = Date.parse(left.event_at ?? "") || 0
      const rightTime = Date.parse(right.event_at ?? "") || 0
      if (leftTime !== rightTime) return rightTime - leftTime
      return left.match_id.localeCompare(right.match_id)
    })
    .slice(offset, offset + limit)
}

async function loadUpcomingIndex(actor: AuthenticatedAppUser) {
  // Próximos intentionally contains every future friendly and never Liga.
  return loadScheduledFriendlyIndex(actor, "future")
}

export async function loadPersonalMatchesDashboard(
  actor: AuthenticatedAppUser,
  options: {
    offset: number
    limit: number
    includeUpcoming: boolean
    includeAvatars?: boolean
  },
) {
  const safeOffset = Math.max(0, Math.floor(options.offset))
  const safeLimit = Math.min(50, Math.max(1, Math.floor(options.limit)))
  const memberships = await loadLeagueMemberships(actor)
  const now = Date.now(), liveFrom = now - MATCH_IN_PROGRESS_WINDOW_MS // in play or pending: own section, never in the history too
  const [windowRows, upcomingRows] = await Promise.all([loadWindowIndex(actor, memberships, [now - PENDING_RESULT_WINDOW_MS, now]), options.includeUpcoming ? loadUpcomingIndex(actor) : Promise.resolve([])])
  const indexRows = await loadHistoryIndex(actor, safeOffset, safeLimit + 1, new Set(windowRows.map((row) => `${row.source}:${row.match_id}`)))
  const inWindow = (live: boolean) => options.includeUpcoming ? windowRows.filter((row) => (Date.parse(row.event_at ?? "") >= liveFrom) === live) : []
  const liveRows = inWindow(true), pendingRows = inWindow(false)
  const pageRows = indexRows.slice(0, safeLimit)
  const hasMore = indexRows.length > safeLimit
  const idsOf = (source: string) => [...pageRows, ...liveRows, ...pendingRows].filter((row) => row.source === source).map((row) => row.match_id)
  const upcomingFriendlyIds = upcomingRows.filter((row) => row.source === "friendly").map((row) => row.match_id)
  const [friendlyItems, leagueItems, upcomingFriendlyItems] = await Promise.all([
    loadPersonalRows(actor, idsOf("friendly"), { includeAvatars: options.includeAvatars }),
    loadLeagueRows(actor, idsOf("league"), memberships, { includeAvatars: options.includeAvatars }),
    loadPersonalRows(actor, upcomingFriendlyIds, { includeAvatars: true }),
  ])
  const byKey = new Map<string, PersonalMatchItem>()
  for (const item of [...friendlyItems, ...leagueItems]) byKey.set(`${item.origin}:${item.id}`, item)
  const pick = (rows: HistoryIndexRow[]) => rows.flatMap((row) => byKey.get(`${row.source}:${row.match_id}`) ?? [])
  const items = pick(pageRows)
  return {
    items,
    hasMore,
    nextOffset: hasMore ? safeOffset + safeLimit : null,
    upcoming: upcomingFriendlyItems,
    live: pick(liveRows),
    pending: pick(pendingRows),
  }
}

export async function loadPersonalMatch(
  actor: AuthenticatedAppUser,
  matchId: string,
) {
  const { supabase, user } = actor
  const accessResult = await supabase
    .from("personal_match_participants")
    .select("match_id")
    .eq("match_id", matchId)
    .eq("user_id", user.id)
    .maybeSingle()

  if (accessResult.error) {
    throw new Error("personal_match_access_lookup_failed")
  }
  if (!accessResult.data) return null

  const items = await loadPersonalRows(actor, [matchId], { includeAvatars: true })
  return items[0] ?? null
}

export async function loadManageablePersonalMatch(
  actor: AuthenticatedAppUser,
  matchId: string,
) {
  const { data, error } = await actor.supabase
    .from("personal_matches")
    .select("id,created_by_user_id,played_at,location_name,sets,status,result_recorded_at")
    .eq("id", matchId)
    .maybeSingle()

  if (error) throw new Error("personal_match_lookup_failed")
  if (!data) return null
  if (data.created_by_user_id !== actor.user.id) {
    const { data: participant, error: accessError } = await actor.supabase
      .from("personal_match_participants")
      .select("id")
      .eq("match_id", matchId)
      .eq("user_id", actor.user.id)
      .maybeSingle()
    if (accessError) throw new Error("personal_match_access_lookup_failed")
    if (!canManagePersonalMatch(actor.user.id, data.created_by_user_id, Boolean(participant))) {
      return "forbidden" as const
    }
  }
  return data as PersonalMatchRow
}

export function sortDashboardItems(items: PersonalMatchItem[]) {
  return [...items].sort((left, right) => {
    const leftTime = Date.parse(getPersonalMatchEventAt(left) ?? "") || 0
    const rightTime = Date.parse(getPersonalMatchEventAt(right) ?? "") || 0
    return rightTime - leftTime
  })
}

// Finished matches of another person, limited to what the viewer can already see: friendlies the viewer also took part
// in, and league matches of leagues the viewer belongs to (or follows). The items are seen from that person's side,
// so `isCurrentUser` marks them and the usual personal-profile statistics can be reused as they are.
export async function loadVisibleFinishedMatchesOfUser(
  actor: AuthenticatedAppUser,
  targetUserId: string,
  // What the person has chosen to share with this viewer beyond what they already have in common.
  shared: { friendlies?: boolean; leagueMatches?: boolean } = {},
): Promise<PersonalMatchItem[]> {
  const db = actor.supabase
  const target: AuthenticatedAppUser = { ...actor, user: { ...actor.user, id: targetUserId } }
  const [viewerMemberships, viewerSpectating, targetMemberships] = await Promise.all([
    db.from("league_memberships").select("league_id").eq("user_id", actor.user.id),
    db.from("league_spectators").select("league_id").eq("user_id", actor.user.id),
    loadLeagueMemberships(target),
  ])
  if (viewerMemberships.error || viewerSpectating.error) throw new Error("player_history_access_failed")
  const visibleLeagues = new Set([...(viewerMemberships.data ?? []), ...(viewerSpectating.data ?? [])].map((row) => String(row.league_id)))

  const indexRows: HistoryIndexRow[] = []
  for (let offset = 0; offset < 2000; offset += 100) {
    const page = await db.rpc("server_list_user_match_history", { p_user_id: targetUserId, p_limit: 100, p_offset: offset })
    if (page.error) throw new Error("player_history_index_failed")
    const rows = ((page.data ?? []) as unknown[]).filter(isHistoryIndexRow)
    indexRows.push(...rows)
    if (rows.length < 100) break
  }

  const friendlyIds = indexRows.filter((row) => row.source === "friendly").map((row) => row.match_id)
  const leagueIds = indexRows.filter((row) => row.source === "league").map((row) => row.match_id)
  const [sharedFriendlies, leagueOwners] = await Promise.all([
    friendlyIds.length ? db.from("personal_match_participants").select("match_id").eq("user_id", actor.user.id).in("match_id", friendlyIds) : Promise.resolve({ data: [], error: null }),
    leagueIds.length ? db.from("matches").select("id,league_id").in("id", leagueIds) : Promise.resolve({ data: [], error: null }),
  ])
  if (sharedFriendlies.error || leagueOwners.error) throw new Error("player_history_visibility_failed")
  const seesAll = actor.user.isSuperuser
  const sharedFriendlyIds = new Set(seesAll || shared.friendlies ? friendlyIds : (sharedFriendlies.data ?? []).map((row) => String(row.match_id)))
  const visibleLeagueMatchIds = new Set((leagueOwners.data ?? []).filter((row) => seesAll || shared.leagueMatches || visibleLeagues.has(String(row.league_id))).map((row) => String(row.id)))

  const [friendlyItems, leagueItems] = await Promise.all([
    loadPersonalRows(target, friendlyIds.filter((id) => sharedFriendlyIds.has(id)), { includeAvatars: true }),
    loadLeagueRows(target, leagueIds.filter((id) => visibleLeagueMatchIds.has(id)), targetMemberships, { includeAvatars: true }),
  ])
  return [...friendlyItems, ...leagueItems].filter((item) => item.status === "finished")
}
