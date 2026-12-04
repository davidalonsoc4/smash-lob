/** "creator" is whoever created the tournament; "admin" is a linked participant with that role. */
export type TournamentRole = "creator" | "admin"
/** "player" is any other linked participant, only while the tournament is open to its players. */
export type TournamentViewerRole = TournamentRole | "player"

export function canCreateTournaments(user: { isSuperuser?: boolean; canCreateLeagues?: boolean; isLightCreator?: boolean }) {
  return Boolean(user.isSuperuser || (user.canCreateLeagues && !user.isLightCreator))
}

export function isTournamentManager(role: string | null | undefined): role is TournamentRole {
  return role === "creator" || role === "admin"
}

/** One row of the tournament's people screen. `role` is null while no account is linked. */
export type TournamentMember = {
  playerId: string | null
  name: string
  accountName: string | null
  accountEmail: string | null
  avatarUrl: string | null
  role: TournamentRole | "player" | null
  inherited: boolean
  isSelf: boolean
}
