import "server-only"
import { requireAuthenticatedAppUser, type AuthenticatedAppUser } from "@/lib/serverAuth"
import { validateUuid } from "@/lib/serverRequest"
import { getEffectiveRapidRounds, getRapidReleases } from "@/lib/rapidTournamentTiming"
import { readTraditionalTournament } from "@/lib/serverTraditionalTournaments"
import { RAPID_TOURNAMENT_SLOTS } from "@/lib/rapidTournament"
import { readTournamentAdmins } from "@/lib/serverTournamentAdmins"
const isMissingPlayerAccountColumn = (error: { code?: string; message?: string } | null) => Boolean(error && (error.code === "42703" || error.code === "PGRST204") && /user_id/i.test(error.message ?? ""))
export async function requireRapidTournamentCreator(tournamentId: unknown) {
  const id = validateUuid(tournamentId)
  if (!id) return { ok: false as const, status: 404, error: "tournament_not_found" }
  const auth = await requireAuthenticatedAppUser()
  if (!auth.ok) return auth
  const { data, error } = await auth.actor.supabase
    .from("rapid_tournaments")
    .select("id")
    .eq("id", id)
    .eq("created_by_user_id", auth.actor.user.id)
    .maybeSingle()
  if (error) return { ok: false as const, status: 500, error: "tournament_lookup_failed" }
  if (!data) return { ok: false as const, status: 404, error: "tournament_not_found" }
  return { ok: true as const, actor: auth.actor, tournamentId: id }
}
const hidden = { ok: false as const, status: 404, error: "tournament_not_found" }
const lookupFailed = { ok: false as const, status: 500, error: "tournament_lookup_failed" }

/**
 * Following a tournament: whoever created it, the linked participants who administer it
 * and, once it is opened to them, the rest of its linked participants. Everyone else gets
 * the same answer as for a tournament that does not exist.
 */
export async function requireRapidTournamentViewer(tournamentId: unknown) {
  const id = validateUuid(tournamentId)
  if (!id) return hidden
  const auth = await requireAuthenticatedAppUser()
  if (!auth.ok) return auth
  // Every column, so the read also works before the player visibility one is installed.
  const { data, error } = await auth.actor.supabase.from("rapid_tournaments").select("*").eq("id", id).maybeSingle()
  if (error) return lookupFailed
  if (!data) return hidden
  const found = { ok: true as const, actor: auth.actor, tournamentId: id, ownerUserId: data.created_by_user_id as string, sourceLeagueId: (data.source_league_id ?? null) as string | null, playersCanView: data.players_can_view === true }
  if (data.created_by_user_id === auth.actor.user.id) return { ...found, role: "creator" as const, playerId: null }
  const participant = await auth.actor.supabase.from("rapid_tournament_players").select("id")
    .eq("tournament_id", id).eq("user_id", auth.actor.user.id).maybeSingle()
  if (participant.error && isMissingPlayerAccountColumn(participant.error)) return hidden
  if (participant.error) return lookupFailed
  if (!participant.data) return hidden
  const playerId = participant.data.id as string
  const admins = await readTournamentAdmins(auth.actor.supabase, { id, sourceLeagueId: found.sourceLeagueId }, [auth.actor.user.id])
  if (admins.error) return lookupFailed
  if (admins.manual.has(auth.actor.user.id) || admins.inherited.has(auth.actor.user.id)) return { ...found, role: "admin" as const, playerId }
  return found.playersCanView ? { ...found, role: "player" as const, playerId } : hidden
}

/**
 * Running a tournament: only its creator and admins. Writes pass `ownerUserId` to the
 * database, whose functions check tournament ownership.
 */
export async function requireRapidTournamentManager(tournamentId: unknown) {
  const access = await requireRapidTournamentViewer(tournamentId)
  if (!access.ok) return access
  return access.role === "player" ? hidden : { ...access, role: access.role }
}
export function mapTournamentData(
  actor: AuthenticatedAppUser,
  tournamentId: string,
  canManage = true,
) {
  return Promise.all([
    actor.supabase.from("rapid_tournaments").select("*").eq("id", tournamentId).single(),
    actor.supabase.from("rapid_tournament_players").select("*").eq("tournament_id", tournamentId).order("slot"),
    actor.supabase.from("rapid_tournament_rounds").select("id,round_number,starts_at,ends_at").eq("tournament_id", tournamentId).order("round_number"),
    actor.supabase.from("rapid_tournament_matches").select("id,round_id,round_number,court_number,court_name,team_a_one_id,team_a_two_id,team_b_one_id,team_b_two_id,score_a,score_b,created_at").eq("tournament_id", tournamentId).order("round_number").order("court_number"),
  ]).then(async ([tournamentResult, initialPlayersResult, roundsResult, matchesResult]) => {
    const playersResult = initialPlayersResult.error && isMissingPlayerAccountColumn(initialPlayersResult.error) ? await actor.supabase.from("rapid_tournament_players").select("id,slot,full_name").eq("tournament_id", tournamentId).order("slot") : initialPlayersResult
    if (tournamentResult.error || playersResult.error || roundsResult.error || matchesResult.error || !tournamentResult.data) {
      return { data: null, error: "tournament_read_failed" as const }
    }
    // Database collations may interleave uppercase/lowercase slots. Copies and
    // manual selection keep the same canonical participant order on every host.
    const orderedPlayers = [...(playersResult.data ?? [])].sort((a,b) => RAPID_TOURNAMENT_SLOTS.indexOf(a.slot)-RAPID_TOURNAMENT_SLOTS.indexOf(b.slot))
    const traditional = tournamentResult.data.tournament_mode === "traditional" ? await readTraditionalTournament(actor, tournamentId, {
      startsAt: tournamentResult.data.starts_at, courts: tournamentResult.data.court_count,
      matchMinutes: tournamentResult.data.round_minutes, transitionMinutes: tournamentResult.data.transition_minutes,
    }) : null
    if (traditional?.error) return { data: null, error: "tournament_read_failed" as const }
    const playerById = new Map((playersResult.data ?? []).map((player) => [player.id, player]))
    // A dynamic round exists from the moment its matches are created.
    const releasedAt = new Map<number, string>()
    if (tournamentResult.data.format === "dynamic_mexicano") for (const match of matchesResult.data ?? []) if (match.created_at && !releasedAt.has(match.round_number)) releasedAt.set(match.round_number, match.created_at)
    const rounds = (roundsResult.data ?? []).map((round) => ({ id: round.id, round: round.round_number, startsAt: round.starts_at, endsAt: round.ends_at, ...(releasedAt.has(round.round_number) ? { releasedAt: releasedAt.get(round.round_number) } : {}) }))
    return {
      error: null,
      data: {
        traditional: traditional?.data ?? null,
        tournament: {
          id: tournamentResult.data.id,
          mode: tournamentResult.data.tournament_mode ?? "rapid",
          name: tournamentResult.data.name,
          description: tournamentResult.data.description,
          logoUrl: tournamentResult.data.logo_url ?? null,
          accentColor: tournamentResult.data.accent_color ?? null,
          startsAt: tournamentResult.data.starts_at,
          courtNames: [tournamentResult.data.court_one_name, tournamentResult.data.court_two_name, tournamentResult.data.court_three_name, tournamentResult.data.court_four_name].slice(0, tournamentResult.data.court_count),
          status: tournamentResult.data.status,
          ...(canManage ? { createdByUserId: tournamentResult.data.created_by_user_id } : {}),
          createdAt: tournamentResult.data.created_at,
          startedAt: tournamentResult.data.started_at,
          finishedAt: tournamentResult.data.finished_at,
          configuration: {
            format: tournamentResult.data.format,
            pairing: tournamentResult.data.pairing ?? "rotating",
            generationSeed: tournamentResult.data.generation_seed ?? 0,
            players: tournamentResult.data.player_count,
            courts: tournamentResult.data.court_count,
            reservationMinutes: tournamentResult.data.reservation_minutes,
            rounds: tournamentResult.data.round_count,
            roundMinutes: tournamentResult.data.round_minutes,
            transitionMinutes: tournamentResult.data.transition_minutes,
            breakMinutes: tournamentResult.data.break_minutes ?? 0,
            breakEveryRounds: tournamentResult.data.break_every_rounds ?? 0,
            preparationMinutes: tournamentResult.data.preparation_minutes ?? 2,
            safetyMarginMinutes: tournamentResult.data.safety_margin_minutes - (tournamentResult.data.preparation_minutes ?? 2),
            scoringMode: tournamentResult.data.scoring_mode,
            rankingMode: tournamentResult.data.ranking_mode,
          },
        },
        players: orderedPlayers.map((player) => {
          const userId = "user_id" in player ? player.user_id : null
          return { id: player.id, slot: player.slot, name: player.full_name, ...("pair_number" in player && player.pair_number != null ? { pairNumber: player.pair_number } : {}), ...(canManage ? { userId } : { hasAccount: Boolean(userId) }) }
        }),
        rounds: getEffectiveRapidRounds(rounds, tournamentResult.data.started_at ?? tournamentResult.data.starts_at, {
          rounds: tournamentResult.data.round_count, roundMinutes: tournamentResult.data.round_minutes,
          transitionMinutes: tournamentResult.data.transition_minutes, preparationMinutes: tournamentResult.data.preparation_minutes ?? 2,
          breakMinutes: tournamentResult.data.break_minutes ?? 0, breakEveryRounds: tournamentResult.data.break_every_rounds ?? 0,
        }, tournamentResult.data.started_at ? getRapidReleases(tournamentResult.data.format, rounds) : undefined, Date.now()),
        matches: (matchesResult.data ?? []).map((match) => ({
          id: match.id, round: match.round_number, court: match.court_number, courtName: match.court_name,
          teamA: [playerById.get(match.team_a_one_id)?.full_name ?? "", playerById.get(match.team_a_two_id)?.full_name ?? ""],
          teamB: [playerById.get(match.team_b_one_id)?.full_name ?? "", playerById.get(match.team_b_two_id)?.full_name ?? ""],
          teamAIds: [match.team_a_one_id, match.team_a_two_id], teamBIds: [match.team_b_one_id, match.team_b_two_id],
          scoreA: match.score_a, scoreB: match.score_b,
        })),
      },
    }
  })
}
