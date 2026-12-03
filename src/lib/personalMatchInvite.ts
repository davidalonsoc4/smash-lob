import { getPublicAppBaseUrl } from "@/lib/appUrl"

export const PERSONAL_MATCH_INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/

export function getPersonalMatchInviteUrl(token: string, request?: Request) {
  return new URL(`/friendly-invite/${encodeURIComponent(token)}`, getPublicAppBaseUrl(request)).toString()
}

/** Client helper: asks the server for the (reusable) invitation link of a person of a friendly who has no account. */
export async function createOrGetPersonalMatchInvite(matchId: string, personKey: string) {
  const response = await fetch(`/api/personal-matches/${encodeURIComponent(matchId)}/invites`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ personKey }),
  })
  if (!response.ok) throw new Error(`personal_match_invite_failed_${response.status}`)
  return (await response.json()) as { token: string; url: string }
}
