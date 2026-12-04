"use client"

import { useAccountProfile } from "@/context/AccountProfileProvider"
import { useLeagueAccess } from "@/context/LeagueAccessProvider"
import { useSessionResource } from "@/hooks/useSessionResource"
import { areTournamentsEnabled } from "@/lib/tournamentAvailability"
import { canCreateTournaments } from "@/lib/tournamentPermissions"

/**
 * What tournaments mean to this account: nothing at all unless it can create them, already
 * organises or administers one, or plays one opened to its players. The server enforces
 * the same rules.
 */
export function useTournamentAccess(readList = true) {
  const enabled = areTournamentsEnabled()
  const { canCreateLeagues, isLightCreator, isSuperuser, isAccessHydrated } = useLeagueAccess()
  const { tournamentList } = useAccountProfile()
  const { data, failed } = useSessionResource(tournamentList, enabled && readList)
  const canCreate = enabled && canCreateTournaments({ canCreateLeagues, isLightCreator, isSuperuser })
  return {
    canCreate,
    canView: canCreate || (enabled && Boolean(data?.length)),
    canManage: canCreate || (enabled && Boolean(data?.some((item) => item.role !== "player"))),
    /** Only follows this tournament, so none of its management is offered. */
    isPlayerOf: (tournamentId: string) => Boolean(data?.some((item) => item.id === tournamentId && item.role === "player")),
    isAccessHydrated,
    isListResolved: data !== null || failed,
    failed,
  }
}
