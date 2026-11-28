import { readFile } from "node:fs/promises"
import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { loadChatReactions, parseChatReaction } from "@/lib/serverChatReactions"

const database = (rows: unknown[] | null) => ({ from: () => ({ select: () => ({ in: async () => (rows ? { data: rows, error: null } : { data: null, error: { message: "missing" } }) }) }) }) as unknown as Parameters<typeof loadChatReactions>[0]

describe("reactions of the match and friendly chats", () => {
  it("counts each reaction per message and marks the viewer's own", async () => {
    const result = await loadChatReactions(database([
      { message_id: "a", user_id: "me", reaction: "fire" },
      { message_id: "a", user_id: "other", reaction: "ball" },
      { message_id: "a", user_id: "third", reaction: "ball" },
      { message_id: "b", user_id: "other", reaction: "unknown" },
    ]), "match_chat_reactions", ["a", "b"], "me")
    expect(result?.get("a")).toEqual([{ key: "ball", count: 2, mine: false }, { key: "fire", count: 1, mine: true }])
    expect(result?.get("b")).toBeUndefined()
  })

  it("says so when they cannot be read, so the chat can load without them", async () => {
    expect(await loadChatReactions(database(null), "personal_match_chat_reactions", ["a"], "me")).toBeNull()
  })

  it("accepts a known reaction or null (withdraw) and nothing else", () => {
    expect(parseChatReaction({ messageId: "a", reaction: "heart" })).toEqual({ messageId: "a", reaction: "heart" })
    expect(parseChatReaction({ messageId: "a", reaction: null })).toEqual({ messageId: "a", reaction: null })
    expect(parseChatReaction({ messageId: "a", reaction: "poop" })).toBeNull()
    expect(parseChatReaction({ messageId: "a" })).toBeNull()
    expect(parseChatReaction(null)).toBeNull()
  })

  it("keeps the tables closed to clients and checks the match before writing", async () => {
    const sql = await readFile("supabase/migrations/20261128100000_match_chat_reactions.sql", "utf8")
    for (const table of ["match_chat_reactions", "personal_match_chat_reactions"]) {
      expect(sql).toContain(`alter table public.${table} enable row level security`)
      expect(sql).toContain(`revoke all on public.${table} from public, anon, authenticated`)
    }
    const league = await readFile("src/app/api/matches/[matchId]/chat/route.ts", "utf8")
    expect(league).toContain('.eq("id", input.messageId).eq("match_id", matchId)')
    expect(league).toContain("seasonReadOnly || isMatchChatReadOnly(match)")
    const friendly = await readFile("src/app/api/personal-matches/[id]/chat/route.ts", "utf8")
    expect(friendly).toContain('.eq("match_id", match.id)')
  })
})
