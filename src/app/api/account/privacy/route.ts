import { NextResponse } from "next/server"
import { requireAuthenticatedAppUser } from "@/lib/serverAuth"
import { parseJsonBody } from "@/lib/serverRequest"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"
import { parsePrivacy, privacyToRow } from "@/lib/accountPrivacy"
import { loadPrivacy } from "@/lib/serverFriends"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) return NextResponse.json({ error: authResult.error }, { status: authResult.status })
  try {
    const privacy = await loadPrivacy(authResult.actor.supabase, authResult.actor.user.id)
    return privacy ? NextResponse.json({ privacy }) : NextResponse.json({ error: "not_found" }, { status: 404 })
  } catch {
    return NextResponse.json({ error: "privacy_lookup_failed" }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const rateLimited = await enforceRequestRateLimit({ request, scope: "account_privacy_update", limit: 30, windowMs: 60_000 })
  if (rateLimited) return rateLimited
  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) return NextResponse.json({ error: authResult.error }, { status: authResult.status })

  const privacy = parsePrivacy(await parseJsonBody<unknown>(request))
  if (!privacy) return NextResponse.json({ error: "invalid_privacy" }, { status: 400 })
  const { error } = await authResult.actor.supabase.from("app_users").update(privacyToRow(privacy)).eq("id", authResult.actor.user.id)
  if (error) return NextResponse.json({ error: "privacy_update_failed" }, { status: 500 })
  return NextResponse.json({ privacy })
}
