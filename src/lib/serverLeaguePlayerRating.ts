import "server-only"

import { summarizeRating } from "@/lib/rating"
import type { ServerLeagueViewer } from "@/lib/serverLeagueAccess"
import { loadRatingsOverview } from "@/lib/serverRatings"

// Level of one player of a league, for someone already checked as a member of that league. A player without a linked
// account has no level. The match-by-match breakdown names people and matches the viewer may not see: superuser only.
export async function loadLeaguePlayerRating(actor: ServerLeagueViewer, leagueId: string, playerId: string) {
  const empty = { rating: null, differenceToViewer: null, detail: null }
  const membership = await actor.supabase.from("league_memberships").select("user_id").eq("league_id", leagueId).eq("player_id", playerId).maybeSingle()
  if (membership.error) throw new Error("league_player_rating_membership_failed")
  const userId = typeof membership.data?.user_id === "string" ? membership.data.user_id : null
  if (!userId) return empty

  const { people, labels } = await loadRatingsOverview(actor.supabase)
  const person = people.find((item) => item.key === userId)
  if (!person) return empty
  const viewer = userId === actor.user.id ? undefined : people.find((item) => item.key === actor.user.id)
  const { key, rating, level, matches, wins, provisional, events } = person
  return {
    rating: summarizeRating(person),
    differenceToViewer: viewer ? person.rating - viewer.rating : null,
    detail: actor.user.isSuperuser ? { rating: { key, rating, level, matches, wins, provisional, events }, labels } : null,
  }
}
