"use client"

import { areTournamentsEnabled } from "@/lib/tournamentAvailability"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { type CSSProperties, type ReactNode, useEffect, useState } from "react"
import { PendingAccessIntentNotice } from "@/components/invite/PendingAccessIntentNotice"
import { GlobalLeagueSearch } from "@/components/league/GlobalLeagueSearch"
import { FloatingSpectatorShareButton } from "@/components/spectator/FloatingSpectatorShareButton"
import { useResource } from "@/lib/clientResource"
import { playerCardPath, type PackedImages, type PlayerCardPayload } from "@/lib/playerProfileData"
import { GlobalSettingsSearch } from "@/components/settings/GlobalSettingsSearch"
import { isCompetitionOverviewRoute } from "@/lib/competitionNavigation"
import { PersonalMatchesNav } from "@/components/personal/PersonalMatchesNav"
import { LeagueTransitionSkeleton } from "@/components/loading/PageSkeletons"
import { ActionFeedbackCenter } from "@/components/ui/ActionFeedbackCenter"
import { FloatingHelpButton } from "@/components/onboarding/FloatingHelpButton"
import { useActiveLeague } from "@/context/ActiveLeagueProvider"
import { useLeagueAccess } from "@/context/LeagueAccessProvider"
import { useMatchData } from "@/context/MatchDataProvider"
import { useTheme } from "@/context/ThemeProvider"
import { useSeasonSettings } from "@/context/SeasonSettingsProvider"
import { useI18n } from "@/i18n/I18nProvider"
import { APP_VERSION_LABEL } from "@/lib/appVersion"
import { isAvatarLabEnabled } from "@/lib/avatarLabAccess"
import { getAppBranding } from "@/lib/appVariant"
import { buildSettingsSearchEntries } from "@/lib/settingsSearch"
import { applyAppFontSize, readStoredAppFontSize } from "@/lib/fontSizePreference"
import {
  getNewSeasonToOffer,
  getRouteMatchId,
  readSeenSeasonId,
  readSelectedSeasonId,
  writeSeenSeasonId,
  writeSelectedSeasonId,
  SEASON_SELECTION_CHANGED_EVENT,
} from "@/lib/seasonSelection"
import { isScheduledSeasonHomeLocked } from "@/lib/seasonScheduling"
import { CompetitionLaunchNotice } from "@/components/announcements/CompetitionLaunchNotice"
import { BottomNav } from "./BottomNav"
import { TournamentShareButton } from "@/components/tournament/TournamentShareButton"
import { TournamentNav } from "@/components/tournament/TournamentNav"
import { useTournamentAccess } from "@/hooks/useTournamentAccess"

type AppShellProps = {
  children: ReactNode
}

const qaModeEnabled = process.env.NEXT_PUBLIC_QA_MODE === "true"
const settingsSearchHubRoutes = new Set([
  "/settings",
  "/admin",
  "/application-admin",
])

function SettingsIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{
        width: "15px",
        height: "15px",
        display: "block",
      }}
    >
      <path d="M4 7h10" />
      <path d="M18 7h2" />
      <path d="M4 17h2" />
      <path d="M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </svg>
  )
}

function NotificationsIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{
        width: "15px",
        height: "15px",
        display: "block",
      }}
    >
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  )
}

function getFloatingRight(offsetPx: number) {
  return `max(${offsetPx}px, calc((100vw - var(--app-shell-width, 448px)) / 2 + ${offsetPx}px))`
}

function getFloatingTop() {
  return "max(10px, calc(var(--app-safe-top) + 8px))"
}

function getPreproductionBadgeLeft() {
  return "max(4px, calc((100vw - var(--app-shell-width, 448px)) / 2 + 4px))"
}

function ProfileShareControls({ userId }: { userId: string }) {
  const card = useResource<PackedImages<PlayerCardPayload>>(playerCardPath(userId))
  const profile = card ? { userId, handle: card.body.player.handle ?? null, displayName: card.body.player.displayName } : undefined
  return <SpectatorFloatingControls inLeagueContext={false} profile={profile} />
}

function SpectatorFloatingControls({ inLeagueContext, personalMatchId, profile }: { inLeagueContext: boolean; personalMatchId?: string; profile?: { userId: string; handle: string | null; displayName: string } }) {
  const { canShareSpectatorInvite, isLeagueAdmin, regenerateLeagueInviteCode, userLeagues } = useLeagueAccess()
  const { activeLeagueId } = useActiveLeague()
  const activeLeague = inLeagueContext ? userLeagues.find(league => league.id === activeLeagueId) : undefined

  return (
    <FloatingSpectatorShareButton
      leagueId={activeLeague?.id ?? ""}
      leagueName={activeLeague?.name ?? "Smash & Lob"}
      canShareLeague={Boolean(activeLeague && canShareSpectatorInvite(activeLeague.id))}
      personalMatchId={personalMatchId}
      profile={profile}
      onGeneratePlayerInvite={activeLeague && isLeagueAdmin(activeLeague.id) ? () => regenerateLeagueInviteCode(activeLeague.id) : undefined}
    />
  )
}

export function AppShell({ children }: AppShellProps) {
  const { tx } = useI18n()
  const { t, locale } = useI18n()

  useEffect(() => {
    applyAppFontSize(readStoredAppFontSize())
  }, [])
  const branding = getAppBranding()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()
  const { setLeagueAccent } = useTheme()
  const {
    activeLeagueId,
    isLeagueTransitioning,
    transitioningLeagueId,
  } = useActiveLeague()
  const {
    canAccessLeagueAdminTools,
    canCreateLeagues,
    getMembershipForLeague,
    hasLeagueAdminRole,
    isLeagueAdmin,
    isLeagueSpectator,
    isSuperuser,
    isAppAdmin,
    leagues,
  } = useLeagueAccess()
  const { seasons, seasonSettings, seasonPlayers } = useSeasonSettings()
  const { matches } = useMatchData()
  const isInviteRoute = pathname === "/invite" || pathname.startsWith("/invite/") || pathname.startsWith("/friendly-invite/")
  const isSpectateRoute = pathname.startsWith("/spectate/")
  const isLeagueNavigationRoute = pathname === "/open"
  const isCompetitionOverview = isCompetitionOverviewRoute(pathname)
  const isTournamentRoute = pathname === "/tournaments" || pathname.startsWith("/tournaments/")
  const tournamentNavMatch = pathname.match(/^\/tournaments\/([^/]+)/)
  const tournamentNavId = tournamentNavMatch?.[1] && tournamentNavMatch[1] !== "new" ? tournamentNavMatch[1] : null
  const isPersonalMatchesRoute =
    pathname === "/personal-matches" || pathname.startsWith("/personal-matches/")
  const isSettingsRoute =
    pathname === "/settings" || pathname.startsWith("/settings/")
  const isSettingsContextRoute =
    isCompetitionOverview ||
    isSettingsRoute ||
    pathname === "/availability" ||
    pathname === "/leagues" ||
    pathname === "/friends" ||
    pathname === "/payments" ||
    pathname === "/activity" ||
    pathname === "/help" ||
    pathname === "/notifications" ||
    pathname === "/changelog" ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/application-admin" ||
    pathname.startsWith("/application-admin/") ||
    pathname === "/experimental/timer-lab" ||
    pathname === "/experimental/avatar-lab" ||
    pathname.startsWith("/experimental/avatar-lab/")
  const isMatchChatRoute =
    pathname.startsWith("/league-chat/") || ((pathname.startsWith("/match/") ||
      pathname.startsWith("/personal-matches/")) &&
    pathname.endsWith("/chat"))
  const isPublicAccessRoute =
    isInviteRoute || isSpectateRoute || isLeagueNavigationRoute
  const isNewLeagueRoute = pathname === "/league/new"
  const isInitialSeasonSetupRoute =
    pathname === "/admin/season" &&
    !seasons.some((season) => season.leagueId === activeLeagueId)
  // Read on every render: a copy kept in state would miss a season chosen while another league was active.
  const [, setSeasonSelectionVersion] = useState(0)
  const selectedSeasonId = readSelectedSeasonId(activeLeagueId)
  useEffect(() => {
    const handleStorage = () => setSeasonSelectionVersion((version) => version + 1)
    window.addEventListener(SEASON_SELECTION_CHANGED_EVENT, handleStorage)
    window.addEventListener("storage", handleStorage)
    return () => {
      window.removeEventListener(SEASON_SELECTION_CHANGED_EVENT, handleStorage)
      window.removeEventListener("storage", handleStorage)
    }
  }, [])
  const selectedSeason = selectedSeasonId
    ? seasons.find(
        (season) =>
          season.id === selectedSeasonId && season.leagueId === activeLeagueId,
      ) ?? null
    : null
  // A match is read in its own season and league, whatever the league is showing. Until it loads, nothing is locked.
  const routeMatchId = getRouteMatchId(pathname)
  const routeSeasonId = routeMatchId ? matches.find((match) => match.id === routeMatchId)?.seasonId : null
  const routeSeason = seasons.find((season) => season.id === routeSeasonId) ?? null
  const activeSeason = routeMatchId
    ? routeSeason
    : selectedSeason ??
      seasons.find(
        (season) => season.leagueId === activeLeagueId && season.status !== "finished",
      ) ??
      null
  const seasonLeagueId = routeSeason?.leagueId ?? activeLeagueId
  const activeRoundSettings = activeSeason
    ? seasonSettings.find((settings) => settings.seasonId === activeSeason.id)
    : null
  const spectatorMode = isLeagueSpectator(activeLeagueId)
  const activeMembership = getMembershipForLeague(activeLeagueId)
  const competitionAdmin = isLeagueAdmin(seasonLeagueId)
  const canAccessAdmin = canAccessLeagueAdminTools(activeLeagueId)
  const hasAdminRole = hasLeagueAdminRole(activeLeagueId)
  const scheduledSeasonHomeOnly = Boolean(
    activeSeason &&
      activeRoundSettings &&
      !isLeagueSpectator(seasonLeagueId) &&
      isScheduledSeasonHomeLocked(
        activeSeason.status,
        activeRoundSettings.scheduledStartAt,
        competitionAdmin,
      ),
  )
  const isScheduledSeasonUtilityRoute =
    pathname === "/league/home" ||
    isNewLeagueRoute ||
    isTournamentRoute ||
    isSettingsContextRoute ||
    isPersonalMatchesRoute ||
    isPublicAccessRoute ||
    pathname.startsWith("/league-chat/") ||
    pathname === "/notifications"
  const canCreateLeague = canCreateLeagues
  const canSelfUnlink = Boolean(
    activeMembership && activeMembership.role !== "creator",
  )

  // First visit after a new season exists: take the person to it. They can go back with the season selector.
  // Opening one match is not a visit to the league: its screen shows the season of that match.
  const activePlayerId = activeMembership?.playerId ?? null
  useEffect(() => {
    if (spectatorMode || !activeLeagueId || isInviteRoute || isSpectateRoute || routeMatchId) return
    const participatingSeasonIds = new Set(seasonPlayers.filter(item => item.playerId === activePlayerId && item.status !== "withdrawn").map(item => item.seasonId))
    const offered = getNewSeasonToOffer({ seasons, leagueId: activeLeagueId, participatingSeasonIds, canManage: canAccessAdmin, seenSeasonId: readSeenSeasonId(activeLeagueId) })
    if (!offered) return
    writeSeenSeasonId(activeLeagueId, offered)
    writeSelectedSeasonId(activeLeagueId, offered)
  }, [activeLeagueId, activePlayerId, canAccessAdmin, isInviteRoute, isSpectateRoute, routeMatchId, seasonPlayers, seasons, spectatorMode])

  useEffect(() => {
    const isAdminOnlyRoute =
      pathname === "/admin" ||
      pathname.startsWith("/admin/") ||
      pathname === "/application-admin" ||
      pathname.startsWith("/application-admin/")
    // Global app tools do not depend on the selected league.
    const isGlobalAdminRoute =
      (isSuperuser && (pathname === "/application-admin" || pathname.startsWith("/application-admin/"))) ||
      (isAppAdmin && pathname === "/application-admin/locations") ||
      ((isSuperuser || isAppAdmin) && pathname === "/admin/tutorials")
    if (isAdminOnlyRoute && !canAccessAdmin && !isGlobalAdminRoute) {
      router.replace("/settings")
      return
    }
    if (scheduledSeasonHomeOnly && !isScheduledSeasonUtilityRoute) {
      router.replace("/league/home")
    }
  }, [canAccessAdmin, isAppAdmin, isScheduledSeasonUtilityRoute, isSuperuser, pathname, router, scheduledSeasonHomeOnly])

  const settingsOpenedFromCompetition =
    pathname === "/settings" &&
    ["/leagues", "/leagues/all", "/tournaments"].includes(searchParams.get("returnTo") ?? "")
  const shouldShowSettingsSearch =
    settingsSearchHubRoutes.has(pathname) &&
    !isPublicAccessRoute &&
    !isPersonalMatchesRoute
  const competitionReturnTo = searchParams.get("returnTo") ?? ""
  const shouldShowLeagueSearch =
    (pathname === "/leagues" || pathname === "/leagues/all") && !isPublicAccessRoute
  const tournamentAccess = useTournamentAccess(shouldShowSettingsSearch)
  const settingsSearchEntries = shouldShowSettingsSearch
    ? buildSettingsSearchEntries(locale, {
        isSpectator: !isSuperuser && spectatorMode,
        canAccessAdmin,
        hasAdminRole,
        canCreateLeague,
        canSelfUnlink,
        qaEnabled: qaModeEnabled,
        isSuperuser,
        isAppAdmin,
        tournamentsVisible: tournamentAccess.canView,
        canCreateTournaments: tournamentAccess.canCreate,
        tournamentsPlayerOnly: tournamentAccess.canView && !tournamentAccess.canManage,
        avatarLabEnabled: isAvatarLabEnabled() && (canAccessAdmin || settingsOpenedFromCompetition),
        availabilityRecommendationsEnabled:
          activeRoundSettings?.availabilityRecommendationsEnabled === true,
        competitionContext: settingsOpenedFromCompetition,
      }).map((entry) =>
        // Keep the competition context when jumping to an anchor inside Settings itself.
        settingsOpenedFromCompetition && entry.href.startsWith("/settings#")
          ? { ...entry, href: `/settings?returnTo=${encodeURIComponent(competitionReturnTo)}${entry.href.slice("/settings".length)}` }
          : entry,
      )
    : []
  const shouldShowActionBar = !isPublicAccessRoute
  const shouldShowSettingsButton = shouldShowActionBar
  const shouldShowHelpButton = shouldShowActionBar
  const shouldShowNotificationsButton = shouldShowActionBar
  const shouldShowBottomNav =
    !isTournamentRoute &&
    !isMatchChatRoute &&
    !isSettingsContextRoute &&
    !isPublicAccessRoute &&
    !isNewLeagueRoute &&
    !isInitialSeasonSetupRoute &&
    !isPersonalMatchesRoute
  const shouldShowPersonalMatchesNav =
    (isPersonalMatchesRoute || isCompetitionOverview) && !isMatchChatRoute && !isPublicAccessRoute
  const isTournamentSettingsRoute = Boolean(tournamentNavId) && pathname.startsWith(`/tournaments/${tournamentNavId}/settings`)
  const shouldShowTournamentNav = Boolean(tournamentNavId) && !isMatchChatRoute && !isTournamentSettingsRoute
  const shouldShowSpectatorShareButton = shouldShowActionBar
  // Only the friendly's own detail screen offers the read-only "Compartir partido" link.
  const sharePersonalMatchId = pathname.match(/^\/personal-matches\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i)?.[1]
  const shareTournamentId = areTournamentsEnabled() ? tournamentNavId ?? searchParams.get("returnTo")?.match(/^\/tournaments\/([^/]+)/)?.[1] : null
  const hasSpectatorShareControl = shouldShowSpectatorShareButton
  // The global profile of another person (their user id in the address) also offers "Compartir perfil".
  const shareProfileUserId = pathname.match(/^\/personal-matches\/player\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i)?.[1]
  const spectatorShareControl = shareTournamentId ? <TournamentShareButton tournamentId={shareTournamentId} /> : shareProfileUserId ? <ProfileShareControls userId={shareProfileUserId} /> : <SpectatorFloatingControls inLeagueContext={shouldShowBottomNav} personalMatchId={sharePersonalMatchId} />
  const hasFloatingTopControls = shouldShowActionBar
  const floatingTopControlWidth = 4 * 42 - 8
  const activeLeague = leagues.find((league) => league.id === activeLeagueId)
  const transitioningLeague = transitioningLeagueId
    ? leagues.find((league) => league.id === transitioningLeagueId)
    : null
  const statusColorsEnabled = isTournamentRoute || activeLeague?.statusColorsEnabled !== false

  useEffect(() => {
    setLeagueAccent(isTournamentRoute ? null : activeLeague?.accentColor)
  }, [activeLeague?.accentColor, isTournamentRoute, setLeagueAccent])

  if (isLeagueTransitioning && !isTournamentRoute) {
    const leagueName = transitioningLeague?.name ?? t.common.privateLeague
    return <LeagueTransitionSkeleton leagueName={leagueName} />
  }

  return (
    <div
      className={`app-shell-outer bg-stone-200 text-neutral-950 ${
        isMatchChatRoute ? "h-[100dvh] min-h-0 overflow-hidden" : "min-h-screen"
      } ${statusColorsEnabled ? "" : "status-colors-disabled"}`}
    >
      <div
        className={`app-shell-frame mx-auto max-w-md bg-stone-50 shadow-[0_0_32px_rgba(15,23,42,0.06)] ${
          isMatchChatRoute ? "h-[100dvh] min-h-0 overflow-hidden" : "min-h-screen"
        }`}
        data-home-route={pathname === "/league/home"}
        data-match-chat-route={isMatchChatRoute}
        data-route={pathname}
      >
        {branding.preproduction ? (
          <div
            aria-label={branding.internalBadgeAriaLabel ?? undefined}
            className="app-preproduction-badge pointer-events-none fixed rounded-full border border-red-200 bg-red-600 px-3 py-1 type-caption font-black uppercase tracking-[0.24em] text-white shadow-lg"
            style={{
              top: "max(4px, calc(var(--app-safe-top) + 4px))",
              left: getPreproductionBadgeLeft(),
              zIndex: 80,
            }}
          >
            {branding.internalBadgeText} · {APP_VERSION_LABEL}
          </div>
        ) : null}

        {hasFloatingTopControls ? (
          <div
            data-floating-top-toolbar
            className={`flex items-center gap-2 ${isMatchChatRoute ? "z-[70]" : "z-50"}`}
            style={{
              position: "fixed",
              top: getFloatingTop(),
              right: getFloatingRight(16),
            }}
          >
            {isMatchChatRoute ? <details className="relative" onKeyDown={(event) => { if (event.key === "Escape") { event.currentTarget.open = false; event.currentTarget.querySelector("summary")?.focus() } }}>
              <summary aria-label={tx("Más opciones")} title={tx("Más opciones")} className="app-floating-control flex h-[34px] w-[34px] cursor-pointer list-none items-center justify-center rounded-full border border-neutral-200 bg-white/90 text-neutral-600 shadow-sm [&::-webkit-details-marker]:hidden"><span aria-hidden="true" className="text-xl leading-none">⋮</span></summary>
              <div className="absolute right-0 top-full mt-2 flex items-center gap-2 rounded-2xl border border-neutral-200 bg-white p-2 shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
                {shouldShowHelpButton ? <FloatingHelpButton /> : null}
                {hasSpectatorShareControl ? spectatorShareControl : null}
                {shouldShowNotificationsButton ? <Link href="/notifications" data-tour="floating-notifications" aria-label={tx("Notificaciones")} title={tx("Notificaciones")} className="app-floating-control flex h-[34px] w-[34px] items-center justify-center rounded-full border border-neutral-200 bg-white/90 text-neutral-600 shadow-sm"><NotificationsIcon /></Link> : null}
                {shouldShowSettingsButton ? <Link href={`/settings?returnTo=${encodeURIComponent(pathname)}`} data-tour="floating-settings" aria-label={t.appHeader.settingsLabel} title={t.appHeader.settingsLabel} className="app-floating-control flex h-[34px] w-[34px] items-center justify-center rounded-full border border-neutral-200 bg-white/90 text-neutral-600 shadow-sm"><SettingsIcon /></Link> : null}
              </div>
            </details> : <>
            {shouldShowHelpButton ? <FloatingHelpButton /> : null}

            {hasSpectatorShareControl ? spectatorShareControl : null}

            {shouldShowNotificationsButton ? (
              <Link
                href="/notifications"
                data-tour="floating-notifications"
                aria-label={tx("Notificaciones")}
                title={tx("Notificaciones")}
                className="app-floating-control flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-white/90 text-neutral-600 shadow-sm backdrop-blur transition active:scale-[0.96] active:bg-neutral-100"
              >
                <NotificationsIcon />
              </Link>
            ) : null}

            {shouldShowSettingsButton ? (
              <Link
                href={`/settings?returnTo=${encodeURIComponent(pathname)}`}
                data-tour="floating-settings"
                aria-label={t.appHeader.settingsLabel}
                title={t.appHeader.settingsLabel}
                className="app-floating-control flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-white/90 text-neutral-600 shadow-sm backdrop-blur transition active:scale-[0.96] active:bg-neutral-100"
              >
                <SettingsIcon />
              </Link>
            ) : null}
            </>}
          </div>
        ) : null}

        <main
          className={`app-main ${isMatchChatRoute ? "h-[100dvh] min-h-0 overflow-hidden p-0" : "px-3"} ${
            isLeagueNavigationRoute ? "flex min-h-screen items-center" : ""
          }`}
          data-has-floating-top-controls={hasFloatingTopControls}
          data-match-chat-route={isMatchChatRoute}
          style={
            {
              "--app-top-controls-width": `${floatingTopControlWidth}px`,
              paddingTop: isMatchChatRoute
                ? "0px"
                : isLeagueNavigationRoute
                  ? "var(--app-safe-top)"
                  : hasFloatingTopControls
                    ? "max(54px, calc(var(--app-safe-top) + 52px))"
                    : "max(20px, calc(var(--app-safe-top) + 20px))",
              paddingBottom: isMatchChatRoute
                ? "0px"
                : isLeagueNavigationRoute
                  ? "env(safe-area-inset-bottom, 0px)"
                  : shouldShowBottomNav || shouldShowPersonalMatchesNav || shouldShowTournamentNav ? "96px" : "32px",
            } as CSSProperties
          }
        >
          {scheduledSeasonHomeOnly && !isScheduledSeasonUtilityRoute ? (
            <div
              data-scheduled-season-home-lock
              aria-live="polite"
              className="rounded-2xl border border-neutral-200 bg-white p-4 text-center shadow-sm"
            >
              <p className="type-panel-title font-black text-neutral-950">{tx("Temporada programada")}</p>
              <p className="mt-1 text-sm font-semibold text-neutral-600">
                {tx("Esta sección estará disponible cuando comience la temporada. Volviendo a Inicio…")} {" "}
              </p>
            </div>
          ) : (
            <>
              {pathname === "/leagues" ? <PendingAccessIntentNotice /> : null}
              {!isTournamentRoute ? <CompetitionLaunchNotice /> : null}
              {children}
            </>
          )}
        </main>

        {shouldShowSettingsSearch ? (
          <GlobalSettingsSearch
            entries={settingsSearchEntries}
            hasBottomNav={shouldShowBottomNav}
          />
        ) : null}

        {shouldShowLeagueSearch ? <GlobalLeagueSearch /> : null}

        <ActionFeedbackCenter hasBottomNav={shouldShowBottomNav || shouldShowPersonalMatchesNav || shouldShowTournamentNav} />

        {shouldShowBottomNav ? <BottomNav homeOnlyLocked={scheduledSeasonHomeOnly} /> : null}
        {shouldShowPersonalMatchesNav ? <PersonalMatchesNav /> : null}
        {shouldShowTournamentNav && tournamentNavId ? <TournamentNav tournamentId={tournamentNavId} /> : null}
      </div>
    </div>
  )
}
