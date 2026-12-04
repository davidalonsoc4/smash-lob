import { describe, expect, it } from "vitest"
import {
  activeMentionQuery,
  applyMention,
  assignMentionHandles,
  assignMentionHandlesByKey,
  findMentionedCandidates,
  mentionHandle,
  mentionSuggestionsFor,
} from "@/lib/chatMentions"

const people = [
  { userId: "u1", displayName: "Álvaro Pérez", handle: "AlvaroPerez" },
  { userId: "u2", displayName: "David", handle: "David" },
  { userId: null, displayName: "Invitado", handle: "Invitado" },
]

describe("chat mentions", () => {
  it("builds typeable handles and keeps repeated names apart", () => {
    expect(mentionHandle("Álvaro Pérez")).toBe("AlvaroPerez")
    expect(mentionHandle("@@")).toBe("Jugador")
    expect(assignMentionHandles(["David", "david", "David"])).toEqual(["David", "david2", "David3"])
  })

  it("gives the same handles whatever order people come in", () => {
    const a = assignMentionHandlesByKey([{ key: "b", name: "David" }, { key: "a", name: "David" }])
    const b = assignMentionHandlesByKey([{ key: "a", name: "David" }, { key: "b", name: "David" }])
    expect([...a.entries()].sort()).toEqual([...b.entries()].sort())
    expect(a.get("a")).toBe("David")
    expect(a.get("b")).toBe("David2")
  })

  it("uses the real account handle and keeps generated ones from clashing with it", () => {
    const handles = assignMentionHandlesByKey([
      { key: "a", name: "Álvaro Ruiz", handle: "alvaro_ruiz" },
      { key: "b", name: "David", handle: "david" },
      { key: "c", name: "David" },
    ])
    expect(handles.get("a")).toBe("alvaro_ruiz")
    expect(handles.get("c")).toBe("David2")
  })

  it("finds linked people other than the sender", () => {
    expect(findMentionedCandidates("hola @alvaroperez y @DAVID y @Invitado", people, "u2").map((item) => item.userId)).toEqual(["u1"])
    expect(findMentionedCandidates("sin menciones", people, "u9")).toEqual([])
  })

  it("suggests while typing and completes the handle", () => {
    expect(activeMentionQuery("hola @da", 8)).toBe("da")
    expect(activeMentionQuery("hola da", 7)).toBeNull()
    expect(mentionSuggestionsFor("da", people, "u1").map((item) => item.handle)).toEqual(["David"])
    expect(mentionSuggestionsFor("", people, "u1").map((item) => item.handle)).toEqual(["David"])
    expect(mentionSuggestionsFor(null, people, "u1")).toEqual([])
    expect(applyMention("hola @da", 8, "David")).toEqual({ text: "hola @David ", cursor: 12 })
    expect(applyMention("hola", 4, "David")).toBeNull()
  })
})
