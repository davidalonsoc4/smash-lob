import { NextResponse } from "next/server"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"
import { requireRapidTournamentManager } from "@/lib/serverRapidTournaments"
import { readTournamentMembers } from "@/lib/serverTournamentMembers"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await enforceRequestRateLimit({ request, scope: "tournament_members_list", limit: 60, windowMs: 60_000 })
  if (limited) return limited
  const headers = { "Cache-Control": "no-store" }
  const access = await requireRapidTournamentManager((await params).id)
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status, headers })
  const result = await readTournamentMembers(access.actor, { id: access.tournamentId, ownerUserId: access.ownerUserId, sourceLeagueId: access.sourceLeagueId })
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status, headers })
  return NextResponse.json({ items: result.items }, { headers })
}
