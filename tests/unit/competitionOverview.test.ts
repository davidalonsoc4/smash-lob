import { describe, expect, it } from "vitest"
import { selectAwaitingResult, selectCompetitionHighlight, selectCompetitionHighlights } from "@/lib/competitionOverview"
import type { PersonalMatchItem } from "@/lib/personalMatches"

const now = new Date("2026-10-16T12:00:00Z")
function match(id: string, overrides: Partial<PersonalMatchItem> = {}): PersonalMatchItem {
  return { id, origin: "friendly", status: "scheduled", scheduledAt: "2026-10-17T12:00:00Z", resultRecordedAt: null, locationName: null, sets: [], canManage: false, canDelete: false, leagueId: null, leagueName: null, seasonId: null, seasonName: null, round: null, participants: [{ team: 1, slot: 1, displayName: "Fixture", isCurrentUser: true }], ...overrides }
}
describe("competition overview", () => {
  it("shows first the match that ended less than two hours ago and has no result, and drops it afterwards", () => {
    // Played from 18:00 (two hours): from 20:00 to 22:00 it waits for its result.
    const played = match("played", { scheduledAt: "2026-10-16T16:00:00Z" })
    const next = match("next")
    const at = (hour: number) => new Date(`2026-10-16T${hour}:00:00Z`)
    expect(selectAwaitingResult([played], at(17))).toBeNull()
    expect(selectAwaitingResult([played], at(18))?.id).toBe("played")
    expect(selectCompetitionHighlights([next, played], at(19))).toEqual([{ kind: "awaiting", match: played }, { kind: "next", match: next }])
    expect(selectAwaitingResult([played], at(20))).toBeNull()
    // With a result, or if it is not mine, it does not wait for anything.
    expect(selectAwaitingResult([match("done", { scheduledAt: "2026-10-16T16:00:00Z", resultRecordedAt: "2026-10-16T18:30:00Z" })], at(19))).toBeNull()
    expect(selectAwaitingResult([match("other", { scheduledAt: "2026-10-16T16:00:00Z", participants: [] })], at(19))).toBeNull()
    // The most recent one goes first.
    const earlier = match("earlier", { scheduledAt: "2026-10-16T15:00:00Z" })
    expect(selectAwaitingResult([earlier, played], at(19))?.id).toBe("played")
  })

  it("offers the next and last own encounters together without duplicating API results", () => {
    const next = match("next")
    const last = match("last", { status: "finished", resultRecordedAt: "2026-10-15T15:00:00Z" })
    expect(selectCompetitionHighlights([next, next, last, last, match("other", { participants: [] })], now)).toEqual([{ kind: "next", match: next }, { kind: "last", match: last }])
    expect(selectCompetitionHighlights([last], now)).toEqual([{ kind: "last", match: last }])
    expect(selectCompetitionHighlights([], now)).toEqual([])
  })
  it("prioritizes a match in progress over future league and friendly encounters", () => {
    const live = match("live", { scheduledAt: "2026-10-16T11:00:00Z" })
    expect(selectCompetitionHighlight([match("future"), live], now)).toEqual({ kind: "live", match: live })
  })
  it("puts the match in play first, then the one awaiting its result, then the next and the last", () => {
    const live = match("live", { scheduledAt: "2026-10-16T11:00:00Z" })
    const awaiting = match("awaiting", { scheduledAt: "2026-10-16T09:00:00Z" })
    const next = match("next"), last = match("last", { status: "finished", resultRecordedAt: "2026-10-15T15:00:00Z" })
    expect(selectCompetitionHighlights([next, last, awaiting, live], now).map(item => [item.kind, item.match.id])).toEqual([["live", "live"], ["awaiting", "awaiting"], ["next", "next"], ["last", "last"]])
  })
  it("chooses the earliest own encounter across leagues and friendlies", () => {
    const league = match("league", { origin: "league", leagueId: "league-a", scheduledAt: "2026-10-16T14:00:00Z" })
    const other = match("other", { scheduledAt: "2026-10-16T13:00:00Z", participants: [] })
    expect(selectCompetitionHighlight([match("friendly"), other, league], now)).toEqual({ kind: "next", match: league })
  })
  it("falls back to the latest played encounter, excluding overdue and invalid dates", () => {
    const last = match("last", { status: "finished", scheduledAt: "2026-10-15T12:00:00Z", resultRecordedAt: "2026-10-15T15:00:00Z" })
    expect(selectCompetitionHighlight([match("overdue", { scheduledAt: "2026-10-16T08:00:00Z" }), match("invalid", { scheduledAt: "invalid" }), last], now)).toEqual({ kind: "last", match: last })
  })
  it("does not present an already dated overdue result as the next fixture even with a round window",()=>{
    const old=match("result-pending",{scheduledAt:"2026-10-16T08:00:00Z",preview:{startsAt:"2026-10-16",endsAt:"2026-10-22",currentRound:true,hidden:false}})
    expect(selectCompetitionHighlight([old],now)).toBeNull()
  })
  it("does not invent an encounter when only unscheduled or overdue fixtures exist", () => {
    expect(selectCompetitionHighlight([match("none", { scheduledAt: null }), match("old", { scheduledAt: "2026-10-01T12:00:00Z" })], now)).toBeNull()
    expect(selectCompetitionHighlight([], now)).toBeNull()
  })
})
