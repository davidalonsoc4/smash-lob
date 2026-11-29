"use client"

import { useAccountProfile } from "@/context/AccountProfileProvider"
import { useLeagueAccess } from "@/context/LeagueAccessProvider"
import { useSessionResource } from "@/hooks/useSessionResource"
import { areTournamentsEnabled } from "@/lib/tournamentAvailability"
import { canCreateTournaments } from "@/lib/tournamentPermissions"

/**
 * What tournaments mean to this account: nothing at all unless it can create them or
 * already organises or administers one. The server enforces the same rules.
 */
export function useTournamentAccess(readList = true) {
  const enabled = areTournamentsEnabled()
  const { canCreateLeagues, isSuperuser, isAccessHydrated } = useLeagueAccess()
  const { tournamentList } = useAccountProfile()
  const { data, failed } = useSessionResource(tournamentList, enabled && readList)
  const canCreate = enabled && canCreateTournaments({ canCreateLeagues, isSuperuser })
  return {
    canCreate,
    canView: canCreate || (enabled && Boolean(data?.length)),
    isAccessHydrated,
    isListResolved: data !== null || failed,
    failed,
  }
}
