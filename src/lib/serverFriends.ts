import "server-only"

import type { AuthenticatedAppUser } from "@/lib/serverAuth"
import { privacyFromRow, PRIVACY_COLUMNS, type AccountPrivacy, type Relation } from "@/lib/accountPrivacy"

type Db = AuthenticatedAppUser["supabase"]

export type PersonSummary = { userId: string; displayName: string; handle: string | null; avatarUrl: string | null }

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// A pair is stored with the lower id first.
export function orderPair(a: string, b: string) {
  return a < b ? { low: a, high: b } : { low: b, high: a }
}

export async function loadRelation(db: Db, me: string, other: string): Promise<Relation> {
  if (me === other) return "self"
  const { low, high } = orderPair(me, other)
  const { data, error } = await db.from("friendships").select("status,requested_by").eq("user_low", low).eq("user_high", high).maybeSingle()
  if (error) throw new Error("friend_relation_failed")
  if (!data) return "none"
  if (data.status === "accepted") return "friend"
  return data.requested_by === me ? "pending_out" : "pending_in"
}

// Blocking works in both directions: neither side can find or ask the other.
export async function isBlockedEitherWay(db: Db, me: string, other: string) {
  const { data, error } = await db.from("user_blocks").select("blocker_id").or(`and(blocker_id.eq.${me},blocked_id.eq.${other}),and(blocker_id.eq.${other},blocked_id.eq.${me})`).limit(1)
  if (error) throw new Error("friend_block_lookup_failed")
  return (data ?? []).length > 0
}

export async function loadFriendIds(db: Db, me: string): Promise<string[]> {
  const { data, error } = await db.from("friendships").select("user_low,user_high").eq("status", "accepted").or(`user_low.eq.${me},user_high.eq.${me}`)
  if (error) throw new Error("friend_list_failed")
  return (data ?? []).map((row) => String(row.user_low === me ? row.user_high : row.user_low))
}

// Friends the person marked as favourite (only their own marks count).
export async function loadFavoriteIds(db: Db, me: string): Promise<Set<string>> {
  const { data, error } = await db.from("friendships").select("user_low,user_high,favorite_low,favorite_high").eq("status", "accepted").or(`user_low.eq.${me},user_high.eq.${me}`)
  if (error) throw new Error("friend_list_failed")
  return new Set((data ?? []).filter((row) => (row.user_low === me ? row.favorite_low : row.favorite_high) === true).map((row) => String(row.user_low === me ? row.user_high : row.user_low)))
}

export async function loadPrivacy(db: Db, userId: string): Promise<AccountPrivacy | null> {
  const { data, error } = await db.from("app_users").select(PRIVACY_COLUMNS).eq("id", userId).maybeSingle()
  if (error) throw new Error("privacy_lookup_failed")
  return data ? privacyFromRow(data as Record<string, unknown>) : null
}

export function summarizePerson(row: Record<string, unknown>): PersonSummary {
  return {
    userId: String(row.id),
    displayName: String(row.display_name ?? "Jugador"),
    handle: typeof row.handle === "string" ? row.handle : null,
    avatarUrl: typeof row.avatar_url === "string" ? row.avatar_url : null,
  }
}

export async function loadPeople(db: Db, ids: string[]): Promise<Map<string, PersonSummary>> {
  if (ids.length === 0) return new Map()
  const { data, error } = await db.from("app_users").select("id,display_name,handle,avatar_url").in("id", ids).is("suspended_at", null)
  if (error) throw new Error("friend_people_failed")
  return new Map((data ?? []).map((row) => [String(row.id), summarizePerson(row)]))
}
