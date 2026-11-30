import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"

const rpc = vi.hoisted(() => vi.fn())
vi.mock("@/lib/supabaseServer", () => ({
  createSupabaseServiceClient: () => ({
    rpc: (name: string, args: unknown) => ({ abortSignal: () => rpc(name, args) }),
  }),
}))

async function load() {
  vi.resetModules()
  return import("@/lib/serverRateLimit")
}

function request(address: string) {
  return new Request("https://pre.smashandlob.com/api/suggestions", {
    method: "POST",
    headers: { "x-forwarded-for": address },
  })
}

const answer = (hit_count: number, ttl_ms = 30_000) => ({ data: [{ hit_count, ttl_ms }], error: null })

describe("shared database rate limit", () => {
  beforeEach(() => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "")
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "")
    rpc.mockReset()
    vi.spyOn(console, "warn").mockImplementation(() => {})
  })

  it("blocks on the count shared by all instances", async () => {
    const { enforceRequestRateLimit } = await load()
    rpc.mockResolvedValue(answer(5, 28_000))
    const response = await enforceRequestRateLimit({ request: request("203.0.113.80"), scope: randomUUID(), limit: 4, windowMs: 60_000 })
    expect(response?.status).toBe(429)
    expect(response?.headers.get("Retry-After")).toBe("28")
    expect(response?.headers.get("X-Smash-Lob-RateLimit-Backend")).toBe("database")
  })

  it("sends only a keyed hash, never the address", async () => {
    const { enforceRequestRateLimit } = await load()
    rpc.mockResolvedValue(answer(1))
    await expect(enforceRequestRateLimit({ request: request("203.0.113.81"), scope: "scope", limit: 4, windowMs: 60_000 })).resolves.toBeNull()
    expect(rpc).toHaveBeenCalledWith("server_consume_rate_limit", { p_key: expect.stringMatching(/^[0-9a-f]{64}$/), p_window_ms: 60_000 })
    expect(JSON.stringify(rpc.mock.calls)).not.toContain("203.0.113.81")
  })

  it("refuses a client over the local limit without asking the database again", async () => {
    const { enforceRequestRateLimit } = await load()
    rpc.mockResolvedValue(answer(1))
    const options = { request: request("203.0.113.82"), scope: randomUUID(), limit: 1, windowMs: 60_000 }
    await enforceRequestRateLimit(options)
    const response = await enforceRequestRateLimit(options)
    expect(response?.status).toBe(429)
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it("keeps limiting in memory and pauses retries while the migration is missing", async () => {
    const { enforceRequestRateLimit, isDistributedRateLimitAvailable } = await load()
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } })
    const options = { request: request("203.0.113.83"), scope: randomUUID(), limit: 2, windowMs: 60_000 }
    await expect(enforceRequestRateLimit(options)).resolves.toBeNull()
    await expect(enforceRequestRateLimit(options)).resolves.toBeNull()
    expect((await enforceRequestRateLimit(options))?.headers.get("X-Smash-Lob-RateLimit-Backend")).toBe("memory")
    expect(rpc).toHaveBeenCalledTimes(1)
    await expect(isDistributedRateLimitAvailable()).resolves.toBe(false)
  })

  it("never fails a request when the database throws", async () => {
    const { enforceRequestRateLimit } = await load()
    rpc.mockRejectedValue(new Error("timeout"))
    await expect(enforceRequestRateLimit({ request: request("203.0.113.84"), scope: randomUUID(), limit: 2, windowMs: 60_000 })).resolves.toBeNull()
  })

  it("reports the shared counter in health once it answers", async () => {
    const { isDistributedRateLimitAvailable } = await load()
    rpc.mockResolvedValue(answer(1, 1_000))
    await expect(isDistributedRateLimitAvailable(1_000_000)).resolves.toBe(true)
    await expect(isDistributedRateLimitAvailable(1_030_000)).resolves.toBe(true)
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it("keeps the counter closed to browser roles", () => {
    const sql = readFileSync("supabase/migrations/20261130100000_shared_request_rate_limit.sql", "utf8")
    expect(sql).toContain("alter table public.request_rate_limits enable row level security")
    expect(sql).toContain("revoke all on table public.request_rate_limits from public, anon, authenticated")
    expect(sql).toContain("revoke all on function public.server_consume_rate_limit(text, integer) from public, anon, authenticated")
    expect(sql).toContain("grant execute on function public.server_consume_rate_limit(text, integer) to service_role")
  })
})
