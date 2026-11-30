import { afterEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { proxy } from "@/proxy"
afterEach(() => vi.unstubAllEnvs())
describe("tournament route boundary", () => {
  const paths = ["/tournaments", "/tournaments/new", "/tournaments/fixture/calendar", "/api/tournaments", "/api/tournaments/fixture/start", "/tournament-invite/fixture", "/api/tournament-invites/fixture/claim", "/settings/sounds"]
  // Opening them only lets the request through: each page and API still checks the account.
  it.each(paths)("lets %s through in production and PRE", (path) => {
    for (const origin of ["https://smashandlob.com", "https://pre.smashandlob.com"]) {
      vi.stubEnv("NEXT_PUBLIC_APP_URL", origin)
      expect(proxy(new NextRequest(`${origin}${path}`)).headers.get("x-middleware-next")).toBe("1")
    }
  })
  it("keeps the phone test screen out of production", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://smashandlob.com")
    expect(proxy(new NextRequest("https://smashandlob.com/experimental/timer-lab", { headers: { "x-forwarded-host": "pre.smashandlob.com" } })).status).toBe(404)
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://pre.smashandlob.com")
    expect(proxy(new NextRequest("https://pre.smashandlob.com/experimental/timer-lab")).headers.get("x-middleware-next")).toBe("1")
  })
})
