import { NextResponse } from "next/server"
import { requireAuthenticatedAppUser } from "@/lib/serverAuth"
import { parseJsonBody } from "@/lib/serverRequest"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"
import { handleProblem, normalizeHandle } from "@/lib/accountHandle"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Whether a @username can be taken by the signed-in account. Only "free or not" is answered, never who owns it.
export async function GET(request: Request) {
  const rateLimited = await enforceRequestRateLimit({ request, scope: "account_handle_check", limit: 40, windowMs: 60_000 })
  if (rateLimited) return rateLimited
  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) return NextResponse.json({ error: authResult.error }, { status: authResult.status })

  const handle = normalizeHandle(new URL(request.url).searchParams.get("handle"))
  const problem = handleProblem(handle)
  if (problem) return NextResponse.json({ available: false, reason: problem })
  if (handle === authResult.actor.user.handle) return NextResponse.json({ available: true, own: true })

  const { data, error } = await authResult.actor.supabase.from("app_users").select("id").eq("handle", handle).maybeSingle()
  if (error) return NextResponse.json({ error: "handle_lookup_failed" }, { status: 500 })
  return NextResponse.json(data ? { available: false, reason: "taken" } : { available: true })
}

// Chooses the @username. It is chosen once and then stays: changing it later is not offered (for now).
export async function PUT(request: Request) {
  const rateLimited = await enforceRequestRateLimit({ request, scope: "account_handle_update", limit: 10, windowMs: 60_000 })
  if (rateLimited) return rateLimited
  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) return NextResponse.json({ error: authResult.error }, { status: authResult.status })

  const body = await parseJsonBody<{ handle?: unknown }>(request)
  const handle = normalizeHandle(body?.handle)
  const problem = handleProblem(handle)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })

  const { user, supabase } = authResult.actor
  if (handle === user.handle) return NextResponse.json({ handle, handleChangedAt: user.handleChangedAt })
  if (user.handle !== null) return NextResponse.json({ error: "handle_locked" }, { status: 403 })

  // Only an account that still has none can take one, so two requests at once cannot replace it.
  const { data, error } = await supabase.from("app_users").update({ handle }).eq("id", user.id).is("handle", null).select("handle,handle_changed_at").maybeSingle()

  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: "taken" }, { status: 409 })
    return NextResponse.json({ error: "handle_update_failed" }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: "handle_locked" }, { status: 403 })
  return NextResponse.json({ handle: data.handle, handleChangedAt: data.handle_changed_at })
}
