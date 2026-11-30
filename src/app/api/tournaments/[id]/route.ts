import { NextResponse } from "next/server"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"
import { mapTournamentData, requireRapidTournamentCreator, requireRapidTournamentViewer } from "@/lib/serverRapidTournaments"
import { canRestartRapidTournamentForTesting } from "@/lib/serverRapidTournamentTesting"
import { canCreateTournaments } from "@/lib/tournamentPermissions"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await enforceRequestRateLimit({ request, scope: "rapid_tournament_read", limit: 120, windowMs: 60_000 })
  if (limited) return limited
  const { id } = await params
  const access = await requireRapidTournamentViewer(id)
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status, headers: { "Cache-Control": "no-store" } })
  const manages = access.role !== "player"
  // Players follow the tournament without learning which accounts play it.
  const result = await mapTournamentData(access.actor, access.tournamentId, manages)
  if (result.error || !result.data) return NextResponse.json({ error: "tournament_read_failed" }, { status: 500, headers: { "Cache-Control": "no-store" } })
  return NextResponse.json({
    ...result.data,
    access: manages ? { role: access.role } : { role: access.role, playerId: access.playerId },
    ...(manages ? { playersCanView: access.playersCanView } : {}),
    canDuplicate: access.role === "creator" && canCreateTournaments(access.actor.user),
    canRestartForTesting: manages && !result.data.traditional && canRestartRapidTournamentForTesting(),
    serverNow: new Date().toISOString(),
  }, { headers: { "Cache-Control": "no-store" } })
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await enforceRequestRateLimit({ request, scope: "rapid_tournament_delete", limit: 10, windowMs: 60_000 })
  if (limited) return limited
  const { id } = await params
  const access = await requireRapidTournamentCreator(id)
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })
  // In any state, so one created or started by mistake can go. Cascading keys remove its own rows.
  const { data, error } = await access.actor.supabase.from("rapid_tournaments").delete().eq("id", access.tournamentId).eq("created_by_user_id", access.actor.user.id).select("id")
  if (error) return NextResponse.json({ error: "tournament_delete_failed" }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: "tournament_not_found" }, { status: 404 })
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } })
}
