import { NextResponse } from "next/server"
import { getServerLeagueViewer } from "@/lib/serverLeagueAccess"
import { loadLeaguePlayerRating } from "@/lib/serverLeaguePlayerRating"
import { validateUuid } from "@/lib/serverRequest"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Level of a player, visible to the members of the league (not to spectators).
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; playerId: string }> }) {
  const { id: leagueId, playerId } = await params
  if (!validateUuid(leagueId) || !validateUuid(playerId)) return NextResponse.json({ error: "invalid_request" }, { status: 400 })
  const access = await getServerLeagueViewer(leagueId, { requireMember: true })
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })
  try {
    return NextResponse.json(await loadLeaguePlayerRating(access.actor, leagueId, playerId), { headers: { "Cache-Control": "no-store" } })
  } catch {
    return NextResponse.json({ error: "rating_failed" }, { status: 500 })
  }
}
