import { NextResponse } from "next/server"
import { requireAuthenticatedAppUser } from "@/lib/serverAuth"
import { parseJsonBody } from "@/lib/serverRequest"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"
import { privacyFromRow, PRIVACY_COLUMNS } from "@/lib/accountPrivacy"
import { isBlockedEitherWay, loadPeople, loadRelation, orderPair, UUID_PATTERN } from "@/lib/serverFriends"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Friends, the requests waiting for an answer in both directions, and the people blocked.
export async function GET() {
  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) return NextResponse.json({ error: authResult.error }, { status: authResult.status })
  const { supabase, user } = authResult.actor
  try {
    const [pairs, blocks] = await Promise.all([
      supabase.from("friendships").select("user_low,user_high,requested_by,status,created_at,favorite_low,favorite_high").or(`user_low.eq.${user.id},user_high.eq.${user.id}`),
      supabase.from("user_blocks").select("blocked_id").eq("blocker_id", user.id),
    ])
    if (pairs.error || blocks.error) return NextResponse.json({ error: "friends_lookup_failed" }, { status: 500 })
    const rows = (pairs.data ?? []).map((row) => ({ other: String(row.user_low === user.id ? row.user_high : row.user_low), requestedByMe: row.requested_by === user.id, status: String(row.status), favorite: (row.user_low === user.id ? row.favorite_low : row.favorite_high) === true }))
    const blockedIds = (blocks.data ?? []).map((row) => String(row.blocked_id))
    const people = await loadPeople(supabase, [...rows.map((row) => row.other), ...blockedIds])
    const pick = (predicate: (row: (typeof rows)[number]) => boolean) => rows.filter(predicate).flatMap((row) => { const person = people.get(row.other); return person ? [person] : [] })
    return NextResponse.json({
      friends: rows.filter((row) => row.status === "accepted").flatMap((row) => { const person = people.get(row.other); return person ? [{ ...person, favorite: row.favorite }] : [] }),
      incoming: pick((row) => row.status === "pending" && !row.requestedByMe),
      outgoing: pick((row) => row.status === "pending" && row.requestedByMe),
      blocked: blockedIds.flatMap((id) => { const person = people.get(id); return person ? [person] : [] }),
    })
  } catch {
    return NextResponse.json({ error: "friends_lookup_failed" }, { status: 500 })
  }
}

// Sends a friend request. If the other person had already asked, both become friends.
export async function POST(request: Request) {
  const rateLimited = await enforceRequestRateLimit({ request, scope: "friend_request", limit: 20, windowMs: 60_000 })
  if (rateLimited) return rateLimited
  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) return NextResponse.json({ error: authResult.error }, { status: authResult.status })

  const body = await parseJsonBody<{ userId?: unknown }>(request)
  const target = typeof body?.userId === "string" ? body.userId : ""
  const { supabase, user } = authResult.actor
  if (!UUID_PATTERN.test(target) || target === user.id) return NextResponse.json({ error: "invalid_user" }, { status: 400 })

  try {
    const { data, error } = await supabase.from("app_users").select(`id,suspended_at,${PRIVACY_COLUMNS}`).eq("id", target).maybeSingle()
    if (error) return NextResponse.json({ error: "friend_request_failed" }, { status: 500 })
    // Same answer for someone who does not exist, is suspended or has blocked you: nobody to ask.
    if (!data || data.suspended_at || (await isBlockedEitherWay(supabase, user.id, target))) return NextResponse.json({ error: "not_found" }, { status: 404 })

    const relation = await loadRelation(supabase, user.id, target)
    if (relation === "friend" || relation === "pending_out") return NextResponse.json({ relation })
    const { low, high } = orderPair(user.id, target)
    if (relation === "pending_in") {
      const accepted = await supabase.from("friendships").update({ status: "accepted", responded_at: new Date().toISOString() }).eq("user_low", low).eq("user_high", high)
      if (accepted.error) return NextResponse.json({ error: "friend_request_failed" }, { status: 500 })
      return NextResponse.json({ relation: "friend" })
    }
    if (privacyFromRow(data as Record<string, unknown>).friendRequests === "nobody") return NextResponse.json({ error: "requests_closed" }, { status: 403 })
    const created = await supabase.from("friendships").insert({ user_low: low, user_high: high, requested_by: user.id, status: "pending" })
    // Two people asking each other at the same moment: the pair already exists.
    if (created.error && created.error.code !== "23505") return NextResponse.json({ error: "friend_request_failed" }, { status: 500 })
    return NextResponse.json({ relation: "pending_out" })
  } catch {
    return NextResponse.json({ error: "friend_request_failed" }, { status: 500 })
  }
}
