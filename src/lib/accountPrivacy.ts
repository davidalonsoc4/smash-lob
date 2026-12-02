// What each account lets others see. Whoever shares a league or a friendly with a person keeps the access the app
// already gives them; these settings decide what everyone else (friends, or anyone) can see.
export type ShareLevel = "private" | "friends" | "public"
export type FindLevel = "everyone" | "hidden"
export type FriendRequestLevel = "everyone" | "nobody"

export type AccountPrivacy = {
  find: FindLevel
  friendRequests: FriendRequestLevel
  stats: ShareLevel
  friendlies: ShareLevel
  leagueMatches: ShareLevel
  leagues: ShareLevel
}

export const DEFAULT_PRIVACY: AccountPrivacy = { find: "everyone", friendRequests: "everyone", stats: "private", friendlies: "private", leagueMatches: "private", leagues: "private" }

export const PRIVACY_COLUMNS = "privacy_find,privacy_friend_requests,privacy_stats,privacy_friendlies,privacy_league_matches,privacy_leagues"

const isShareLevel = (value: unknown): value is ShareLevel => value === "private" || value === "friends" || value === "public"

export function privacyFromRow(row: Record<string, unknown> | null | undefined): AccountPrivacy {
  if (!row) return DEFAULT_PRIVACY
  const share = (value: unknown): ShareLevel => (isShareLevel(value) ? value : "private")
  return {
    find: row.privacy_find === "hidden" ? "hidden" : "everyone",
    friendRequests: row.privacy_friend_requests === "nobody" ? "nobody" : "everyone",
    stats: share(row.privacy_stats),
    friendlies: share(row.privacy_friendlies),
    leagueMatches: share(row.privacy_league_matches),
    leagues: share(row.privacy_leagues),
  }
}

// Reads a settings payload from the browser. Anything missing or unknown is rejected so a typo never loosens a setting.
export function parsePrivacy(value: unknown): AccountPrivacy | null {
  if (!value || typeof value !== "object") return null
  const body = value as Record<string, unknown>
  if ((body.find !== "everyone" && body.find !== "hidden") || (body.friendRequests !== "everyone" && body.friendRequests !== "nobody")) return null
  if (![body.stats, body.friendlies, body.leagueMatches, body.leagues].every(isShareLevel)) return null
  return { find: body.find, friendRequests: body.friendRequests, stats: body.stats as ShareLevel, friendlies: body.friendlies as ShareLevel, leagueMatches: body.leagueMatches as ShareLevel, leagues: body.leagues as ShareLevel }
}

export function privacyToRow(privacy: AccountPrivacy) {
  return { privacy_find: privacy.find, privacy_friend_requests: privacy.friendRequests, privacy_stats: privacy.stats, privacy_friendlies: privacy.friendlies, privacy_league_matches: privacy.leagueMatches, privacy_leagues: privacy.leagues }
}

export type Relation = "self" | "friend" | "pending_out" | "pending_in" | "none"

// Whether someone in this relation to the owner may see a part shared at this level.
export function levelAllows(level: ShareLevel, relation: Relation) {
  return relation === "self" || level === "public" || (level === "friends" && relation === "friend")
}
