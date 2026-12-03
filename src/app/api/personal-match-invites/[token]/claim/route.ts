import { NextResponse } from "next/server"
import { requireAuthenticatedAppUser } from "@/lib/serverAuth"
import { isBlockedEitherWay, loadPeople } from "@/lib/serverFriends"
import { loadOpenInvite, parseInviteToken } from "@/lib/serverPersonalMatchInvites"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * Takes the place of the person the invitation is for. The row of the match is linked to the account in place (same
 * id, team and slot), so the court payments and the pairing of the match stay exactly as they were.
 */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const rateLimited = await enforceRequestRateLimit({ request, scope: "personal_match_invite_claim", limit: 10, windowMs: 60_000 })
  if (rateLimited) return rateLimited

  const token = parseInviteToken((await params).token)
  if (!token) return NextResponse.json({ error: "invalid_invite" }, { status: 404 })

  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) return NextResponse.json({ error: authResult.error }, { status: authResult.status })
  const { actor } = authResult

  try {
    const found = await loadOpenInvite(actor, token)
    if (!found || !found.place) return NextResponse.json({ error: "invite_not_available" }, { status: 404 })
    if (found.mine) return NextResponse.json({ error: "already_in_match", matchId: found.match.id }, { status: 409 })
    if (found.match.created_by_user_id && (await isBlockedEitherWay(actor.supabase, actor.user.id, found.match.created_by_user_id))) {
      return NextResponse.json({ error: "invite_not_available" }, { status: 404 })
    }

    const profile = (await loadPeople(actor.supabase, [actor.user.id])).get(actor.user.id)
    const displayName = (profile?.displayName || actor.user.displayName || [actor.user.firstName, actor.user.lastName].filter(Boolean).join(" ") || "Jugador").trim().slice(0, 60)

    const { data: linked, error: linkError } = await actor.supabase
      .from("personal_match_participants")
      .update({ user_id: actor.user.id, display_name: displayName.length >= 2 ? displayName : "Jugador" })
      .eq("id", found.place.id)
      .is("user_id", null)
      .select("id")
    if (linkError) {
      // 23505: the account is already in the match through another place.
      if (linkError.code === "23505") return NextResponse.json({ error: "already_in_match", matchId: found.match.id }, { status: 409 })
      throw new Error("personal_match_invite_link_failed")
    }
    if (!linked?.length) return NextResponse.json({ error: "invite_not_available" }, { status: 404 })

    await actor.supabase
      .from("personal_match_invites")
      .update({ claimed_by_user_id: actor.user.id, claimed_at: new Date().toISOString() })
      .eq("id", found.invite.id)
      .is("claimed_at", null)

    return NextResponse.json({ matchId: found.match.id })
  } catch {
    return NextResponse.json({ error: "invite_claim_failed" }, { status: 500 })
  }
}
