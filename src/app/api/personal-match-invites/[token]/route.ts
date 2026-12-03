import { NextResponse } from "next/server"
import { formatPersonalMatchShareTitle } from "@/lib/personalMatchShare"
import { requireAuthenticatedAppUser } from "@/lib/serverAuth"
import { loadOpenInvite, parseInviteToken } from "@/lib/serverPersonalMatchInvites"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** What the invitation is for, so the person can check it is the right match before taking the place. */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const rateLimited = await enforceRequestRateLimit({ request, scope: "personal_match_invite_lookup", limit: 30, windowMs: 60_000 })
  if (rateLimited) return rateLimited

  const token = parseInviteToken((await params).token)
  if (!token) return NextResponse.json({ error: "invalid_invite" }, { status: 404 })

  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) return NextResponse.json({ error: authResult.error }, { status: authResult.status })
  const { actor } = authResult

  try {
    const found = await loadOpenInvite(actor, token)
    if (!found || !found.place) return NextResponse.json({ error: "invite_not_available" }, { status: 404 })
    const names = (team: number) => found.participants.filter((row) => row.team === team).sort((a, b) => a.slot - b.slot).map((row) => row.display_name.trim().slice(0, 40))
    return NextResponse.json({
      matchId: found.match.id,
      alreadyInMatch: Boolean(found.mine),
      placeName: found.place.display_name,
      title: formatPersonalMatchShareTitle([names(1), names(2)]),
      playedAt: found.match.played_at,
      locationName: found.match.location_name,
    })
  } catch {
    return NextResponse.json({ error: "invite_lookup_failed" }, { status: 500 })
  }
}
