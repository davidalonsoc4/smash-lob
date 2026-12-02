import { describe, expect, it } from "vitest"
import { DEFAULT_PRIVACY, levelAllows, parsePrivacy, privacyFromRow } from "@/lib/accountPrivacy"

describe("account privacy", () => {
  it("starts open: findable, open to friend requests and everything visible", () => {
    expect(privacyFromRow(null)).toEqual(DEFAULT_PRIVACY)
    expect(DEFAULT_PRIVACY).toMatchObject({ find: "everyone", friendRequests: "everyone", stats: "public", friendlies: "public", leagueMatches: "public", leagues: "public" })
  })

  it("falls back to the stricter value for anything unknown", () => {
    expect(privacyFromRow({ privacy_stats: "everything", privacy_friendlies: 3 })).toMatchObject({ stats: "private", friendlies: "private" })
    expect(privacyFromRow({ privacy_find: "hidden", privacy_friend_requests: "nobody" })).toMatchObject({ find: "hidden", friendRequests: "nobody" })
  })

  it("rejects incomplete or unknown settings instead of loosening them", () => {
    const valid = { find: "hidden", friendRequests: "nobody", stats: "friends", friendlies: "public", leagueMatches: "private", leagues: "private" }
    expect(parsePrivacy(valid)).toEqual(valid)
    expect(parsePrivacy({ ...valid, stats: "all" })).toBeNull()
    expect(parsePrivacy({ ...valid, find: undefined })).toBeNull()
    expect(parsePrivacy(null)).toBeNull()
    expect(parsePrivacy("public")).toBeNull()
  })

  it("lets each relation see only what its level allows", () => {
    expect(levelAllows("private", "none")).toBe(false)
    expect(levelAllows("private", "friend")).toBe(false)
    expect(levelAllows("private", "self")).toBe(true)
    expect(levelAllows("friends", "friend")).toBe(true)
    expect(levelAllows("friends", "pending_in")).toBe(false)
    expect(levelAllows("public", "none")).toBe(true)
  })
})
