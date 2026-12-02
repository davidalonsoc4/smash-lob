import { beforeEach, describe, expect, it, vi } from "vitest"

const server = vi.hoisted(() => ({ auth: vi.fn(), limit: vi.fn(), result: vi.fn(), updates: [] as unknown[], orFilters: [] as string[], lookup: vi.fn() }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/serverAuth", () => ({ requireAuthenticatedAppUser: server.auth }))
vi.mock("@/lib/serverRateLimit", () => ({ enforceRequestRateLimit: server.limit }))

import { GET, PUT } from "@/app/api/account/handle/route"

// A supabase stand-in: select().eq().maybeSingle() looks a handle up; update().eq().or()?.select().maybeSingle() changes it.
function supabase() {
  const update = (values: unknown) => {
    server.updates.push(values)
    const chain: Record<string, unknown> = {}
    chain.eq = () => chain
    chain.or = (filter: string) => { server.orFilters.push(filter); return chain }
    chain.is = () => chain
    chain.select = () => chain
    chain.maybeSingle = () => server.result()
    return chain
  }
  const select = () => ({ eq: () => ({ maybeSingle: () => server.lookup() }) })
  return { from: () => ({ select, update }) }
}
const actor = (user: Record<string, unknown> = {}) => ({ ok: true, actor: { supabase: supabase(), user: { id: "me", handle: null, handleChangedAt: null, ...user } } })
const get = (handle: string) => GET(new Request(`http://localhost/api/account/handle?handle=${encodeURIComponent(handle)}`))
const put = (body: unknown) => PUT(new Request("http://localhost/api/account/handle", { method: "PUT", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }))

describe("account @username", () => {
  beforeEach(() => {
    server.updates.length = 0
    server.orFilters.length = 0
    server.limit.mockReset().mockResolvedValue(null)
    server.auth.mockReset().mockResolvedValue(actor())
    server.lookup.mockReset().mockResolvedValue({ data: null, error: null })
    server.result.mockReset().mockResolvedValue({ data: { handle: "davo", handle_changed_at: null }, error: null })
  })

  it("is not available without a session", async () => {
    server.auth.mockResolvedValue({ ok: false, status: 401, error: "unauthenticated" })
    expect((await get("davo")).status).toBe(401)
    expect((await put({ handle: "davo" })).status).toBe(401)
    expect(server.updates).toHaveLength(0)
  })

  it("answers only whether a name is free, never who has it", async () => {
    expect(await (await get("davo")).json()).toEqual({ available: true })
    server.lookup.mockResolvedValue({ data: { id: "someone-else" }, error: null })
    expect(await (await get("davo")).json()).toEqual({ available: false, reason: "taken" })
    expect(await (await get("ab")).json()).toEqual({ available: false, reason: "invalid_handle" })
    expect(await (await get("@Admin")).json()).toEqual({ available: false, reason: "reserved_handle" })
  })

  it("is limited in how often it can be asked", async () => {
    server.limit.mockResolvedValue(new Response(null, { status: 429 }))
    expect((await get("davo")).status).toBe(429)
    expect((await put({ handle: "davo" })).status).toBe(429)
    expect(server.updates).toHaveLength(0)
  })

  it("chooses the first one freely", async () => {
    const response = await put({ handle: "@Davo" })
    expect(response.status).toBe(200)
    expect(server.updates).toEqual([{ handle: "davo" }])
  })

  it("does not let an existing one be changed", async () => {
    server.auth.mockResolvedValue(actor({ handle: "old_name" }))
    const locked = await put({ handle: "new_name" })
    expect(locked.status).toBe(403)
    expect(await locked.json()).toEqual({ error: "handle_locked" })
    expect(server.updates).toHaveLength(0)
  })

  it("does not take a second one when two requests race", async () => {
    server.result.mockResolvedValue({ data: null, error: null })
    expect((await put({ handle: "davo" })).status).toBe(403)
  })

  it("refuses a taken, invalid or reserved name", async () => {
    server.result.mockResolvedValue({ data: null, error: { code: "23505" } })
    const taken = await put({ handle: "davo" })
    expect(taken.status).toBe(409)
    expect(await taken.json()).toEqual({ error: "taken" })
    server.updates.length = 0
    expect((await put({ handle: "no" })).status).toBe(400)
    expect((await put({ handle: "admin" })).status).toBe(400)
    expect((await put({})).status).toBe(400)
    expect(server.updates).toHaveLength(0)
  })

  it("does nothing when the name is already the account's", async () => {
    server.auth.mockResolvedValue(actor({ handle: "davo", handleChangedAt: "2026-01-01T00:00:00Z" }))
    const response = await put({ handle: "davo" })
    expect(await response.json()).toEqual({ handle: "davo", handleChangedAt: "2026-01-01T00:00:00Z" })
    expect(server.updates).toHaveLength(0)
  })
})
