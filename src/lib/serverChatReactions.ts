import "server-only"

import { isLeagueChatReactionKey, sortLeagueChatReactions, type LeagueChatReaction, type LeagueChatReactionKey } from "@/lib/leagueChatReactions"
import type { ServerLeagueActor } from "@/lib/serverLeagueAccess"

/** Reactions of the match chats (league match and friendly). The caller must have checked that the person plays that match. */
export type MatchChatReactionTable = "match_chat_reactions" | "personal_match_chat_reactions"
type Db = ServerLeagueActor["supabase"]

/** How many people picked each reaction on each message and whether the viewer is one of them. Null when it cannot be read. */
export async function loadChatReactions(db: Db, table: MatchChatReactionTable, messageIds: string[], userId: string) {
  const byMessage = new Map<string, LeagueChatReaction[]>()
  if (!messageIds.length) return byMessage
  const result = await db.from(table).select("message_id,user_id,reaction").in("message_id", messageIds)
  if (result.error) return null
  for (const row of result.data ?? []) {
    if (!isLeagueChatReactionKey(row.reaction)) continue
    const messageId = String(row.message_id)
    const list = byMessage.get(messageId) ?? []
    const found = list.find((item) => item.key === row.reaction)
    const mine = String(row.user_id) === userId
    if (found) { found.count += 1; found.mine ||= mine }
    else list.push({ key: row.reaction, count: 1, mine })
    byMessage.set(messageId, list)
  }
  for (const [messageId, list] of byMessage) byMessage.set(messageId, sortLeagueChatReactions(list))
  return byMessage
}

/** One reaction per person and message: a new one replaces it, null withdraws it. Returns false when it cannot be saved. */
export async function saveChatReaction(db: Db, table: MatchChatReactionTable, messageId: string, userId: string, reaction: LeagueChatReactionKey | null) {
  const result = reaction === null
    ? await db.from(table).delete().eq("message_id", messageId).eq("user_id", userId)
    : await db.from(table).upsert({ message_id: messageId, user_id: userId, reaction, reacted_at: new Date().toISOString() }, { onConflict: "message_id,user_id" })
  return !result.error
}

/** The body of a reaction request, or null when it is not valid. */
export function parseChatReaction(input: { messageId?: unknown; reaction?: unknown } | null) {
  const messageId = typeof input?.messageId === "string" ? input.messageId : ""
  if (!messageId) return null
  if (input?.reaction === null) return { messageId, reaction: null }
  return isLeagueChatReactionKey(input?.reaction) ? { messageId, reaction: input.reaction } : null
}
