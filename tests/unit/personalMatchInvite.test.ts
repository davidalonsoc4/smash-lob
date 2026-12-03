import { describe, expect, it } from "vitest"
import { PERSONAL_MATCH_INVITE_TOKEN_PATTERN } from "@/lib/personalMatchInvite"
import { getPendingAccessIntentKind, normalizePendingAccessDestination } from "@/lib/pendingAccessIntent"

describe("invitation link of a person without an account", () => {
  it("only accepts 22-character url-safe tokens", () => {
    expect(PERSONAL_MATCH_INVITE_TOKEN_PATTERN.test("abcdefghijklmnopqrstuv")).toBe(true)
    expect(PERSONAL_MATCH_INVITE_TOKEN_PATTERN.test("abcdefghij_klmn-pqrstu")).toBe(true)
    for (const bad of ["", "short", "abcdefghijklmnopqrstuvw", "abcdefghijklmnopqrst../", "abcdefghijklmnopqrst u"]) expect(PERSONAL_MATCH_INVITE_TOKEN_PATTERN.test(bad)).toBe(false)
  })

  it("is remembered through sign-in like the other invitations", () => {
    expect(normalizePendingAccessDestination("/friendly-invite/abcdefghijklmnopqrstuv")).toBe("/friendly-invite/abcdefghijklmnopqrstuv")
    expect(getPendingAccessIntentKind("/friendly-invite/abcdefghijklmnopqrstuv")).toBe("friendly-invite")
    expect(normalizePendingAccessDestination("/friendly-invite/a/b")).toBeNull()
    expect(normalizePendingAccessDestination("https://evil.example/friendly-invite/abcdefghijklmnopqrstuv")).toBeNull()
  })
})
