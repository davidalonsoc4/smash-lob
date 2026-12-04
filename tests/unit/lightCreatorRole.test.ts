import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { canCreateTournaments } from "@/lib/tournamentPermissions"
import { getLightCreatorSeasonViolation } from "@/lib/lightCreatorLimits"

describe("Light Creator role", () => {
  it("never creates tournaments, while full creators and superusers do", () => {
    expect(canCreateTournaments({ canCreateLeagues: true, isLightCreator: true })).toBe(false)
    expect(canCreateTournaments({ canCreateLeagues: true, isLightCreator: false })).toBe(true)
    expect(canCreateTournaments({ isSuperuser: true })).toBe(true)
    expect(canCreateTournaments({ canCreateLeagues: false })).toBe(false)
  })

  it("accepts the closed season profile and rejects what is blocked", () => {
    const allowed = { roundWindowMode: "none", registrationFeeEnabled: false, organizationBallsAssigned: false, mvpSystem: "automatic" }
    expect(getLightCreatorSeasonViolation(allowed)).toBeNull()
    expect(getLightCreatorSeasonViolation({ ...allowed, mvpSystem: "none" })).toBeNull()
    expect(getLightCreatorSeasonViolation({ ...allowed, roundWindowMode: "fixed-days" })).toBe("date_margins_not_allowed")
    expect(getLightCreatorSeasonViolation({ ...allowed, registrationFeeEnabled: true })).toBe("registration_fee_not_allowed")
    expect(getLightCreatorSeasonViolation({ ...allowed, organizationBallsAssigned: true })).toBe("balls_not_allowed")
    expect(getLightCreatorSeasonViolation({ ...allowed, scheduleMode: "single" })).toBeNull()
    expect(getLightCreatorSeasonViolation({ ...allowed, scheduleMode: "double" })).toBe("season_length_not_allowed")
    expect(getLightCreatorSeasonViolation({ ...allowed, scheduleMode: "extended" })).toBe("season_length_not_allowed")
    expect(getLightCreatorSeasonViolation({ ...allowed, mvpSystem: "voting" })).toBe("mvp_system_not_allowed")
    expect(getLightCreatorSeasonViolation({ ...allowed, mvpSystem: "automatic_advanced" })).toBe("mvp_system_not_allowed")
  })
})
