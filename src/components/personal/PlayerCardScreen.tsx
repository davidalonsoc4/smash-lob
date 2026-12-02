"use client"

import { useMemo } from "react"
import { FriendButton } from "@/components/friends/FriendButton"
import { PlayerCardProfile } from "@/components/personal/PersonalProfileView"
import { EloChip, PlayerProfileIdentityCard, PlayerRatingEvents, RatingSlot } from "@/components/player/PlayerProfileIdentityCard"
import { AppCard } from "@/components/ui/AppCard"
import { BackButton } from "@/components/ui/BackButton"
import { useI18n } from "@/i18n/I18nProvider"
import { getPlayerSideAndHandLabel } from "@/lib/accountProfile"
import { useResource } from "@/lib/clientResource"
import { getPlayerCardHint, playerCardPath, unpackImages, type PackedImages, type PlayerCardPayload } from "@/lib/playerProfileData"

// Card of another person. It appears with what the previous screen knew about them and fills in as the data arrives.
export function PlayerCardScreen({ userId }: { userId: string }) {
  const { tx } = useI18n()
  const response = useResource<PackedImages<PlayerCardPayload>>(playerCardPath(userId))
  const card = useMemo(() => (response ? unpackImages(response) : response), [response])
  const hint = getPlayerCardHint(userId)
  const person = card?.player ?? hint
  const loading = card === undefined

  return (
    <div className="space-y-3">
      <header className="app-page-header">
        <BackButton fallbackHref="/personal-matches" label="Volver" />
        {card === null ? <h1 className="type-page-title">{tx("Perfil")}</h1> : (
          <PlayerProfileIdentityCard
            player={{ displayName: person?.displayName ?? tx("Jugador"), avatarUrl: person?.avatarUrl ?? null }}
            positionLabel={person ? getPlayerSideAndHandLabel(person.preferredSide, person.dominantHand) : null}
            context="global"
            trailing={loading ? <RatingSlot /> : (
              <div className="flex flex-col items-end gap-1.5">
                {card.elo ? (
                  <RatingSlot>
                    <EloChip elo={card.elo} differenceToViewer={card.differenceToViewer}>
                      {card.detail ? <PlayerRatingEvents rating={card.detail.rating} labels={card.detail.labels} /> : null}
                    </EloChip>
                  </RatingSlot>
                ) : null}
                <FriendButton userId={userId} relation={card.relation} canRequest={card.canRequest} />
              </div>
            )}
          />
        )}
      </header>
      {card?.player.handle ? <p className="px-1 text-sm font-black text-neutral-600" data-card-handle>@{card.player.handle}</p> : null}
      {card === null ? (
        <AppCard><p className="text-sm font-bold text-red-700">{tx("No se ha podido abrir este perfil.")}</p></AppCard>
      ) : (
        <PlayerCardProfile
          loading={loading}
          items={card?.items ?? null}
          records={card ? card.records : hint?.isSelf ? null : undefined}
        />
      )}
    </div>
  )
}
