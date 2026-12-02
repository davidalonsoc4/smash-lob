import { describe, expect, it } from "vitest"
import { decodeProfileShortId, encodeProfileShortId } from "@/lib/profileShortLink"

const id = "a640ec63-e007-4a40-8291-05a9e610f6f6"

describe("profile short link", () => {
  it("shrinks a user id to 22 url-safe characters and back", () => {
    const short = encodeProfileShortId(id)
    expect(short).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(decodeProfileShortId(short!)).toBe(id)
  })

  it("round-trips ids whose bytes need the url-safe alphabet", () => {
    for (const value of ["ffffffff-ffff-4fff-bfff-ffffffffffff", "00000000-0000-4000-8000-000000000000", "fbef3eff-be3e-4fbe-bbef-3efbef3efbef"]) {
      expect(decodeProfileShortId(encodeProfileShortId(value)!)).toBe(value)
    }
  })

  it("refuses anything that is not a user id", () => {
    expect(encodeProfileShortId("not-a-uuid")).toBeNull()
    expect(decodeProfileShortId("short")).toBeNull()
    expect(decodeProfileShortId("////////////////////// ")).toBeNull()
  })
})
