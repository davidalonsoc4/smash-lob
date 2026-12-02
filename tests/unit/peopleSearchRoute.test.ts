import { beforeEach, describe, expect, it, vi } from "vitest"

const server = vi.hoisted(() => ({ auth: vi.fn(), limit: vi.fn(), row: vi.fn(), blocked: vi.fn(), relation: vi.fn() }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/serverAuth", () => ({ requireAuthenticatedAppUser: server.auth }))
vi.mock("@/lib/serverRateLimit", () => ({ enforceRequestRateLimit: server.limit }))
vi.mock("@/lib/serverFriends", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/serverFriends")>()),
  isBlockedEitherWay: server.blocked,
  loadRelation: server.relation,
}))

import { GET } from "@/app/api/people/search/route"

const supabase = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => server.row() }) }) }) }
const person = (extra: Record<string, unknown> = {}) => ({ id: "other", display_name: "Ana", handle: "ana", avatar_url: null, suspended_at: null, ...extra })
const search = (handle: string) => GET(new Request(`http://localhost/api/people/search?handle=${encodeURIComponent(handle)}`))

describe("search by exact @username", () => {
  beforeEach(() => {
    server.limit.mockReset().mockResolvedValue(null)
    server.auth.mockReset().mockResolvedValue({ ok: true, actor: { supabase, user: { id: "me", isSuperuser: false } } })
    server.row.mockReset().mockResolvedValue({ data: person(), error: null })
    server.blocked.mockReset().mockResolvedValue(false)
    server.relation.mockReset().mockResolvedValue("none")
  })

  it("needs a session and is rate limited", async () => {
    server.auth.mockResolvedValue({ ok: false, status: 401, error: "unauthenticated" })
    expect((await search("ana")).status).toBe(401)
    server.auth.mockResolvedValue({ ok: true, actor: { supabase, user: { id: "me" } } })
    server.limit.mockResolvedValue(new Response(null, { status: 429 }))
    expect((await search("ana")).status).toBe(429)
  })

  it("finds a visible person and says whether a request can be sent", async () => {
    expect(await (await search("@Ana")).json()).toEqual({ person: { userId: "other", displayName: "Ana", handle: "ana", avatarUrl: null, relation: "none", canRequest: true } })
    server.row.mockResolvedValue({ data: person({ privacy_friend_requests: "nobody" }), error: null })
    expect((await (await search("ana")).json()).person.canRequest).toBe(false)
  })

  it("answers the same for hidden, blocked, suspended and unknown people", async () => {
    const nobody = { person: null }
    server.row.mockResolvedValue({ data: person({ privacy_find: "hidden" }), error: null })
    expect(await (await search("ana")).json()).toEqual(nobody)
    server.row.mockResolvedValue({ data: person({ suspended_at: "2026-01-01" }), error: null })
    expect(await (await search("ana")).json()).toEqual(nobody)
    server.row.mockResolvedValue({ data: person(), error: null })
    server.blocked.mockResolvedValue(true)
    expect(await (await search("ana")).json()).toEqual(nobody)
    server.blocked.mockResolvedValue(false)
    server.row.mockResolvedValue({ data: null, error: null })
    expect(await (await search("ana")).json()).toEqual(nobody)
    expect(await (await search("a")).json()).toEqual(nobody)
  })

  it("still finds a hidden person who is already a friend, and the superuser finds everyone", async () => {
    server.row.mockResolvedValue({ data: person({ privacy_find: "hidden" }), error: null })
    server.relation.mockResolvedValue("friend")
    expect((await (await search("ana")).json()).person.relation).toBe("friend")
    server.relation.mockResolvedValue("none")
    server.auth.mockResolvedValue({ ok: true, actor: { supabase, user: { id: "me", isSuperuser: true } } })
    expect((await (await search("ana")).json()).person).not.toBeNull()
  })
})
