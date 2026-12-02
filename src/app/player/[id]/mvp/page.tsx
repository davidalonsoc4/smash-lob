"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { MatchCard } from "@/components/matches/MatchCard"
import { PlayerAvatar } from "@/components/player/PlayerAvatar"
import { BackButton } from "@/components/ui/BackButton"
import { AppCard } from "@/components/ui/AppCard"
import { useMatchData } from "@/context/MatchDataProvider"
import { useMvp } from "@/context/MvpProvider"
import { useSeasonSettings } from "@/context/SeasonSettingsProvider"
import { useCurrentLeagueData } from "@/hooks/useCurrentLeagueData"
import { getPlayerRoundMvpMatches } from "@/lib/mvp"
import { useI18n } from "@/i18n/I18nProvider"

export default function PlayerMvpMatchesPage() {
  const { tx } = useI18n()
  const params = useParams<{ id: string }>()
  const { matches } = useMatchData()
  const { votes } = useMvp()
  const { seasons, playerProfiles, seasonSettings } = useSeasonSettings()
  const { activeLeague } = useCurrentLeagueData()

  const player = playerProfiles.find(
    (item) =>
      item.leagueId === activeLeague.id &&
      (item.slug === params.id || item.id === params.id)
  )
  const leagueSeasonIds = seasons
    .filter((season) => season.leagueId === activeLeague.id)
    .map((season) => season.id)
  const mvpSystemBySeasonId = Object.fromEntries(
    seasonSettings.map((settings) => [settings.seasonId, settings.mvpSystem]),
  )
  const mvpMatches = player
    ? getPlayerRoundMvpMatches({
        leagueId: activeLeague.id,
        seasonIds: leagueSeasonIds,
        matches,
        votes,
        playerId: player.id,
        mvpSystemBySeasonId,
      }).sort((firstItem, secondItem) => {
        if (secondItem.seasonId !== firstItem.seasonId) {
          return secondItem.seasonId.localeCompare(firstItem.seasonId)
        }

        return secondItem.round - firstItem.round
      })
    : []

  return (
    <div className="space-y-4">
      <header className="app-page-header">
        <BackButton fallbackHref={player ? `/player/${player.slug}` : "/ranking"} label={tx("Volver")} />

        <div className="flex items-center gap-3">
          {player ? <PlayerAvatar player={player} size="lg" previewable /> : null}
          <div className="min-w-0">
            <h1 className="type-page-title text-2xl font-black tracking-tight">
              {tx("MVPs de jornada")}{" "}</h1>
            <p className="mt-1 max-w-full truncate whitespace-nowrap text-sm text-neutral-500">
              {player ? <Link href={`/player/${player.slug ?? player.id}`} className="font-bold underline-offset-2 active:underline">{player.displayName}</Link> : tx("Jugador no encontrado")}
            </p>
          </div>
        </div>
      </header>

      <AppCard>
        <div className="flex items-center justify-between gap-4">
          <p className="min-w-0 text-sm font-semibold leading-relaxed text-neutral-500">
            {tx("Aquí aparecen los partidos en los que este jugador fue MVP de la jornada, ya sea por el sistema automático o por votación.")}{" "}</p>
          <div className="shrink-0 rounded-2xl bg-neutral-950 px-3 py-2 text-center text-white">
            <p className="text-xl font-black leading-none">{mvpMatches.length}</p>
            <p className="mt-1 type-caption font-black uppercase tracking-wide text-neutral-300">
              MVPs
            </p>
          </div>
        </div>
      </AppCard>

      {mvpMatches.length === 0 ? (
        <AppCard>
          <p className="text-sm font-semibold text-neutral-500">
            {tx("Todavía no hay partidos MVP para este jugador.")}{" "}</p>
        </AppCard>
      ) : null}

      <div className="space-y-3">
        {mvpMatches.map(({ match, mvp }) => (
          <MatchCard
            key={match.id}
            match={{
              ...match,
              id: match.id ?? `${match.seasonId}-${match.round}`,
              dateLabel: null,
              location: null,
            }}
            players={playerProfiles.filter((item) => item.leagueId === activeLeague.id)}
            roundStartsAt={null}
            roundEndsAt={null}
            highlightedPlayerIds={mvp.playerIds}
            leagueLocations={activeLeague.locations}
          />
        ))}
      </div>
    </div>
  )
}
