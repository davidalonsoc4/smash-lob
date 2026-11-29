import { describe, expect, it } from "vitest"
import { buildRankingRows, getRankingRests } from "@/lib/tournamentRanking"

const players = ["Ane", "Bea", "Carlos", "Dani"].map((name, index) => ({ id: `p${index + 1}`, name, pairNumber: index < 2 ? 1 : 2 }))
const match = (scoreA: number, scoreB: number) => ({ round: 1, court: 1, teamA: ["Ane", "Bea"], teamB: ["Carlos", "Dani"], teamAIds: ["p1", "p2"] as [string, string], teamBIds: ["p3", "p4"] as [string, string], scoreA, scoreB })

describe("ranking rows", () => {
  it.each([true, false])("shows record and points per player (dynamic: %s)", (dynamic) => {
    const rows = buildRankingRows({ players, matches: [match(21, 11)], dynamic, fixed: false })
    expect(rows).toHaveLength(4)
    expect(rows[0]).toMatchObject({ position: 1, names: ["Ane"], playerIds: ["p1"], wins: 1, draws: 0, losses: 0, pointsFor: 21, pointsAgainst: 11 })
    expect(rows[3]).toMatchObject({ position: 3, wins: 0, losses: 1, pointsFor: 11, pointsAgainst: 21 })
    expect(rows[0].score).toBeCloseTo(dynamic ? 100 * 24 / 38 : 100 * 21 / 32)
  })

  it("counts Americana draws", () => {
    const rows = buildRankingRows({ players, matches: [match(16, 16)], dynamic: false, fixed: false })
    expect(rows.every((row) => row.draws === 1 && row.wins === 0 && row.losses === 0)).toBe(true)
  })

  it.each([true, false])("keeps both names of a fixed pair apart (dynamic: %s)", (dynamic) => {
    const rows = buildRankingRows({ players, matches: [match(8, 24)], dynamic, fixed: true })
    expect(rows.map((row) => row.names)).toEqual([["Carlos", "Dani"], ["Ane", "Bea"]])
    expect(rows[0]).toMatchObject({ position: 1, playerIds: ["p3", "p4"], wins: 1, pointsFor: 24 })
  })
})

describe("rests in the ranking", () => {
  const rounds = (scored: number) => [1, 2, 3, 4].map((round) => ({ round, restingIds: round % 2 ? ["odd"] : ["even"], scored: round <= scored }))

  it("marks as taken only the rests of rounds that already have results", () => {
    const rests = getRankingRests(rounds(2), true)
    expect(rests.openRound).toBe(3)
    expect(rests.of("odd")).toEqual({ done: 1, now: true, pending: 0 })
    expect(rests.of("even")).toEqual({ done: 1, now: false, pending: 1 })
  })

  it("highlights nothing before the start", () => {
    const rests = getRankingRests(rounds(0), false)
    expect(rests.openRound).toBeUndefined()
    expect(rests.of("odd")).toEqual({ done: 0, now: false, pending: 2 })
  })

  it("counts every rest as taken once all results are in", () => {
    expect(getRankingRests(rounds(4), false).of("even")).toEqual({ done: 2, now: false, pending: 0 })
    expect(getRankingRests(rounds(4), true).of("nobody")).toEqual({ done: 0, now: false, pending: 0 })
  })
})
