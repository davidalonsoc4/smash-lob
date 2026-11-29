import { NextResponse } from "next/server"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"
import { parseJsonBody, validateUuid } from "@/lib/serverRequest"
import { requireRapidTournamentManager } from "@/lib/serverRapidTournaments"
import { setTournamentMemberAdmin } from "@/lib/serverTournamentMembers"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; playerId: string }> }) {
  const limited = await enforceRequestRateLimit({ request, scope: "tournament_members_role", limit: 30, windowMs: 60_000 })
  if (limited) return limited
  const headers = { "Cache-Control": "no-store" }
  const { id, playerId: rawPlayerId } = await params
  const access = await requireRapidTournamentManager(id)
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status, headers })
  const playerId = validateUuid(rawPlayerId)
  const role = (await parseJsonBody<{ role?: unknown }>(request))?.role
  if (!playerId || (role !== "admin" && role !== "player")) return NextResponse.json({ error: "invalid_request" }, { status: 400, headers })
  const result = await setTournamentMemberAdmin(access.actor, { id: access.tournamentId, ownerUserId: access.ownerUserId, sourceLeagueId: access.sourceLeagueId }, playerId, role === "admin")
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status, headers })
  return NextResponse.json({ ok: true }, { headers })
}
