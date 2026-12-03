import { randomBytes } from "node:crypto"
import { NextResponse } from "next/server"
import { getPersonalMatchInviteUrl } from "@/lib/personalMatchInvite"
import { requireAuthenticatedAppUser } from "@/lib/serverAuth"
import { isExternalParticipant, participantKey } from "@/lib/serverPersonalMatchInvites"
import { loadManageablePersonalMatch } from "@/lib/serverPersonalMatches"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"
import { validateUuid } from "@/lib/serverRequest"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * Returns the open invitation link of a person of a friendly who has no account yet, creating it on first use.
 * Only whoever can edit the match (the creator and linked participants) can get it.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const rateLimited = await enforceRequestRateLimit({ request, scope: "personal_match_invite_create", limit: 20, windowMs: 60_000 })
  if (rateLimited) return rateLimited

  const { id } = await params
  const matchId = validateUuid(id)
  if (!matchId) return NextResponse.json({ error: "invalid_personal_match_id" }, { status: 400 })

  const body = (await request.json().catch(() => null)) as { personKey?: unknown } | null
  const personKey = typeof body?.personKey === "string" ? body.personKey.trim() : ""
  if (!personKey.startsWith("external:") || personKey.length > 80) {
    return NextResponse.json({ error: "invalid_person_key" }, { status: 400 })
  }

  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) return NextResponse.json({ error: authResult.error }, { status: authResult.status })
  const { actor } = authResult

  try {
    const match = await loadManageablePersonalMatch(actor, matchId)
    if (!match) return NextResponse.json({ error: "personal_match_not_found" }, { status: 404 })
    if (match === "forbidden") return NextResponse.json({ error: "personal_match_forbidden" }, { status: 403 })

    const { data: participants, error: participantsError } = await actor.supabase
      .from("personal_match_participants")
      .select("id,team,slot,user_id,source_player_id,display_name")
      .eq("match_id", matchId)
    if (participantsError) throw new Error("personal_match_participants_lookup_failed")
    const place = (participants ?? []).find((row) => isExternalParticipant(row) && participantKey(row) === personKey)
    if (!place) return NextResponse.json({ error: "personal_match_invite_place_not_found" }, { status: 404 })

    const readOpenToken = async () => {
      const { data, error } = await actor.supabase
        .from("personal_match_invites")
        .select("token")
        .eq("match_id", matchId)
        .eq("person_key", personKey)
        .is("claimed_at", null)
        .maybeSingle()
      if (error) throw new Error("personal_match_invite_lookup_failed")
      return data?.token ?? null
    }

    let token = await readOpenToken()
    for (let attempt = 0; attempt < 6 && !token; attempt += 1) {
      const { data, error } = await actor.supabase
        .from("personal_match_invites")
        .insert({ match_id: matchId, person_key: personKey, token: randomBytes(16).toString("base64url"), created_by_user_id: actor.user.id })
        .select("token")
        .single()
      if (!error && data?.token) { token = data.token; break }
      // 23505: a concurrent request created it (or the token collided).
      if (error?.code === "23505") { token = await readOpenToken(); continue }
      throw new Error("personal_match_invite_create_failed")
    }
    if (!token) return NextResponse.json({ error: "personal_match_invite_failed" }, { status: 500 })

    return NextResponse.json({ token, url: getPersonalMatchInviteUrl(token, request) })
  } catch {
    return NextResponse.json({ error: "personal_match_invite_failed" }, { status: 500 })
  }
}
