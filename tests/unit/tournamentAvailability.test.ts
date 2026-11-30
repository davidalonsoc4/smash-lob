import { afterEach, describe, expect, it, vi } from "vitest"
import { areTournamentsEnabled } from "@/lib/tournamentAvailability"

afterEach(() => vi.unstubAllEnvs())
describe("tournament release availability", () => {
  it.each(["https://smashandlob.com", "https://www.smashandlob.com", "https://pre.smashandlob.com", "http://localhost:3100"])("opens tournaments in %s", (origin) => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", origin)
    expect(areTournamentsEnabled()).toBe(true)
  })
})
