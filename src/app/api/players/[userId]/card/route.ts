import { NextResponse } from "next/server"
import { packImages, type PlayerCardPayload } from "@/lib/playerProfileData"
import { summarizeRating } from "@/lib/rating"
import { requireAuthenticatedAppUser } from "@/lib/serverAuth"
import { loadVisibleFinishedMatchesOfUser } from "@/lib/serverPersonalMatches"
import { loadPlayerCard } from "@/lib/serverPlayerCard"
import { validateUuid } from "@/lib/serverRequest"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const headers = { "Cache-Control": "private, no-store" }

// Global card of a person (not tied to any league), reached from the names in a friendly match.
export async function GET(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const userId = validateUuid((await params).userId)
  if (!userId) return NextResponse.json({ error: "invalid_request" }, { status: 400, headers })
  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) return NextResponse.json({ error: authResult.error }, { status: authResult.status, headers })
  try {
    const card = await loadPlayerCard(authResult.actor, userId)
    // Someone the viewer may not see answers like someone who does not exist.
    if (!card || card === "forbidden") return NextResponse.json({ error: "not_found" }, { status: 404, headers })
    // Only matches the viewer can already see (shared friendlies and leagues they belong to or follow).
    const items = await loadVisibleFinishedMatchesOfUser(authResult.actor, userId, card.shares).catch(() => null)
    const payload: PlayerCardPayload = {
      player: { displayName: card.displayName, avatarUrl: card.avatarUrl, preferredSide: card.preferredSide, dominantHand: card.dominantHand, handle: card.handle },
      relation: card.relation,
      canRequest: card.canRequest,
      elo: card.rating && card.statsVisible ? summarizeRating(card.rating) : null,
      differenceToViewer: !card.rating || !card.statsVisible || card.isSelf || card.viewerRating === null ? null : card.rating.rating - card.viewerRating,
      // The match-by-match breakdown only leaves the server for whoever may see it.
      detail: card.rating && card.ratingDetail ? { rating: card.rating, labels: card.labels } : null,
      records: card.isSelf || !card.statsVisible ? null : { together: card.together, against: card.against },
      items,
    }
    return NextResponse.json(packImages(payload), { headers })
  } catch {
    return NextResponse.json({ error: "player_card_failed" }, { status: 500, headers })
  }
}
