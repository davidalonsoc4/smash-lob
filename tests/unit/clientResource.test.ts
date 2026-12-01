import { afterEach, describe, expect, it, vi } from "vitest"
import { preloadResource, readResource } from "@/lib/clientResource"
import { packImages, unpackImages } from "@/lib/playerProfileData"

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe("client resource cache", () => {
  it("asks once for the same address while it is being read", async () => {
    const request = vi.fn(async () => answer({ value: 1 }))
    vi.stubGlobal("fetch", request)
    const results = await Promise.all([readResource("/once"), readResource("/once")])
    expect(results).toEqual([{ value: 1 }, { value: 1 }])
    expect(request).toHaveBeenCalledTimes(1)
  })

  it("keeps what it knew through a failure and forgets it after a refusal", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer({ value: 1 })))
    await readResource("/kept")
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline") }))
    expect(await readResource("/kept")).toEqual({ value: 1 })
    vi.stubGlobal("fetch", vi.fn(async () => answer({ error: "busy" }, 503)))
    expect(await readResource("/kept")).toEqual({ value: 1 })
    vi.stubGlobal("fetch", vi.fn(async () => answer({ error: "forbidden" }, 403)))
    expect(await readResource("/kept")).toBeNull()
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline") }))
    expect(await readResource("/kept")).toBeNull()
  })

  it("does not preload again an answer read a moment ago", async () => {
    vi.useFakeTimers({ now: 0 })
    const request = vi.fn(async () => answer({ value: 1 }))
    vi.stubGlobal("fetch", request)
    await readResource("/fresh")
    preloadResource("/fresh")
    expect(request).toHaveBeenCalledTimes(1)
    vi.setSystemTime(61_000)
    preloadResource("/fresh")
    expect(request).toHaveBeenCalledTimes(2)
  })
})

describe("photos stored as text in a card", () => {
  it("travel once and come back where they were", () => {
    const photo = "data:image/png;base64,AAAA"
    const value = { player: { avatarUrl: photo }, items: [{ avatarUrl: photo }, { avatarUrl: "https://example.test/a.png" }, { avatarUrl: null }] }
    const packed = packImages(value)
    expect(packed.images).toEqual([photo])
    expect(JSON.stringify(packed).split(photo)).toHaveLength(2)
    expect(unpackImages(JSON.parse(JSON.stringify(packed)))).toEqual(value)
  })
})
