import { describe, expect, it } from "vitest"
import {
  cleanAccessPin,
  createLeagueLocation,
  createScheduledLeagueLocationValue,
  findLeagueLocationByScheduleLocation,
  normalizeLeagueLocation,
  stripScheduleLocationAccessPin,
} from "@/lib/leagueLocations"

const withPin = createLeagueLocation({ name: "Club Norte", town: "Bilbao", requiresAccessPin: true })!
const withoutPin = createLeagueLocation({ name: "Club Sur", town: "Bilbao" })!

describe("court access PIN", () => {
  it("keeps up to 8 letters or digits", () => {
    expect(cleanAccessPin("12 34-ab")).toBe("1234ab")
    expect(cleanAccessPin("123456789012")).toBe("12345678")
    expect(cleanAccessPin("   ")).toBeNull()
    expect(cleanAccessPin(4821)).toBe("4821")
  })

  it("leaves older and automatic locations without any PIN field", () => {
    expect(withoutPin).not.toHaveProperty("requiresAccessPin")
    expect(normalizeLeagueLocation({ name: "Club Viejo", accessPin: "9999" })).not.toHaveProperty("accessPin")
    expect(JSON.parse(createScheduledLeagueLocationValue(withoutPin, null, "1234"))).not.toHaveProperty("accessPin")
  })

  it("stores the PIN in the schedule only for places that ask for one", () => {
    const stored = createScheduledLeagueLocationValue(withPin, "Pista 1", "ab 12")
    expect(JSON.parse(stored)).toMatchObject({ requiresAccessPin: true, accessPin: "ab12" })
    expect(normalizeLeagueLocation(stored)?.accessPin).toBe("ab12")
    expect(JSON.parse(createScheduledLeagueLocationValue(withPin, null))).not.toHaveProperty("accessPin")
  })

  it("brings the PIN back when the stored schedule is resolved against the catalog", () => {
    const stored = createScheduledLeagueLocationValue(withPin, "Pista 2", "7788")
    const found = findLeagueLocationByScheduleLocation({ locations: [withPin], scheduleLocation: stored })
    expect(found).toMatchObject({ selectedCourt: "Pista 2", accessPin: "7788" })
  })

  it("can hide the PIN of a stored schedule", () => {
    const stored = createScheduledLeagueLocationValue(withPin, null, "7788")
    const hidden = stripScheduleLocationAccessPin(stored)
    expect(hidden).not.toContain("7788")
    expect(JSON.parse(hidden!)).toMatchObject({ name: "Club Norte", requiresAccessPin: true })
    expect(stripScheduleLocationAccessPin("Club de texto")).toBe("Club de texto")
    expect(stripScheduleLocationAccessPin(null)).toBeNull()
  })
})
