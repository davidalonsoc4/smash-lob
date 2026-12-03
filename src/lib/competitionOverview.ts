import type { PersonalMatchItem } from "@/lib/personalMatches"
import type { Season } from "@/data/fakeData"
import { getMatchDisplayStatus, MATCH_IN_PROGRESS_WINDOW_MS } from "@/lib/matchLifecycle"
import { parseMatchScheduleDate } from "@/lib/matchScheduleTime"

export const LEAGUE_ACCESS_SCOPE_HEADER = "X-Smash-Lob-Access-Scope"

export type LeagueOverview = {
  activeSeasons: Record<string, Season>
  startsAt: Record<string, string | null>
  revealedThrough: Record<string, number>
  activity: PersonalMatchItem[]
}

export function resolveLeagueActiveSeason(seasons: Season[], leagueId: string, activeSeasonId?: string): Season {
  const candidates = seasons.filter(season => season.leagueId === leagueId)
  return candidates.find(season => season.id === activeSeasonId)
    ?? candidates.find(season => season.status === "active")
    ?? candidates.find(season => season.status === "upcoming")
    ?? candidates.at(-1)
    ?? { id: `${leagueId}-season-draft`, leagueId, name: "Sin temporada", status: "finished", totalRounds: 0, completedRounds: 0 }
}

/** Reserve a summary slot for an upcoming competition without hiding active ones. */
export function selectCompetitionPreview<T>(entries: Array<{
  item: T; phase: "active" | "upcoming" | "finished"; startsAt?: string | null; createdAt?: string | null
}>): T[] {
  const date = (value?: string | null) => value && Number.isFinite(Date.parse(value)) ? Date.parse(value) : null
  const active = entries.filter(entry => entry.phase === "active")
  const upcoming = entries.filter(entry => entry.phase === "upcoming").sort((a, b) => {
    const aStart = date(a.startsAt), bStart = date(b.startsAt)
    if (aStart !== bStart) {
      if (aStart === null) return 1
      if (bStart === null) return -1
      return aStart - bStart
    }
    return (date(b.createdAt) ?? 0) - (date(a.createdAt) ?? 0)
  })
  const selected = active.length && upcoming.length ? [active[0], upcoming[0]] : [...active, ...upcoming].slice(0, 2)
  return selected.map(entry => entry.item)
}

/** Select only dated, own encounters. Never present overdue fixtures as played. */
export function selectCompetitionHighlight(items: PersonalMatchItem[], now: Date) {
  const own = items.filter(item => item.participants.some(player => player.isCurrentUser))
  const time = (item: PersonalMatchItem) => parseMatchScheduleDate(item.scheduledAt)?.getTime() ?? 0
  const live = own.filter(item => getMatchDisplayStatus({ ...item, now }) === "in_progress").sort((a, b) => time(a) - time(b))[0]
  if (live) return { kind: "live" as const, match: live }
  const next = own.filter(item => item.status === "scheduled" && time(item) > now.getTime()).sort((a, b) => time(a) - time(b))[0]
  if (next) return { kind: "next" as const, match: next }
  const pending = own.filter(item => item.status !== "finished" && !item.scheduledAt && item.preview).sort((a,b) => {
    const priority = (item: PersonalMatchItem) => item.preview?.currentRound ? 0 : item.preview?.startsAt ? 1 : 2
    return priority(a)-priority(b) || (Date.parse(a.preview?.startsAt ?? "") || Infinity)-(Date.parse(b.preview?.startsAt ?? "") || Infinity) || (a.round ?? 0)-(b.round ?? 0)
  })[0]
  if (pending) return { kind: "next" as const, match: pending }
  const lastTime = (item: PersonalMatchItem) => parseMatchScheduleDate(item.resultRecordedAt)?.getTime() || time(item)
  const last = own.filter(item => item.status === "finished" && lastTime(item) > 0 && lastTime(item) <= now.getTime()).sort((a, b) => lastTime(b) - lastTime(a))[0]
  return last ? { kind: "last" as const, match: last } : null
}
/** After a match ends, it stays this long as the first card of the activity, waiting for its result to be entered. */
export const AWAITING_RESULT_WINDOW_MS = 2 * 3_600_000

/**
 * The own match that has just ended and has no result yet: from the end of its playing time and for two hours more. It is the first
 * card of the activity (the one that is shown by default) so that whoever opens the app after playing finds where to enter the result.
 */
export function selectAwaitingResult(items: PersonalMatchItem[], now: Date) {
  const endsAt = (item: PersonalMatchItem) => (parseMatchScheduleDate(item.scheduledAt)?.getTime() ?? Number.NaN) + MATCH_IN_PROGRESS_WINDOW_MS
  return items
    .filter(item => item.participants.some(player => player.isCurrentUser) && item.status === "scheduled" && !item.resultRecordedAt && !item.preview?.hidden)
    .filter(item => endsAt(item) <= now.getTime() && now.getTime() < endsAt(item) + AWAITING_RESULT_WINDOW_MS)
    .sort((a, b) => endsAt(b) - endsAt(a))[0] ?? null
}

/** Keep the same privacy/date rules while exposing the activity cards: the match awaiting its result (if any), the next one and the last one. */
export function selectCompetitionHighlights(items: PersonalMatchItem[], now: Date) {
  const awaiting = selectAwaitingResult(items, now)
  const open = items.filter(item => item.status !== "finished")
  const first = selectCompetitionHighlight(open, now)
  const next = first?.kind === "live" ? selectCompetitionHighlight(open.filter(item => item !== first.match), now) : first
  const last = selectCompetitionHighlight(items.filter(item => item.status === "finished"), now)
  return [awaiting ? { kind: "awaiting" as const, match: awaiting } : null, first?.kind === "live" ? first : null, next?.kind === "live" ? null : next, last].filter((item): item is NonNullable<typeof item> => item !== null)
}
