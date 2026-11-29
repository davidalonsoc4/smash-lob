"use client"

import { useEffect, useState } from "react"
import { FloatingSpectatorShareButton } from "@/components/spectator/FloatingSpectatorShareButton"
import { fetchTournament } from "@/lib/tournamentClientData"
import { isTournamentManager } from "@/lib/tournamentPermissions"
import type { TournamentData } from "./RapidTournamentPage"

export function TournamentShareButton({ tournamentId, inline = false }: { tournamentId: string; inline?: boolean }) {
  const [loaded, setContext] = useState<{ id: string; name: string; canInvite: boolean } | null>(null)
  const context = loaded?.id === tournamentId ? loaded : null
  useEffect(() => {
    let active = true
    void fetchTournament(tournamentId, true).then((result) => {
      const data = result.ok ? result.data as TournamentData : null
      if (active && data?.tournament) setContext({ id: tournamentId, name: data.tournament.name, canInvite: isTournamentManager(data.access?.role) && data.tournament.status !== "finished" && Array.isArray(data.players) && data.players.some((player) => !player.userId && !player.hasAccount) })
    })
    return () => { active = false }
  }, [tournamentId])
  async function generate() {
    const response = await fetch(`/api/tournaments/${encodeURIComponent(tournamentId)}/invite`, { method: "POST" })
    const data = await response.json().catch(() => null)
    return response.ok && typeof data?.url === "string" ? data.url : null
  }
  return <FloatingSpectatorShareButton leagueId={tournamentId} leagueName={context?.name ?? "Smash & Lob"} tournamentId={tournamentId} tournamentName={context?.name} inline={inline} canShareLeague={Boolean(context?.canInvite)} onGeneratePlayerInvite={context?.canInvite ? generate : undefined} />
}
