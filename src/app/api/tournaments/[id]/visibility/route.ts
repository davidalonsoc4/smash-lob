import { NextResponse } from "next/server"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"
import { parseJsonBody } from "@/lib/serverRequest"
import { requireRapidTournamentManager } from "@/lib/serverRapidTournaments"
import { isMissingPlayerViewColumn } from "@/lib/serverTournamentAdmins"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** Opens a tournament to its linked participants, read only, or closes it again. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await enforceRequestRateLimit({ request, scope: "tournament_player_view", limit: 30, windowMs: 60_000 })
  if (limited) return limited
  const headers = { "Cache-Control": "no-store" }
  const { id } = await params
  const access = await requireRapidTournamentManager(id)
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status, headers })
  const playersCanView = (await parseJsonBody<{ playersCanView?: unknown }>(request))?.playersCanView
  if (typeof playersCanView !== "boolean") return NextResponse.json({ error: "invalid_request" }, { status: 400, headers })
  const { error } = await access.actor.supabase.from("rapid_tournaments").update({ players_can_view: playersCanView })
    .eq("id", access.tournamentId).eq("created_by_user_id", access.ownerUserId)
  if (isMissingPlayerViewColumn(error)) return NextResponse.json({ error: "tournament_player_view_not_ready" }, { status: 503, headers })
  if (error) return NextResponse.json({ error: "tournament_player_view_update_failed" }, { status: 500, headers })
  return NextResponse.json({ playersCanView }, { headers })
}
