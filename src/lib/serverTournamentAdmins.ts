import "server-only"
import type { AuthenticatedAppUser } from "@/lib/serverAuth"

type Supabase = AuthenticatedAppUser["supabase"]
const LEAGUE_ADMIN_ROLES = ["creator", "admin"]

export const isMissingTournamentAdminsTable = (error: { code?: string; message?: string } | null) =>
  Boolean(error && (error.code === "42P01" || error.code === "PGRST205") && /rapid_tournament_admins/i.test(error.message ?? ""))

/** Before the column exists no tournament is open to its players. */
export const isMissingPlayerViewColumn = (error: { code?: string; message?: string } | null) =>
  Boolean(error && (error.code === "42703" || error.code === "PGRST204") && /players_can_view/i.test(error.message ?? ""))

/**
 * Which of these linked participants administer a tournament: by hand, or because they
 * administer the league it was created from. Callers must only pass participant accounts.
 */
export async function readTournamentAdmins(supabase: Supabase, tournament: { id: string; sourceLeagueId: string | null }, userIds: string[]) {
  const empty = { manual: new Set<string>(), inherited: new Set<string>() }
  if (!userIds.length) return { ...empty, error: false as const }
  const [manual, inherited] = await Promise.all([
    supabase.from("rapid_tournament_admins").select("user_id").eq("tournament_id", tournament.id).in("user_id", userIds),
    tournament.sourceLeagueId
      ? supabase.from("league_memberships").select("user_id").eq("league_id", tournament.sourceLeagueId).in("role", LEAGUE_ADMIN_ROLES).in("user_id", userIds)
      : Promise.resolve({ data: [], error: null }),
  ])
  if (inherited.error || (manual.error && !isMissingTournamentAdminsTable(manual.error))) return { ...empty, error: true as const }
  return {
    manual: new Set<string>((manual.data ?? []).map((row) => row.user_id)),
    inherited: new Set<string>((inherited.data ?? []).map((row) => row.user_id)),
    error: false as const,
  }
}

/** The tournaments, among those one account plays in, that the account administers. */
export async function readAdministeredTournamentIds(supabase: Supabase, userId: string, participantIds: string[]) {
  if (!participantIds.length) return { ids: [] as string[], error: false as const }
  const [manual, leagues] = await Promise.all([
    supabase.from("rapid_tournament_admins").select("tournament_id").eq("user_id", userId).in("tournament_id", participantIds),
    supabase.from("league_memberships").select("league_id").eq("user_id", userId).in("role", LEAGUE_ADMIN_ROLES),
  ])
  if (leagues.error || (manual.error && !isMissingTournamentAdminsTable(manual.error))) return { ids: [] as string[], error: true as const }
  const leagueIds = (leagues.data ?? []).map((row) => row.league_id)
  const inherited = leagueIds.length
    ? await supabase.from("rapid_tournaments").select("id").in("id", participantIds).in("source_league_id", leagueIds)
    : { data: [], error: null }
  if (inherited.error) return { ids: [] as string[], error: true as const }
  return { ids: [...new Set<string>([...(manual.data ?? []).map((row) => row.tournament_id), ...(inherited.data ?? []).map((row) => row.id)])], error: false as const }
}

/** The tournaments, among those one account plays in, that are open to their players. */
export async function readPlayerVisibleTournamentIds(supabase: Supabase, participantIds: string[]) {
  if (!participantIds.length) return { ids: [] as string[], error: false as const }
  const open = await supabase.from("rapid_tournaments").select("id").in("id", participantIds).eq("players_can_view", true)
  if (open.error && !isMissingPlayerViewColumn(open.error)) return { ids: [] as string[], error: true as const }
  return { ids: (open.data ?? []).map((row) => row.id as string), error: false as const }
}
