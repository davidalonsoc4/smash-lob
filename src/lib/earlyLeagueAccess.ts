import { fetchSupabaseLeagueSnapshot, type LeagueSnapshot } from "@/lib/supabaseLeagues"

export function leagueAccessScope(pathname: string): Scope {
  const adminContext = pathname === "/admin" || pathname.startsWith("/admin/")
  const overview = pathname === "/leagues" || pathname === "/personal-matches" || pathname === "/personal-matches/profile"
  return { adminContext: !overview && adminContext, overview }
}

type Scope = { adminContext: boolean; overview: boolean }

// The access snapshot is asked for by the session cookie, not by the name of the user, so the request can leave while
// the session itself is still being read. On a cold start that saves one full round trip before the first screen.
let early: { key: string; at: number; response: Promise<LeagueSnapshot | null> } | null = null
const keyOf = ({ adminContext, overview }: Scope) => `${adminContext}:${overview}`

export function startEarlyLeagueAccess(scope: Scope) {
  if (early) return
  early = { key: keyOf(scope), at: Date.now(), response: fetchSupabaseLeagueSnapshot({ ...scope, priority: "high" }).catch(() => null) }
}

// Used at most once, and only if it is recent and for the same kind of snapshot; otherwise the caller asks as usual.
export function takeEarlyLeagueAccess(scope: Scope): Promise<LeagueSnapshot | null> | null {
  const request = early
  early = null
  if (!request || request.key !== keyOf(scope) || Date.now() - request.at > 30_000) return null
  return request.response
}
