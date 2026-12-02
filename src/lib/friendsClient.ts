import type { Relation } from "@/lib/accountPrivacy"

export type FriendPerson = { userId: string; displayName: string; handle: string | null; avatarUrl: string | null; favorite?: boolean }
export type FoundPerson = FriendPerson & { relation: Relation; canRequest: boolean }
export type FriendsOverview = { friends: FriendPerson[]; incoming: FriendPerson[]; outgoing: FriendPerson[]; blocked: FriendPerson[] }

export const personCardPath = (userId: string) => `/personal-matches/player/${encodeURIComponent(userId)}`

type Step = { relation?: Relation; blocked?: boolean; error?: string }

async function send(url: string, method: string, body?: unknown): Promise<{ ok: boolean; result: Step | null }> {
  try {
    const response = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, cache: "no-store" })
    return { ok: response.ok, result: (await response.json().catch(() => null)) as Step | null }
  } catch {
    return { ok: false, result: null }
  }
}

export const requestFriend = (userId: string) => send("/api/friends", "POST", { userId })
export const answerFriend = (userId: string, action: "accept" | "decline" | "block" | "unblock" | "favorite" | "unfavorite") => send(`/api/friends/${encodeURIComponent(userId)}`, "PATCH", { action })
export const removeFriend = (userId: string) => send(`/api/friends/${encodeURIComponent(userId)}`, "DELETE")
