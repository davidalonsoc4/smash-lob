import { beforeEach, describe, expect, it, vi } from "vitest"

const server = vi.hoisted(() => ({ auth: vi.fn(), card: vi.fn(), items: vi.fn() }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/serverAuth", () => ({ requireAuthenticatedAppUser: server.auth }))
vi.mock("@/lib/serverPlayerCard", () => ({ loadPlayerCard: server.card }))
vi.mock("@/lib/serverPersonalMatches", () => ({ loadVisibleFinishedMatchesOfUser: server.items }))

import { GET } from "@/app/api/players/[userId]/card/route"

const userId = "7b0c3f0e-2f0a-4d5c-9a64-3a1f5f6f2b11"
const rating = { key: userId, rating: 1100, level: 3, matches: 1, wins: 1, provisional: true, events: [{ matchId: "secret-match", at: "", kind: "league", partners: ["p"], opponents: ["q"], expected: 0.5, won: true, score: "6-1", gamesFor: 6, gamesAgainst: 1, delta: 10 }] }
const card = { userId, displayName: "Julen", avatarUrl: null, preferredSide: null, dominantHand: null, isSelf: false, handle: "julen", relation: "none", canRequest: true, shares: { friendlies: false, leagueMatches: false }, statsVisible: true, together: { matches: 1, wins: 1 }, against: { matches: 0, wins: 0 }, rating, labels: {}, ratingDetail: false, viewerRating: 1000 }
const call = (id = userId) => GET(new Request("http://localhost"), { params: Promise.resolve({ userId: id }) })

describe("card of another person", () => {
  beforeEach(() => {
    server.auth.mockResolvedValue({ ok: true, actor: { user: { id: "viewer" } } })
    server.card.mockReset().mockResolvedValue(card)
    server.items.mockReset().mockResolvedValue([])
  })

  it("is not read without a session", async () => {
    server.auth.mockResolvedValue({ ok: false, status: 401, error: "unauthenticated" })
    expect((await call()).status).toBe(401)
    expect(server.card).not.toHaveBeenCalled()
  })

  it("rejects an address that is not an account", async () => {
    expect((await call("nobody")).status).toBe(400)
    expect(server.card).not.toHaveBeenCalled()
  })

  it("answers the same for someone hidden from the viewer and someone who does not exist, reading no matches", async () => {
    for (const result of ["forbidden", null]) {
      server.card.mockResolvedValue(result)
      const response = await call()
      expect(response.status).toBe(404)
      expect(await response.json()).toEqual({ error: "not_found" })
    }
    expect(server.items).not.toHaveBeenCalled()
  })

  it("hides level and records when the person does not share them, and passes along what they share", async () => {
    server.card.mockResolvedValue({ ...card, statsVisible: false, shares: { friendlies: true, leagueMatches: false } })
    const { body } = JSON.parse(await (await call()).text())
    expect(body.elo).toBeNull()
    expect(body.differenceToViewer).toBeNull()
    expect(body.records).toBeNull()
    expect(body.relation).toBe("none")
    expect(body.player.handle).toBe("julen")
    expect(server.items).toHaveBeenCalledWith(expect.anything(), userId, { friendlies: true, leagueMatches: false })
  })

  it("keeps the match by match breakdown on the server unless the viewer may see it", async () => {
    const response = await call()
    expect(response.headers.get("Cache-Control")).toBe("private, no-store")
    const text = await response.text()
    expect(text).not.toContain("secret-match")
    const { body } = JSON.parse(text)
    expect(body.detail).toBeNull()
    expect(body.differenceToViewer).toBe(100)
    expect(body.elo.rating).toBe(1100)
    server.card.mockResolvedValue({ ...card, ratingDetail: true })
    expect((await (await call()).json()).body.detail.rating.events).toHaveLength(1)
  })

  it("has no record against yourself and survives the history failing", async () => {
    server.card.mockResolvedValue({ ...card, isSelf: true })
    server.items.mockRejectedValue(new Error("history"))
    const { body } = await (await call()).json()
    expect(body).toMatchObject({ records: null, differenceToViewer: null, items: null })
  })
})
