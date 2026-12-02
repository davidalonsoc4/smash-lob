import { beforeEach, describe, expect, it, vi } from "vitest"

const server = vi.hoisted(() => ({ auth: vi.fn(), limit: vi.fn(), row: vi.fn(), blocked: vi.fn(), relation: vi.fn(), writes: [] as Array<[string, string, unknown]> }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/serverAuth", () => ({ requireAuthenticatedAppUser: server.auth }))
vi.mock("@/lib/serverRateLimit", () => ({ enforceRequestRateLimit: server.limit }))
vi.mock("@/lib/serverFriends", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/serverFriends")>()),
  isBlockedEitherWay: server.blocked,
  loadRelation: server.relation,
}))

import { POST } from "@/app/api/friends/route"
import { PATCH } from "@/app/api/friends/[userId]/route"

const ME = "11111111-1111-4111-8111-111111111111"
const OTHER = "22222222-2222-4222-8222-222222222222"

function supabase() {
  const done = { error: null }
  const write = (table: string, kind: string) => (values?: unknown) => {
    server.writes.push([table, kind, values])
    const chain: Record<string, unknown> = { then: (resolve: (value: unknown) => unknown) => resolve(done) }
    chain.eq = () => chain
    return chain
  }
  return {
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: () => server.row() }) }),
      insert: write(table, "insert"),
      update: write(table, "update"),
      delete: write(table, "delete"),
      upsert: write(table, "upsert"),
    }),
  }
}
const post = (body: unknown) => POST(new Request("http://localhost/api/friends", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }))
const patch = (action: string) => PATCH(new Request("http://localhost/x", { method: "PATCH", body: JSON.stringify({ action }), headers: { "Content-Type": "application/json" } }), { params: Promise.resolve({ userId: OTHER }) })

describe("friend requests", () => {
  beforeEach(() => {
    server.writes.length = 0
    server.limit.mockReset().mockResolvedValue(null)
    server.auth.mockReset().mockResolvedValue({ ok: true, actor: { supabase: supabase(), user: { id: ME } } })
    server.row.mockReset().mockResolvedValue({ data: { id: OTHER, suspended_at: null }, error: null })
    server.blocked.mockReset().mockResolvedValue(false)
    server.relation.mockReset().mockResolvedValue("none")
  })

  it("needs a session and a valid person other than yourself", async () => {
    server.auth.mockResolvedValue({ ok: false, status: 401, error: "unauthenticated" })
    expect((await post({ userId: OTHER })).status).toBe(401)
    server.auth.mockResolvedValue({ ok: true, actor: { supabase: supabase(), user: { id: ME } } })
    expect((await post({ userId: ME })).status).toBe(400)
    expect((await post({ userId: "nope" })).status).toBe(400)
    expect(server.writes).toHaveLength(0)
  })

  it("sends a request, storing the pair with the lower id first", async () => {
    expect(await (await post({ userId: OTHER })).json()).toEqual({ relation: "pending_out" })
    expect(server.writes).toEqual([["friendships", "insert", { user_low: ME, user_high: OTHER, requested_by: ME, status: "pending" }]])
  })

  it("does not reveal blocked, suspended or unknown people", async () => {
    server.blocked.mockResolvedValue(true)
    expect((await post({ userId: OTHER })).status).toBe(404)
    server.blocked.mockResolvedValue(false)
    server.row.mockResolvedValue({ data: { id: OTHER, suspended_at: "2026-01-01" }, error: null })
    expect((await post({ userId: OTHER })).status).toBe(404)
    server.row.mockResolvedValue({ data: null, error: null })
    expect((await post({ userId: OTHER })).status).toBe(404)
    expect(server.writes).toHaveLength(0)
  })

  it("respects people who closed their requests", async () => {
    server.row.mockResolvedValue({ data: { id: OTHER, suspended_at: null, privacy_friend_requests: "nobody" }, error: null })
    const response = await post({ userId: OTHER })
    expect(response.status).toBe(403)
    expect((await response.json()).error).toBe("requests_closed")
    expect(server.writes).toHaveLength(0)
  })

  it("makes friends at once when the other person had already asked", async () => {
    server.relation.mockResolvedValue("pending_in")
    expect(await (await post({ userId: OTHER })).json()).toEqual({ relation: "friend" })
    expect(server.writes[0]).toMatchObject(["friendships", "update", { status: "accepted" }])
  })
})

describe("answering and blocking", () => {
  beforeEach(() => {
    server.writes.length = 0
    server.limit.mockReset().mockResolvedValue(null)
    server.auth.mockReset().mockResolvedValue({ ok: true, actor: { supabase: supabase(), user: { id: ME } } })
    server.row.mockReset().mockResolvedValue({ data: { id: OTHER }, error: null })
    server.relation.mockReset().mockResolvedValue("pending_in")
  })

  it("accepts or declines only a request that was received", async () => {
    expect(await (await patch("accept")).json()).toEqual({ relation: "friend" })
    expect(await (await patch("decline")).json()).toEqual({ relation: "none" })
    server.relation.mockResolvedValue("pending_out")
    expect((await patch("accept")).status).toBe(404)
  })

  it("blocking also ends the friendship", async () => {
    expect((await patch("block")).status).toBe(200)
    expect(server.writes.map(([table, kind]) => `${table}:${kind}`)).toEqual(["user_blocks:upsert", "friendships:delete"])
  })

  it("rejects unknown actions", async () => {
    expect((await patch("promote")).status).toBe(400)
  })
})
