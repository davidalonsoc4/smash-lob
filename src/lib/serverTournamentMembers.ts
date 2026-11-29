import "server-only"
import type { AuthenticatedAppUser } from "@/lib/serverAuth"
import { normalizeStoredImageUrl } from "@/lib/serverImageValidation"
import { RAPID_TOURNAMENT_SLOTS } from "@/lib/rapidTournament"
import { isMissingTournamentAdminsTable, readTournamentAdmins } from "@/lib/serverTournamentAdmins"
import type { TournamentMember } from "@/lib/tournamentPermissions"

type Tournament = { id: string; ownerUserId: string; sourceLeagueId: string | null }
const failure = (error: string, status: number) => ({ ok: false as const, error, status })

/** Every participant with the account linked to it and what that account may do. */
export async function readTournamentMembers(actor: AuthenticatedAppUser, tournament: Tournament) {
  const players = await actor.supabase.from("rapid_tournament_players").select("id,slot,full_name,user_id").eq("tournament_id", tournament.id)
  if (players.error) return failure("tournament_members_lookup_failed", 500)
  const rows = [...(players.data ?? [])].sort((a, b) => RAPID_TOURNAMENT_SLOTS.indexOf(a.slot) - RAPID_TOURNAMENT_SLOTS.indexOf(b.slot))
  const linkedIds = rows.map((row) => row.user_id).filter((id): id is string => typeof id === "string")
  const accountIds = [...new Set([tournament.ownerUserId, ...linkedIds])]
  const [accounts, admins] = await Promise.all([
    actor.supabase.from("app_users").select("id,email,display_name,avatar_url").in("id", accountIds),
    readTournamentAdmins(actor.supabase, tournament, linkedIds),
  ])
  if (accounts.error || admins.error) return failure("tournament_members_lookup_failed", 500)
  const accountById = new Map((accounts.data ?? []).map((account) => [account.id, account]))
  const member = (playerId: string | null, name: string, userId: string | null): TournamentMember => {
    const account = userId ? accountById.get(userId) : undefined
    return {
      playerId, name,
      accountName: account?.display_name ?? null,
      accountEmail: account?.email ?? null,
      avatarUrl: normalizeStoredImageUrl(account?.avatar_url) ?? null,
      role: !userId ? null : userId === tournament.ownerUserId ? "creator" : admins.inherited.has(userId) || admins.manual.has(userId) ? "admin" : "player",
      inherited: Boolean(userId && userId !== tournament.ownerUserId && admins.inherited.has(userId)),
      isSelf: userId === actor.user.id,
    }
  }
  const items = rows.map((row) => member(row.id, row.full_name, row.user_id ?? null))
  // The organiser keeps control of the tournament even without playing it.
  if (!linkedIds.includes(tournament.ownerUserId)) items.unshift(member(null, accountById.get(tournament.ownerUserId)?.display_name || "Organizador", tournament.ownerUserId))
  return { ok: true as const, items }
}

export async function setTournamentMemberAdmin(actor: AuthenticatedAppUser, tournament: Tournament, playerId: string, admin: boolean) {
  const player = await actor.supabase.from("rapid_tournament_players").select("user_id").eq("tournament_id", tournament.id).eq("id", playerId).maybeSingle()
  if (player.error) return failure("tournament_members_lookup_failed", 500)
  if (!player.data) return failure("tournament_member_not_found", 404)
  const userId = player.data.user_id as string | null
  if (!userId) return failure("tournament_member_unlinked", 409)
  if (userId === tournament.ownerUserId) return failure("tournament_owner_role_fixed", 409)
  if (userId === actor.user.id) return failure("tournament_own_role_fixed", 409)
  const admins = await readTournamentAdmins(actor.supabase, tournament, [userId])
  if (admins.error) return failure("tournament_members_lookup_failed", 500)
  if (admins.inherited.has(userId)) return failure("tournament_admin_inherited", 409)
  const saved = admin
    ? await actor.supabase.from("rapid_tournament_admins").upsert({ tournament_id: tournament.id, user_id: userId, granted_by_user_id: actor.user.id }, { onConflict: "tournament_id,user_id", ignoreDuplicates: true })
    : await actor.supabase.from("rapid_tournament_admins").delete().eq("tournament_id", tournament.id).eq("user_id", userId)
  if (isMissingTournamentAdminsTable(saved.error)) return failure("tournament_admins_not_ready", 503)
  if (saved.error) return failure("tournament_member_update_failed", 500)
  return { ok: true as const }
}
