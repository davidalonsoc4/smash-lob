import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { loadLeaguePlayerRating } from "@/lib/serverLeaguePlayerRating"
import type { ServerLeagueViewer } from "@/lib/serverLeagueAccess"

const overview = vi.hoisted(() => vi.fn())
vi.mock("@/lib/serverRatings", () => ({ loadRatingsOverview: overview }))

const event = (won: boolean, index: number) => ({ matchId: `m${index}`, at: "2026-01-01", kind: "league", score: "6-3 6-4", won, expected: 0.5, delta: 1, rating: 1000, partner: "p", rivals: ["r1", "r2"] })
const person = (key: string, rating: number) => ({ key, rating, level: 3, matches: 3, wins: 3, provisional: false, email: "private@example.test", events: [1, 2, 3].map(index => event(true, index)) })

function actor({ userId, linked, isSuperuser = false }: { userId: string; linked: string | null; isSuperuser?: boolean }) {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: linked ? { user_id: linked } : null, error: null }) }
  return { supabase: { from: () => query }, user: { id: userId, isSuperuser } } as unknown as ServerLeagueViewer
}

describe("level of a league player", () => {
  beforeEach(() => { overview.mockResolvedValue({ people: [person("viewer", 1000), person("target", 1100)], labels: {} }) })

  it("answers nothing for a player without a linked account", async () => {
    await expect(loadLeaguePlayerRating(actor({ userId: "viewer", linked: null }), "league", "player")).resolves.toEqual({ rating: null, differenceToViewer: null, detail: null })
    expect(overview).not.toHaveBeenCalled()
  })

  it("gives a member the summary and streak, without private data or match detail", async () => {
    const result = await loadLeaguePlayerRating(actor({ userId: "viewer", linked: "target" }), "league", "player")
    expect(result.rating).toMatchObject({ rating: 1100, streak: 3 })
    expect(result.differenceToViewer).toBe(100)
    expect(result.detail).toBeNull()
    expect(JSON.stringify(result)).not.toContain("private@example.test")
  })

  it("does not compare a person with themselves and keeps emails out of the superuser detail", async () => {
    const result = await loadLeaguePlayerRating(actor({ userId: "target", linked: "target", isSuperuser: true }), "league", "player")
    expect(result.differenceToViewer).toBeNull()
    expect(result.detail?.rating.events).toHaveLength(3)
    expect(JSON.stringify(result)).not.toContain("private@example.test")
  })

  it("is closed to spectators", () => {
    expect(readFileSync("src/app/api/leagues/[id]/players/[playerId]/rating/route.ts", "utf8")).toContain("getServerLeagueViewer(leagueId, { requireMember: true })")
  })
})
