import { NextResponse } from "next/server"
import { requireAuthenticatedAppUser } from "@/lib/serverAuth"
import { parseJsonBody } from "@/lib/serverRequest"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"
import { loadRelation, orderPair, UUID_PATTERN } from "@/lib/serverFriends"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Context = { params: Promise<{ userId: string }> }

async function start(request: Request, context: Context) {
  const rateLimited = await enforceRequestRateLimit({ request, scope: "friend_update", limit: 40, windowMs: 60_000 })
  if (rateLimited) return { response: rateLimited } as const
  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) return { response: NextResponse.json({ error: authResult.error }, { status: authResult.status }) } as const
  const { userId } = await context.params
  if (!UUID_PATTERN.test(userId) || userId === authResult.actor.user.id) return { response: NextResponse.json({ error: "invalid_user" }, { status: 400 }) } as const
  return { actor: authResult.actor, other: userId } as const
}

// accept / decline an incoming request, block / unblock a person. Blocking also ends any friendship or request.
export async function PATCH(request: Request, context: Context): Promise<Response> {
  const started = await start(request, context)
  if (started.response) return started.response
  const { actor, other } = started
  const { supabase, user } = actor
  const body = await parseJsonBody<{ action?: unknown }>(request)
  const { low, high } = orderPair(user.id, other)
  try {
    if (body?.action === "accept" || body?.action === "decline") {
      if ((await loadRelation(supabase, user.id, other)) !== "pending_in") return NextResponse.json({ error: "no_request" }, { status: 404 })
      const result = body.action === "accept"
        ? await supabase.from("friendships").update({ status: "accepted", responded_at: new Date().toISOString() }).eq("user_low", low).eq("user_high", high).eq("status", "pending")
        : await supabase.from("friendships").delete().eq("user_low", low).eq("user_high", high).eq("status", "pending")
      if (result.error) return NextResponse.json({ error: "friend_update_failed" }, { status: 500 })
      return NextResponse.json({ relation: body.action === "accept" ? "friend" : "none" })
    }
    if (body?.action === "favorite" || body?.action === "unfavorite") {
      if ((await loadRelation(supabase, user.id, other)) !== "friend") return NextResponse.json({ error: "not_friends" }, { status: 404 })
      const favorite = body.action === "favorite"
      const result = await supabase.from("friendships").update(user.id === low ? { favorite_low: favorite } : { favorite_high: favorite }).eq("user_low", low).eq("user_high", high).eq("status", "accepted")
      if (result.error) return NextResponse.json({ error: "friend_update_failed" }, { status: 500 })
      return NextResponse.json({ relation: "friend", favorite })
    }
    if (body?.action === "block") {
      const target = await supabase.from("app_users").select("id").eq("id", other).maybeSingle()
      if (target.error || !target.data) return NextResponse.json({ error: "not_found" }, { status: 404 })
      const blocked = await supabase.from("user_blocks").upsert({ blocker_id: user.id, blocked_id: other }, { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true })
      if (blocked.error) return NextResponse.json({ error: "friend_update_failed" }, { status: 500 })
      const removed = await supabase.from("friendships").delete().eq("user_low", low).eq("user_high", high)
      if (removed.error) return NextResponse.json({ error: "friend_update_failed" }, { status: 500 })
      return NextResponse.json({ relation: "none", blocked: true })
    }
    if (body?.action === "unblock") {
      const result = await supabase.from("user_blocks").delete().eq("blocker_id", user.id).eq("blocked_id", other)
      if (result.error) return NextResponse.json({ error: "friend_update_failed" }, { status: 500 })
      return NextResponse.json({ relation: "none", blocked: false })
    }
    return NextResponse.json({ error: "invalid_action" }, { status: 400 })
  } catch {
    return NextResponse.json({ error: "friend_update_failed" }, { status: 500 })
  }
}

// Removes a friend or withdraws a request you sent.
export async function DELETE(request: Request, context: Context): Promise<Response> {
  const started = await start(request, context)
  if (started.response) return started.response
  const { actor, other } = started
  const { low, high } = orderPair(actor.user.id, other)
  const { error } = await actor.supabase.from("friendships").delete().eq("user_low", low).eq("user_high", high)
  if (error) return NextResponse.json({ error: "friend_update_failed" }, { status: 500 })
  return NextResponse.json({ relation: "none" })
}
