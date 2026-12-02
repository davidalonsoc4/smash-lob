import { NextResponse } from "next/server"
import { requireAuthenticatedAppUser } from "@/lib/serverAuth"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"
import { handleProblem, normalizeHandle } from "@/lib/accountHandle"
import { privacyFromRow, PRIVACY_COLUMNS } from "@/lib/accountPrivacy"
import { isBlockedEitherWay, loadRelation, summarizePerson } from "@/lib/serverFriends"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Finds one person by their exact @username. There is no listing and no partial match, and a person who is hidden,
// blocked, suspended or does not exist all answer the same: nobody.
export async function GET(request: Request) {
  const rateLimited = await enforceRequestRateLimit({ request, scope: "people_search", limit: 30, windowMs: 60_000 })
  if (rateLimited) return rateLimited
  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) return NextResponse.json({ error: authResult.error }, { status: authResult.status })

  const handle = normalizeHandle(new URL(request.url).searchParams.get("handle"))
  if (handleProblem(handle) === "invalid_handle") return NextResponse.json({ person: null })

  const { supabase, user } = authResult.actor
  try {
    const { data, error } = await supabase.from("app_users").select(`id,display_name,handle,avatar_url,suspended_at,${PRIVACY_COLUMNS}`).eq("handle", handle).maybeSingle()
    if (error) return NextResponse.json({ error: "people_search_failed" }, { status: 500 })
    if (!data || data.suspended_at) return NextResponse.json({ person: null })

    const person = summarizePerson(data)
    if (person.userId === user.id) return NextResponse.json({ person: { ...person, relation: "self", canRequest: false } })
    if (await isBlockedEitherWay(supabase, user.id, person.userId)) return NextResponse.json({ person: null })

    const relation = await loadRelation(supabase, user.id, person.userId)
    const privacy = privacyFromRow(data as Record<string, unknown>)
    // The superuser sees everyone, in case something goes wrong; friends already know each other.
    if (privacy.find === "hidden" && relation !== "friend" && !user.isSuperuser) return NextResponse.json({ person: null })
    return NextResponse.json({ person: { ...person, relation, canRequest: relation === "none" && privacy.friendRequests === "everyone" } })
  } catch {
    return NextResponse.json({ error: "people_search_failed" }, { status: 500 })
  }
}
