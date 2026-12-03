import "server-only"

import { PERSONAL_MATCH_INVITE_TOKEN_PATTERN } from "@/lib/personalMatchInvite"
import type { AuthenticatedAppUser } from "@/lib/serverAuth"
import { getParticipantPersonKey } from "@/lib/serverPersonalMatches"

type InviteRow = { id: string; match_id: string; person_key: string; token: string; claimed_at: string | null }
type ParticipantRow = { id: string; team: number; slot: number; user_id: string | null; source_player_id: string | null; display_name: string }

export function parseInviteToken(value: string) {
  return PERSONAL_MATCH_INVITE_TOKEN_PATTERN.test(value) ? value : null
}

/** The place of someone typed by hand: no account and no league player behind it. */
export function isExternalParticipant(row: Pick<ParticipantRow, "user_id" | "source_player_id">) {
  return !row.user_id && !row.source_player_id
}

export function participantKey(row: ParticipantRow) {
  return getParticipantPersonKey({ userId: row.user_id, sourcePlayerId: row.source_player_id, displayName: row.display_name })
}

/** The open invitation behind a token, the match it belongs to and the place it is for (if that place still exists). */
export async function loadOpenInvite(actor: AuthenticatedAppUser, token: string) {
  const { data: invite, error } = await actor.supabase
    .from("personal_match_invites")
    .select("id,match_id,person_key,token,claimed_at")
    .eq("token", token)
    .maybeSingle<InviteRow>()
  if (error) throw new Error("personal_match_invite_lookup_failed")
  if (!invite || invite.claimed_at) return null

  const [matchResult, participantsResult] = await Promise.all([
    actor.supabase.from("personal_matches").select("id,created_by_user_id,played_at,location_name").eq("id", invite.match_id).maybeSingle(),
    actor.supabase.from("personal_match_participants").select("id,team,slot,user_id,source_player_id,display_name").eq("match_id", invite.match_id),
  ])
  if (matchResult.error || participantsResult.error) throw new Error("personal_match_invite_lookup_failed")
  if (!matchResult.data) return null

  const participants = (participantsResult.data ?? []) as ParticipantRow[]
  const place = participants.find((row) => isExternalParticipant(row) && participantKey(row) === invite.person_key) ?? null
  const mine = participants.find((row) => row.user_id === actor.user.id) ?? null
  return { invite, match: matchResult.data, participants, place, mine }
}
