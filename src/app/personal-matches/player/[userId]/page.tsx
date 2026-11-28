import { notFound } from "next/navigation"
import { PlayerCardProfile } from "@/components/personal/PersonalProfileView"
import { EloChip, PlayerProfileIdentityCard, PlayerRatingEvents } from "@/components/player/PlayerProfileIdentityCard"
import { BackButton } from "@/components/ui/BackButton"
import { summarizeRating } from "@/lib/rating"
import { getPlayerSideAndHandLabel } from "@/lib/accountProfile"
import { requireAuthenticatedAppUser } from "@/lib/serverAuth"
import { loadVisibleFinishedMatchesOfUser } from "@/lib/serverPersonalMatches"
import { loadPlayerCard } from "@/lib/serverPlayerCard"
import { validateUuid } from "@/lib/serverRequest"

export const dynamic = "force-dynamic"

// Global card of a person (not tied to any league), reached from the names in a friendly match.
export default async function PlayerCardPage({ params }: { params: Promise<{ userId: string }> }) {
  const userId = validateUuid((await params).userId)
  if (!userId) notFound()
  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) notFound()
  const card = await loadPlayerCard(authResult.actor, userId)
  if (!card || card === "forbidden") notFound()
  // Only matches the viewer can already see (shared friendlies and leagues they belong to or follow).
  const items = await loadVisibleFinishedMatchesOfUser(authResult.actor, userId).catch(() => null)

  return (
    <div className="space-y-3">
      <header className="app-page-header">
        <BackButton fallbackHref="/personal-matches" label="Volver" />
        <PlayerProfileIdentityCard player={{ displayName: card.displayName, avatarUrl: card.avatarUrl }} positionLabel={getPlayerSideAndHandLabel(card.preferredSide, card.dominantHand)} context="global" trailing={card.rating ? (
          <EloChip
            elo={summarizeRating(card.rating)}
            differenceToViewer={card.isSelf || card.viewerRating === null ? null : card.rating.rating - card.viewerRating}
          >
            {card.ratingDetail ? <PlayerRatingEvents rating={card.rating} labels={card.labels} /> : null}
          </EloChip>
        ) : undefined} />
      </header>
      <PlayerCardProfile items={items} records={card.isSelf ? null : { together: card.together, against: card.against }} />
    </div>
  )
}
