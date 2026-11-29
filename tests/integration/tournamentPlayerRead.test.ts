import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ viewer: vi.fn(), map: vi.fn() }))
vi.mock("@/lib/serverRateLimit", () => ({ enforceRequestRateLimit: vi.fn(async () => null) }))
vi.mock("@/lib/serverRapidTournaments", () => ({ requireRapidTournamentViewer: mocks.viewer, requireRapidTournamentManager: vi.fn(), requireRapidTournamentCreator: vi.fn(), mapTournamentData: mocks.map }))
vi.mock("@/lib/serverRapidTournamentTesting", () => ({ canRestartRapidTournamentForTesting: () => true }))

import { GET } from "@/app/api/tournaments/[id]/route"

const params = { params: Promise.resolve({ id: "47b0b645-4790-491f-8f15-b1fe8bf8be13" }) }
const access = (role: string, extra: Record<string, unknown> = {}) => ({ ok: true, tournamentId: "t", role, playerId: "own-player", playersCanView: true, actor: { user: { id: "u", canCreateLeagues: true } }, ...extra })

describe("tournament read by role", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.map.mockResolvedValue({ error: null, data: { traditional: null, players: [] } }) })

  it("gives a player its own seat, without account links or management", async () => {
    mocks.viewer.mockResolvedValue(access("player"))
    const payload = await (await GET(new Request("http://localhost"), params)).json()
    expect(mocks.map).toHaveBeenCalledWith(expect.anything(), "t", false)
    expect(payload).toMatchObject({ access: { role: "player", playerId: "own-player" }, canDuplicate: false, canRestartForTesting: false })
    expect(payload).not.toHaveProperty("playersCanView")
  })

  it.each(["creator", "admin"])("tells the %s whether players can see it", async (role) => {
    mocks.viewer.mockResolvedValue(access(role, { playersCanView: false }))
    const payload = await (await GET(new Request("http://localhost"), params)).json()
    expect(mocks.map).toHaveBeenCalledWith(expect.anything(), "t", true)
    expect(payload).toMatchObject({ access: { role }, playersCanView: false, canDuplicate: role === "creator", canRestartForTesting: true })
    expect(payload.access).not.toHaveProperty("playerId")
  })

  it("answers not found to everyone else", async () => {
    mocks.viewer.mockResolvedValue({ ok: false, status: 404, error: "tournament_not_found" })
    expect((await GET(new Request("http://localhost"), params)).status).toBe(404)
    expect(mocks.map).not.toHaveBeenCalled()
  })
})
