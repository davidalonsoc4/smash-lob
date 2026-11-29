import type { FollowedTournament } from "./rapidLiveSession"
import { getRapidReleases } from "./rapidTournamentTiming"
import { readLegacyRapidConfiguration } from "./tournamentConfiguration"
import { isTournamentManager } from "./tournamentPermissions"

type Read = {
  traditional?: unknown
  access: { role: string }
  serverNow?: string
  clockOffset?: number
  tournament: { id: string; name: string; accentColor?: string | null; startedAt: string | null; status: string; configuration: Record<string, number | string> }
  players: readonly unknown[]
  rounds: ReadonlyArray<{ round: number; releasedAt?: string }>
}

/** What can be followed out of a tournament read: only a rapid tournament that is running. */
export function toFollowedTournament(data: Read): FollowedTournament | null {
  const { tournament } = data
  if (data.traditional || tournament.status !== "in_progress" || !tournament.startedAt) return null
  const serverTime = Date.parse(data.serverNow ?? "")
  return {
    id: tournament.id,
    name: tournament.name,
    accentColor: tournament.accentColor,
    startedAt: tournament.startedAt,
    clockOffset: data.clockOffset ?? (Number.isFinite(serverTime) ? serverTime - Date.now() : 0),
    config: readLegacyRapidConfiguration(tournament.configuration),
    releases: getRapidReleases(tournament.configuration.format, data.rounds),
    organiser: isTournamentManager(data.access.role),
    players: data.players.length,
  }
}
