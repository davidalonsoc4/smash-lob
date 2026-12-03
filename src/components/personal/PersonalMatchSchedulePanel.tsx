"use client"

import { CalendarAddIcon } from "@/components/calendar/CalendarAddIcon"
import { MatchScheduleForm } from "@/components/match/MatchScheduleForm"
import { matchPrimaryButton } from "@/components/match/matchPanelStyles"
import { PersonalAddToCalendarButton } from "@/components/personal/PersonalAddToCalendarButton"
import { buildPersonalMatchDetailModel } from "@/lib/personalMatchDetailModel"
import type { PersonalMatchItem } from "@/lib/personalMatches"
import { requestMatchDashboardRefresh } from "@/lib/appRefreshEvents"
import { useI18n } from "@/i18n/I18nProvider"

export function PersonalMatchSchedulePanel({
  match,
  onUpdated,
  sheet = false,
  onManage,
}: {
  match: PersonalMatchItem
  onUpdated: (match: PersonalMatchItem) => void
  /** Inside the manage sheet: the form alone, without card. */
  sheet?: boolean
  onManage?: () => void
}) {
  const { tx } = useI18n()
  const detail = buildPersonalMatchDetailModel(match)
  const scheduleStatus =
    match.status === "scheduled" && (!match.scheduledAt || !match.locationName)
      ? "scheduling"
      : match.status

  async function updateSchedule(input: {
    scheduledAt: string
    location: string
  }) {
    try {
      const response = await fetch(
        `/api/personal-matches/${encodeURIComponent(match.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "schedule",
            scheduledAt: input.scheduledAt,
            locationName: input.location,
          }),
        },
      )
      const payload = (await response.json().catch(() => null)) as {
        item?: PersonalMatchItem
      } | null
      if (!response.ok || !payload?.item) return false
      requestMatchDashboardRefresh()
      onUpdated(payload.item)
      return true
    } catch {
      return false
    }
  }

  return (
    <MatchScheduleForm
      matchId={match.id}
      leagueId="personal"
      seasonId={match.id}
      status={scheduleStatus}
      scheduledAt={match.scheduledAt}
      dateLabel={null}
      location={match.scheduleLocation ?? match.locationName}
      availableLocations={[]}
      playerIds={[...detail.teamA, ...detail.teamB]}
      players={detail.players}
      roundStartsAt={null}
      roundEndsAt={null}
      canManage={match.canManage}
      canClearSchedule={false}
      availabilityRecommendationsEnabled={false}
      allowPostpone={false}
      embedded={sheet}
      manage={sheet}
      onManage={onManage}
      actions={{ update: updateSchedule }}
      calendarAction={
        match.scheduledAt ? (
          <PersonalAddToCalendarButton
            match={match}
            className="min-w-0 flex-1"
            triggerClassName={`${matchPrimaryButton} w-full`}
          >
            <CalendarAddIcon />
            {tx("Calendario")}
          </PersonalAddToCalendarButton>
        ) : null
      }
    />
  )
}
